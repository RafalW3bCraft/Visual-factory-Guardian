import { Credits } from "./Credits";
import { useEffect, useRef, useState, type RefObject } from "react";
import { AudioLines, Bell, ScanEye, SlidersHorizontal } from "lucide-react";
import { type Kind, type Stats, type Zone, signal } from "./signals";
import clips from "./voice.json";
import { instruction } from "./session";
import { request, type Member } from "./work";
type Params = {
  me: Member | null;
  stats: Stats;
  zone: Zone;
  threshold: number;
  agent: string;
  kind: Kind | null;
  playing: boolean;
  sustained: boolean;
  history: number[];
  setLimit: (v: number) => void;
  video: RefObject<HTMLVideoElement | null>;
  choose: (kind: Kind) => void;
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
  me,
  stats,
  kind,
  playing,
  sustained,
  history,
  zone,
  threshold,
  setLimit,
  video,
  agent,
  choose,
  stop,
}: Params) {
  const [proposal, propose] = useState<ReturnType<typeof instruction>>(null),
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
  const utterance = useRef(0),
    lastVoice = useRef(0),
    lastSave = useRef(0),
    voiceRequest = useRef<AbortController | null>(null),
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

    return () => {
      live.current = false;
      silence();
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
  function silence() {
    utterance.current++;
    voiceRequest.current?.abort();
    audio.current?.pause();
    window.speechSynthesis?.cancel();
  }
  async function speak() {
    if (!ready || label === "Waiting for frames") return;
    silence();
    const id = utterance.current;
    const currentAlert = () => live.current && id === utterance.current;
    const player = audio.current ?? (audio.current = new Audio());
    async function play(blob: Blob, provider: string) {
      if (!currentAlert()) return;
      const url = URL.createObjectURL(blob);
      player.src = url;
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      await player.play();
      if (currentAlert()) sound(provider + " · " + label);
    }
    const cloud = operator && me?.voice;
    if (cloud) {
      const controller = new AbortController();
      voiceRequest.current = controller;
      const timer = setTimeout(() => controller.abort(), 10000);
      try {
        sound("Preparing voice alert…");
        const r = await fetch("/api/work/voice", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Venturo-User": String(me.id),
          },
          body: JSON.stringify(current()),
          signal: controller.signal,
        });
        if (!r.ok) throw Error();
        await play(await r.blob(), "AssemblyAI voice");
        return;
      } catch {
        if (!currentAlert()) return;
      } finally {
        clearTimeout(timer);
      }
    }
    // All five fixed clips ship together. Local alerts reveal no signal to a provider.
    try {
      const bytes = Uint8Array.from(atob(clips[label]), (c) => c.charCodeAt(0));
      await play(
        new Blob([bytes], { type: "audio/mpeg" }),
        cloud ? "AssemblyAI unavailable. Built-in voice" : "Built-in voice",
      );
    } catch {
      if (!currentAlert()) return;
      const message =
        "Audio unavailable. Check sound permissions and select Test voice.";
      const local = window.speechSynthesis
        ?.getVoices()
        .find((v) => v.localService && /^en(-|$)/i.test(v.lang));
      if (!local) {
        sound(message);
        return;
      }
      const words = new SpeechSynthesisUtterance(
        "Venturo Tech. " + label + ". Review the camera view.",
      );
      words.voice = local;
      words.onstart = () => {
        if (currentAlert()) sound("Device voice · " + label);
      };
      words.onerror = () => {
        if (currentAlert()) sound(message);
      };
      window.speechSynthesis.speak(words);
    }
  }
  async function consult(prompt: string, include: boolean, spend?: boolean) {
    if (pending) return;
    propose(null);
    wait(true);
    answer("");
    try {
      const jpeg = include && ready ? preview(video.current!, zone) : undefined;
      if (include && !jpeg) throw Error("Start your source to share a frame.");
      const result = await request<{ model: string; answer: string }>(
        spend === undefined ? "assist" : "credits/assist",
        { question: prompt, case: ready ? current() : undefined, jpeg, spend },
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
    propose(null);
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
    const action = instruction(q);
    propose(null);
    if (/^(hi|hello|hey)[!.]?$/.test(q)) {
      answer(
        "Hi! I can open a recording, set up CCTV or calibrate your source. Use Ask NVIDIA for cloud analysis when signed in.",
      );
      return;
    }
    if (action) {
      if (!ready && !action.stop) {
        answer("Play a source first, then request this change.");
        return;
      }
      if (!kind && action.stop) {
        answer("No source is connected.");
        return;
      }
      propose(action);
      answer(
        action.stop
          ? "Disconnect this source and turn off monitoring?"
          : action.calibrate
            ? "Calibrate from recent readings? Confirm only if the line is running normally."
            : "Set the scene change threshold to " + action.limit + "%?",
      );
      return;
    }
    if (/disconnect|stop monitoring/.test(q)) {
      answer(
        "Choose Disconnect below the player to stop this feed. You can also type “disconnect” and confirm.",
      );
      return;
    }
    if (/calibrat|threshold/.test(q)) {
      answer(
        "Play a normal section for four seconds. Use Auto-calibrate, move the change slider or type “set threshold to 20%” and confirm.",
      );
      return;
    }
    if (/voice|notif|alert|email/.test(q)) {
      answer(
        "Start playback, test voice and enable voice alerts. Sign in to save flagged measurements. To receive email, verify your address and enable alerts in your workspace when a sender is configured.",
      );
      return;
    }
    if (/report|summary|export/.test(q)) {
      answer(
        "Download summary covers sampled playback. Capture decisions and choose Export report for human labels. Download history in your workspace covers saved observations.",
      );
      return;
    }
    const mode = /cctv|gateway|rtsp|hls/.test(q)
      ? "gateway"
      : /webcam|camera|usb/.test(q)
        ? "camera"
        : /recording|open video|upload|file/.test(q)
          ? "file"
          : null;
    if (mode) {
      if (
        !kind &&
        /^(set up|connect|select|open|switch to) (a |my |the )?(usb camera|device camera|camera|webcam|cctv|network cctv|gateway|file|recording|video)$/.test(
          q,
        )
      )
        choose(mode);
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
    if (!ready || !playing || !sustained || label === "within threshold")
      return;
    const now = Date.now();
    if (voice && now - lastVoice.current >= 30000) {
      lastVoice.current = now;
      void speak();
    }
    if (monitor && !saving && now - lastSave.current >= 30000) {
      lastSave.current = now;
      void save();
    }
    if (analyze && now - lastAi.current >= 60000 && !pending) {
      lastAi.current = now;
      void consult(
        "Briefly describe the scene and what a reviewer should check for this signal.",
        true,
      );
    }
  }, [stats.samples, playing]);
  return (
    <div className="vt-monitor" id="assistant">
      <small>LINE ASSISTANT</small>
      <h2>Monitor this source</h2>
      <p>
        Three flagged samples in a row trigger enabled alerts. Voice and saved
        readings each have a 30-second cooldown. Test voice first and keep this
        tab open and playing. Switching sources resets permissions.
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
              silence();
              sound("Voice alerts off.");
            }
          }}
        />
        Voice alerts ·{" "}
        {operator && me?.voice
          ? "AssemblyAI with built-in fallback"
          : "built-in speech"}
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
          onChange={(e) => {
            propose(null);
            ask(e.target.value);
          }}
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
      {me?.nim ? (
        <>
          <p>
            Enter runs local help. Ask NVIDIA sends your question and current
            measurements. Leave passwords, addresses and personal data out. Only
            share authorized frames.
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
          {operator && (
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
          )}
        </>
      ) : (
        <p>
          Local help can select a source or calibrate the threshold.{" "}
          {me ? (
            "Cloud AI is currently unavailable."
          ) : (
            <a href="/account">Sign in for daily NVIDIA trial credits.</a>
          )}
        </p>
      )}
      {me?.role === "viewer" && (
        <Credits
          key={me.id}
          user={me}
          pending={pending}
          send={async (spend) => {
            if (!question.trim()) {
              answer("Type a question before using a credit.");
              return;
            }
            await consult(question.trim(), image, spend);
            attach(false);
          }}
        />
      )}
      {proposal && (
        <div className="vt-controls">
          <button
            className="dg-primary"
            onClick={() => {
              propose(null);
              if (proposal.stop) stop();
              else if (proposal.calibrate) calibrate();
              else if (proposal.limit) {
                setLimit(proposal.limit);
                answer("Set change threshold to " + proposal.limit + "%.");
              }
            }}
          >
            Confirm change
          </button>
          <button
            onClick={() => {
              propose(null);
              answer("Settings unchanged.");
            }}
          >
            Cancel
          </button>
        </div>
      )}
      {reply && (
        <p className="vt-reading" role="status">
          {reply}
        </p>
      )}
    </div>
  );
}
