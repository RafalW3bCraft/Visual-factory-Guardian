import { it, expect } from "vitest";
import { parse, Watch } from "./agent";
it("converts mixed setup and notification requests into a single reviewable rule", () => {
  expect(
    parse(
      "Connect my CCTV and monitor the conveyor. Notify me by voice and email if movement stops for more than 10 seconds.",
    ),
  ).toEqual({
    type: "motion",
    mode: "gateway",
    rule: { seconds: 10, email: true, voice: true },
  });
  expect(
    parse("Monitor this video and alert me if the machine stops"),
  ).toMatchObject({ type: "motion", rule: { seconds: 10 } });
  expect(
    parse("Remind me every 30 minutes to inspect the conveyor"),
  ).toMatchObject({ type: "remind", minutes: 30, repeat: true });
  for (const q of [
    "don't disconnect",
    "if I disconnect",
    "do not turn on voice alerts",
    "how do I calibrate?",
    "never enable voice alerts",
  ])
    expect(parse(q).type).toBe("none");
  for (const q of [
    "alert me if it stops for 1s",
    "monitor for low motion for 4 minutes",
    "alert if it stops for 301 seconds",
    "alert if it stops for 0.5s",
  ])
    expect(parse(q).type).toBe("invalid");
  for (const q of [
    "Monitor camera 2 for missing bottle caps",
    "Check whether the motor sounds abnormal",
    "Send me a daily production report at 6 PM",
    "show defects from yesterday",
    "How many defective caps were produced yesterday?",
    "What if the motor sounds abnormal?",
    "How do I turn off the machine?",
  ])
    expect(parse(q).type).toBe("unsupported");
});
it("requires movement before low motion, deduplicates, and rearms after recovery", () => {
  const w = new Watch();
  w.set({ seconds: 2, voice: false, email: false });
  let t = 0;
  function sample(n: number, change: number) {
    for (let j = 0; j < n; j++)
      w.add(
        { samples: 5, time: (t += 0.25), light: 45, detail: 4, change },
        "within threshold",
        "full",
        18,
      );
  }
  sample(18, 0);
  expect(w.items).toHaveLength(0);
  sample(3, 3);
  sample(8, 0);
  expect(w.items).toHaveLength(0);
  sample(40, 0);
  expect(w.items).toHaveLength(1);
  sample(3, 3);
  sample(9, 0);
  expect(w.items).toHaveLength(2);
  expect(w.export("csv")).toContain("Low motion");
  expect(JSON.parse(w.export("json"))).toHaveLength(2);
});
it("never bridges gaps, seeks, stalls, resets or low visibility", () => {
  for (const event of ["gap", "seek", "stall", "reset", "dark"]) {
    const w = new Watch();
    w.set({ seconds: 2, voice: false, email: false });
    let t = 10;
    function add(change = 0, reason = "within threshold") {
      w.add(
        { samples: 50, time: t, change, light: 50, detail: 1 },
        reason,
        "centre",
        20,
      );
      t += 0.25;
    }
    add(2);
    add(2);
    add(2);
    add();
    add();
    add();
    if (event === "gap") t += 2;
    if (event === "seek") t -= 1;
    if (event === "stall") t -= 0.25;
    if (event === "reset") w.reset();
    if (event === "dark") add(0, "low light");
    for (let n = 0; n < 16; n++) add();
    expect(w.items, event).toHaveLength(0);
  }
});
it("records one incident for each sustained signal and limits retained data", () => {
  const w = new Watch();
  for (let n = 0; n < 105; n++)
    for (let j = 0; j < 6; j++)
      w.add(
        { samples: 12, light: 7, time: (n * 6 + j) / 4, change: 0, detail: 5 },
        j < 4 ? "low light" : "within threshold",
        "centre",
        18,
      );
  expect(w.items).toHaveLength(100);
  expect(w.items[0].id).toBe(105);
});
