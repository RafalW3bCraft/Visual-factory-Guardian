import { Watch } from "./agent";
export { instruction } from "./agent";
import type { Point } from "./validation";
import { signal, type Kind, type Stats, type Zone } from "./signals";
export function counted(n: number, word: string, plural = word + "s") {
  return n + " " + (n === 1 ? word : plural);
}
type Interval = {
  start: number;
  end: number;
  reason: string;
  zone: Zone;
  threshold: number;
  count: number;
};
function stamp(time: number) {
  const t = Math.round(time * 10);
  return (
    [Math.floor(t / 36000), Math.floor(t / 600) % 60, Math.floor(t / 10) % 60]
      .map((n) => String(n).padStart(2, "0"))
      .join(":") +
    "." +
    (t % 10)
  );
}
export class Run {
  readonly watch = new Watch();
  readonly started = new Date().toISOString();
  readonly source: Kind;
  total = 0;
  flags = 0;
  windows = 0;
  breaks = 0;
  recent: Interval[] = [];
  readonly points: Point[] = [];
  invalid = "";
  sustained = false;
  private streak = 0;
  private segment = 0;
  private settings = "";
  interrupt() {
    this.watch.reset();
    this.streak = 0;
    this.sustained = false;
    this.segment++;
    this.active = undefined;
  }
  private counts = new Map<string, number>();
  private end?: number;
  private first?: number;
  private active?: Interval;
  constructor(source: Kind) {
    this.source = source;
  }
  add(s: Stats, zone: Zone, threshold: number) {
    const reason = signal(s, threshold);
    const settings = zone + "/" + threshold;
    if (this.end !== undefined && s.time < this.end)
      this.invalid =
        "Playback moved backwards. Reopen the source and play it once in order.";
    if (this.settings !== settings) this.interrupt();
    this.settings = settings;
    if (
      this.end !== undefined &&
      (s.samples < 2 || s.time < this.end || s.time - this.end > 1)
    ) {
      this.breaks++;
      this.interrupt();
    }
    this.first ??= s.time;
    this.end = s.time;
    if (s.samples < 2) return;
    this.watch.add(s, reason, zone, threshold);
    this.total++;
    this.streak = reason === "within threshold" ? 0 : this.streak + 1;
    this.sustained = this.streak >= 3;
    if (this.points.length >= 20000)
      this.invalid =
        "Sample limit reached. Open a shorter recording to compare labels.";
    if (!this.invalid)
      this.points.push({
        time: s.time,
        active: this.sustained,
        segment: this.segment,
        zone,
        threshold,
      });
    this.counts.set(reason, (this.counts.get(reason) ?? 0) + 1);
    if (reason === "within threshold") {
      this.active = undefined;
      return;
    }
    this.flags++;
    if (
      !this.active ||
      this.active.reason !== reason ||
      this.active.zone !== zone ||
      this.active.threshold !== threshold
    ) {
      this.windows++;
      this.active = {
        start: s.time,
        end: s.time,
        reason,
        zone,
        threshold,
        count: 0,
      };
      this.recent.push(this.active);
      if (this.recent.length > 100) this.recent.shift();
    }
    this.active.end = s.time;
    this.active.count++;
  }
  text() {
    return [
      "Venturo Tech | Monitoring summary",
      "Input · " +
        {
          file: "Recording",
          gateway: "Network CCTV",
          camera: "Device camera",
        }[this.source],
      "Opened · " + this.started + "   Exported · " + new Date().toISOString(),
      "First and last sampled media positions · " +
        stamp(this.first ?? 0) +
        " to " +
        stamp(this.end ?? 0),
      "Restarts, seeks, area resets or sampling gaps over one second · " +
        this.breaks,
      "",
      this.flags +
        " of " +
        counted(this.total, "comparison") +
        " flagged across " +
        counted(this.windows, "review interval") +
        ".",
      ...Array.from(this.counts, ([k, v]) => k + " · " + v),
      "",
      this.flags
        ? "Check the original footage at the times below. Verify lighting and focus before interpreting movement."
        : "No comparison crossed a review threshold. Inspect the original footage for missed events.",
      "Only sampled frames count. Replays may repeat events and skipped footage is unevaluated. A flag alone cannot establish a defect.",
      "",
      "Sustained signals and low-motion checks · last " +
        this.watch.items.length +
        " (media time, newest first)",
      ...this.watch.items.map(
        (i) =>
          stamp(i.time) +
          " · " +
          i.zone +
          " · " +
          i.reason +
          " · " +
          i.detail +
          " · " +
          (i.acknowledged ? "acknowledged" : "unreviewed"),
      ),
      "",
      "Review intervals · most recent " +
        this.recent.length +
        " of " +
        this.windows +
        " in playback order",
      ...this.recent.map(
        (i) =>
          stamp(i.start) +
          " – " +
          stamp(i.end) +
          "  " +
          i.reason +
          " · " +
          counted(i.count, "reading") +
          " · " +
          i.zone +
          " view · change limit " +
          i.threshold +
          "%",
      ),
    ].join("\n");
  }
}
