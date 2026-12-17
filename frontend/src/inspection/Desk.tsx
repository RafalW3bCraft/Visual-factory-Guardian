import { useEffect, useRef, useState } from "react";
import {
  Aperture,
  ArrowLeft,
  Camera,
  Cctv,
  Clapperboard,
  Download,
  Play,
  ScanLine,
  Square,
  Upload,
  ShieldCheck,
  Activity,
} from "lucide-react";
import {
  empty,
  measure,
  signal,
  streamUrl,
  type Kind,
  type Stats,
  type Zone,
} from "./signals";
import "@fontsource/dm-sans/latin-400.css";
import "@fontsource/dm-sans/latin-500.css";
import "@fontsource/barlow-condensed/latin-600.css";
import "./desk.css";

type Trace = Stats & {
  source: Kind;
  agent: string;
  threshold: number;
  zone: Zone;
  signal: string;
  at: string;
  id: string;
  verdict?: string;
  provider?: Review;
};
type Review = {
  context?: { conversation: string; matches: string[]; saved: boolean } | null;
  summary?: { text: string; tokens: number } | null;
  warnings: string[];
  duration_ms: number;
};
const choices = [
  ["file", "Recording", Clapperboard],
  ["camera", "Camera", Camera],
  ["gateway", "Network CCTV", Cctv],
] as const;
const names = {
  sample: "Capping line · Belgium",
  file: "Local recording",
  camera: "Device camera",
  gateway: "Network CCTV",
};
function report(rows: Trace[]) {
  const lines = rows.map((r) =>
    [
      r.at + "  /  " + r.id,
      names[r.source] + " at " + r.time + " s, " + r.zone + " view.",
      "Vision • " +
        r.samples +
        " samples. Change " +
        r.change +
        "%, light " +
        r.light +
        "%, detail " +
        r.detail +
        "%.",
      "Triage • " + r.signal + " (change threshold " + r.threshold + "%).",
      r.agent + " • " + (r.verdict || "Awaiting review"),
      "Meko • " +
        (r.provider?.context
          ? JSON.stringify(r.provider.context)
          : "No confirmed retrieval"),
      "NVIDIA • " + (r.provider?.summary?.text || "No confirmed summary"),
      ...(r.provider?.warnings || []),
    ].join("\n"),
  );
  const url = URL.createObjectURL(
    new Blob(
      [
        "Visual Factory Guardian | Shift report\n" +
          rows.length +
          " records · visual screening only · no machinery control\n\n" +
          lines.join("\n\n"),
      ],
      { type: "text/plain" },
    ),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "guardian-shift.txt";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
export default function Desk() {
  const video = useRef<HTMLVideoElement>(null),
    dispose = useRef<() => void>(() => {}),
    sequence = useRef(0);
  const [tab, setTab] = useState<"file" | "camera" | "gateway">("file"),
    [kind, setKind] = useState<Kind | null>(null);
  const [playing, setPlaying] = useState(false),
    [status, setStatus] = useState("Idle"),
    [problem, setProblem] = useState("");
  const [url, setUrl] = useState(""),
    [cameras, setCameras] = useState<MediaDeviceInfo[]>([]),
    [device, setDevice] = useState("");
  const [zone, setZone] = useState<Zone>("full"),
    [limit, setLimit] = useState(18),
    [stats, setStats] = useState(empty),
    [history, setHistory] = useState<number[]>([]);
  const [rows, setRows] = useState<Trace[]>([]),
    [agent, setAgent] = useState("shift-a"),
    [verdict, setVerdict] = useState("inspection required");
  const [providers, setProviders] = useState({
      meko: false,
      nvidia: false,
      operator: false,
    }),
    [access, setAccess] = useState(""),
    [busy, setBusy] = useState(false),
    [alert, setAlert] = useState("");
  const previous = useRef<Uint8Array | undefined>(undefined),
    count = useRef(0);
  const active = rows[0],
    reason = signal(stats, limit),
    cloud = providers.operator && (providers.meko || providers.nvidia);
  const reset = () => {
    previous.current = undefined;
    count.current = 0;
    setStats(empty);
    setHistory([]);
  };
  function stop() {
    ++sequence.current;
    dispose.current();
    dispose.current = () => {};
    const v = video.current;
    if (v) {
      v.pause();
      v.srcObject = null;
      v.removeAttribute("src");
      v.load();
    }
    setPlaying(false);
    setStatus("Idle");
    setKind(null);
    reset();
    setProblem("");
  }
  const refresh = () =>
    navigator.mediaDevices
      ?.enumerateDevices?.()
      .then((ds) => setCameras(ds.filter((d) => d.kind === "videoinput")))
      .catch(() => {});
  useEffect(() => {
    document.title = "Inspection desk · Visual Factory Guardian";
    refresh();
    fetch("/api/v1/providers")
      .then((r) => r.json())
      .then(setProviders)
      .catch(() => {});
    const leave = () => stop();
    window.addEventListener("pagehide", leave);
    return () => {
      window.removeEventListener("pagehide", leave);
      sequence.current++;
      dispose.current();
    };
  }, []);
  async function start(source: Kind, file?: File) {
    stop();
    const id = sequence.current,
      v = video.current!;
    const fail = (message: string) => {
      if (id === sequence.current) {
        stop();
        setProblem(message);
      }
    };
    setKind(source);
    setStatus("Opening");
    try {
      if (source === "camera") {
        if (!navigator.mediaDevices?.getUserMedia)
          return fail("Camera access requires HTTPS and a compatible browser.");
        const stream = await navigator.mediaDevices.getUserMedia({
          video: device
            ? { deviceId: { exact: device } }
            : { width: { ideal: 1280 } },
          audio: false,
        });
        const release = () => stream.getTracks().forEach((t) => t.stop());
        if (id !== sequence.current) {
          release();
          return;
        }
        dispose.current = release;
        stream.getVideoTracks()[0].onended = () =>
          fail("Camera disconnected. Reconnect to resume.");
        v.srcObject = stream;
        refresh();
      } else if (source === "gateway") {
        const address = streamUrl(url);
        if (
          address.pathname.endsWith(".m3u8") &&
          !v.canPlayType("application/vnd.apple.mpegurl")
        ) {
          const { default: Hls } = await import("hls.js");
          if (id !== sequence.current) return;
          if (!Hls.isSupported()) return fail("This browser cannot play HLS.");
          const player = new Hls({ maxBufferLength: 12, enableWorker: false });
          dispose.current = () => player.destroy();
          player.on(Hls.Events.ERROR, (_, e) => {
            if (e.fatal)
              fail(
                "Cannot open this HLS feed. Verify gateway access, TLS and CORS.",
              );
          });
          player.loadSource(address.href);
          player.attachMedia(v);
        } else v.src = address.href;
      } else if (source === "file") {
        if (!file || !/\.(mp4|webm|mov|m4v)$/i.test(file.name))
          return fail("Select an MP4, WebM or MOV video.");
        const local = URL.createObjectURL(file);
        dispose.current = () => URL.revokeObjectURL(local);
        v.src = local;
      } else v.src = "/capping.webm";
      await v.play();
    } catch (e) {
      fail(
        e instanceof DOMException
          ? source === "camera"
            ? "Camera unavailable. Check permission and device selection."
            : "Cannot play this source. Check the codec or gateway CORS."
          : e instanceof Error
            ? e.message
            : "Unable to start source.",
      );
    }
  }
  useEffect(() => {
    if (!kind || !playing) return;
    const v = video.current!,
      canvas = document.createElement("canvas");
    canvas.width = 96;
    canvas.height = 54;
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    let time = -1;
    const tick = () => {
      if (
        v.readyState < 2 ||
        !v.videoWidth ||
        v.paused ||
        v.currentTime === time
      )
        return;
      time = v.currentTime;
      const crop = zone === "centre" ? 0.25 : 0,
        w = v.videoWidth,
        h = v.videoHeight;
      try {
        ctx.drawImage(
          v,
          w * crop,
          h * crop,
          w * (1 - 2 * crop),
          h * (1 - 2 * crop),
          0,
          0,
          96,
          54,
        );
        const { grey, stats: s } = measure(
          ctx.getImageData(0, 0, 96, 54).data,
          previous.current,
          count.current,
          time,
        );
        previous.current = grey;
        count.current = s.samples;
        setStats(s);
        setHistory((h) => [...h.slice(-59), s.change]);
      } catch {
        stop();
        setProblem(
          "Frame access blocked. Enable CORS for this site on your gateway.",
        );
      }
    };
    const timer = setInterval(tick, 250);
    return () => clearInterval(timer);
  }, [playing, zone, kind]);
  function capture() {
    if (!kind || stats.samples < 2 || busy) return;
    const row = {
      ...stats,
      source: kind,
      agent,
      threshold: limit,
      zone,
      signal: reason,
      at: new Date().toISOString(),
      id: crypto.randomUUID().slice(0, 8),
    };
    setRows((old) => [row, ...old].slice(0, 100));
    setAlert("");
  }
  async function review(save: boolean) {
    if (!active || busy || !access) return;
    setBusy(true);
    setAlert("");
    const {
      id,
      at,
      signal: label,
      provider,
      verdict: prior,
      ...metrics
    } = active;
    try {
      const r = await fetch("/api/v1/review", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + access,
        },
        body: JSON.stringify({
          ...metrics,
          ...(save ? { verdict, approved: true } : {}),
        }),
        signal: AbortSignal.timeout(55000),
      });
      if (!r.ok)
        throw Error(
          r.status === 401
            ? "Check your operator key."
            : r.status === 429
              ? "Review limit reached. Try again later."
              : "Cloud review unavailable. Check service settings.",
        );
      const outcome: Review = await r.json();
      if (save && provider?.summary) outcome.summary = provider.summary;
      setRows((old) =>
        old.map((row) =>
          row.id === id
            ? {
                ...row,
                provider: outcome,
                verdict: save && outcome.context?.saved ? verdict : prior,
              }
            : row,
        ),
      );
    } catch (e) {
      setAlert(e instanceof Error ? e.message : "Review unavailable.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="desk">
      <header>
        <a href="/">
          <Aperture size={30} />{" "}
          <span>
            VISUAL FACTORY
            <br />
            <b>GUARDIAN</b>
          </span>
        </a>
        <a href="/dashboard">
          <ArrowLeft size={15} /> Simulation
        </a>
      </header>
      <main>
        <div className="dg-title">
          <div>
            <small>OPERATIONS / 01</small>
            <h1>Inspection desk</h1>
          </div>
          <span>
            <ShieldCheck size={17} /> Video stays on this device
          </span>
        </div>
        <div className="dg-grid">
          <section>
            <div className="dg-screen">
              <video
                ref={video}
                muted
                playsInline
                crossOrigin="anonymous"
                controls={!!kind}
                onPlaying={() => {
                  setPlaying(true);
                  setStatus("Playing");
                }}
                onWaiting={() => {
                  setPlaying(false);
                  setStatus("Buffering");
                }}
                onPause={() => {
                  setPlaying(false);
                  if (kind) setStatus("Paused");
                }}
                onEnded={() => {
                  setPlaying(false);
                  setStatus("Ended");
                }}
                onSeeked={reset}
                onError={() => {
                  if (video.current?.getAttribute("src")) {
                    stop();
                    setProblem(
                      "Video unavailable. Check the format, HTTPS and gateway permissions.",
                    );
                  }
                }}
              />
              {!kind && (
                <div className="dg-cover">
                  <small>REFERENCE FOOTAGE / 00:21</small>
                  <h2>Capping line</h2>
                  <button
                    className="dg-primary"
                    onClick={() => start("sample")}
                  >
                    <Play size={16} fill="currentColor" /> Play factory sample
                  </button>
                </div>
              )}
              {kind && zone === "centre" && <div className="dg-zone" />}
            </div>
            <div className="dg-strip">
              <span>
                <i className={playing ? "dg-on" : ""} />
                {kind ? names[kind] : "Preview"} · {status}
              </span>
              {kind ? (
                <button onClick={stop}>
                  <Square size={13} />
                  Disconnect
                </button>
              ) : (
                <a
                  href="https://commons.wikimedia.org/wiki/File:Capping_machine_in_action.webm"
                  target="_blank"
                  rel="noreferrer"
                >
                  Footage credits ↗
                </a>
              )}
            </div>
            <div className="dg-readings">
              {[
                ["Frame change", stats.change],
                ["Brightness", stats.light],
                ["Edge detail", stats.detail],
              ].map(([k, v]) => (
                <div key={k}>
                  <small>{k}</small>
                  <strong>{stats.samples ? v + "%" : "—"}</strong>
                </div>
              ))}
            </div>
            <div className="dg-chart">
              <div style={{ bottom: limit + "%" }} />
              {history.map((v, i) => (
                <i key={i} style={{ height: Math.max(2, v) + "%" }} />
              ))}
            </div>
            <div className="dg-strip">
              <span>
                <Activity size={15} />
                <b data-testid="signal">{reason}</b>
              </span>
              <span data-testid="count">{stats.samples} samples</span>
            </div>
          </section>
          <aside>
            <small>01 / CONNECT</small>
            <h2>Video source</h2>
            <div className="dg-tabs">
              {choices.map(([id, label, Icon]) => (
                <button
                  key={id}
                  aria-pressed={tab === id}
                  onClick={() => {
                    stop();
                    setTab(id);
                    setUrl("");
                  }}
                >
                  <Icon size={20} />
                  {label}
                </button>
              ))}
            </div>
            {tab === "file" ? (
              <>
                <label className="dg-upload">
                  <Upload size={18} />
                  Choose video
                  <input
                    type="file"
                    aria-label="Choose video"
                    accept="video/mp4,video/webm,video/quicktime"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) start("file", f);
                      e.target.value = "";
                    }}
                  />
                </label>
                <p>
                  Open a local MP4, WebM or supported MOV. No audio capture or
                  uploads.
                </p>
              </>
            ) : tab === "camera" ? (
              <>
                <label>
                  Camera
                  <select
                    value={device}
                    onChange={(e) => {
                      stop();
                      setDevice(e.target.value);
                    }}
                  >
                    <option value="">Default camera</option>
                    {cameras
                      .filter((d) => d.deviceId)
                      .map((d, i) => (
                        <option key={d.deviceId} value={d.deviceId}>
                          {d.label || "Camera " + (i + 1)}
                        </option>
                      ))}
                  </select>
                </label>
                <button onClick={() => start("camera")}>Connect camera</button>
                <p>
                  Allow camera access, then choose any USB or virtual camera in
                  the list.
                </p>
              </>
            ) : (
              <>
                <label>
                  HTTPS feed
                  <input
                    type="url"
                    autoComplete="off"
                    placeholder="https://gateway/live.m3u8"
                    value={url}
                    onChange={(e) => {
                      if (kind) stop();
                      setUrl(e.target.value);
                    }}
                  />
                </label>
                <button onClick={() => start("gateway")}>Connect CCTV</button>
                <p>
                  Use HLS (.m3u8) or a browser-playable HTTPS feed with CORS.
                  For RTSP, connect a local HLS gateway or select a virtual
                  camera. Keep credentials on the gateway.
                </p>
              </>
            )}
            {problem && <p role="alert">{problem}</p>}
            <hr />
            <small>02 / CALIBRATE</small>
            <label>
              Inspection area
              <select
                value={zone}
                onChange={(e) => {
                  reset();
                  setZone(e.target.value as Zone);
                }}
              >
                <option value="full">Full frame</option>
                <option value="centre">Centre 50%</option>
              </select>
            </label>
            <label>
              Change threshold · {limit}%
              <input
                type="range"
                min="1"
                max="100"
                value={limit}
                onChange={(e) => setLimit(+e.target.value)}
              />
            </label>
            <label>
              Reviewer
              <select value={agent} onChange={(e) => setAgent(e.target.value)}>
                <option value="shift-a">Shift A</option>
                <option value="shift-b">Shift B</option>
              </select>
            </label>
            <button
              className="dg-primary"
              disabled={!kind || stats.samples < 2 || busy}
              onClick={capture}
            >
              <ScanLine size={18} /> Capture decision
            </button>
            <p>
              Flags visual changes and image quality. A technician must verify
              defects and equipment condition.
            </p>
          </aside>
        </div>
        <section className="dg-audit">
          <div className="dg-strip">
            <h2>Decision log ({rows.length})</h2>
            <button disabled={!active} onClick={() => report(rows)}>
              <Download size={16} /> Export report
            </button>
          </div>
          <p>
            Up to 100 entries in this tab. Export before leaving. A 96 × 54 grid
            samples the image four times per second. A change counts pixels
            whose brightness shifts by at least 24 of 255 levels.
          </p>
          {active && (
            <div className="dg-log">
              {rows.map((r) => (
                <details key={r.id}>
                  <summary>
                    {r.agent} · {r.time}s · {r.signal} · {r.change}% change
                  </summary>
                  <p>
                    {r.at} · {names[r.source]} · {r.zone} · {r.samples} samples
                    · Light {r.light}% · Detail {r.detail}% · Threshold{" "}
                    {r.threshold}%
                  </p>
                  <p>
                    {r.light < 25 || r.light > 93 || r.detail < 0.7
                      ? "Image quality takes priority. Brightness under 25%, over 93% or detail below 0.7% calls for review."
                      : "Change " +
                        (r.change >= r.threshold
                          ? "met or exceeded"
                          : "was below") +
                        " the selected threshold."}{" "}
                    {r.verdict || "Awaiting operator decision."}
                  </p>
                </details>
              ))}
            </div>
          )}
          <div className="dg-strip">
            <strong>Cloud review</strong>
            <span>
              Meko {providers.meko ? "configured" : "off"} · NVIDIA{" "}
              {providers.nvidia ? "configured" : "off"}
            </span>
          </div>
          {cloud && active ? (
            <>
              <p>
                Review sends the latest measurements and shift label to the
                configured services. Meko can record this interaction. Approval
                also saves the chosen label to memory.
              </p>
              <label>
                Operator key
                <input
                  type="password"
                  autoComplete="off"
                  value={access}
                  onChange={(e) => setAccess(e.target.value)}
                />
              </label>
              <button
                disabled={busy || !access || !!active.verdict}
                onClick={() => review(false)}
              >
                {busy ? "Processing…" : "Review latest decision"}
              </button>
              {active.provider && (
                <div role="status">
                  <p>
                    {active.provider.context &&
                      "Meko " +
                        active.provider.context.conversation +
                        " · " +
                        (active.provider.context.matches.join(", ") ||
                          "No matching labels returned")}
                  </p>
                  <p>{active.provider.summary?.text}</p>
                  <p>{active.provider.warnings.join(" ")}</p>
                  <p>{active.verdict && "Saved · " + active.verdict}</p>
                </div>
              )}
              {providers.meko &&
                active.provider?.context &&
                !active.verdict && (
                  <>
                    <label>
                      Verified outcome
                      <select
                        value={verdict}
                        onChange={(e) => setVerdict(e.target.value)}
                      >
                        {[
                          "inspection required",
                          "camera issue",
                          "expected activity",
                        ].map((v) => (
                          <option key={v}>{v}</option>
                        ))}
                      </select>
                    </label>
                    <button
                      disabled={busy || !access}
                      onClick={() => review(true)}
                    >
                      Approve and save to Meko
                    </button>
                  </>
                )}
              {alert && <p role="alert">{alert}</p>}
            </>
          ) : (
            <p>
              {cloud
                ? "Capture a decision to request review."
                : "Local screening is active. Cloud review needs server configuration."}
            </p>
          )}
        </section>
        <footer>
          “Capping machine in action” by Work With Sounds / La Fonderie ·{" "}
          <a href="https://www.youtube.com/watch?v=Tlp_iqiAa7g">YouTube</a> via{" "}
          <a href="https://commons.wikimedia.org/wiki/File:Capping_machine_in_action.webm">
            Wikimedia
          </a>{" "}
          · <a href="https://creativecommons.org/licenses/by/3.0/">CC BY 3.0</a>{" "}
          · resized, muted and re-encoded.
        </footer>
      </main>
    </div>
  );
}
