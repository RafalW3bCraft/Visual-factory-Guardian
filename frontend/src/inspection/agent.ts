export function instruction(text: string) {
  const q = text.trim().toLowerCase();
  if (/^(disconnect|stop monitoring)$/.test(q)) return { stop: true };
  if (/^(auto[- ]?)?calibrate$/.test(q)) return { calibrate: true };
  const found = /^set threshold (?:to )?([1-9]\d?|100)%?$/.exec(q);
  return found ? { limit: Number(found[1]) } : null;
}

import type { Kind, Stats, Zone } from "./signals";

export type Rule = { seconds: number; voice: boolean; email: boolean };
export type Command =
  | { type: "source"; mode: Kind }
  | { type: "motion"; rule: Rule; mode?: Kind }
  | { type: "threshold"; limit: number }
  | { type: "remind"; minutes: number; repeat: boolean; note: string }
  | { type: "voice"; enabled: boolean }
  | {
      type:
        | "stop"
        | "calibrate"
        | "cancel reminder"
        | "cancel rule"
        | "acknowledge"
        | "print"
        | "summary"
        | "report"
        | "csv"
        | "json"
        | "alerts"
        | "incidents"
        | "explain"
        | "status"
        | "capture"
        | "greet"
        | "help"
        | "unsupported"
        | "invalid"
        | "none";
    };

// Only the operator's words can supply arguments. A provider can propose a
// bounded action for review, never a URL, a recipient or an executed command.
export function parse(text: string): Command {
  const q = text
    .toLowerCase()
    .trim()
    .replace(/[.!]+$/, "")
    .replace(/^please\s+/, "");
  if (/^(hi|hello|hey)( venturo)?$/.test(q)) return { type: "greet" };
  if (/^(help|what can you do\??|commands)$/.test(q)) return { type: "help" };
  if (
    /missing (bottle )?caps?|defect|restricted area|intrud|worker|motor sound|bearing|abnormal sound|daily report|yesterday|previous shift|every day|schedule.*report|send.*report|camera \d|equipment health|temperature|vibration|(?:turn|switch|shut) off (?:the )?machine/.test(
      q,
    )
  )
    return { type: "unsupported" };
  if (
    /\b(don't|don’t|do not|never|avoid|without|not|no need|unless)\b|^(how |why should|what if|if |should |would it)/.test(
      q,
    )
  )
    return { type: "none" };
  const simple = instruction(q.replace("the threshold", "threshold"));
  if (simple?.limit) return { type: "threshold", limit: simple.limit };
  if (simple?.calibrate) return { type: "calibrate" };
  if (simple?.stop) return { type: "stop" };
  if (/^(cancel|stop|remove|disable) (the |my )?(reminder|reminders)$/.test(q))
    return { type: "cancel reminder" };
  if (
    /^(cancel|stop|remove|disable) (the |my )?(low[ -]motion |motion )?(rule|watch)$/.test(
      q,
    )
  )
    return { type: "cancel rule" };
  const reminder =
    /^remind me (every|in) (\d{1,3}) (?:minutes?|mins?)(?: to (.{1,100}))?$/.exec(
      q,
    );
  if (reminder && +reminder[2] >= 1 && +reminder[2] <= 480)
    return {
      type: "remind",
      minutes: +reminder[2],
      repeat: reminder[1] === "every",
      note: reminder[3] || "check the line",
    };
  const mode = /\b(cctv|gateway|rtsp|hls|stream)\b/.test(q)
    ? "gateway"
    : /\b(webcam|camera|usb)\b/.test(q)
      ? "camera"
      : /\b(recording|file|video)\b/.test(q)
        ? "file"
        : undefined;
  if (
    /\b(monitor|watch|alert|notify|warn|detect|flag)\b/.test(q) &&
    /\b(stop|stops|stopped|still|stalls?|stationary|idle|low[ -]motion|no movement|no motion|no product|nothing moves)\b/.test(
      q,
    )
  ) {
    const matches = [
      ...q.matchAll(/(\d+(?:\.\d+)?)\s*(seconds?|secs?|s|minutes?|mins?|m)\b/g),
    ];
    const seconds = matches.length ? Number(matches[0][1]) : 10;
    if (
      matches.length > 1 ||
      !Number.isInteger(seconds) ||
      seconds < 2 ||
      seconds > 300 ||
      matches[0]?.[2].startsWith("m") ||
      (/\d/.test(q) && !matches.length) ||
      /\b(hours?|milliseconds?|negative)\b|-\d/.test(q)
    )
      return { type: "invalid" };
    return {
      type: "motion",
      rule: {
        seconds,
        voice: /voice|sound|speak|audib/.test(q),
        email: /e-?mail/.test(q),
      },
      mode: /\b(connect|open|set up|select)\b/.test(q) ? mode : undefined,
    };
  }
  if (/^(turn on|enable|turn off|disable) (the )?voice alerts?$/.test(q))
    return { type: "voice", enabled: /^(turn on|enable)/.test(q) };
  if (/^(acknowledge|ack)( (the )?(latest |last )?(incident|alert))?$/.test(q))
    return { type: "acknowledge" };
  if (/\b(notification|alerts?|email|voice|remind)\b/.test(q))
    return { type: "alerts" };
  if (/^(explain|why|what caused|what happened)/.test(q))
    return { type: "explain" };
  if (
    /\b(incidents|events|flags|timeline)\b/.test(q) &&
    !/export|download/.test(q)
  )
    return { type: "incidents" };
  if (
    /^(download|export|generate|create|give me|show me)\b|^(report|summary)$/.test(
      q,
    ) &&
    /report|summary|csv|json|incidents/.test(q)
  ) {
    if (/\bpdf\b/.test(q)) return { type: "print" };
    if (/\b(excel|xlsx)\b/.test(q)) return { type: "unsupported" };
    return {
      type: q.includes("csv")
        ? "csv"
        : q.includes("json")
          ? "json"
          : /shift|decision/.test(q)
            ? "report"
            : "summary",
    };
  }
  if (/^(capture|record|log) (a |this )?(decision|reading|frame)$/.test(q))
    return { type: "capture" };
  if (
    mode &&
    /^(connect|open|set up|setup|select|switch to|use|upload|monitor|watch|start)\b/.test(
      q,
    )
  )
    return { type: "source", mode };
  if (/status|current|what.*(see|happening|changed)|monitoring/.test(q))
    return { type: "status" };
  return { type: "none" };
}
export type Incident = {
  id: number;
  time: number;
  reason: string;
  detail: string;
  zone: Zone;
  acknowledged: boolean;
};
export class Watch {
  items: Incident[] = [];
  rule?: Rule;
  private serial = 0;
  private last?: number;
  private rising = 0;
  private baseline = false;
  private quiet?: number;
  private fired = false;
  private reason = "";
  private streak = 0;
  progress = 0;
  get state() {
    return !this.baseline
      ? "Waiting for visible motion"
      : this.fired
        ? "Low motion flagged"
        : this.quiet === undefined
          ? "Watching movement"
          : "Low motion · " + this.progress + "s";
  }
  reset() {
    this.last = undefined;
    this.rising = 0;
    this.baseline = false;
    this.quiet = undefined;
    this.progress = 0;
    this.fired = false;
    this.streak = 0;
    this.reason = "";
  }
  set(rule?: Rule) {
    this.reset();
    this.rule = rule;
  }
  push(time: number, reason: string, detail: string, zone: Zone) {
    this.items.unshift({
      id: ++this.serial,
      time,
      reason,
      detail,
      zone,
      acknowledged: false,
    });
    if (this.items.length > 100) this.items.pop();
  }
  add(s: Stats, reason: string, zone: Zone, limit: number) {
    const t = s.time;
    if (
      s.samples < 2 ||
      (this.last !== undefined && (t <= this.last || t - this.last > 1))
    )
      this.reset();
    this.last = t;
    if (s.samples < 2) return;
    this.streak = reason === this.reason ? this.streak + 1 : 1;
    this.reason = reason;
    if (reason !== "within threshold" && this.streak === 3) {
      this.push(
        t,
        reason,
        reason === "scene change"
          ? s.change +
              "% change against " +
              limit +
              "%. Check the selected area and normal movement."
          : "Brightness " +
              s.light +
              "%, detail " +
              s.detail +
              "%. Check lighting, focus and obstructions.",
        zone,
      );
    }
    if (!this.rule) return;
    if (reason !== "within threshold" && reason !== "scene change") {
      this.reset();
      return;
    }
    if (s.change >= 1) {
      this.quiet = undefined;
      this.progress = 0;
      if (++this.rising >= 3) {
        this.baseline = true;
        this.fired = false;
      }
      return;
    }
    this.rising = 0;
    if (!this.baseline || this.fired) return;
    this.quiet ??= t;
    this.progress = Math.floor(t - this.quiet);
    if (this.progress >= this.rule.seconds) {
      this.fired = true;
      this.push(
        t,
        "Low motion",
        "Below 1% change for " +
          this.rule.seconds +
          "s after movement. Check feed freshness and product flow. A frozen image or planned pause can look identical.",
        zone,
      );
    }
  }
  export(format: "csv" | "json") {
    return format === "json"
      ? JSON.stringify(this.items, null, 2)
      : [
          "id,media_seconds,signal,view,acknowledged,detail",
          ...this.items.map((i) =>
            [i.id, i.time, i.reason, i.zone, i.acknowledged, i.detail]
              .map((v) => '"' + String(v).replaceAll('"', '""') + '"')
              .join(","),
          ),
        ].join("\r\n");
  }
}
