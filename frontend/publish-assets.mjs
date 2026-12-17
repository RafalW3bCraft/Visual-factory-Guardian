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
