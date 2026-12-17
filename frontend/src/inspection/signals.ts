export type Kind = "camera" | "gateway" | "file" | "sample";
export type Zone = "full" | "centre";
export type Stats = {
  light: number;
  change: number;
  detail: number;
  samples: number;
  time: number;
};
export const empty: Stats = {
  light: 0,
  change: 0,
  detail: 0,
  samples: 0,
  time: 0,
};
const round = (v: number) => Math.round(v * 10) / 10;
export function signal(s: Stats, limit: number) {
  if (s.samples < 2) return "Waiting for frames";
  if (s.light < 25) return "low light";
  if (s.light > 93) return "overexposure";
  if (s.detail < 0.7) return "low detail";
  return s.change >= limit ? "scene change" : "within threshold";
}
export function measure(
  pixels: Uint8ClampedArray,
  previous: Uint8Array | undefined,
  samples: number,
  time: number,
) {
  const grey = new Uint8Array(pixels.length / 4);
  let sum = 0,
    edges = 0,
    diff = 0;
  for (let i = 0; i < grey.length; i++) {
    const j = i * 4;
    const v = (grey[i] = Math.round(
      0.299 * pixels[j] + 0.587 * pixels[j + 1] + 0.114 * pixels[j + 2],
    ));
    sum += v;
    if (i % 96) edges += Math.abs(v - grey[i - 1]);
    if (previous && Math.abs(v - previous[i]) >= 24) diff++;
  }
  return {
    grey,
    stats: {
      light: round(sum / grey.length / 2.55),
      detail: round(edges / grey.length / 2.55),
      change: round((100 * diff) / grey.length),
      samples: samples + 1,
      time: round(time),
    },
  };
}
export function streamUrl(input: string) {
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    throw Error("Enter a complete HTTPS feed address.");
  }
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.hash ||
    url.search
  )
    throw Error(
      "Use an HTTPS gateway without credentials or query parameters. Keep RTSP passwords on the gateway.",
    );
  if (/(^|\.)(youtube\.com|youtu\.be)$/.test(url.hostname))
    throw Error(
      "Use a licensed video file or a direct camera feed. YouTube pages cannot supply frames.",
    );
  return url;
}
