// Checks that the committed print.plug.js is what `npm run build` produces
// from the committed source. plug-compile embeds each asset's mtime, which
// changes on every build, so those are ignored. Run after `npm run build`.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const FILE = "Library/allie-wake-up/Print/print.plug.js";
const strip = (s) => s.replace(/mtime:\d+/g, "mtime:0");
const committed = execFileSync("git", ["show", `HEAD:${FILE}`], { encoding: "utf8", maxBuffer: 1 << 26 });
const built = readFileSync(FILE, "utf8");
if (strip(committed) !== strip(built)) {
  console.error(`${FILE} differs from a fresh build: rebuild and commit it.`);
  process.exit(1);
}
// Only the timestamps differ: put the committed file back.
execFileSync("git", ["checkout", "--", FILE]);
console.log(`${FILE} matches a fresh build.`);
