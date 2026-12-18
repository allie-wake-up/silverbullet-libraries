// Checks that each committed plug is what `npm run build` produces from the
// committed source. plug-compile embeds each asset's mtime, which changes on
// every build, so those are ignored. Run after `npm run build`.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const FILES = [
  "Library/allie-wake-up/Print/print.plug.js",
  "Library/allie-wake-up/Files/files.plug.js",
  "Library/allie-wake-up/Todos/todos.plug.js",
];
const strip = (s) => s.replace(/mtime:\d+/g, "mtime:0");
let stale = false;
for (const file of FILES) {
  const committed = execFileSync("git", ["show", `HEAD:${file}`], {
    encoding: "utf8",
    maxBuffer: 1 << 26,
  });
  if (strip(committed) !== strip(readFileSync(file, "utf8"))) {
    console.error(`${file} differs from a fresh build: rebuild and commit it.`);
    stale = true;
    continue;
  }
  // Only the timestamps differ: put the committed file back.
  execFileSync("git", ["checkout", "--", file]);
  console.log(`${file} matches a fresh build.`);
}
if (stale) {
  process.exit(1);
}
