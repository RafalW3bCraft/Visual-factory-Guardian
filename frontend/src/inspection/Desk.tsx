import "./assistant.css";
import type { Rule } from "./agent";
import Nav from "./Nav";
import FieldCheck from "./FieldCheck";
import { useEffect, useRef, useState } from "react";
import {
  Camera,
  Cctv,
  Clapperboard,
  Download,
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
import Monitor from "./Monitor";
import Presets from "./Presets";
import { Run, counted } from "./session";
import { download, guardSession, identity, type Member } from "./work";

type Trace = Stats & {
  source: Kind;
  agent: string;
  threshold: number;
  zone: Zone;
  signal: string;
  at: string;
  id: string;
  session: number;
  local?: string;
  attempts?: Review[];
  verdict?: string;
  provider?: Review;
};
type Review = {
  route: string;
  context?: {
    conversation: string;
    query: string;
    matches: string[];
    saved: boolean;
    steps: { tool: string; duration_ms: number }[];
  } | null;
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
  file: "Local recording",
  camera: "Device camera",
  gateway: "Network CCTV",
};
function route(r: Trace) {
  if (r.provider?.context) return r.provider.route;
  if (r.signal === "within threshold") return "Log for routine review";
  if (r.signal === "scene change") return "Queue human inspection";
  return "Check camera quality";
}
function explain(r: Trace) {
  if (r.signal === "low light")
    return `Brightness was ${r.light}%, below the 25% minimum. A dark image may hide changes.`;
  if (r.signal === "overexposure")
    return `Brightness was ${r.light}%, above the 93% limit. Highlights may obscure detail.`;
  if (r.signal === "low detail")
    return `Edge detail was ${r.detail}%, below 0.7%. Check the view for blur or obstruction.`;
  return `${r.change}% of sampled pixels changed. That ${r.change >= r.threshold ? "met or exceeded" : "fell below"} the ${r.threshold}% threshold.`;
}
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
      "Why • " + explain(r),
      "Route • " + route(r),
      r.agent + " • " + (r.verdict || r.local || "Awaiting review"),
      ...(r.attempts || []).map(
        (t) =>
          "Review • " +
          t.duration_ms +
          " ms · " +
          (t.context?.steps
            .map((x) => x.tool + " (" + x.duration_ms + " ms)")
            .join(" → ") || "No Meko confirmation") +
          " · " +
          (t.summary?.tokens != null
            ? t.summary.tokens + " NVIDIA tokens"
            : "Token count unavailable") +
          " · " +
          t.route +
          (t.context
            ? " · " +
              t.context.conversation +
              " · " +
              t.context.matches.join(", ")
            : "") +
          " " +
          t.warnings.join(" "),
      ),
      "Meko • " +
        (r.provider?.context
          ? "Conversation " +
            r.provider.context.conversation +
            " · " +
            counted(
              r.provider.context.matches.length,
              "prior match",
              "prior matches",
            ) +
            ". " +
            (r.provider.context.saved
              ? "Outcome saved."
              : "No confirmed write.")
          : "No confirmed retrieval"),
      "NVIDIA • " + (r.provider?.summary?.text || "No confirmed summary"),
      ...(r.provider?.warnings || []),
    ].join("\n"),
  );
  const url = URL.createObjectURL(
    new Blob(
      [
        "Venturo Tech | Shift report\n" +
          counted(rows.length, "record") +
          " · visual screening only · no machinery control\n" +
          counted(
            rows.filter((r) => r.provider?.context).length,
            "Meko conversation",
          ) +
          " confirmed · " +
          counted(rows.filter((r) => r.verdict).length, "memory write") +
          " confirmed · " +
          rows.filter((r) => route(r) !== "Log for routine review").length +
          " escalated\n\n" +
          "Decisions awaiting a human label · " +
          rows.filter((r) => !r.local && !r.verdict).length +
          ".\n" +
          "Readings indicate visibility or movement. Check the original footage before acting. Times refer to media playback.\n\n" +
          lines.join("\n\n"),
      ],
      { type: "text/plain" },
    ),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "venturo-shift.txt";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
export default function Desk() {
  const picker = useRef<HTMLInputElement>(null);
  const video = useRef<HTMLVideoElement>(null),
    dispose = useRef<() => void>(() => {}),
    sequence = useRef(0);
  const initial = new URLSearchParams(location.search).get("source");
  const [tab, setTab] = useState<"file" | "camera" | "gateway">(
      initial === "camera" || initial === "gateway" ? initial : "file",
    ),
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
    [verdict, setVerdict] = useState("");
  const [member, setMember] = useState<Member | null>(null);
  const draft = useRef<Rule | null>(null);
  const run = useRef<Run | null>(null);
  const limitRef = useRef(limit);
  useEffect(() => {
    limitRef.current = limit;
  }, [limit]);
  useEffect(() => guardSession(member, stop), [member]);
  const authorized = member?.role === "operator" || member?.role === "admin";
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
  const [selection, select] = useState("");
  const [auto, setAuto] = useState(false);
  const nextCapture = useRef(0),
    remaining = useRef(0);
  const [workspaceMode, setWorkspaceMode] = useState(false);
  const active = rows.find((r) => r.id === selection) ?? rows[0],
    reason = signal(stats, limit),
    cloud =
      (authorized || (!workspaceMode && providers.operator)) &&
      (providers.meko || providers.nvidia);
  const reset = () => {
    previous.current = undefined;
    count.current = 0;
    setStats(empty);
    setHistory([]);
  };
  function stop() {
    remaining.current = 0;
    setAuto(false);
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
    run.current?.watch.set();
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
    document.title = "Inspection desk · Venturo Tech";
    if (location.hash === "#assistant")
      requestAnimationFrame(() =>
        document
          .getElementById("assistant")
          ?.scrollIntoView({ block: "nearest" }),
      );
    refresh();
    identity()
      .then(setMember)
      .catch(() =>
        setProblem(
          "Workspace unavailable. Local inspection remains available.",
        ),
      );
    fetch("/api/v1/providers")
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((data) => {
        setProviders(data);
        setWorkspaceMode(Boolean(data.workspace));
      })
      .catch(() =>
        setProblem(
          "Provider status unavailable. You can still inspect locally.",
        ),
      );
    const leave = () => {
      stop();
      setAccess("");
      setUrl("");
      setRows([]);
      run.current = null;
    };
    navigator.mediaDevices?.addEventListener?.("devicechange", refresh);
    window.addEventListener("pagehide", leave);
    return () => {
      window.removeEventListener("pagehide", leave);
      navigator.mediaDevices?.removeEventListener?.("devicechange", refresh);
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
    // Reject invalid inputs before replacing the previous run summary.
    let address: URL | undefined;
    if (source === "gateway") {
      try {
        address = streamUrl(url);
      } catch (error) {
        setUrl("");
        return fail((error as Error).message);
      }
    } else setUrl("");
    if (
      source === "file" &&
      (!file || !/\.(mp4|webm|mov|m4v)$/i.test(file.name))
    )
      return fail("Select an MP4, WebM or MOV video.");
    run.current = new Run(source);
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
      } else if (source === "gateway" && address) {
        if (
          address.pathname.toLowerCase().endsWith(".m3u8") &&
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
      } else if (source === "file" && file) {
        const local = URL.createObjectURL(file);
        dispose.current = () => URL.revokeObjectURL(local);
        v.src = local;
      } else return fail("Select a video source.");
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
        run.current?.add(s, zone, limitRef.current);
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
  // A stalled live stream must never produce new decisions from an old frame.
  useEffect(() => {
    if (status === "Ended" || (kind !== "camera" && kind !== "gateway")) return;
    const generation = sequence.current;
    const timer = window.setTimeout(
      () => {
        if (sequence.current !== generation) return;
        stop();
        setProblem(
          "No fresh frames. Check the device or gateway and reconnect.",
        );
      },
      stats.samples ? 10000 : 25000,
    );
    return () => clearTimeout(timer);
  }, [kind, stats.samples, status]);
  useEffect(() => {
    if (
      !auto ||
      busy ||
      !playing ||
      !kind ||
      stats.samples < 2 ||
      !remaining.current ||
      stats.time < nextCapture.current
    )
      return;
    capture();
    nextCapture.current = stats.time + 2;
    if (--remaining.current === 0) setAuto(false);
  }, [auto, stats, busy, playing, kind]);
  function toggleRun() {
    if (auto) {
      remaining.current = 0;
      setAuto(false);
      return;
    }
    remaining.current = Math.min(10, 100 - rows.length);
    nextCapture.current = 0;
    setAuto(true);
  }
  function capture() {
    if (
      !kind ||
      stats.samples < 2 ||
      busy ||
      status === "Buffering" ||
      rows.length >= 100
    )
      return;
    const row = {
      ...stats,
      source: kind,
      agent,
      threshold: limit,
      zone,
      signal: reason,
      at: new Date().toISOString(),
      id: crypto.randomUUID(),
      session: sequence.current,
    };
    setRows((old) => [row, ...old]);
    select(row.id);
    setVerdict("");
    setAlert("");
    return true;
  }
  async function review(save: boolean) {
    if (!active || busy || (!authorized && !access)) return;
    setBusy(true);
    setAlert("");
    const {
      id,
      at,
      session,
      local,
      attempts,
      signal: label,
      provider,
      verdict: prior,
      ...metrics
    } = active;
    try {
      const r = await fetch(
        authorized ? "/api/work/review" : "/api/v1/review",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(authorized
              ? { "X-Venturo-User": String(member?.id) }
              : { Authorization: "Bearer " + access }),
          },
          body: JSON.stringify({
            ...metrics,
            decision_id: id,
            ...(save ? { verdict, approved: true } : {}),
          }),
          signal: AbortSignal.timeout(55000),
        },
      );
      if (!r.ok)
        throw Error(
          r.status === 401
            ? "Check your operator key."
            : r.status === 409
              ? "Save already attempted. Verify this decision in Meko."
              : r.status === 412
                ? "Review expired. Review this decision again before approval."
                : r.status === 429
                  ? "Review limit reached. Try again later."
                  : "Cloud review unavailable. Check service settings.",
        );
      const outcome: Review = await r.json();
      const display = {
        ...outcome,
        summary: save ? provider?.summary : outcome.summary,
        context: outcome.context ?? provider?.context,
      };
      setRows((old) =>
        old.map((row) =>
          row.id === id
            ? {
                ...row,
                provider: display,
                attempts: [...(row.attempts || []), outcome],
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
    <div className="desk workbench">
      <Nav member={member} />
      <main>
        <div className="dg-title">
          <div>
            <h1>Inspection desk</h1>
          </div>
          <span>
            <ShieldCheck size={17} /> Local by default · opt-in AI
          </span>
        </div>
        <div className="mobile-jump">
          <a href="#preview">Video</a>
          <a href="#assistant">Assistant</a>
          <a href="#source-controls">Setup</a>
          <a href="#decisions">Log</a>
        </div>
        <div className="station">
          <div className="dg-grid">
            <section id="preview">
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
                  onSeeking={reset}
                  onWaiting={() => {
                    setPlaying(false);
                    setStatus("Buffering");
                    reset();
                  }}
                  onPause={() => {
                    run.current?.interrupt();
                    setPlaying(false);
                    if (kind) setStatus("Paused");
                  }}
                  onEnded={() => {
                    setPlaying(false);
                    setStatus("Ended");
                    setAuto(false);
                    remaining.current = 0;
                  }}
                  onSeeked={({ currentTarget: v }) => {
                    reset();
                    if (kind && v.paused && !v.ended) {
                      setPlaying(false);
                      setStatus("Paused at " + v.currentTime.toFixed(1) + "s");
                    }
                  }}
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
                    <small>NO SOURCE CONNECTED</small>
                    <h2>
                      {tab === "file"
                        ? "Inspect a recording"
                        : tab === "camera"
                          ? "Set up a camera"
                          : "Set up network CCTV"}
                    </h2>
                    <button
                      className="dg-primary"
                      onClick={() => {
                        if (tab === "file") picker.current?.click();
                        else
                          document
                            .querySelector<HTMLElement>(
                              "#source-controls select, #source-controls input[type=url]",
                            )
                            ?.focus();
                      }}
                    >
                      <ScanLine size={18} />
                      {tab === "file"
                        ? "Browse files"
                        : "Go to source settings"}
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
                  <a href="#source-controls">Source settings</a>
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
                <span data-testid="count">
                  {counted(stats.samples, "sample")}
                </span>
              </div>
              {run.current && run.current.total > 0 && (
                <div className="vt-run">
                  <div>
                    <small>MONITORING SUMMARY</small>
                    <p>
                      {run.current.flags} of{" "}
                      {counted(run.current.total, "comparison")} flagged ·{" "}
                      {counted(run.current.windows, "review interval")}
                    </p>
                  </div>
                  <button
                    onClick={() =>
                      download(run.current!.text(), "venturo-monitoring.txt")
                    }
                  >
                    <Download size={16} /> Download summary
                  </button>
                  <small>
                    Includes sampled playback since opening this source. Export
                    before opening another.
                  </small>
                </div>
              )}
              {run.current && run.current.total > 0 && (
                <FieldCheck key={run.current.started} run={run.current} />
              )}
            </section>
            <aside id="source-controls">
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
                      ref={picker}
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
                    Open a local MP4, WebM or supported MOV. No audio capture.
                    Frame sharing is optional.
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
                  <button onClick={() => start("camera")}>
                    Connect camera
                  </button>
                  <p>
                    Allow camera access, then choose any USB or virtual camera
                    in the list.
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
                        setProblem("");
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
                <select
                  value={agent}
                  onChange={(e) => setAgent(e.target.value)}
                >
                  <option value="shift-a">Shift A</option>
                  <option value="shift-b">Shift B</option>
                </select>
              </label>
              <button
                className="dg-primary"
                disabled={
                  !kind ||
                  stats.samples < 2 ||
                  busy ||
                  auto ||
                  rows.length >= 100 ||
                  status === "Buffering"
                }
                onClick={capture}
              >
                <ScanLine size={18} /> Capture decision
              </button>
              <button
                className="dg-run"
                disabled={!auto && (!playing || busy || rows.length >= 100)}
                onClick={toggleRun}
              >
                {auto ? "Stop timed capture" : "Capture every 2 seconds"}
              </button>
              <p>
                {auto
                  ? remaining.current + " captures remaining. "
                  : "Up to 10 local decisions per run. "}
                Timed capture stores readings locally.
              </p>
              <p>
                Flags visual changes and image quality. A technician must verify
                defects and equipment condition.
              </p>
              {member && (
                <Presets
                  key={member.id}
                  uid={member.id}
                  running={!!kind}
                  current={{ source: tab, zone, threshold: limit }}
                  apply={(p) => {
                    if (kind) return;
                    setProblem("");
                    setTab(p.source);
                    setUrl("");
                    setDevice("");
                    setLimit(p.threshold);
                    setZone(p.zone);
                    document
                      .getElementById("source-controls")
                      ?.scrollIntoView({ block: "start" });
                  }}
                />
              )}
            </aside>
            <section className="dg-audit" id="decisions">
              <div className="dg-strip">
                <h2>Decision log ({rows.length})</h2>
                <button disabled={!active} onClick={() => report(rows)}>
                  <Download size={16} /> Export report
                </button>
              </div>
              <p>
                Up to 100 entries in this tab. Export before leaving. A 96 × 54
                grid samples the image four times per second. A change counts
                pixels whose brightness shifts by at least 24 of 255 levels.
              </p>
              {rows.length === 100 && (
                <p role="status">
                  Log full. Export this report before reloading the page to
                  begin a new shift.
                </p>
              )}
              {active && (
                <>
                  <div className="dg-summary">
                    <div>
                      <small>NEEDS ATTENTION</small>
                      <strong>
                        {
                          rows.filter(
                            (r) =>
                              route(r) !== "Log for routine review" &&
                              !r.local &&
                              !r.verdict,
                          ).length
                        }
                      </strong>
                    </div>
                    <div>
                      <small>REVIEWED</small>
                      <strong>
                        {rows.filter((r) => r.verdict || r.local).length}
                      </strong>
                    </div>
                    <div>
                      <small>MEKO TRACES</small>
                      <strong>
                        {rows.filter((r) => r.provider?.context).length}
                      </strong>
                    </div>
                  </div>
                  <div className="dg-log">
                    {rows.map((r) => (
                      <details key={r.id}>
                        <summary>
                          {r.agent} · {r.time}s · {r.signal} · {r.change}%
                          change {r.verdict || r.local ? " · Reviewed" : ""}
                        </summary>
                        <p>
                          {r.at} · {names[r.source]} · {r.zone} · {r.samples}{" "}
                          samples · Light {r.light}% · Detail {r.detail}% ·
                          Threshold {r.threshold}%
                        </p>
                        <p>
                          {explain(r)} {route(r)}.{" "}
                          {r.verdict ||
                            r.local ||
                            "Awaiting operator decision."}
                        </p>
                        {r.provider?.context && (
                          <p>
                            Meko conversation {r.provider.context.conversation}
                          </p>
                        )}
                        <button
                          disabled={busy || auto || active.id === r.id}
                          onClick={() => {
                            select(r.id);
                            setVerdict("");
                            setAlert("");
                          }}
                        >
                          {active.id === r.id
                            ? "Selected"
                            : "Select for review"}
                        </button>
                        {r.session === sequence.current && kind === "file" && (
                          <button
                            disabled={auto || busy}
                            onClick={() => {
                              const v = video.current!;
                              v.pause();
                              setZone(r.zone);
                              v.currentTime = r.time;
                              select(r.id);
                              setVerdict("");
                              setAlert("");
                              v.scrollIntoView({ block: "center" });
                            }}
                          >
                            Replay frame
                          </button>
                        )}
                      </details>
                    ))}
                  </div>
                  <section className="dg-explain">
                    <small>
                      EXPLAIN THIS DECISION · {active.id.slice(0, 8)}
                    </small>
                    <h2>{route(active)}</h2>
                    <p>
                      <b>1. Image check</b> · {names[active.source]} at{" "}
                      {active.time}s · {active.zone} view. {explain(active)}
                    </p>
                    <p>
                      <b>2. Prior decisions</b> ·{" "}
                      {active.provider?.context
                        ? active.provider.context.matches
                            .map((m) => m.split(" | ").at(-1))
                            .join(", ") || "Meko found no matching labels."
                        : "No confirmed lookup. The local rules determine the route."}
                    </p>
                    <p>
                      <b>3. Operator</b> · {active.agent} ·{" "}
                      {active.verdict
                        ? active.verdict + " · Saved in Meko"
                        : active.local
                          ? active.local + " · This tab only"
                          : "Awaiting review."}
                    </p>
                    {!active.verdict && (
                      <>
                        <label>
                          Verified outcome
                          <select
                            value={verdict}
                            onChange={(e) => setVerdict(e.target.value)}
                            disabled={busy || auto}
                          >
                            <option value="">
                              Choose after checking the footage
                            </option>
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
                          disabled={!verdict || busy || auto}
                          onClick={() =>
                            setRows((old) =>
                              old.map((r) =>
                                r.id === active.id
                                  ? { ...r, local: verdict }
                                  : r,
                              ),
                            )
                          }
                        >
                          Record locally
                        </button>
                      </>
                    )}
                  </section>
                </>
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
                    Review sends the selected measurements, decision ID and
                    shift label to the configured services. Meko can record this
                    interaction. Approval also saves the chosen label to memory.
                  </p>
                  {!authorized && (
                    <label>
                      Operator key
                      <input
                        type="password"
                        autoComplete="off"
                        value={access}
                        onChange={(e) => setAccess(e.target.value)}
                      />
                    </label>
                  )}
                  <button
                    disabled={
                      busy ||
                      auto ||
                      (!authorized && !access) ||
                      !!active.verdict
                    }
                    onClick={() => review(false)}
                  >
                    {busy ? "Processing…" : "Review selected decision"}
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
                      {active.attempts?.map((t, i) => (
                        <p key={i}>
                          {t.duration_ms} ms ·{" "}
                          {t.context?.steps
                            .map((x) => x.tool + " " + x.duration_ms + " ms")
                            .join(" → ") || "No Meko confirmation"}{" "}
                          {t.summary?.tokens != null &&
                            " · " + t.summary.tokens + " NVIDIA tokens"}
                        </p>
                      ))}
                      <p>{active.provider.warnings.join(" ")}</p>
                      <p>{active.verdict && "Saved · " + active.verdict}</p>
                    </div>
                  )}
                  {providers.meko &&
                    active.provider?.context &&
                    !active.verdict && (
                      <>
                        <button
                          disabled={
                            busy || auto || (!authorized && !access) || !verdict
                          }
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
                    : "Local screening is active. Full decision review requires operator access. Viewer credits cover the NVIDIA assistant."}
                </p>
              )}
            </section>
          </div>
          <Monitor
            run={run.current}
            draft={draft}
            status={status}
            capture={() => !auto && !!capture()}
            report={() => {
              if (!rows.length) return false;
              report(rows);
              return true;
            }}
            sustained={run.current?.sustained ?? false}
            key={sequence.current}
            me={member}
            stats={stats}
            history={history}
            kind={kind}
            zone={zone}
            threshold={limit}
            setLimit={setLimit}
            playing={playing}
            agent={agent}
            video={video}
            stop={stop}
            choose={(mode, address) => {
              setProblem("");
              setTab(mode);
              setUrl(address ?? "");
              requestAnimationFrame(() => {
                const form = document.getElementById("source-controls");
                form?.scrollIntoView({ block: "nearest" });
                form
                  ?.querySelector<HTMLElement>(
                    "input[type=url], input[type=file], select",
                  )
                  ?.focus({ preventScroll: true });
              });
            }}
          />
        </div>
      </main>
      <section className="va-print">
        <h1>Venturo Tech · Inspection record</h1>
        <p>
          Supervised visual screening · {agent} · {zone} view · {limit}% change
          limit
        </p>
        <p>
          Current desk settings shown above. The summary records settings at
          each event. Check the original video before drawing conclusions.
        </p>
        <pre>{run.current?.text() ?? "No sampled video."}</pre>
        <h2>Decisions in this tab · all sources</h2>
        {rows.map((r) => (
          <p key={r.id}>
            {r.at} · {r.source} · {r.time}s · {r.agent} · {r.zone} · {r.signal}{" "}
            · {r.local || r.verdict || "Pending review"}
          </p>
        ))}
      </section>
    </div>
  );
}
