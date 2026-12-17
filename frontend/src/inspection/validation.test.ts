import { expect, it } from "vitest";
import { Run } from "./session";
import { empty } from "./signals";
import { evaluateIntervals, template } from "./validation";

const header = "start_s,end_s,label\n";
function record() {
  const run = new Run("file");
  for (let n = 1; n <= 40; n++)
    run.add(
      { ...empty, time: n / 4, samples: n, detail: 5, light: n >= 20 ? 5 : 55 },
      "centre",
      18,
    );
  return run;
}
it("scores sustained signals before cooldown and excludes uncovered intervals", () => {
  const run = record();
  const test = evaluateIntervals(
    header + "1,3,normal\n3,5,event\n5,7,event\n7,9,normal\n10,12,event",
    run.points,
  );
  expect(test.summary).toBe(
    "1 hit · 1 miss · 1 false alarm · 1 clear · 1 unscored",
  );
  expect(test.scores.map((x) => x[1])).toEqual([
    "4 / 5",
    "50.0%",
    "50.0%",
    "50.0%",
  ]);
  expect(test.rows[2]).toContain("5.5 s");
  expect(evaluateIntervals(template, []).scores[1][1]).toBe("N/A");
});
it("resets on interruptions, long gaps, seeks and new settings", () => {
  const run = record();
  expect(run.sustained).toBe(true);
  run.interrupt();
  expect(run.sustained).toBe(false);
  const add = (time: number, limit = 18) =>
    run.add({ ...empty, time, samples: 41 }, "centre", limit);
  add(10.25);
  add(10.5);
  add(10.75, 22);
  expect(run.sustained).toBe(false);
  expect(
    evaluateIntervals(header + "9,11,event", run.points).summary,
  ).toContain("1 unscored");
  add(11, 22);
  add(13, 22);
  expect(run.sustained).toBe(false);
  add(1, 22);
  expect(run.invalid).toContain("backwards");
});
it("rejects ambiguous rows and overlaps, never partly credits a gap", () => {
  const pts = record().points.filter((p) => p.time < 2 || p.time > 3);
  expect(evaluateIntervals(template, pts).summary).toContain("1 unscored");
  for (const bad of [
    "",
    "1,1,event",
    "0,3,normal\n2,5,event",
    "-1,4,event",
    "1,2,wrong",
    ",1,normal",
    "1,2,event,x",
    "0,1,normal\n".repeat(1001),
  ])
    expect(() => evaluateIntervals(header + bad, pts)).toThrow();
});
