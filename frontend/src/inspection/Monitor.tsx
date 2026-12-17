import { useEffect, useRef, useState, type RefObject } from "react";
import { AudioLines, Bell, ScanEye, SlidersHorizontal } from "lucide-react";
import { type Kind, type Stats, type Zone, signal } from "./signals";
import { identity, request, type Member } from "./work";
type Params = {
  stats: Stats;
  zone: Zone;
  threshold: number;
  agent: string;
  kind: Kind | null;
  playing: boolean;
  history: number[];
  setLimit: (v: number) => void;
  video: RefObject<HTMLVideoElement | null>;
  choose: (kind: Exclude<Kind, "sample">) => void;
  stop: () => void;
};
const hints = {
  camera:
    "Select a camera under Video source, then choose Connect camera. Allow browser access. If the preview is blank, close other apps using the camera.",
  file: "Choose a video from your device. Play it, capture a decision and select Replay frame to revisit it.",
  gateway:
    "Use the HTTPS playback address from the site gateway. For RTSP, ask your site technician to bridge it to HLS locally. Enable CORS for https://venturo.cv on the playlist and all segments. Keep credentials on the gateway.",
};
function preview(v: HTMLVideoElement, zone: Zone) {
  if (v.readyState < 2 || !v.videoWidth) throw Error("Wait for a fresh frame.");
  const canvas = document.createElement("canvas"),
    crop = zone === "centre" ? 0.25 : 0,
    w = v.videoWidth,
    h = v.videoHeight;
  const scale = Math.min(1, 640 / Math.max(w, h));
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  canvas
    .getContext("2d")!
    .drawImage(
      v,
      w * crop,
      h * crop,
      w * (1 - 2 * crop),
      h * (1 - 2 * crop),
      0,
      0,
      canvas.width,
      canvas.height,
    );
  return canvas.toDataURL("image/jpeg", 0.72).split(",")[1];
}
export default function Monitor({
  stats,
  kind,
  playing,
  history,
  zone,
  threshold,
  setLimit,
  video,
  agent,
  choose,
  stop,
}: Params) {
  const [me, setMe] = useState<Member | null>(null),
    [question, ask] = useState(""),
    [reply, answer] = useState(""),
    [log, note] = useState(""),
    [voiceNote, sound] = useState(""),
    [pending, wait] = useState(false);
  const [voice, talk] = useState(false),
    [monitor, watch] = useState(false),
    [analyze, scan] = useState(false),
    [image, attach] = useState(false),
    [saving, saveBusy] = useState(false);
  const last = useRef(0),
    consecutive = useRef(0),
    lastAi = useRef(0),
    audio = useRef<HTMLAudioElement | null>(null),
    live = useRef(true);
  const label = signal(stats, threshold),
    ready = !!kind && stats.samples > 1,
    operator = !!me && me.role !== "viewer";
  const current = () => ({
    ...stats,
    zone,
    threshold,
    source: kind,
    agent,
    decision_id: crypto.randomUUID(),
  });
  useEffect(() => {
    live.current = true;
    identity()
      .then(setMe)
      .catch(() => setMe(null));
    return () => {
      live.current = false;
      audio.current?.pause();
      window.speechSynthesis?.cancel();
    };
  }, []);
  async function save() {
    if (!me || !ready || saving) return;
    saveBusy(true);
    try {
      const res = await request<{ detail: string; delivery: string }>(
        "event",
        current(),
        me.id,
      );
      note("Saved · " + res.detail + " Notification: " + res.delivery);
    } catch (e) {
      note((e as Error).message);
      watch(false);
      scan(false);
    } finally {
      saveBusy(false);
    }
  }
  async function speak() {
    const text = "Venturo Tech. " + label + ". Review the camera view.";
    if (operator && me?.voice) {
      try {
        const r = await fetch("/api/work/voice", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Venturo-User": String(me.id),
          },
          body: JSON.stringify(current()),
          signal: AbortSignal.timeout(18000),
        });
        if (!r.ok) throw Error();
        const blob = await r.blob();
        if (!live.current) return;
        const url = URL.createObjectURL(blob),
          player = new Audio(url);
        audio.current = player;
        setTimeout(() => URL.revokeObjectURL(url), 30000);
        await player.play();
        sound("AssemblyAI voice");
        return;
      } catch {
        sound("AssemblyAI unavailable. Trying browser speech.");
      }
    }
    if (!live.current) return;
    if (!window.speechSynthesis) {
      sound("Speech unavailable. Use visual alerts.");
      return;
    }
    const words = new SpeechSynthesisUtterance(text);
    words.onerror = () => sound("Speech unavailable. Check device audio.");
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(words);
    sound("Browser speech requested");
  }
  async function consult(prompt: string, include: boolean) {
    if (pending) return;
    wait(true);
    answer("");
    try {
      const jpeg = include && ready ? preview(video.current!, zone) : undefined;
      if (include && !jpeg) throw Error("Start your source to share a frame.");
      const result = await request<{ model: string; answer: string }>(
        "assist",
        { question: prompt, case: ready ? current() : undefined, jpeg },
        me?.id,
      );
      answer(
        "NVIDIA · " +
          result.model +
          " · " +
          (jpeg ? "One frame · " : "Text only · ") +
          result.answer,
      );
    } catch (e) {
      answer((e as Error).message);
      scan(false);
    } finally {
      wait(false);
    }
  }
  function calibrate() {
    const b = history.slice(1).sort((a, b) => a - b);
    if (b.length < 12) {
      answer(
        "Play a normal section for at least four seconds, then calibrate.",
      );
      return;
    }
    const next = Math.min(
      100,
      Math.max(1, Math.ceil(b[Math.floor(0.9 * b.length)] + 4)),
    );
    setLimit(next);
    answer(
      "Set change threshold to " +
        next +
        "% using the 90th percentile of recent changes plus four points. Check with a known event and adjust the slider if needed.",
    );
  }
  function guide() {
    const q = question.trim().toLowerCase();
    if (/disconnect|stop monitoring/.test(q)) {
      stop();
      return;
    }
    if (/calibrat|set threshold/.test(q)) {
      calibrate();
      return;
    }
    const mode = /cctv|gateway|rtsp|hls/.test(q)
      ? "gateway"
      : /webcam|camera|usb/.test(q)
        ? "camera"
        : /recording|open video|upload/.test(q)
          ? "file"
          : null;
    if (mode) {
      if (!kind) choose(mode);
      answer(
        hints[mode] +
          (kind ? " Disconnect the current input before switching." : ""),
      );
      return;
    }
    answer(
      ready
        ? "Current signal: " +
            label +
            ". Brightness " +
            stats.light +
            "%, detail " +
            stats.detail +
            "%, change " +
            stats.change +
            "%. Check the frame and the selected area before recording an outcome."
        : "Try “set up CCTV”, “connect camera”, “open recording” or “calibrate”.",
    );
  }
  useEffect(() => {
    if (!ready || !playing || label === "within threshold") {
      consecutive.current = 0;
      return;
    }
    if (++consecutive.current < 3) return;
    const now = Date.now();
    if (now - last.current < 30000 || !(monitor || voice || analyze)) return;
    last.current = now;
    note("Review " + label + " at " + stats.time + " s.");
    if (voice) void speak();
    if (monitor) void save();
    if (analyze && now - lastAi.current >= 60000 && !pending) {
      lastAi.current = now;
      void consult(
        "Briefly describe the scene and what a reviewer should check for this signal.",
        true,
      );
    }
  }, [stats.samples, playing]);
  return (
    <div className="vt-monitor">
      <small>LINE ASSISTANT</small>
      <h2>Monitor this source</h2>
      <p>
        After three flagged samples in a row, notify at most once every 30
        seconds. Keep this tab open and playing. Switching sources resets
        permissions.
      </p>
      <div className="vt-controls">
        <button onClick={calibrate} disabled={!ready}>
          <SlidersHorizontal size={16} />
          Auto-calibrate
        </button>
        <button onClick={() => void speak()} disabled={!ready}>
          <AudioLines size={16} />
          Test voice
        </button>
        {me && (
          <button disabled={!ready || saving} onClick={save}>
            <Bell size={16} />
            Save observation
          </button>
        )}
      </div>
      <label>
        <input
          disabled={!kind}
          type="checkbox"
          checked={voice}
          onChange={(e) => {
            talk(e.target.checked);
            if (!e.target.checked) {
              window.speechSynthesis?.cancel();
              audio.current?.pause();
            }
          }}
        />
        Voice alerts ·{" "}
        {operator && me?.voice
          ? "AssemblyAI with browser fallback"
          : "browser speech"}
      </label>
      {me ? (
        <>
          <label>
            <input
              disabled={!kind}
              type="checkbox"
              checked={monitor}
              onChange={(e) => watch(e.target.checked)}
            />
            Save flagged measurements to my workspace
            {me.alerts ? " and email me" : ""}
          </label>
          <p>
            {me.email} · <a href="/account">Notification settings</a>. Saving a
            flagged reading can trigger enabled email alerts.
          </p>
        </>
      ) : (
        <p>
          <a href="/account">Sign in or register</a> for saved observations and
          alert preferences.
        </p>
      )}
      {log && (
        <p className="vt-reading" role="status">
          {log}
        </p>
      )}
      {voiceNote && <p role="status">{voiceNote}</p>}
      <hr />
      <label>
        Ask for setup help
        <input
          maxLength={600}
          value={question}
          placeholder="How do I connect CCTV?"
          onChange={(e) => ask(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") guide();
          }}
        />
      </label>
      <div className="vt-controls">
        <button onClick={guide}>Guide me locally</button>
        {operator && me?.nim && (
          <button
            disabled={pending}
            onClick={() =>
              consult(
                question.trim() ||
                  "Explain the visible evidence and one next review step.",
                image,
              )
            }
          >
            <ScanEye size={16} />
            {pending ? "Reviewing…" : "Ask NVIDIA"}
          </button>
        )}
      </div>
      {operator && me?.nim ? (
        <>
          <p>
            Ask NVIDIA sends your question and current measurements. Leave
            passwords, addresses and personal data out. Only share authorized
            frames.
          </p>
          <label>
            <input
              type="checkbox"
              disabled={!kind}
              checked={image}
              onChange={(e) => attach(e.target.checked)}
            />
            Include one JPEG of the selected view with my question
          </label>
          <label>
            <input
              type="checkbox"
              disabled={!kind}
              checked={analyze}
              onChange={(e) => scan(e.target.checked)}
            />
            Send a JPEG and measurements to NVIDIA on sustained flags, at most
            once per minute
          </label>
        </>
      ) : (
        <p>
          Local help can select a source or calibrate the threshold. Cloud image
          review requires operator access and a configured NVIDIA key.
        </p>
      )}
      {reply && (
        <p className="vt-reading" role="status">
          {reply}
        </p>
      )}
    </div>
  );
}
