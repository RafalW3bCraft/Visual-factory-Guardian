// Only branded presentation assets belong in the web root. Test videos stay local.
import { copyFileSync, cpSync, mkdirSync } from "node:fs";
mkdirSync("dist/images", { recursive: true });
for (const name of [
  "favicon.svg",
  "images/factory-960.webp",
  "images/factory-1600.webp",
])
  copyFileSync("public/" + name, "dist/" + name);
cpSync("public/licenses", "dist/licenses", { recursive: true });

// The published case study is separate from the inspection desk and its inputs.
mkdirSync("dist/assets/contextcon", { recursive: true });
for (const name of ["walkthrough.mp4", "watch.html", "audit.html", "audit.js"])
  copyFileSync("contextcon/" + name, "dist/assets/contextcon/" + name);
