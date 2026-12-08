// Real-time layout timings (run without virtual time; see run.sh).
import {
  frameHtml,
  layout,
} from "../../Library/allie-wake-up/Print/ui/engine.ts";
import { DEFAULTS } from "../../Library/allie-wake-up/Print/ui/options.ts";
import { SB_2000_PARAS, SB_2000_LIST, LONG_DOC, SB_SONG } from "./fixtures.js";
const out = document.getElementById("results");
const BUDGET_MS = 1500; // a full relayout of a ~2,000-line page
const SONG_BUDGET_MS = 100; // the spec's target for songs and typical notes
let failed = 0;
const f = document.createElement("iframe");
f.style.cssText = "width:1000px;height:800px";
const loaded = new Promise((r) =>
  f.addEventListener("load", r, { once: true }),
);
f.srcdoc = frameHtml();
document.body.append(f);
await loaded;
const d = f.contentDocument;
for (const [name, html, budget] of [
  ["SB_SONG", SB_SONG, SONG_BUDGET_MS],
  ["LONG_DOC", LONG_DOC, BUDGET_MS],
  ["SB_2000_PARAS", SB_2000_PARAS, BUDGET_MS],
  ["SB_2000_LIST", SB_2000_LIST, BUDGET_MS],
]) {
  await layout(d, html, { ...DEFAULTS, fontFamily: "serif" }); // warm up
  const t0 = performance.now();
  const n = await layout(d, html, {
    ...DEFAULTS,
    fontSize: 13,
    fontFamily: "serif",
  });
  const ms = Math.round(performance.now() - t0);
  const ok = ms < budget;
  if (!ok) {
    failed++;
  }
  out.textContent += `${ok ? "PASS" : "FAIL"} perf_${name}: ${n} pages in ${ms}ms (budget ${budget}ms)\n`;
}
out.textContent += `DONE ${failed} failed`;
