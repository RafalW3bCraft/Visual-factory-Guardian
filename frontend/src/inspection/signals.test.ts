import { it, expect } from "vitest";
import { measure, signal, streamUrl } from "./signals";
it("measures real frame change and rejects darkness before motion", () => {
  const a = new Uint8ClampedArray(96 * 54 * 4).fill(120);
  const base = measure(a, undefined, 0, 0);
  a.fill(0, 0, a.length / 2);
  const b = measure(a, base.grey, 1, 1);
  expect(b.stats.change).toBe(50);
  expect(signal(b.stats, 20)).toBe("low light");
  expect(signal({ ...b.stats, light: 55, detail: 3 }, 50)).toBe("scene change");
  expect(signal({ ...b.stats, light: 55, detail: 3 }, 51)).toBe(
    "within threshold",
  );
});
it.each([
  "bad",
  "http://example.com",
  "rtsp://example.org/video",
  "https://a:b@example.org/",
  "https://example.com/?password=x",
  "https://youtu.be/example",
])("refuses unsupported address %s", (x) => {
  expect(() => streamUrl(x)).toThrow();
});
it("accepts an HTTPS gateway", () =>
  expect(streamUrl("https://example.org/live.m3u8").pathname).toBe(
    "/live.m3u8",
  ));
