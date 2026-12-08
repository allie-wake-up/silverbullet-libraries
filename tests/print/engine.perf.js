// Real-time layout timings, run with `npm run perf`, not `npm test`.
import { expect, it } from "vitest";
import { layout } from "../../Library/allie-wake-up/Print/ui/engine.ts";
import { DEFAULTS } from "../../Library/allie-wake-up/Print/ui/options.ts";
import { SB_2000_PARAS, SB_2000_LIST, LONG_DOC, SB_SONG } from "./fixtures.js";
import { makeFrame } from "./frame.js";

const BUDGET_MS = 1500; // a full relayout of a ~2,000-line page
const SONG_BUDGET_MS = 100; // the spec's target for songs and typical notes

it.each([
  ["SB_SONG", SB_SONG, SONG_BUDGET_MS],
  ["LONG_DOC", LONG_DOC, BUDGET_MS],
  ["SB_2000_PARAS", SB_2000_PARAS, BUDGET_MS],
  ["SB_2000_LIST", SB_2000_LIST, BUDGET_MS],
])("lays out %s within budget", async (_name, html, budget) => {
  const d = await makeFrame();
  await layout(d, html, { ...DEFAULTS, fontFamily: "serif" }); // warm up
  const t0 = performance.now();
  const n = await layout(d, html, {
    ...DEFAULTS,
    fontSize: 13,
    fontFamily: "serif",
  });
  const ms = Math.round(performance.now() - t0);
  expect(ms, `${n} pages in ${ms}ms`).toBeLessThan(budget);
});
