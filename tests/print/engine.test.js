import { describe, expect, it } from "vitest";
import { makeFrame, noOverflow, textOf } from "./frame.js";
import {
  DEFAULTS,
  LIMITS,
} from "../../Library/allie-wake-up/Print/ui/options.ts";
import {
  layout,
  fitDown,
  growUp,
  fontFaceCss,
  createScheduler,
  printFrame,
} from "../../Library/allie-wake-up/Print/ui/engine.ts";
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

describe("layout engine", () => {
  it("song two pages at 12pt", async () => {
    const d = await makeFrame();
    expect(
      await layout(d, SONG_HTML, { ...DEFAULTS, fontFamily: "Georgia, serif" }),
    ).toBe(2);
    expect(
      await layout(d, SONG_HTML, {
        ...DEFAULTS,
        fontSize: 9,
        fontFamily: "Georgia, serif",
      }),
    ).toBe(1);
  });

  it("heading never ends page", async () => {
    const d = await makeFrame();
    for (const fs of [10, 11, 12, 13, 14, 16, 18, 20]) {
      await layout(d, SONG_HTML, {
        ...DEFAULTS,
        fontSize: fs,
        fontFamily: "Georgia, serif",
      });
      for (const c of d.querySelectorAll(".content")) {
        expect(
          !/^H[1-6]$/.test(c.lastElementChild.tagName),
          `heading ends a page at ${fs}pt`,
        ).toBeTruthy();
      }
    }
  });

  it("page box size and page rule", async () => {
    const d = await makeFrame();
    await layout(d, SONG_HTML, {
      ...DEFAULTS,
      paper: "a4",
      fontFamily: "serif",
    });
    const r = d.querySelector(".page").getBoundingClientRect();
    expect(
      Math.abs(r.width - 8.27 * 96) < 1 && Math.abs(r.height - 11.69 * 96) < 1,
      "a4 box",
    ).toBeTruthy();
    expect(
      d.getElementById("print-page").textContent.includes("size: A4"),
      "@page size",
    ).toBeTruthy();
    expect(
      d.getElementById("print-page").textContent.includes("margin: 0"),
      "@page margin",
    ).toBeTruthy();
  });

  it("two columns fit song", async () => {
    const d = await makeFrame();
    expect(
      await layout(d, SONG_HTML, {
        ...DEFAULTS,
        columns: 2,
        fontFamily: "Georgia, serif",
      }),
    ).toBe(1);
  });

  it("headings scale with font size", async () => {
    const d = await makeFrame();
    await layout(d, SONG_HTML, {
      ...DEFAULTS,
      fontSize: 20,
      fontFamily: "serif",
    });
    const h1 = parseFloat(
      getComputedStyle(d.querySelector(".content h1")).fontSize,
    );
    expect(
      Math.abs(h1 - ((20 * 4) / 3) * 1.8) < 0.5,
      `h1 ${h1}px`,
    ).toBeTruthy();
  });

  it("paragraph spacing sets the bottom margin of paragraphs", async () => {
    const d = await makeFrame();
    await layout(d, "<p>one</p><p>two</p>", {
      ...DEFAULTS,
      fontSize: 12,
      paragraphSpacing: 1.5,
      fontFamily: "serif",
    });
    const margin = parseFloat(
      getComputedStyle(d.querySelector(".content p")).marginBottom,
    );
    expect(margin).toBeCloseTo(16 * 1.5, 1);
  });

  it("title added when set", async () => {
    const d = await makeFrame();
    await layout(d, "<p>body</p>", {
      ...DEFAULTS,
      fontFamily: "serif",
      title: "Paper Lanterns",
    });
    const first = d.querySelector(".content").firstElementChild;
    expect(first.tagName).toBe("H1");
    expect(first.textContent).toBe("Paper Lanterns");
    await layout(d, "<p>body</p>", { ...DEFAULTS, fontFamily: "serif" });
    expect(d.querySelector(".content").firstElementChild.tagName).toBe("P");
  });

  it("title spans both columns", async () => {
    const d = await makeFrame();
    await layout(d, "<h1>Verse</h1><p>body</p>", {
      ...DEFAULTS,
      columns: 2,
      fontFamily: "serif",
      title: "Paper Lanterns",
    });
    const content = d.querySelector(".content");
    const [title, heading, body] = content.children;
    const width = content.clientWidth;
    expect(title.getBoundingClientRect().width).toBeCloseTo(width, 0);
    expect(heading.getBoundingClientRect().width).toBeLessThan(width / 2);
    expect(body.getBoundingClientRect().width).toBeLessThan(width / 2);
  });

  it("empty html one page", async () => {
    const d = await makeFrame();
    expect(await layout(d, "", { ...DEFAULTS, fontFamily: "serif" })).toBe(1);
  });

  it("paper ignores theme", async () => {
    const d = await makeFrame();
    await layout(d, '<p><a href="x">link</a></p>', {
      ...DEFAULTS,
      fontFamily: "serif",
      background: "rgb(20, 20, 20)",
    });
    const page = d.querySelector(".page");
    expect(getComputedStyle(page).backgroundColor).toBe("rgb(255, 255, 255)");
    expect(getComputedStyle(page).color).toBe("rgb(0, 0, 0)");
    expect(getComputedStyle(d.querySelector("a")).color).toBe("rgb(0, 0, 0)");
    expect(getComputedStyle(d.body).backgroundColor).toBe("rgb(20, 20, 20)");
  });

  it("no content lost", async () => {
    const d = await makeFrame();
    for (const [name, html] of Object.entries({
      LONG_LIST,
      LONG_TABLE,
      LONG_CODE,
      LONG_PARA,
      LONG_CODE_BR,
    })) {
      const n = await layout(d, html, { ...DEFAULTS, fontFamily: "serif" });
      expect(n > 1, `${name} should span pages`).toBeTruthy();
      const src = d.createElement("div");
      src.innerHTML = html;
      // tables repeat their header on each part, so compare body text only
      const sel = name === "LONG_TABLE" ? ".content tbody" : ".content";
      const want =
        name === "LONG_TABLE"
          ? textOf(src.querySelector("tbody"))
          : textOf(src);
      // whitespace-insensitive: parts are joined across pages, which can't reproduce source whitespace
      const squash = (t) => t.replace(/\s+/g, "");
      expect(
        squash([...d.querySelectorAll(sel)].map(textOf).join(" ")),
        `${name} text`,
      ).toBe(squash(want));
      for (const c of d.querySelectorAll(".content")) {
        expect(
          c.scrollHeight <= c.clientHeight + 1,
          `${name} page overflows`,
        ).toBeTruthy();
      }
    }
  });

  it("table parts repeat header", async () => {
    const d = await makeFrame();
    await layout(d, LONG_TABLE, { ...DEFAULTS, fontFamily: "serif" });
    for (const t of d.querySelectorAll(".content table")) {
      expect(t.querySelector("thead"), "part without thead").toBeTruthy();
    }
  });

  it("ordered list numbering continues", async () => {
    const d = await makeFrame();
    await layout(d, LONG_LIST.replace(/ul>/g, "ol>"), {
      ...DEFAULTS,
      fontFamily: "serif",
    });
    const parts = [...d.querySelectorAll(".content ol")];
    expect(Number(parts[1].getAttribute("start"))).toBe(
      parts[0].children.length + 1,
    );
  });

  it("big image scaled to page", async () => {
    const d = await makeFrame();
    expect(await layout(d, BIG_IMG, { ...DEFAULTS, fontFamily: "serif" })).toBe(
      1,
    );
    const img = d.querySelector("img"),
      c = d.querySelector(".content");
    await img.decode?.();
    expect(
      img.getBoundingClientRect().height <= c.clientHeight + 1,
      "image taller than page",
    ).toBeTruthy();
  });

  it("long document paginates", async () => {
    const d = await makeFrame();
    const n = await layout(d, LONG_DOC, { ...DEFAULTS, fontFamily: "serif" });
    expect(n).toBeGreaterThan(30);
  });

  it("fit down reaches one page", async () => {
    const d = await makeFrame();
    const o = { ...DEFAULTS, fontSize: 14, fontFamily: "Georgia, serif" };
    const s = await fitDown(d, SONG_HTML, o);
    expect(await layout(d, SONG_HTML, { ...o, fontSize: s })).toBe(1);
    expect(
      await layout(d, SONG_HTML, { ...o, fontSize: s + LIMITS.fontSize.step }),
    ).toBe(2);
  });

  it("fit down stops at min", async () => {
    const d = await makeFrame();
    expect(
      await fitDown(d, LONG_DOC, { ...DEFAULTS, fontFamily: "serif" }),
    ).toBe(6);
  });

  it("grow up fills page", async () => {
    const d = await makeFrame();
    const o = { ...DEFAULTS, fontFamily: "Georgia, serif" };
    const short = "<h1>Short</h1><p>a<br>b<br>c<br>d</p>";
    const s = await growUp(d, short, o);
    expect(s > 12, "grew").toBeTruthy();
    expect(await layout(d, short, { ...o, fontSize: s })).toBe(1);
    if (s < 36) {
      expect(
        await layout(d, short, { ...o, fontSize: s + LIMITS.fontSize.step }),
      ).toBe(2);
    }
  });

  it("font face css from faces", () => {
    const css = fontFaceCss(document, {
      family: "CommitMono, ui-monospace, mono",
      faces: [{ src: "Library/x/CM-400.otf", weight: 400 }],
    });
    expect(css.includes('font-family: "CommitMono"'), css).toBeTruthy();
    // SilverBullet serves space files under <base>.fs/ (plug-api/lib/fonts.ts faceRule)
    expect(
      css.includes(
        `url("${new URL(".fs/Library/x/CM-400.otf", document.baseURI.replace(/\/*$/, "/"))}")`,
      ),
      css,
    ).toBeTruthy();
    expect(css.includes("font-weight: 400"), css).toBeTruthy();
  });

  it("font face css copied from main document", () => {
    const st = document.createElement("style");
    st.textContent =
      '@font-face { font-family: "Lora"; src: url("fonts/lora.woff2"); }';
    document.head.append(st);
    const css = fontFaceCss(document, { family: "Lora, Georgia, serif" });
    expect(
      css.includes(new URL("fonts/lora.woff2", document.baseURI).href),
      css,
    ).toBeTruthy();
    expect(fontFaceCss(document, { family: "Nope, serif" })).toBe("");
    st.remove();
  });

  it("layout waits for fonts", async () => {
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
    expect(waited, "layout did not await fonts.ready").toBeTruthy();
  });

  it("scheduler coalesces", async () => {
    let runs = 0,
      last;
    const s = createScheduler(async (v) => {
      runs++;
      last = v;
      return v;
    });
    const r = await Promise.all([s(1), s(2), s(3)]);
    expect(runs).toBe(1);
    expect(last).toBe(3);
    expect(JSON.stringify(r)).toBe("[3,3,3]");
  });

  it("scheduler runs without animation frames", async () => {
    // Background tabs (and headless Chromium) may never fire requestAnimationFrame.
    const raf = window.requestAnimationFrame;
    window.requestAnimationFrame = () => 0;
    try {
      const s = createScheduler(async (v) => v * 2);
      const r = await Promise.race([
        s(21),
        new Promise((res) => setTimeout(() => res("stalled"), 1000)),
      ]);
      expect(r).toBe(42);
    } finally {
      window.requestAnimationFrame = raf;
    }
  });

  it("print frame focuses then prints", () => {
    const calls = [];
    printFrame({
      focus: () => calls.push("focus"),
      print: () => calls.push("print"),
    });
    expect(calls.join(",")).toBe("focus,print");
  });

  it("br code block splits by line", async () => {
    const d = await makeFrame();
    await layout(d, LONG_CODE_BR, { ...DEFAULTS, fontFamily: "serif" });
    const parts = [...d.querySelectorAll(".content pre")];
    expect(parts.length > 1, "pre not split").toBeTruthy();
    expect(
      !parts[1].firstChild || parts[1].firstChild.nodeName !== "BR",
      "part starts with a blank line",
    ).toBeTruthy();
  });

  it("sb output no overflow no loss", async () => {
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
      for (const extra of [
        {},
        { columns: 2 },
        { columns: 2, title: "Title" },
        { fontSize: 30, margin: 2 },
      ]) {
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
            : (extra.title ?? "") + src.textContent;
        expect(squash(got), `${name} ${JSON.stringify(extra)} text`).toBe(
          squash(want),
        );
      }
    }
  });

  it("sb song two pages at 12pt", async () => {
    const d = await makeFrame();
    expect(
      await layout(d, SB_SONG, { ...DEFAULTS, fontFamily: "Georgia, serif" }),
    ).toBe(2);
    expect(
      await layout(d, SB_SONG, {
        ...DEFAULTS,
        fontSize: 9,
        fontFamily: "Georgia, serif",
      }),
    ).toBe(1);
  });

  it("sb block separators dropped", async () => {
    const d = await makeFrame();
    await layout(d, SB_SONG, { ...DEFAULTS, fontFamily: "serif" });
    for (const c of d.querySelectorAll(".content")) {
      expect(
        ![...c.children].some((el) => el.tagName === "BR"),
        "top-level <br> left in page",
      ).toBeTruthy();
      expect(
        c.firstChild.nodeName !== "BR",
        "page starts with a blank line",
      ).toBeTruthy();
    }
  });

  it("grow contiguous paragraph", async () => {
    const d = await makeFrame();
    const o = { ...DEFAULTS, fontFamily: "Georgia, serif" };
    const s = await growUp(d, SB_CONTIG_SONG, o);
    expect(s < 36, `grew to ${s}pt`).toBeTruthy();
    noOverflow(d, "grown");
    expect(
      await layout(d, SB_CONTIG_SONG, {
        ...o,
        fontSize: s + LIMITS.fontSize.step,
      }),
    ).toBe(2);
  });

  it("continued list item not renumbered", async () => {
    const d = await makeFrame();
    await layout(
      d,
      SB_NESTED.replace(/^<ul>/, "<ol>").replace(/<\/ul>$/, "</ol>"),
      { ...DEFAULTS, fontFamily: "serif" },
    );
    const parts = [...d.querySelectorAll(".content > ol")];
    expect(parts.length > 1, "outer list not split").toBeTruthy();
    const cont = parts[1].firstElementChild;
    expect(
      getComputedStyle(cont).listStyleType,
      "continued item shows a marker",
    ).toBe("none");
    const last = parts[parts.length - 1].lastElementChild;
    expect(last.textContent.trim()).toBe("After");
    expect(
      Number(parts[parts.length - 1].getAttribute("start")) +
        parts[parts.length - 1].children.length -
        1,
      "After keeps number 2",
    ).toBe(2);
  });

  it("task ref link not printed", async () => {
    const d = await makeFrame();
    await layout(d, SB_TASK, { ...DEFAULTS, fontFamily: "serif" });
    const text = d.querySelector(".content").textContent;
    expect(!text.includes("@130"), `task ref printed: ${text}`).toBeTruthy();
    expect(text.includes("task item"), "task text lost").toBeTruthy();
    expect(
      getComputedStyle(d.querySelector(".content li")).listStyleType,
      "task item shows a bullet",
    ).toBe("none");
  });

  it("page html sanitized", async () => {
    const d = await makeFrame();
    window.__printXss = 0;
    await layout(
      d,
      `<p>kept</p><img src="x" onerror="parent.__printXss++"><script>parent.__printXss++</script><iframe src="about:blank"></iframe>`,
      { ...DEFAULTS, fontFamily: "serif" },
    );
    await new Promise((r) => setTimeout(r, 50));
    const content = d.querySelector(".content");
    expect(window.__printXss, "page script ran").toBe(0);
    expect(
      !content.querySelector("[onerror], script, iframe"),
      "unsafe markup kept",
    ).toBeTruthy();
    expect(content.textContent.includes("kept"), "safe text lost").toBeTruthy();
  });

  it("big image scaled below title", async () => {
    const d = await makeFrame();
    await layout(d, BIG_IMG, {
      ...DEFAULTS,
      fontFamily: "serif",
      title: "A title",
    });
    const img = d.querySelector("img"),
      c = d.querySelector(".content");
    expect(
      img.getBoundingClientRect().bottom <=
        c.getBoundingClientRect().bottom + 1,
      "image clipped below the title",
    ).toBeTruthy();
  });

  it("fit down not disturbed by concurrent layout", async () => {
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
    expect(raced).toBe(alone);
  });
});
