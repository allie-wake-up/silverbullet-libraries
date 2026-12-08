import {
  clampStep,
  normalizeOptions,
  LIMITS,
  DEFAULTS,
} from "../../Library/allie-wake-up/Print/ui/options.ts";
import {
  stripFrontmatter,
  titleFromPageName,
  resolveImagePaths,
} from "../../Library/allie-wake-up/Print/src/text.ts";
import {
  frameHtml,
  layout,
  fitDown,
  growUp,
  fontFaceCss,
  createScheduler,
  printFrame,
} from "../../Library/allie-wake-up/Print/ui/engine.ts";
import { h, render } from "preact";
import { App } from "../../Library/allie-wake-up/Print/ui/components/app.tsx";
import { fontChoices } from "../../Library/allie-wake-up/Print/ui/fonts.ts";
import { mountDialog } from "../../Library/allie-wake-up/Print/ui/mount.ts";
import { dismiss } from "../../Library/allie-wake-up/Print/ui/host.ts";
import { workerTests } from "./worker.test.js";
import {
  SONG_HTML,
  LONG_LIST,
  LONG_TABLE,
  LONG_CODE,
  LONG_PARA,
  BIG_IMG,
  LONG_DOC,
  LONG_CODE_BR,
  SB_SONG,
  SB_CONTIG_SONG,
  SB_LONG_PARA,
  SB_LONG_LIST,
  SB_TABLE,
  SB_NESTED,
  SB_PROSE,
  SB_QUOTE,
  SB_CODE,
  SB_TASK,
} from "./fixtures.js";

// ---- tiny runner ----
const tests = [];
function test(name, fn) {
  tests.push([name, fn]);
}
function assert(cond, msg) {
  if (!cond) {
    throw new Error(msg || "assertion failed");
  }
}
function assertEqual(actual, expected, msg) {
  if (actual !== expected) {
    throw new Error(
      `${msg ? msg + ": " : ""}expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`,
    );
  }
}

// ---- Task 1 ----
test("test_clamp_step", () => {
  assertEqual(clampStep(0.6 + 0.1, LIMITS.margin), 0.7);
  assertEqual(clampStep(1.35 + 0.05, LIMITS.lineHeight), 1.4);
  assertEqual(clampStep(99, LIMITS.fontSize), 36);
  assertEqual(clampStep(0.1, LIMITS.margin), 0.2);
  assertEqual(clampStep(12.4, LIMITS.fontSize), 12);
});
test("test_normalize_defaults", () =>
  assertEqual(JSON.stringify(normalizeOptions({})), JSON.stringify(DEFAULTS)));
test("test_normalize_garbage", () => {
  const o = normalizeOptions({
    fontSize: 99,
    paper: "tabloid",
    columns: 3,
    lineHeight: "big",
    showTitle: "yes",
    font: "",
  });
  assertEqual(o.fontSize, 36);
  assertEqual(o.paper, "letter");
  assertEqual(o.columns, 1);
  assertEqual(o.lineHeight, 1.35);
  assertEqual(o.showTitle, true);
  assertEqual(o.font, "system-serif");
});
test("test_strip_frontmatter", () => {
  assertEqual(stripFrontmatter("---\ntags: song\n---\n# Hi\n"), "# Hi\n");
  assertEqual(stripFrontmatter("# Hi\n---\nx\n---\n"), "# Hi\n---\nx\n---\n");
});
test("test_strip_frontmatter_only", () =>
  assertEqual(stripFrontmatter("---\na: 1\n---\n").trim(), ""));
test("test_title_from_page_name", () => {
  assertEqual(titleFromPageName("Songs/Paper Lanterns"), "Paper Lanterns");
  assertEqual(titleFromPageName("Index"), "Index");
});

// ---- Task 2 ----
async function makeFrame() {
  const f = document.createElement("iframe");
  f.style.cssText = "width:1000px;height:800px";
  const loaded = new Promise((r) =>
    f.addEventListener("load", r, { once: true }),
  );
  f.srcdoc = frameHtml();
  document.body.append(f);
  await loaded;
  return f.contentDocument;
}
test("test_song_two_pages_at_12pt", async () => {
  const d = await makeFrame();
  assertEqual(
    await layout(d, SONG_HTML, { ...DEFAULTS, fontFamily: "Georgia, serif" }),
    2,
  );
  assertEqual(
    await layout(d, SONG_HTML, {
      ...DEFAULTS,
      fontSize: 9,
      fontFamily: "Georgia, serif",
    }),
    1,
  );
});
test("test_heading_never_ends_page", async () => {
  const d = await makeFrame();
  for (const fs of [10, 11, 12, 13, 14, 16, 18, 20]) {
    await layout(d, SONG_HTML, {
      ...DEFAULTS,
      fontSize: fs,
      fontFamily: "Georgia, serif",
    });
    for (const c of d.querySelectorAll(".content")) {
      assert(
        !/^H[1-6]$/.test(c.lastElementChild.tagName),
        `heading ends a page at ${fs}pt`,
      );
    }
  }
});
test("test_page_box_size_and_page_rule", async () => {
  const d = await makeFrame();
  await layout(d, SONG_HTML, { ...DEFAULTS, paper: "a4", fontFamily: "serif" });
  const r = d.querySelector(".page").getBoundingClientRect();
  assert(
    Math.abs(r.width - 8.27 * 96) < 1 && Math.abs(r.height - 11.69 * 96) < 1,
    "a4 box",
  );
  assert(
    d.getElementById("print-page").textContent.includes("size: A4"),
    "@page size",
  );
  assert(
    d.getElementById("print-page").textContent.includes("margin: 0"),
    "@page margin",
  );
});
test("test_two_columns_fit_song", async () => {
  const d = await makeFrame();
  assertEqual(
    await layout(d, SONG_HTML, {
      ...DEFAULTS,
      columns: 2,
      fontFamily: "Georgia, serif",
    }),
    1,
  );
});
test("test_headings_scale_with_font_size", async () => {
  const d = await makeFrame();
  await layout(d, SONG_HTML, {
    ...DEFAULTS,
    fontSize: 20,
    fontFamily: "serif",
  });
  const h1 = parseFloat(
    getComputedStyle(d.querySelector(".content h1")).fontSize,
  );
  assert(Math.abs(h1 - ((20 * 4) / 3) * 1.8) < 0.5, `h1 ${h1}px`);
});
test("test_title_added_when_set", async () => {
  const d = await makeFrame();
  await layout(d, "<p>body</p>", {
    ...DEFAULTS,
    fontFamily: "serif",
    title: "Paper Lanterns",
  });
  const first = d.querySelector(".content").firstElementChild;
  assertEqual(first.tagName, "H1");
  assertEqual(first.textContent, "Paper Lanterns");
  await layout(d, "<p>body</p>", { ...DEFAULTS, fontFamily: "serif" });
  assertEqual(d.querySelector(".content").firstElementChild.tagName, "P");
});
test("test_empty_html_one_page", async () => {
  const d = await makeFrame();
  assertEqual(await layout(d, "", { ...DEFAULTS, fontFamily: "serif" }), 1);
});
test("test_paper_ignores_theme", async () => {
  const d = await makeFrame();
  await layout(d, '<p><a href="x">link</a></p>', {
    ...DEFAULTS,
    fontFamily: "serif",
    background: "rgb(20, 20, 20)",
  });
  const page = d.querySelector(".page");
  assertEqual(getComputedStyle(page).backgroundColor, "rgb(255, 255, 255)");
  assertEqual(getComputedStyle(page).color, "rgb(0, 0, 0)");
  assertEqual(getComputedStyle(d.querySelector("a")).color, "rgb(0, 0, 0)");
  assertEqual(getComputedStyle(d.body).backgroundColor, "rgb(20, 20, 20)");
});

// ---- Task 3 ----
const textOf = (el) => el.textContent.replace(/\s+/g, " ").trim();
test("test_no_content_lost", async () => {
  const d = await makeFrame();
  for (const [name, html] of Object.entries({
    LONG_LIST,
    LONG_TABLE,
    LONG_CODE,
    LONG_PARA,
    LONG_CODE_BR,
  })) {
    const n = await layout(d, html, { ...DEFAULTS, fontFamily: "serif" });
    assert(n > 1, `${name} should span pages`);
    const src = d.createElement("div");
    src.innerHTML = html;
    // tables repeat their header on each part, so compare body text only
    const sel = name === "LONG_TABLE" ? ".content tbody" : ".content";
    const want =
      name === "LONG_TABLE" ? textOf(src.querySelector("tbody")) : textOf(src);
    // whitespace-insensitive: parts are joined across pages, which can't reproduce source whitespace
    const squash = (t) => t.replace(/\s+/g, "");
    assertEqual(
      squash([...d.querySelectorAll(sel)].map(textOf).join(" ")),
      squash(want),
      `${name} text`,
    );
    for (const c of d.querySelectorAll(".content")) {
      assert(c.scrollHeight <= c.clientHeight + 1, `${name} page overflows`);
    }
  }
});
test("test_table_parts_repeat_header", async () => {
  const d = await makeFrame();
  await layout(d, LONG_TABLE, { ...DEFAULTS, fontFamily: "serif" });
  for (const t of d.querySelectorAll(".content table")) {
    assert(t.querySelector("thead"), "part without thead");
  }
});
test("test_ordered_list_numbering_continues", async () => {
  const d = await makeFrame();
  await layout(d, LONG_LIST.replace(/ul>/g, "ol>"), {
    ...DEFAULTS,
    fontFamily: "serif",
  });
  const parts = [...d.querySelectorAll(".content ol")];
  assertEqual(
    Number(parts[1].getAttribute("start")),
    parts[0].children.length + 1,
  );
});
test("test_big_image_scaled_to_page", async () => {
  const d = await makeFrame();
  assertEqual(
    await layout(d, BIG_IMG, { ...DEFAULTS, fontFamily: "serif" }),
    1,
  );
  const img = d.querySelector("img"),
    c = d.querySelector(".content");
  await img.decode?.();
  assert(
    img.getBoundingClientRect().height <= c.clientHeight + 1,
    "image taller than page",
  );
});
test("test_long_document_performance", async () => {
  const d = await makeFrame();
  const t0 = performance.now();
  const n = await layout(d, LONG_DOC, { ...DEFAULTS, fontFamily: "serif" });
  assert(n > 30, "long doc pages");
  assert(
    performance.now() - t0 < 1500,
    `took ${Math.round(performance.now() - t0)}ms`,
  );
});

// ---- Task 4 ----
test("test_fit_down_reaches_one_page", async () => {
  const d = await makeFrame();
  const o = { ...DEFAULTS, fontSize: 14, fontFamily: "Georgia, serif" };
  const s = await fitDown(d, SONG_HTML, o);
  assertEqual(await layout(d, SONG_HTML, { ...o, fontSize: s }), 1);
  assertEqual(await layout(d, SONG_HTML, { ...o, fontSize: s + 1 }), 2);
});
test("test_fit_down_stops_at_min", async () => {
  const d = await makeFrame();
  assertEqual(
    await fitDown(d, LONG_DOC, { ...DEFAULTS, fontFamily: "serif" }),
    6,
  );
});
test("test_grow_up_fills_page", async () => {
  const d = await makeFrame();
  const o = { ...DEFAULTS, fontFamily: "Georgia, serif" };
  const short = "<h1>Short</h1><p>a<br>b<br>c<br>d</p>";
  const s = await growUp(d, short, o);
  assert(s > 12, "grew");
  assertEqual(await layout(d, short, { ...o, fontSize: s }), 1);
  if (s < 36) {
    assertEqual(await layout(d, short, { ...o, fontSize: s + 1 }), 2);
  }
});
test("test_font_face_css_from_faces", () => {
  const css = fontFaceCss(document, {
    family: "CommitMono, ui-monospace, mono",
    faces: [{ src: "Library/x/CM-400.otf", weight: 400 }],
  });
  assert(css.includes('font-family: "CommitMono"'), css);
  // SilverBullet serves space files under <base>.fs/ (plug-api/lib/fonts.ts faceRule)
  assert(
    css.includes(
      `url("${new URL(".fs/Library/x/CM-400.otf", document.baseURI.replace(/\/*$/, "/"))}")`,
    ),
    css,
  );
  assert(css.includes("font-weight: 400"), css);
});
test("test_font_face_css_copied_from_main_document", () => {
  const st = document.createElement("style");
  st.textContent =
    '@font-face { font-family: "Lora"; src: url("fonts/lora.woff2"); }';
  document.head.append(st);
  const css = fontFaceCss(document, { family: "Lora, Georgia, serif" });
  assert(css.includes(new URL("fonts/lora.woff2", document.baseURI).href), css);
  assertEqual(fontFaceCss(document, { family: "Nope, serif" }), "");
  st.remove();
});
test("test_layout_waits_for_fonts", async () => {
  const d = await makeFrame();
  let waited = false;
  const orig = Object.getOwnPropertyDescriptor(d.fonts.__proto__, "ready");
  Object.defineProperty(d.fonts, "ready", {
    get() {
      waited = true;
      return orig.get.call(d.fonts);
    },
  });
  await layout(d, "<p>x</p>", {
    ...DEFAULTS,
    fontFamily: "serif",
    fontCss: "/* x */",
  });
  assert(waited, "layout did not await fonts.ready");
});
test("test_scheduler_coalesces", async () => {
  let runs = 0,
    last;
  const s = createScheduler(async (v) => {
    runs++;
    last = v;
    return v;
  });
  const r = await Promise.all([s(1), s(2), s(3)]);
  assertEqual(runs, 1);
  assertEqual(last, 3);
  assertEqual(JSON.stringify(r), "[3,3,3]");
});
test("test_scheduler_runs_without_animation_frames", async () => {
  // Background tabs (and headless Chromium) may never fire requestAnimationFrame.
  const raf = window.requestAnimationFrame;
  window.requestAnimationFrame = () => 0;
  try {
    const s = createScheduler(async (v) => v * 2);
    const r = await Promise.race([
      s(21),
      new Promise((res) => setTimeout(() => res("stalled"), 1000)),
    ]);
    assertEqual(r, 42);
  } finally {
    window.requestAnimationFrame = raf;
  }
});
test("test_print_frame_focuses_then_prints", () => {
  const calls = [];
  printFrame({
    focus: () => calls.push("focus"),
    print: () => calls.push("print"),
  });
  assertEqual(calls.join(","), "focus,print");
});

// ---- Task 6 findings ----
test("test_br_code_block_splits_by_line", async () => {
  const d = await makeFrame();
  await layout(d, LONG_CODE_BR, { ...DEFAULTS, fontFamily: "serif" });
  const parts = [...d.querySelectorAll(".content pre")];
  assert(parts.length > 1, "pre not split");
  assert(
    !parts[1].firstChild || parts[1].firstChild.nodeName !== "BR",
    "part starts with a blank line",
  );
});
test("test_resolve_image_paths_relative_to_page_folder", () => {
  assertEqual(
    resolveImagePaths("![dot](dot.svg)", "Tests/Mixed"),
    "![dot](Tests/dot.svg)",
  );
  assertEqual(
    resolveImagePaths('![a](img/x.png "t")', "A/B/Page"),
    '![a](A/B/img/x.png "t")',
  );
  assertEqual(
    resolveImagePaths(
      "![a](/abs.png) ![b](https://x.org/y.png) ![c](<sp ace.png>)",
      "F/P",
    ),
    "![a](/abs.png) ![b](https://x.org/y.png) ![c](<F/sp ace.png>)",
  );
  assertEqual(resolveImagePaths("![dot](dot.svg)", "Index"), "![dot](dot.svg)");
  assertEqual(
    resolveImagePaths("```\n![x](y.png)\n```\n![x](y.png)", "F/P"),
    "```\n![x](y.png)\n```\n![x](F/y.png)",
  );
});

// ---- Final review fixes: real SilverBullet output ----
const noOverflow = (d, name) => {
  for (const c of d.querySelectorAll(".content")) {
    assert(
      c.scrollHeight <= c.clientHeight + 1 &&
        c.scrollWidth <= c.clientWidth + 1,
      `${name}: a page overflows (content clipped)`,
    );
  }
};
test("test_sb_output_no_overflow_no_loss", async () => {
  const d = await makeFrame();
  const fixtures = {
    SB_SONG,
    SB_CONTIG_SONG,
    SB_LONG_PARA,
    SB_LONG_LIST,
    SB_TABLE,
    SB_NESTED,
    SB_PROSE,
    SB_QUOTE,
    SB_CODE,
  };
  for (const [name, html] of Object.entries(fixtures)) {
    for (const extra of [{}, { columns: 2 }, { fontSize: 30, margin: 2 }]) {
      await layout(d, html, { ...DEFAULTS, ...extra, fontFamily: "serif" });
      noOverflow(d, `${name} ${JSON.stringify(extra)}`);
      const src = d.createElement("div");
      src.innerHTML = html;
      const squash = (t) => t.replace(/\s+/g, "");
      const got =
        name === "SB_TABLE"
          ? [...d.querySelectorAll(".content tbody")]
              .map((t) => t.textContent)
              .join("")
          : [...d.querySelectorAll(".content")]
              .map((c) => c.textContent)
              .join("");
      const want =
        name === "SB_TABLE"
          ? src.querySelector("tbody").textContent
          : src.textContent;
      assertEqual(
        squash(got),
        squash(want),
        `${name} ${JSON.stringify(extra)} text`,
      );
    }
  }
});
test("test_sb_song_two_pages_at_12pt", async () => {
  const d = await makeFrame();
  assertEqual(
    await layout(d, SB_SONG, { ...DEFAULTS, fontFamily: "Georgia, serif" }),
    2,
  );
  assertEqual(
    await layout(d, SB_SONG, {
      ...DEFAULTS,
      fontSize: 9,
      fontFamily: "Georgia, serif",
    }),
    1,
  );
});
test("test_sb_block_separators_dropped", async () => {
  const d = await makeFrame();
  await layout(d, SB_SONG, { ...DEFAULTS, fontFamily: "serif" });
  for (const c of d.querySelectorAll(".content")) {
    assert(
      ![...c.children].some((el) => el.tagName === "BR"),
      "top-level <br> left in page",
    );
    assert(c.firstChild.nodeName !== "BR", "page starts with a blank line");
  }
});
test("test_grow_contiguous_paragraph", async () => {
  const d = await makeFrame();
  const o = { ...DEFAULTS, fontFamily: "Georgia, serif" };
  const s = await growUp(d, SB_CONTIG_SONG, o);
  assert(s < 36, `grew to ${s}pt`);
  noOverflow(d, "grown");
  assertEqual(await layout(d, SB_CONTIG_SONG, { ...o, fontSize: s + 1 }), 2);
});
test("test_continued_list_item_not_renumbered", async () => {
  const d = await makeFrame();
  await layout(
    d,
    SB_NESTED.replace(/^<ul>/, "<ol>").replace(/<\/ul>$/, "</ol>"),
    { ...DEFAULTS, fontFamily: "serif" },
  );
  const parts = [...d.querySelectorAll(".content > ol")];
  assert(parts.length > 1, "outer list not split");
  const cont = parts[1].firstElementChild;
  assertEqual(
    getComputedStyle(cont).listStyleType,
    "none",
    "continued item shows a marker",
  );
  const last = parts[parts.length - 1].lastElementChild;
  assertEqual(last.textContent.trim(), "After");
  assertEqual(
    Number(parts[parts.length - 1].getAttribute("start")) +
      parts[parts.length - 1].children.length -
      1,
    2,
    "After keeps number 2",
  );
});
test("test_task_ref_link_not_printed", async () => {
  const d = await makeFrame();
  await layout(d, SB_TASK, { ...DEFAULTS, fontFamily: "serif" });
  const text = d.querySelector(".content").textContent;
  assert(!text.includes("@130"), `task ref printed: ${text}`);
  assert(text.includes("task item"), "task text lost");
  assertEqual(
    getComputedStyle(d.querySelector(".content li")).listStyleType,
    "none",
    "task item shows a bullet",
  );
});
test("test_page_html_sanitized", async () => {
  const d = await makeFrame();
  window.__printXss = 0;
  await layout(
    d,
    `<p>kept</p><img src="x" onerror="parent.__printXss++"><script>parent.__printXss++</script><iframe src="about:blank"></iframe>`,
    { ...DEFAULTS, fontFamily: "serif" },
  );
  await new Promise((r) => setTimeout(r, 50));
  const content = d.querySelector(".content");
  assertEqual(window.__printXss, 0, "page script ran");
  assert(
    !content.querySelector("[onerror], script, iframe"),
    "unsafe markup kept",
  );
  assert(content.textContent.includes("kept"), "safe text lost");
});
test("test_big_image_scaled_below_title", async () => {
  const d = await makeFrame();
  await layout(d, BIG_IMG, {
    ...DEFAULTS,
    fontFamily: "serif",
    title: "A title",
  });
  const img = d.querySelector("img"),
    c = d.querySelector(".content");
  assert(
    img.getBoundingClientRect().bottom <= c.getBoundingClientRect().bottom + 1,
    "image clipped below the title",
  );
});
test("test_fit_down_not_disturbed_by_concurrent_layout", async () => {
  const d = await makeFrame();
  const o = {
    ...DEFAULTS,
    fontSize: 14,
    fontFamily: "serif",
    fontCss: "/* x */",
  };
  const alone = await fitDown(d, SB_SONG, o);
  const [raced] = await Promise.all([
    fitDown(d, SB_SONG, o),
    layout(d, SB_SONG, { ...o, fontSize: 20 }),
  ]);
  assertEqual(raced, alone);
});

// ---- the dialog (Preact) ----
const FONTS = {
  "system-serif": { name: "System serif", family: "ui-serif, Georgia, serif" },
  lora: { name: "Lora", family: "Lora, Georgia, serif" },
  commitmono: {
    name: "CommitMono",
    family: "CommitMono, mono",
    faces: [{ src: "Library/x/CM.otf", weight: 400 }],
  },
};
async function openDialog(extra = {}) {
  const prints = [];
  let api;
  const root = document.createElement("div");
  document.body.append(root);
  render(
    h(App, {
      html: SB_SONG,
      pageName: "Songs/Paper Lanterns",
      options: {},
      fonts: FONTS,
      print: (w) => prints.push(w),
      onDismiss: () => {},
      onReady: (a) => {
        api = a;
      },
      ...extra,
    }),
    root,
  );
  for (let i = 0; !api && i < 100; i++) {
    await new Promise((r) => setTimeout(r, 10));
  }
  await api.settled();
  const q = (sel) => root.querySelector(sel);
  const button = (text) =>
    [...root.querySelectorAll("button")].find(
      (b) => b.textContent.trim() === text,
    );
  const frameDoc = () => q(".print-frame").contentDocument;
  const pages = () => frameDoc().querySelectorAll(".page").length;
  const values = () =>
    [...root.querySelectorAll(".print-value")].map((v) => v.textContent);
  const visible = (b) => !!b && !b.hidden;
  return {
    root,
    q,
    button,
    frameDoc,
    pages,
    values,
    visible,
    prints,
    settled: () => api.settled(),
    close: () => {
      render(null, root);
      root.remove();
    },
  };
}
test("test_ui_opens_with_defaults_and_shows_fit", async () => {
  const ui = await openDialog();
  assertEqual(ui.pages(), 2);
  assertEqual(ui.values().join(" "), "12pt 1.35 0.6in");
  assert(
    ui.visible(ui.button("Shrink to fit 1 page")),
    "fit hidden at 2 pages",
  );
  assert(!ui.visible(ui.button("Grow to fill page")), "grow shown at 2 pages");
  assert(
    ui.q(".print-root .print-stage .print-frame") &&
      ui.q(".print-root .print-side"),
    "structure",
  );
  ui.close();
});
test("test_ui_fit_then_grow", async () => {
  const ui = await openDialog();
  ui.button("Shrink to fit 1 page").click();
  await ui.settled();
  assertEqual(ui.pages(), 1);
  assertEqual(ui.values()[0], "9pt");
  assert(
    !ui.visible(ui.button("Shrink to fit 1 page")) &&
      ui.visible(ui.button("Grow to fill page")),
    "buttons after fit",
  );
  assertEqual(ui.q(".print-range").value, "9");
  ui.button("Grow to fill page").click();
  await ui.settled();
  assertEqual(ui.pages(), 1);
  ui.close();
});
test("test_ui_steppers_step_and_stop_at_limits", async () => {
  const ui = await openDialog();
  const [, fontPlus, , lhPlus, mMinus] = [
    ...ui.root.querySelectorAll(".print-step"),
  ];
  lhPlus.click();
  await ui.settled();
  assertEqual(ui.values()[1], "1.40");
  for (let i = 0; i < 40; i++) {
    fontPlus.click();
  }
  for (let i = 0; i < 40; i++) {
    mMinus.click();
  }
  await ui.settled();
  assertEqual(ui.values()[0], "36pt");
  assertEqual(ui.values()[2], "0.2in");
  const range = ui.q(".print-range");
  range.value = "10";
  range.dispatchEvent(new Event("input", { bubbles: true }));
  await ui.settled();
  assertEqual(ui.values()[0], "10pt");
  ui.close();
});
test("test_ui_selects_and_title_change_layout", async () => {
  const ui = await openDialog();
  const [cols, font, paper] = [...ui.root.querySelectorAll(".print-select")];
  const change = async (sel, v) => {
    sel.value = v;
    sel.dispatchEvent(new Event("change", { bubbles: true }));
    await ui.settled();
  };
  await change(cols, "2");
  assertEqual(ui.pages(), 1);
  await change(cols, "1");
  await change(paper, "legal");
  assertEqual(
    Math.round(
      ui.frameDoc().querySelector(".page").getBoundingClientRect().height,
    ),
    14 * 96,
  );
  await change(font, "lora");
  assert(
    getComputedStyle(
      ui.frameDoc().querySelector(".content"),
    ).fontFamily.startsWith("Lora"),
    "font not applied",
  );
  const box = ui.q(".print-check input");
  box.click();
  await ui.settled();
  const first = ui.frameDoc().querySelector(".content").children;
  assertEqual(
    first[0].textContent + "|" + first[1].textContent,
    "Paper Lanterns|Paper Lanterns",
  );
  ui.close();
});
test("test_ui_starts_from_configured_options", async () => {
  const ui = await openDialog({
    options: {
      fontSize: 99,
      columns: "2",
      paper: "a4",
      font: "commitmono",
      showTitle: true,
    },
  });
  assertEqual(ui.values()[0], "36pt");
  const [cols, font, paper] = [...ui.root.querySelectorAll(".print-select")];
  assertEqual(
    cols.value + " " + font.value + " " + paper.value,
    "2 commitmono a4",
  );
  assert(ui.q(".print-check input").checked, "title box unchecked");
  assert(
    ui
      .frameDoc()
      .getElementById("print-fonts")
      .textContent.includes(".fs/Library/x/CM.otf"),
    "face css missing",
  );
  ui.close();
});
test("test_ui_font_choices_sorted_with_free_form", () => {
  assertEqual(
    fontChoices(FONTS, "lora")
      .map((f) => f.name)
      .join(","),
    "CommitMono,Lora,System serif",
  );
  assertEqual(
    fontChoices(FONTS, "Comic Sans MS")
      .map((f) => f.key)
      .join(","),
    "Comic Sans MS,commitmono,lora,system-serif",
  );
});
test("test_ui_print_waits_for_pending_layout", async () => {
  const ui = await openDialog();
  const [, fontPlus] = [...ui.root.querySelectorAll(".print-step")];
  fontPlus.click();
  ui.button("Print").click();
  await ui.settled();
  assertEqual(ui.prints.length, 1);
  assertEqual(ui.prints[0], ui.q(".print-frame").contentWindow);
  assert(
    ui
      .frameDoc()
      .documentElement.style.getPropertyValue("--print-font-size") === "13pt",
    "printed before relayout",
  );
  ui.close();
});
test("test_ui_uses_silverbullet_component_classes", async () => {
  const ui = await openDialog();
  const has = (sel, cls) =>
    [...ui.root.querySelectorAll(sel)].every((el) =>
      el.classList.contains(cls),
    ) && ui.root.querySelector(sel);
  assert(
    has("[data-action=fit], [data-action=grow]", "sb-button"),
    "fit/grow not .sb-button",
  );
  assert(
    has("[data-action=print]", "sb-button-primary"),
    "print not .sb-button-primary",
  );
  assert(has("[data-step]", "sb-button"), "-/+ not .sb-button");
  assert(has("select", "sb-select"), "selects not .sb-select");
  assert(
    has("input[type=checkbox]", "sb-checkbox"),
    "checkbox not .sb-checkbox",
  );
  ui.close();
});
test("test_ui_frame_scrollbar_follows_page", async () => {
  const html = document.documentElement;
  html.style.scrollbarColor = "rgb(1, 2, 3) transparent";
  try {
    const ui = await openDialog();
    const frameRoot = getComputedStyle(ui.frameDoc().documentElement);
    assertEqual(
      frameRoot.scrollbarColor,
      getComputedStyle(html).scrollbarColor,
    );
    ui.close();
  } finally {
    html.style.scrollbarColor = "";
  }
});
test("test_ui_frame_color_scheme_follows_page", async () => {
  const html = document.documentElement;
  html.style.colorScheme = "dark";
  try {
    const ui = await openDialog();
    const doc = ui.frameDoc();
    assertEqual(getComputedStyle(doc.documentElement).colorScheme, "dark");
    // The paper itself (text, task checkboxes) stays light, as it prints.
    assertEqual(
      getComputedStyle(doc.querySelector(".page")).colorScheme,
      "light",
    );
    ui.close();
  } finally {
    html.style.colorScheme = "";
  }
});
test("test_ui_slider_fill_tracks_value", async () => {
  const ui = await openDialog();
  const range = ui.q("[data-stepper=fontSize] .print-range");
  // 12pt on 6..36 is 20% of the way along.
  assertEqual(range.style.getPropertyValue("--print-fill"), "20%");
  ui.q("[data-stepper=fontSize] [data-step='1']").click();
  await ui.settled();
  // 13pt
  assertEqual(
    range.style.getPropertyValue("--print-fill"),
    (100 * 7) / 30 + "%",
  );
  ui.close();
});
test("test_ui_labels_are_text_not_html", async () => {
  const ui = await openDialog({
    fonts: { evil: { name: "<b>x</b>", family: "serif" } },
    options: { font: "evil" },
  });
  assert(!ui.root.querySelector(".print-side b"), "font name injected as HTML");
  ui.close();
});

test("test_ui_escape_in_preview_dismisses", async () => {
  let dismissed = 0;
  const ui = await openDialog({ onDismiss: () => dismissed++ });
  ui.frameDoc().dispatchEvent(
    new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
  );
  ui.root.dispatchEvent(
    new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
  );
  assertEqual(dismissed, 2);
  ui.close();
});
test("test_ui_fonts_come_from_dialog_document", async () => {
  // In the plug the space's @font-face rules live in the panel's document,
  // which the dialog is given as `doc`; the preview must get them from there.
  const holder = document.createElement("iframe");
  const loaded = new Promise((r) =>
    holder.addEventListener("load", r, { once: true }),
  );
  holder.srcdoc =
    '<style>@font-face { font-family: "DocOnlyFont"; src: url("docfont.woff2"); }</style>';
  document.body.append(holder);
  await loaded;
  const ui = await openDialog({
    doc: holder.contentDocument,
    fonts: {
      ...FONTS,
      doconly: { name: "Doc only", family: "DocOnlyFont, serif" },
    },
    options: { font: "doconly" },
  });
  assert(
    ui
      .frameDoc()
      .getElementById("print-fonts")
      .textContent.includes("DocOnlyFont"),
    "font face not taken from the dialog's document",
  );
  ui.close();
  holder.remove();
});

test("test_ui_follows_theme_changes", async () => {
  // In the plug, SilverBullet applies the theme to the panel after it loads,
  // and again whenever the theme changes; the preview must follow.
  const holder = document.createElement("iframe");
  const loaded = new Promise((r) =>
    holder.addEventListener("load", r, { once: true }),
  );
  holder.srcdoc = "<p></p>";
  document.body.append(holder);
  await loaded;
  const root = holder.contentDocument.documentElement;
  const ui = await openDialog({ doc: holder.contentDocument });
  const bg = () =>
    ui.frameDoc().documentElement.style.getPropertyValue("--print-bg");
  assertEqual(bg(), "");
  root.style.setProperty("--root-background-color", "rgb(1, 2, 3)");
  await new Promise((r) => setTimeout(r, 50));
  await ui.settled();
  assertEqual(bg(), "rgb(1, 2, 3)");
  ui.close();
  holder.remove();
});

test("test_mount_waits_for_linked_font_styles", async () => {
  // In the panel, SilverBullet's bundled fonts (Lora, Inter) come from a
  // <link>ed stylesheet that is still loading when the dialog's script runs.
  const holder = document.createElement("iframe");
  const loaded = new Promise((r) =>
    holder.addEventListener("load", r, { once: true }),
  );
  holder.srcdoc = "<p></p>";
  document.body.append(holder);
  await loaded;
  const link = holder.contentDocument.createElement("link");
  link.rel = "stylesheet";
  link.href = new URL(
    "/tests/print/linked-font.css?" + Date.now(),
    location.href,
  ).href; // fetched, so it loads later
  holder.contentDocument.body.append(link);
  const container = document.createElement("div");
  document.body.append(container);
  let api;
  await mountDialog(container, {
    html: SB_SONG,
    pageName: "Songs/A",
    options: { font: "linked" },
    fonts: { linked: { name: "Linked", family: "LinkedFont, serif" } },
    print: () => {},
    onDismiss: () => {},
    onReady: (a) => {
      api = a;
    },
    doc: holder.contentDocument,
  });
  for (let i = 0; !api && i < 100; i++) {
    await new Promise((r) => setTimeout(r, 10));
  }
  await api.settled();
  const fd = container.querySelector(".print-frame").contentDocument;
  assert(
    fd.getElementById("print-fonts").textContent.includes("LinkedFont"),
    "linked @font-face missed",
  );
  render(null, container);
  container.remove();
  holder.remove();
});
test("test_dismiss_hands_closing_to_the_worker", async () => {
  // The panel can't refocus the editor itself: SilverBullet won't focus it
  // while the modal is open, and once the modal closes the panel is gone.
  const calls = [];
  await dismiss({
    invokeFunction: async (...args) => {
      calls.push(args.join(" "));
    },
  });
  assertEqual(calls.join(", "), "print.closePrint");
});

test("test_focused_dialog_root_draws_no_outline", async () => {
  const holder = document.createElement("iframe");
  const loaded = new Promise((r) =>
    holder.addEventListener("load", r, { once: true }),
  );
  holder.srcdoc = '<div id="print-root" tabindex="-1"></div>';
  document.body.append(holder);
  await loaded;
  const scss = await (
    await fetch("/Library/allie-wake-up/Print/ui/print.scss")
  ).text();
  const style = holder.contentDocument.createElement("style");
  style.textContent = scss.replace(/^\s*\/\/.*$/gm, "");
  holder.contentDocument.head.append(style);
  const root = holder.contentDocument.getElementById("print-root");
  root.focus();
  assert(
    root.matches(":focus-visible"),
    "setup: root should show focus like after a key press",
  );
  assertEqual(holder.contentWindow.getComputedStyle(root).outlineStyle, "none");
  holder.remove();
});

// ---- run ----
const out = document.getElementById("results");
let failed = 0;
workerTests(test, assert, assertEqual);

// ?only=<substring> runs only the matching tests (for debugging).
const only = new URLSearchParams(location.search).get("only");
for (const [name, fn] of tests.filter(([n]) => !only || n.includes(only))) {
  try {
    await fn();
    out.textContent += `PASS ${name}\n`;
  } catch (e) {
    failed++;
    out.textContent += `FAIL ${name}: ${(e && e.message) || e}\n`;
  }
}
out.textContent += `DONE ${failed} failed`;
