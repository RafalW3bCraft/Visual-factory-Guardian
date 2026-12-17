import { expect, it } from "vitest";
import { Run, instruction } from "./session";
import { empty } from "./signals";
it("summarizes an hour, separates seeks and retains bounded review windows", () => {
  const run = new Run("file");
  for (let n = 1; n <= 14400; n++)
    run.add(
      {
        ...empty,
        light: 55,
        detail: 3,
        change: n % 8 < 4 ? 30 : 0,
        time: n / 4,
        samples: n,
      },
      "centre",
      20,
    );
  expect(run.total).toBe(14399);
  expect(run.flags).toBe(7199);
  expect(run.windows).toBe(1801);
  expect(run.recent.length).toBe(100);
  expect(run.text()).toContain("01:00:00");
  run.add({ ...empty, time: 2, samples: 1 }, "full", 90);
  run.add({ ...empty, time: 2.25, samples: 2 }, "full", 90);
  expect(run.windows).toBe(1802);
  expect(run.breaks).toBe(1);
  expect(run.text()).toContain("low light");
});
it("never treats an inquiry or a negative instruction as permission", () => {
  for (const q of [
    "how do I disconnect?",
    "do not stop monitoring",
    "if I calibrate",
    "don't set threshold to 20",
    "set threshold to 0%",
    "set threshold to 101%",
  ])
    expect(instruction(q)).toBeNull();
  expect(instruction("Set threshold to 24%")).toEqual({ limit: 24 });
  expect(instruction("disconnect")).toEqual({ stop: true });
  expect(instruction("auto-calibrate")).toEqual({ calibrate: true });
});
it("names one flagged comparison and one interval in plain language", () => {
  const run = new Run("camera");
  run.add({ ...empty, samples: 2, time: 0.5 }, "full", 18);
  expect(run.text()).toContain(
    "1 of 1 comparison flagged across 1 review interval.",
  );
  expect(run.text()).toContain("1 reading · full view");
});
