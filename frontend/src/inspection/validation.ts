import type { Zone } from "./signals";

export type Point = {
  time: number;
  active: boolean;
  segment: number;
  zone: Zone;
  threshold: number;
};
type Label = { start: number; end: number; expected: "event" | "normal" };
export const template = "start_s,end_s,label\n1,4,normal\n5,8,event\n";

function parseLabels(raw: string) {
  if (raw.length > 64000) throw Error("Use up to 64,000 characters.");
  const rows = raw.trim().split(/\r?\n/);
  if (
    rows.shift()?.trim() !== "start_s,end_s,label" ||
    !rows.length ||
    rows.length > 1000
  )
    throw Error(
      "Start with start_s,end_s,label and add 1 to 1,000 labeled intervals.",
    );
  const labels: Label[] = [];
  for (const [i, line] of rows.entries()) {
    const cells = line.split(",").map((s) => s.trim());
    const [a, b, expected] = cells;
    const start = Number(a),
      end = Number(b);
    if (
      cells.length !== 3 ||
      ![a, b].every((s) => /^\d+(\.\d{1,3})?$/.test(s)) ||
      end > Number.MAX_SAFE_INTEGER ||
      end <= start ||
      (expected !== "normal" && expected !== "event")
    )
      throw Error(
        "Row " +
          (i + 2) +
          " needs increasing seconds and the label event or normal.",
      );
    if (labels.length && start < labels[labels.length - 1].end)
      throw Error("Row " + (i + 2) + " overlaps or is out of order.");
    labels.push({ start, end, expected });
  }
  return labels;
}
const ratio = (a: number, b: number) =>
  b ? ((100 * a) / b).toFixed(1) + "%" : "N/A";

export function evaluateIntervals(raw: string, points: readonly Point[]) {
  const labels = parseLabels(raw);
  let hits = 0,
    misses = 0,
    falseAlarms = 0,
    clear = 0,
    skipped = 0,
    cursor = 0;
  const rows = labels.map(({ start, end, expected }) => {
    while (cursor < points.length && points[cursor].time < start) cursor++;
    const first = cursor;
    while (cursor < points.length && points[cursor].time < end) cursor++;
    const inside = points.slice(first, cursor);
    const head = inside[0],
      tail = inside[inside.length - 1];
    const prefix = start + "–" + end + " s · " + expected + " · ";
    if (
      inside.length < 3 ||
      head.time - start > 0.4 ||
      end - tail.time > 0.4 ||
      head.segment !== tail.segment ||
      inside.some((p, i) => i && p.time - inside[i - 1].time > 0.5)
    ) {
      skipped++;
      return prefix + "unscored (insufficient continuous samples)";
    }
    const alarm = inside.find((p) => p.active);
    const result =
      expected === "event"
        ? alarm
          ? "hit"
          : "miss"
        : alarm
          ? "false alarm"
          : "clear";
    if (expected === "event") {
      if (alarm) hits++;
      else misses++;
    } else if (alarm) falseAlarms++;
    else clear++;
    return (
      prefix +
      result +
      (alarm ? " · first active at " + alarm.time + " s" : "") +
      " · " +
      head.zone +
      " view · " +
      head.threshold +
      "% · " +
      inside.length +
      " samples"
    );
  });
  const scores = [
    ["Scored", labels.length - skipped + " / " + labels.length],
    ["Precision", ratio(hits, hits + falseAlarms)],
    ["Recall", ratio(hits, hits + misses)],
    ["False alarm rate", ratio(falseAlarms, falseAlarms + clear)],
  ];
  const summary = [
    hits + " " + (hits === 1 ? "hit" : "hits"),
    misses + " " + (misses === 1 ? "miss" : "misses"),
    falseAlarms + " " + (falseAlarms === 1 ? "false alarm" : "false alarms"),
    clear + " clear",
    skipped + " unscored",
  ].join(" · ");
  return { scores, summary, rows };
}
