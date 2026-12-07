// Bundles the Print tests (which import the plug's TypeScript sources) into
// tests/print/build/ for the browser test pages.
import * as esbuild from "esbuild";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
await esbuild.build({
  entryPoints: ["engine.test.js", "engine.perf.js"].map((f) => path.join(here, f)),
  outdir: path.join(here, "build"),
  bundle: true,
  format: "esm",
  platform: "browser",
  target: "es2022",
  external: ["/Library/*"], // the old ui.js, loaded as is next to its dialog.html
  logLevel: "warning",
});
