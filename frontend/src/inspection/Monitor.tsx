import { streamUrl } from "./signals";
import { Credits } from "./Credits";
import { useEffect, useRef, useState, type RefObject } from "react";
import { AudioLines, Bell, ScanEye, SlidersHorizontal } from "lucide-react";
import { type Kind, type Stats, type Zone, signal } from "./signals";
import clips from "./voice.json";
import type { Run } from "./session";
import { parse, type Command, type Rule } from "./agent";
import { Dictate } from "./Dictate";
import { download } from "./work";
import { Bot, ArrowUp, ChevronRight, Clock3, Volume2 } from "lucide-react";
import { request, type Member } from "./work";
type Params = {
  run: Run | null;
  status: string;
  draft: RefObject<Rule | null>;
  capture: () => boolean;
  report: () => boolean;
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
  choose: (kind: Kind, address?: string) => void;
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
type Message = { user: boolean; text: string; origin: string };
export default function Monitor({
  run,
  status,
  draft,
  capture,
  report,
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
  const [proposal, propose] = useState<Command | null>(null);
  const [question, ask] = useState("");
  const [page, view] = useState<"Chat" | "Incidents" | "Alerts">("Chat");
  const [messages, update] = useState<Message[]>([]);
  const [reminder, remind] = useState<{
    due: number;
    interval: number;
    note: string;
  } | null>(null);
  const [notice, notify] = useState("");
  const [rule, configure] = useState<Rule | undefined>();
  const [, refresh] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  const context = useRef<{ question: string; answer: string }[]>([]);
  const lastIncident = useRef(run?.watch.items[0]?.id ?? 0);
  const items = run?.watch.items ?? [];
  const unread = items.filter((i) => !i.acknowledged);
  const newest = items[0];
  const answer = (text: string, origin = "Venturo", user = false) =>
    update((old) => [...old.slice(-39), { text, origin, user }]);
  const say = (text: string) => answer(text, "You", true);
  const [log, note] = useState(""),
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
  async function save(low_motion_seconds?: number) {
    if (!me || !ready || saving) return;
    saveBusy(true);
    try {
      const res = await request<{ detail: string; delivery: string }>(
        "event",
        { ...current(), low_motion_seconds },
        me.id,
      );
      note("Saved · " + res.detail + " Notification: " + res.delivery);
      if (low_motion_seconds)
        answer("Low motion saved. Email status · " + res.delivery + ".");
    } catch (e) {
      note((e as Error).message);
      if (low_motion_seconds)
        answer("Low-motion save failed. Email unconfirmed.");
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
  function explainAccess(prompt: string) {
    if (
      !/\b(meko|cloud review|cloud decisions?|operator access|viewer (role|access|permissions?))\b/i.test(
        prompt,
      ) ||
      !/\b(how|can|could|may|why|where|who|what|access|permissions?|role|allowed|enable|unlock)\b|\?/i.test(
        prompt,
      )
    )
      return false;
    attach(false);
    answer(
      !me
        ? "Sign in as an operator or administrator for Meko cloud review. As a guest you can capture decisions and export a local report."
        : me.role === "viewer"
          ? "You’re a viewer. You can capture decisions and export a local report. Meko cloud review requires operator or administrator access. Ask your administrator for operator access, then sign in again. Trial credits do not change your role."
          : "Your role permits cloud review. With Meko configured, capture a decision, select it in the log and choose Review selected decision. This shares measurements and a shift label. Verify the outcome before saving it to memory.",
      "Venturo · Access help · Local",
    );
    return true;
  }

  async function consult(
    prompt: string,
    include: boolean,
    spend?: boolean,
    automatic = false,
  ) {
    if (pending) return;
    if (/:\/\/|@/.test(prompt) || prompt.trim().length < 2) {
      answer(
        "Use at least two characters. Keep addresses and credentials out of NVIDIA questions.",
      );
      return;
    }
    if (!automatic) {
      propose(null);
      view("Chat");
      say(prompt);
      ask("");
      if (explainAccess(prompt)) return;
      attach(false);
    }
    wait(true);
    try {
      const jpeg = include && ready ? preview(video.current!, zone) : undefined;
      if (include && !jpeg) throw Error("Start your source to share a frame.");
      const result = await request<{
        model: string;
        answer: string;
        tool?: string;
      }>(
        spend === undefined ? "assist" : "credits/assist",
        {
          question: prompt,
          case: ready ? current() : undefined,
          jpeg,
          spend,
          context: automatic ? [] : context.current,
        },
        me?.id,
      );
      if (!live.current) return;
      if (!automatic)
        context.current = [
          ...context.current.slice(-2),
          { question: prompt, answer: result.answer },
        ];
      answer(
        result.answer,
        "NVIDIA · " + (jpeg ? "One frame" : "Text only") + " · " + result.model,
      );
      if (!automatic && parse(prompt).type === "motion") {
        guide(prompt, false);
      } else if (
        result.tool &&
        !automatic &&
        !/\b(do not|don.t|never|not|avoid|without|unless)\b/i.test(prompt)
      ) {
        const tools: Record<string, Command> = {
          camera: { type: "source", mode: "camera" },
          gateway: { type: "source", mode: "gateway" },
          recording: { type: "source", mode: "file" },
          alerts: { type: "alerts" },
          calibrate: { type: "calibrate" },
          incidents: { type: "incidents" },
          capture: { type: "capture" },
          summary: { type: "summary" },
        };
        if (Object.hasOwn(tools, result.tool)) {
          const next = tools[result.tool];
          propose(next);
          answer(
            "NVIDIA suggests " +
              result.tool +
              ". Confirm to use this desk control.",
          );
        }
      }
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
        undefined,
        true,
      );
    }
  }, [stats.samples, playing]);

  const canMail = !!(me?.verified && me.mail && me.alerts);
  const channel = (r: Rule) =>
    "Sidebar" +
    (r.voice ? " + sound" : "") +
    (r.email
      ? canMail
        ? " + saved reading and email to your verified address (five-minute cooldown)"
        : " · Email unavailable. Verify your address and enable a configured sender first."
      : "");
  const ruleText = (r: Rule) =>
    "Flag less than 1% change for " +
    r.seconds +
    "s after visible movement in the " +
    zone +
    " view? " +
    channel(r) +
    ". Check for frozen frames and planned stops. This cannot confirm a machine fault.";
  function announce(text: string, show = true) {
    if (show) notify(text);
    const local = window.speechSynthesis
      ?.getVoices()
      .find((v) => v.localService && /^en(-|$)/i.test(v.lang));
    if (local) {
      const u = new SpeechSynthesisUtterance(text);
      u.voice = local;
      u.onerror = () => {
        if (live.current) sound("Speech unavailable. Check the sidebar.");
      };
      window.speechSynthesis.speak(u);
    } else {
      try {
        const ctx = new AudioContext();
        const tone = ctx.createOscillator(),
          gain = ctx.createGain();
        gain.gain.value = 0.1;
        tone.connect(gain);
        gain.connect(ctx.destination);
        tone.frequency.value = 620;
        tone.start();
        tone.stop(ctx.currentTime + 0.35);
        setTimeout(() => void ctx.close(), 1000);
        sound(
          ctx.state === "running"
            ? "Device speech unavailable. Chime only."
            : "Audio blocked. Check the sidebar.",
        );
      } catch {
        sound("Sound unavailable. Check the sidebar.");
      }
    }
  }
  function acknowledge(id: number) {
    const hit = items.find((i) => i.id === id);
    if (hit) {
      hit.acknowledged = true;
      refresh((n) => n + 1);
    }
  }
  function execute(cmd: Command) {
    propose(null);
    switch (cmd.type) {
      case "source":
        if (kind) {
          answer(
            "Disconnect the current source before switching. No change made.",
          );
          return;
        }
        choose(cmd.mode);
        answer(hints[cmd.mode]);
        return;
      case "threshold":
        if (ready) {
          setLimit(cmd.limit);
          answer("Set change threshold to " + cmd.limit + "%.");
        } else answer("Play a source first.");
        return;
      case "calibrate":
        calibrate();
        return;
      case "stop":
        stop();
        return;
      case "voice":
        talk(cmd.enabled);
        if (!cmd.enabled) silence();
        answer(
          cmd.enabled
            ? "Voice alerts enabled for sustained changes. Keep this tab open."
            : "Voice alerts off.",
        );
        return;
      case "motion": {
        if (!run || !ready || !playing) {
          answer("Play a source first, then set the rule.");
          return;
        }
        const safe = { ...cmd.rule, email: cmd.rule.email && canMail };
        run.watch.set(safe);
        configure(safe);
        draft.current = null;
        answer(
          "Watching for low motion for " +
            safe.seconds +
            "s. " +
            channel(safe) +
            ". Keep this tab active and the source playing.",
        );
        return;
      }
      case "cancel rule":
        run?.watch.set();
        draft.current = null;
        configure(undefined);
        answer("Low-motion watch off.");
        return;
      case "remind":
        remind({
          due: Date.now() + cmd.minutes * 60000,
          interval: cmd.repeat ? cmd.minutes * 60000 : 0,
          note: cmd.note,
        });
        answer(
          "Reminder set for this tab. Disconnecting or replacing the source clears reminders.",
        );
        return;
      case "cancel reminder":
        remind(null);
        notify("");
        answer("Reminder cleared.");
        return;
      case "print":
        if (!run?.total) {
          answer("Start a source to collect evidence first.");
          return;
        }
        window.print();
        answer("Choose Save as PDF in the print dialog to keep your report.");
        return;
      case "summary":
        if (!run?.total) {
          answer("Play a source to collect comparisons first.");
          return;
        }
        download(run.text(), "venturo-monitoring.txt");
        answer(
          "Requested the monitoring download with measurements and incidents.",
        );
        return;
      case "report":
        answer(
          report()
            ? "Requested the shift report download."
            : "Capture a decision first.",
        );
        return;
      case "csv":
      case "json":
        if (!run || !items.length) {
          answer("No incidents to export yet.");
          return;
        }
        download(run.watch.export(cmd.type), "venturo-incidents." + cmd.type);
        answer("Requested " + cmd.type.toUpperCase() + " incident download.");
        return;
      case "capture":
        answer(
          capture()
            ? "Captured a decision. Review it in the decision log."
            : "Capture unavailable. Check playback, timed capture and log capacity.",
        );
        return;
      case "incidents":
        view("Incidents");
        return;
      case "alerts":
        view("Alerts");
        return;
      case "acknowledge":
        if (!unread.length) {
          answer("No open incidents.");
          return;
        }
        acknowledge(unread[0].id);
        answer(
          "Acknowledged incident #" +
            unread[0].id +
            ". Check the original footage before resolving the cause.",
        );
        return;
      default:
        return;
    }
  }
  function guide(raw = question, echo = true) {
    const q = raw.trim();
    if (!q || (pending && echo)) return;
    view("Chat");
    ask("");
    propose(null);
    const link =
      /^(?:(?:connect|open|inspect|monitor|watch|analyze)(?: this (?:video|feed))?\s+)?(https:\/\/\S+)$/i.exec(
        q,
      );
    if (link) {
      if (kind) {
        answer("Disconnect the current input before switching.");
        return;
      }
      try {
        const safe = streamUrl(link[1]);
        choose("gateway", safe.href);
        answer(
          "I filled in the HTTPS feed locally. Verify the address and choose Connect CCTV to start playback. No URL was sent to NVIDIA.",
        );
      } catch (error) {
        answer((error as Error).message);
      }
      return;
    }
    if (/:\/\/|@/.test(q)) {
      answer(
        "Keep addresses and credentials out of chat. Enter the credential-free HTTPS stream in Setup.",
      );
      return;
    }
    if (echo) say(q);
    if (explainAccess(q)) return;
    const cmd = parse(q);
    switch (cmd.type) {
      case "greet":
        answer(
          "Hi! I can open a recording, set up CCTV, watch for low motion or prepare a report. Which source should we inspect?",
        );
        return;
      case "help":
        answer(
          "Try “connect camera”, “set threshold to 5%”, “watch for low motion for 10 seconds”, “remind me every 30 minutes to inspect the conveyor”, “explain this incident” or “export CSV”.",
        );
        return;
      case "unsupported":
        answer(
          "I can check visibility and movement on one feed. Verified defects, personnel detection, machine audio, scheduled delivery and cross-shift comparisons are unavailable. Try “show incidents”, “export PDF” or “export CSV” for spreadsheets.",
        );
        return;
      case "invalid":
        answer(
          "Use one duration in whole seconds from 2 to 300. Nothing was changed.",
        );
        return;
      case "explain":
        answer(
          newest
            ? "#" +
                newest.id +
                " · " +
                newest.time +
                "s · " +
                newest.reason +
                ". " +
                newest.detail
            : "No sustained event recorded yet. Check movement, light and focus in the selected view.",
        );
        return;
      case "status":
        answer(
          ready
            ? status +
                " · " +
                label +
                ". Change " +
                stats.change +
                "%, brightness " +
                stats.light +
                "%, detail " +
                stats.detail +
                "%. " +
                unread.length +
                " open incidents."
            : "No current measurements. Choose a source to start.",
        );
        return;
      case "none":
        answer(
          /disconnect/i.test(q)
            ? "Choose Disconnect under the player, or type “stop monitoring” and confirm."
            : "I couldn’t match that to a desk action. Try “help” or ask NVIDIA for an explanation when signed in.",
        );
        return;
      case "motion":
        if (!kind) {
          draft.current = cmd.rule;
          if (cmd.mode) choose(cmd.mode);
          answer(
            (cmd.mode
              ? hints[cmd.mode]
              : "Start a recording, camera or CCTV feed.") +
              " Draft saved. Once playback starts, confirm the " +
              cmd.rule.seconds +
              "s low-motion watch. " +
              channel(cmd.rule),
          );
          return;
        }
        if (cmd.mode && cmd.mode !== kind) {
          answer(
            "Another source is connected. Disconnect it before switching.",
          );
          return;
        }
        if (!ready || !playing) {
          answer(
            "Start playback and wait for fresh frames before setting a watch.",
          );
          return;
        }
        answer(ruleText(cmd.rule));
        break;
      case "threshold":
      case "calibrate":
        if (!ready) {
          answer("Play a source first, then request this change.");
          return;
        }
        answer(
          cmd.type === "threshold"
            ? "Set the scene change threshold to " + cmd.limit + "%?"
            : "Calibrate using recent readings? Confirm only during normal operation.",
        );
        break;
      case "stop":
        if (!kind) {
          answer("No source is connected.");
          return;
        }
        answer(
          "Disconnect and stop monitoring? This clears reminders, chat and source permissions.",
        );
        break;
      case "remind":
        answer(
          "Show a reminder " +
            (cmd.repeat ? "every " : "in ") +
            cmd.minutes +
            " min to " +
            cmd.note +
            "? Keep this tab open. Sound uses device speech or a chime.",
        );
        break;
      case "voice":
        if (!kind) {
          answer("Connect a source before configuring voice.");
          return;
        }
        answer(
          (cmd.enabled ? "Enable" : "Disable") +
            " voice for sustained changes? " +
            (cmd.enabled && operator && me?.voice
              ? "Sends measurements for AssemblyAI speech."
              : ""),
        );
        break;
      case "acknowledge":
        if (!unread.length) {
          answer("No open incidents.");
          return;
        }
        acknowledge(unread[0].id);
        answer(
          "Acknowledged #" + unread[0].id + ". Verify the cause separately.",
        );
        return;
      default:
        execute(cmd);
        return;
    }
    propose(cmd);
  }
  useEffect(() => {
    if (!ready || !playing || !draft.current) return;
    view("Chat");
    const r = draft.current;
    draft.current = null;
    propose({ type: "motion", rule: r });
    answer(ruleText(r));
  }, [ready, playing]);
  useEffect(() => {
    if (!newest || newest.id === lastIncident.current) return;
    lastIncident.current = newest.id;
    if (newest.reason === "Low motion" && rule) {
      notify(
        "Low motion at " + newest.time + "s. Check the feed and product flow.",
      );
      if (rule.voice) announce("Low motion. Check the feed and product flow.");
      if (rule.email) {
        if (saving)
          notify("Low motion. Another reading is saving. No email requested.");
        else void save(rule.seconds);
      }
    }
  }, [newest?.id]);
  useEffect(() => {
    if (!reminder) return;
    const timer = setTimeout(
      () => {
        announce("Reminder · " + reminder.note);
        remind(
          reminder.interval
            ? { ...reminder, due: Date.now() + reminder.interval }
            : null,
        );
      },
      Math.max(0, reminder.due - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [reminder]);
  useEffect(() => {
    if (list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [messages, page]);
  const [readAloud, read] = useState(false);
  useEffect(() => {
    const m = messages.at(-1);
    if (readAloud && m && !m.user) announce(m.text.slice(0, 300), false);
  }, [messages]);
  const credits = me?.role === "viewer";
  return (
    <section
      className="vt-monitor"
      id="assistant"
      aria-label="Venturo Assistant"
    >
      <div className="va-head">
        <span>
          <Bot size={22} />
        </span>
        <div>
          <h2>Venturo Assistant</h2>
          <small>
            {kind ? status + " · " + zone + " view" : "No source connected"}
          </small>
        </div>
      </div>
      <div className="va-tabs">
        {(["Chat", "Incidents", "Alerts"] as const).map((t) => (
          <button key={t} aria-pressed={page === t} onClick={() => view(t)}>
            {t}
            {t === "Incidents" && unread.length > 0
              ? " (" + unread.length + ")"
              : ""}
          </button>
        ))}
      </div>
      {rule && (
        <div className="va-bar">
          <b>{rule.seconds}s watch</b> · {playing ? run?.watch.state : "Paused"}{" "}
          <button onClick={() => execute({ type: "cancel rule" })}>
            Stop watch
          </button>
        </div>
      )}
      {reminder && (
        <div className="va-bar">
          <Clock3 size={14} /> {new Date(reminder.due).toLocaleTimeString()} ·{" "}
          {reminder.note}
          <button onClick={() => execute({ type: "cancel reminder" })}>
            Cancel reminder
          </button>
        </div>
      )}
      {notice && (
        <div className="va-alert" role="status">
          {notice}
          <button onClick={() => notify("")}>Dismiss</button>
        </div>
      )}
      {page === "Chat" && unread[0] && (
        <button className="va-alert" onClick={() => view("Incidents")}>
          {unread[0].reason} · {unread[0].time}s · Review{" "}
          <ChevronRight size={14} />
        </button>
      )}
      {page === "Chat" && (
        <>
          <div
            className="va-thread"
            ref={list}
            role="log"
            aria-label="Conversation"
            tabIndex={0}
          >
            <div className="va-intro">
              <b>
                {kind
                  ? "What should I watch for?"
                  : "What would you like to inspect?"}
              </b>
              <p>
                {kind
                  ? "I can flag movement changes, explain incidents and export a summary."
                  : "Pick a source or describe the task. I’ll ask before changing monitoring rules."}
              </p>
            </div>
            <div className="va-chips">
              {(kind
                ? [
                    "Watch for low motion for 10 seconds",
                    "Explain this incident",
                    "Generate summary",
                  ]
                : ["Set up CCTV", "Open video", "Connect webcam", "Help"]
              ).map((q) => (
                <button key={q} disabled={pending} onClick={() => guide(q)}>
                  {q}
                </button>
              ))}
            </div>
            {!messages.length && !kind && (
              <div className="va-example">
                <small>TRY A WORKFLOW</small>
                <button
                  onClick={() =>
                    guide(
                      "Connect my CCTV and notify me by voice if movement stops for 10 seconds.",
                    )
                  }
                >
                  Watch a feed for 10 seconds of low motion{" "}
                  <ChevronRight size={17} />
                </button>
                <button
                  onClick={() =>
                    guide("Remind me every 30 minutes to check the line")
                  }
                >
                  Remind me to check the line every 30 minutes{" "}
                  <ChevronRight size={17} />
                </button>
              </div>
            )}
            {messages.map((m, i) => (
              <div key={i} className={"va-msg" + (m.user ? " va-me" : "")}>
                <small>{m.origin}</small>
                <div>{m.text}</div>
              </div>
            ))}
            {pending && <p role="status">Waiting for NVIDIA…</p>}
          </div>
          {proposal && (
            <div className="va-confirm">
              <button
                className="dg-primary"
                disabled={pending}
                onClick={() => execute(proposal)}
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
          <div className="va-compose">
            {me?.nim && (
              <label>
                <input
                  type="checkbox"
                  disabled={!ready || pending}
                  checked={image}
                  onChange={(e) => attach(e.target.checked)}
                />
                Include one JPEG with NVIDIA
              </label>
            )}
            <input
              aria-label="Message Venturo Assistant"
              placeholder="Ask a question or give a command…"
              maxLength={600}
              value={question}
              onChange={(e) => {
                propose(null);
                ask(e.target.value);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.nativeEvent.isComposing) guide();
              }}
            />
            <div className="va-send">
              <button
                className="dg-primary"

                disabled={pending || !question.trim()}
                onClick={() => guide()}
              >
                <ArrowUp size={16} />
                Run locally
              </button>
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
                  <ScanEye size={15} />
                  {pending ? "Reviewing…" : "Ask NVIDIA"}
                </button>
              )}
              {!me && <a href="/account">Sign in or register</a>}
            </div>
            {credits && (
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
                }}
              />
            )}
            <p>
              {me?.nim
                ? "Enter runs locally. NVIDIA receives your question, readings and up to three prior NVIDIA exchanges."
                : "Enter runs local commands. "}
              {!me
                ? "Sign in for daily NVIDIA credits."
                : !me.nim
                  ? " Cloud AI unavailable."
                  : ""}
            </p>
            {me?.dictation && (
              <Dictate
                id={me.id}
                fill={(v) => {
                  propose(null);
                  ask(v);
                }}
              />
            )}
            {messages.length > 0 && (
              <button
                className="va-clear"
                disabled={pending}
                onClick={() => {
                  context.current = [];
                  update([]);
                  propose(null);
                  draft.current = null;
                  ask("");
                  attach(false);
                  notify("");
                  silence();
                }}
              >
                Clear chat
              </button>
            )}
          </div>
        </>
      )}
      {page === "Incidents" && (
        <div className="va-body">
          <h3>{unread.length} awaiting review</h3>
          <button
            disabled={!run?.total}
            onClick={() => execute({ type: "print" })}
          >
            Print / Save PDF
          </button>
          <p>
            Last 100 events for this source. Times use the video clock. A flag
            is a prompt for review.
          </p>
          <div className="vt-controls">
            {(["csv", "json"] as const).map((type) => (
              <button
                key={type}
                disabled={!items.length}
                onClick={() => execute({ type })}
              >
                Export {type.toUpperCase()}
              </button>
            ))}
          </div>
          {!items.length && (
            <p>
              Waiting for three consecutive changes of the same type or a
              confirmed low-motion rule.
            </p>
          )}
          {items.map((i) => (
            <article key={i.id}>
              <small>
                #{i.id} · {i.time}s · {i.zone} view
              </small>
              <h3>{i.reason}</h3>
              <p>{i.detail}</p>
              {i.acknowledged ? (
                <b>Acknowledged</b>
              ) : (
                <button onClick={() => acknowledge(i.id)}>
                  Acknowledge #{i.id}
                </button>
              )}
            </article>
          ))}
        </div>
      )}
      {page === "Alerts" && (
        <div className="va-body">
          <h3>Source controls</h3>
          <p>
            Keep the tab active and playing. Switching sources clears rules and
            permissions.
          </p>
          <div className="vt-controls">
            <button
              onClick={() => {
                view("Chat");
                calibrate();
              }}
              disabled={!ready}
            >
              <SlidersHorizontal size={16} />
              Auto-calibrate
            </button>
            <button onClick={() => void speak()} disabled={!ready}>
              <AudioLines size={16} />
              Test voice
            </button>
            {me && (
              <button disabled={!ready || saving} onClick={() => void save()}>
                <Bell size={16} />
                Save observation
              </button>
            )}
          </div>
          <button onClick={() => guide("Watch for low motion for 10 seconds")}>
            Set 10s low-motion watch
          </button>
          <p>
            Three flagged samples trigger enabled alerts. Voice and saved
            readings have a 30-second cooldown.
          </p>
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
          <label>
            <input
              type="checkbox"
              checked={readAloud}
              onChange={(e) => {
                read(e.target.checked);
                if (!e.target.checked) silence();
              }}
            />
            <Volume2 size={16} />
            Read replies on device or chime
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
                Save flagged measurements to my workspace{" "}
                {canMail ? "and email me" : ""}
              </label>
              <p>
                {canMail
                  ? "Flagged saves can email your verified address."
                  : me.mail
                    ? "Verify and enable email in your workspace."
                    : "Email sender unavailable."}{" "}
                <a href="/account">Notification settings</a>
              </p>
            </>
          ) : (
            <p>
              <a href="/account">Sign in or register</a> for saved readings and
              email preferences.
            </p>
          )}
          {operator && me?.nim && (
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
          <button
            onClick={() => guide("Remind me in 30 minutes to inspect the line")}
          >
            Set a reminder
          </button>
          {log && <p role="status">{log}</p>}
        </div>
      )}
      {voiceNote && (
        <p className="va-bar" role="status">
          {voiceNote}
        </p>
      )}
    </section>
  );
}
