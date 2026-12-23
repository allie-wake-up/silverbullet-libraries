// The Print layout engine. Plain DOM code with no SilverBullet APIs: it lays
// rendered HTML out into fixed-size pages inside a frame document, which is
// both the preview and the thing that gets printed.

import DOMPurify from "dompurify";
import {
  clampStep,
  DEFAULTS,
  LIMITS,
  normalizeOptions,
  PAPERS,
  type PrintOptions,
} from "./options.ts";

// What layout needs beyond the settings: the resolved font, its @font-face
// rules, the optional title, and the preview's background color.
export type LayoutOptions = Partial<PrintOptions> & {
  fontFamily?: string;
  fontCss?: string;
  title?: string;
  background?: string;
};

// A fonts.available entry.
export type FontEntry = {
  name?: string;
  family?: string;
  faces?: { src?: string; weight?: number | string; style?: string }[];
};

type Unit = Node[];
type Resolved = PrintOptions & { fontFamily?: string; background?: string };

// ---------------------------------------------------------------------------
// The frame document

const BASE_CSS = `
html, body { margin: 0; padding: 0; }
body { background: var(--print-bg, #808080); }
#pages {
  display: flex; flex-direction: column; align-items: center;
  gap: 24px; padding: 24px;
}
.page {
  box-sizing: border-box;
  width: var(--print-w); height: var(--print-h);
  padding: var(--print-margin);
  background: #fff; color: #000;
  color-scheme: light; /* paper is light even when the preview's scrollbars are dark */
  overflow: hidden; flex-shrink: 0;
  box-shadow: 0 2px 10px rgba(0, 0, 0, .45);
}
.content {
  height: var(--print-content-h);
  overflow: hidden;
  font-family: var(--print-font, serif);
  font-size: var(--print-font-size, 12pt);
  line-height: var(--print-line-height, 1.35);
  overflow-wrap: break-word;
}
.content.cols-2 { column-count: 2; column-gap: 0.3in; column-fill: auto; }
.content.cols-2 > .print-title { column-span: all; }
.content > :first-child { margin-top: 0; }
.content h1, .content h2, .content h3, .content h4, .content h5, .content h6 {
  line-height: 1.2; margin: .8em 0 .3em; font-weight: bold;
}
.content h1 { font-size: 1.8em; }
.content h2 { font-size: 1.4em; }
.content h3 { font-size: 1.2em; }
.content h4, .content h5, .content h6 { font-size: 1.05em; }
.content p { margin: 0 0 var(--print-paragraph-spacing, 1em); }
.content ul, .content ol { margin: 0 0 .6em; padding-left: 1.6em; }
.content li > ul, .content li > ol { margin-bottom: 0; }
.content blockquote { margin: 0 0 .6em; padding-left: .8em; border-left: 3px solid #bbb; }
.content a { color: inherit; text-decoration: none; }
.content pre, .content code {
  font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace; font-size: .9em;
}
.content code { border: 1px solid #ccc; border-radius: 3px; padding: 0 .2em; }
.content pre { border: 1px solid #ccc; border-radius: 3px; padding: .4em .6em; margin: 0 0 .6em; white-space: pre-wrap; }
.content pre code { border: 0; padding: 0; font-size: 1em; }
.content table { border-collapse: collapse; margin: 0 0 .6em; }
.content th, .content td { border: 1px solid #999; padding: .15em .4em; text-align: left; vertical-align: top; }
.content img { max-width: 100%; max-height: var(--print-content-h); }
.content hr { border: 0; border-top: 1px solid #999; margin: .6em 0; }
.content input[type="checkbox"] { margin: 0 .3em 0 0; vertical-align: middle; }
.content li:has(> input[type="checkbox"]), .content li:has(> .sb-task) { list-style: none; }
.content li.print-cont { list-style: none; }
.content li > p { margin: 0; }
.content blockquote > p:last-child { margin-bottom: 0; }
.content .hashtag, .content .sb-hashtag { color: inherit; background: none; }
@media print {
  html { color-scheme: light !important; }
  body { background: none; }
  #pages { display: block; gap: 0; padding: 0; }
  .page { box-shadow: none; break-after: page; }
  .page:last-child { break-after: auto; }
}
`;

export function frameHtml() {
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<style id="print-base">${BASE_CSS}</style>
<style id="print-page">@page { size: letter; margin: 0 }</style>
<style id="print-fonts"></style>
</head>
<body><div id="pages"></div></body>
</html>`;
}

const HEADING = /^H[1-6]$/;

function overflows(c: Element): boolean {
  return (
    c.scrollHeight > c.clientHeight + 1 || c.scrollWidth > c.clientWidth + 1
  );
}

function applyOptions(doc: Document, o: Resolved) {
  const paper = PAPERS[o.paper];
  const s = doc.documentElement.style;
  s.setProperty("--print-w", `${paper.w}in`);
  s.setProperty("--print-h", `${paper.h}in`);
  s.setProperty("--print-margin", `${o.margin}in`);
  s.setProperty(
    "--print-content-h",
    `${Number((paper.h - 2 * o.margin).toFixed(4))}in`,
  );
  s.setProperty("--print-font-size", `${o.fontSize}pt`);
  s.setProperty("--print-line-height", String(o.lineHeight));
  s.setProperty("--print-paragraph-spacing", `${o.paragraphSpacing}em`);
  s.setProperty("--print-font", o.fontFamily || "serif");
  if (o.background) {
    s.setProperty("--print-bg", o.background);
  } else {
    s.removeProperty("--print-bg");
  }
  doc.getElementById("print-page")!.textContent =
    `@page { size: ${paper.css}; margin: 0 }`;
}

// Top-level blocks of the source, with stray text wrapped in paragraphs.
const INLINE =
  /^(SPAN|A|B|I|EM|STRONG|CODE|IMG|BR|SMALL|SUB|SUP|MARK|S|U|INPUT|LABEL|KBD)$/;

// SilverBullet's markdownToHtml renders paragraphs as <span class="p"> with
// <br/> line breaks, separates blocks with top-level <br/>, and gives expanded
// tasks a link to their own task reference. Turn that into plain blocks.
function normalizeSource(root: HTMLElement) {
  const doc = root.ownerDocument;
  for (const span of [...root.querySelectorAll("span.p")]) {
    const p = doc.createElement("p");
    p.append(...span.childNodes);
    span.replaceWith(p);
  }
  for (const task of root.querySelectorAll(
    ".sb-task[data-external-task-ref]",
  )) {
    const ref = task.getAttribute("data-external-task-ref");
    for (const a of task.querySelectorAll(":scope > a.wiki-link")) {
      if (a.getAttribute("data-ref") !== ref) {
        continue;
      }
      const next = a.nextSibling;
      a.remove();
      if (next && next.nodeType === 3) {
        next.textContent = next.textContent!.replace(/^\s+/, "");
      }
    }
  }
}

// Top-level blocks of the source, with stray inline content wrapped in paragraphs.
function sourceBlocks(
  doc: Document,
  html: string,
  title?: string,
): HTMLElement[] {
  const src = doc.createElement("div");
  src.innerHTML = DOMPurify.sanitize(html || "");
  normalizeSource(src);
  const blocks: HTMLElement[] = [];
  if (title) {
    const h1 = doc.createElement("h1");
    h1.className = "print-title";
    h1.textContent = title;
    blocks.push(h1);
  }
  let loose: HTMLElement | null = null;
  for (const node of [...src.childNodes] as HTMLElement[]) {
    if (node.nodeType === 1 && node.tagName === "BR") {
      loose = null; // a block separator
    } else if (node.nodeType === 1 && !INLINE.test(node.tagName)) {
      loose = null;
      blocks.push(node);
    } else if (
      node.nodeType === 1 ||
      (node.nodeType === 3 && node.textContent!.trim() !== "")
    ) {
      if (!loose) {
        loose = doc.createElement("p");
        blocks.push(loose);
      }
      loose.append(node);
    }
  }
  return blocks;
}

// ---------------------------------------------------------------------------
// Splitting oversized blocks (rule 3)

const FITS = Symbol("fits");
type SplitResult = HTMLElement | typeof FITS | null;

function canSplit(block: Element): boolean {
  return /^(UL|OL|BLOCKQUOTE|LI|P|TABLE|PRE)$/.test(block.tagName);
}

// Containers worth splitting to fill the rest of a page, rather than moving whole.
function isContainer(el: Element): boolean {
  if (/^(UL|OL|BLOCKQUOTE|TABLE|PRE)$/.test(el.tagName)) {
    return true;
  }
  return (
    el.tagName === "LI" &&
    !!el.querySelector(
      ":scope > ul, :scope > ol, :scope > blockquote, :scope > pre, :scope > table",
    )
  );
}

function lineUnits(p: Element): Unit[] {
  // Groups of child nodes, each ending at (and including) a <br>.
  const units: Unit[] = [];
  let cur: Unit = [];
  for (const n of [...p.childNodes]) {
    cur.push(n);
    if (n.nodeType === 1 && (n as Element).tagName === "BR") {
      units.push(cur);
      cur = [];
    }
  }
  if (cur.length) {
    units.push(cur);
  }
  return units;
}

// Words (with their trailing space) and inline elements, for text with no line breaks.
function wordUnits(doc: Document, p: Element): Unit[] {
  const units: Unit[] = [];
  for (const n of [...p.childNodes]) {
    if (n.nodeType !== 3) {
      units.push([n]);
      continue;
    }
    for (const token of n.textContent!.match(/\s+|\S+\s*/g) || []) {
      const t = doc.createTextNode(token);
      if (/^\s/.test(token) && units.length) {
        units[units.length - 1].push(t);
      } else {
        units.push([t]);
      }
    }
  }
  return units;
}

// Each block element is a unit; runs of inline content form one unit.
// Whitespace stays with the unit before it, so no node is dropped.
function blockUnits(nodes: Node[]): Unit[] {
  const units: Unit[] = [];
  let run: Unit | null = null;
  for (const n of nodes) {
    if (n.nodeType === 1 && !INLINE.test((n as Element).tagName)) {
      units.push([n]);
      run = null;
    } else if (n.nodeType === 3 && n.textContent!.trim() === "") {
      if (units.length) {
        units[units.length - 1].push(n);
      } else {
        units.push((run = [n]));
      }
    } else {
      if (!run) {
        units.push((run = []));
      }
      run.push(n);
    }
  }
  return units;
}

// Where a block's units live: tbody for tables, code inside pre, else the block.
function targetOf(doc: Document, el: Element): Element {
  if (el.tagName === "TABLE") {
    let tbody = el.querySelector(":scope > tbody");
    if (!tbody) {
      tbody = doc.createElement("tbody");
      el.append(tbody);
    }
    return tbody;
  }
  if (el.tagName === "PRE") {
    return el.querySelector(":scope > code") || el;
  }
  return el;
}

// An empty copy of block (with a table's header and a pre's code element).
function emptyCopy(doc: Document, block: Element): HTMLElement {
  const copy = block.cloneNode(false) as HTMLElement;
  copy.removeAttribute("id");
  if (block.tagName === "TABLE") {
    const thead = block.querySelector(":scope > thead");
    if (thead) {
      copy.append(thead.cloneNode(true));
    }
  } else if (block.tagName === "PRE") {
    const code = block.querySelector(":scope > code");
    if (code) {
      copy.append(code.cloneNode(false));
    }
  }
  return copy;
}

function unitsOf(doc: Document, block: Element, words: boolean): Unit[] {
  const tag = block.tagName;
  if (tag === "P") {
    return words ? wordUnits(doc, block) : lineUnits(block);
  }
  if (tag === "TABLE") {
    const rows = [...block.children].flatMap((el): Node[] =>
      el.tagName === "TBODY"
        ? [...el.childNodes]
        : el.tagName === "TR"
          ? [el]
          : [],
    );
    return blockUnits(rows);
  }
  if (tag === "PRE") {
    // SilverBullet renders code lines with <br>; plain HTML uses newlines.
    const holder = targetOf(doc, block);
    if (holder.querySelector("br")) {
      return lineUnits(holder);
    }
    const lines = block.textContent!.replace(/\n$/, "").split("\n");
    return lines.map((line, i) => [
      doc.createTextNode(i < lines.length - 1 ? line + "\n" : line),
    ]);
  }
  return blockUnits([...block.childNodes]); // UL, OL, BLOCKQUOTE, LI
}

function olStart(el: Element): number {
  return el.hasAttribute("start") ? Number(el.getAttribute("start")) : 1;
}

function countItems(units: Unit[]): number {
  return units.filter((u) =>
    u.some((n) => n.nodeType === 1 && (n as Element).tagName === "LI"),
  ).length;
}

// Replace block (in content, overflowing) with its largest first part that
// fits. Returns the rest as a new block, FITS if the whole block fits after
// all, or null (block left untouched) if not even one unit fits.
// allowWords lets a paragraph break inside a line, for a fresh page only.
function splitInto(
  content: HTMLElement,
  block: HTMLElement,
  allowWords: boolean,
  words = false,
): SplitResult {
  const doc = content.ownerDocument;
  if (!canSplit(block)) {
    return null;
  }
  const units = unitsOf(doc, block, words);
  if (!units.length) {
    return null;
  }
  const part = emptyCopy(doc, block);
  const target = targetOf(doc, part);
  block.replaceWith(part);

  const restore = () => {
    part.replaceWith(block);
    if (block.tagName !== "PRE" || targetOf(doc, block).querySelector("br")) {
      targetOf(doc, block).replaceChildren(...units.flat());
    }
  };
  const fits = (n: number) => {
    target.replaceChildren();
    for (const u of units.slice(0, n)) {
      target.append(...u.map((x) => x.cloneNode(true)));
    }
    trimTrailingBreak(part);
    return !overflows(content);
  };

  // Gallop (1, 2, 4, ...) then binary-search, so the cost follows what fits
  // on one page rather than the size of the block.
  let good = 0;
  let bad = units.length + 1;
  for (let n = 1; ; n = Math.min(units.length, n * 2)) {
    if (fits(n)) {
      good = n;
      if (n === units.length) {
        break;
      }
    } else {
      bad = n;
      break;
    }
  }
  while (bad - good > 1) {
    const mid = Math.floor((good + bad) / 2);
    if (fits(mid)) {
      good = mid;
    } else {
      bad = mid;
    }
  }
  const lo = good;
  if (lo === units.length) {
    restore();
    return FITS;
  }

  // Split the next unit itself when it is a container (or nothing fits at all),
  // so a long nested list or quote fills the page instead of moving whole.
  const next = units[lo];
  const els = next.filter((n): n is HTMLElement => n.nodeType === 1);
  const el = els.length === 1 ? els[0] : null;
  if (el && canSplit(el) && (lo === 0 || isContainer(el))) {
    target.replaceChildren();
    for (const u of units.slice(0, lo + 1)) {
      target.append(...u);
    }
    const inner = splitInto(content, el, allowWords && lo === 0);
    if (inner && inner !== FITS) {
      const rest = emptyCopy(doc, block);
      const restTarget = targetOf(doc, rest);
      restTarget.append(inner);
      for (const u of units.slice(lo + 1)) {
        restTarget.append(...u);
      }
      if (inner.tagName === "LI") {
        inner.classList.add("print-cont");
      }
      if (block.tagName === "OL") {
        // The continued item keeps its own (hidden) number.
        rest.setAttribute(
          "start",
          String(olStart(block) + countItems(units.slice(0, lo))),
        );
      }
      return rest;
    }
  }

  if (lo === 0) {
    restore();
    if (allowWords && block.tagName === "P" && !words) {
      // Not even one line fits on an empty page: break the paragraph between words.
      return splitInto(content, block, allowWords, true);
    }
    return null;
  }

  target.replaceChildren();
  for (const u of units.slice(0, lo)) {
    target.append(...u);
  }
  trimTrailingBreak(part);
  const rest = emptyCopy(doc, block);
  const restTarget = targetOf(doc, rest);
  for (const u of units.slice(lo)) {
    restTarget.append(...u);
  }
  if (block.tagName === "OL") {
    rest.setAttribute(
      "start",
      String(olStart(block) + countItems(units.slice(0, lo))),
    );
  }
  return rest;
}

function trimTrailingBreak(part: Element) {
  if (part.tagName !== "P" && part.tagName !== "PRE") {
    return;
  }
  const holder = part.querySelector(":scope > code") || part;
  let last = holder.lastChild;
  while (last && last.nodeType === 3 && last.textContent!.trim() === "") {
    last = last.previousSibling;
  }
  if (last && last.nodeType === 1 && (last as Element).tagName === "BR") {
    (last as Element).remove();
  }
}

// An unsplittable block on a fresh page: scale an image down to the room left.
function scaleToFit(content: HTMLElement, block: HTMLElement) {
  const imgs =
    block.tagName === "IMG"
      ? [block as HTMLImageElement]
      : [...block.querySelectorAll("img")];
  const onlyImage =
    block.tagName === "IMG" ||
    (imgs.length === 1 && block.textContent!.trim() === "");
  if (!onlyImage) {
    return;
  }
  const img = imgs[0];
  // Everything on the page except the image itself: headings above it, margins.
  const room = content.clientHeight - (content.scrollHeight - img.offsetHeight);
  img.style.maxHeight = `${Math.max(20, room - 2)}px`;
  img.style.width = "auto";
  img.style.maxWidth = "100%";
}

// Wait (briefly) for images so their size is known when measuring.
function imagesReady(
  blocks: HTMLElement[],
  timeoutMs = 3000,
): Promise<unknown> {
  const imgs = blocks.flatMap((b) =>
    b.tagName === "IMG"
      ? [b as HTMLImageElement]
      : [...b.querySelectorAll("img")],
  );
  const pending = imgs
    .filter((i) => !i.complete)
    .map((i) => i.decode().catch(() => {}));
  if (!pending.length) {
    return Promise.resolve();
  }
  return Promise.race([
    Promise.all(pending),
    new Promise((r) => setTimeout(r, timeoutMs)),
  ]);
}

// One layout at a time per frame document: fit and grow run several layouts
// in a row, and an interleaved layout would swap #pages out from under them.
const locks = new WeakMap<Document, Promise<unknown>>();
function withLock<T>(doc: Document, fn: () => Promise<T>): Promise<T> {
  const prev = locks.get(doc) || Promise.resolve();
  const run = prev.then(fn, fn);
  locks.set(
    doc,
    run.catch(() => {}),
  );
  return run;
}

// Lay out html into pages in doc (a frameHtml() document). Returns the page count.
export function layout(
  doc: Document,
  html: string,
  opts: LayoutOptions,
): Promise<number> {
  return withLock(doc, () => layoutNow(doc, html, opts));
}

async function layoutNow(
  doc: Document,
  html: string,
  opts: LayoutOptions,
): Promise<number> {
  const o: Resolved = {
    ...normalizeOptions(opts),
    fontFamily: opts?.fontFamily,
    background: opts?.background,
  };
  const fontsEl = doc.getElementById("print-fonts")!;
  const fontCss = opts?.fontCss || "";
  if (fontsEl.textContent !== fontCss) {
    fontsEl.textContent = fontCss;
  }
  if (fontCss) {
    // Faces load lazily; ask for the ones the body text uses before measuring.
    const fam = primaryFamily(o.fontFamily);
    if (fam) {
      await Promise.all(
        ["", "bold ", "italic ", "italic bold "].map((v) =>
          doc.fonts.load(`${v}16px "${fam}"`).catch(() => {}),
        ),
      );
    }
    await doc.fonts.ready;
  }
  const queue = sourceBlocks(doc, html, opts?.title);
  await imagesReady(queue);

  // Nothing above awaits after this point, so the old pages stay visible until
  // the new ones are complete.
  applyOptions(doc, o);
  const pages = doc.createElement("div");
  pages.id = "pages";
  doc.getElementById("pages")!.replaceWith(pages);

  const newPage = () => {
    const page = doc.createElement("div");
    page.className = "page";
    const content = doc.createElement("div");
    content.className = o.columns === 2 ? "content cols-2" : "content";
    page.append(content);
    pages.append(page);
    return content;
  };

  let content = newPage();
  // A page is "fresh" when everything on it before the block is a heading.
  const fresh = (c: HTMLElement, block: HTMLElement) =>
    [...c.children].every((el) => el === block || HEADING.test(el.tagName));
  // Rests of split blocks always start a fresh page. They go straight to
  // splitInto, which measures only what fits, instead of laying out the
  // whole remainder just to find that it overflows.
  const continued = new WeakSet<HTMLElement>();
  const queueRest = (rest: HTMLElement) => {
    continued.add(rest);
    queue.unshift(rest);
  };
  while (queue.length) {
    const block = queue.shift()!;
    content.append(block);
    if (continued.has(block)) {
      const rest = splitInto(content, block, true);
      if (rest === FITS) {
        continue;
      }
      if (rest) {
        queueRest(rest);
        content = newPage();
      } else {
        scaleToFit(content, block);
      }
      continue;
    }
    if (!overflows(content)) {
      continue;
    }

    if (!fresh(content, block)) {
      // Rules 1 and 2: move the block, and any headings right before it, to a new page.
      block.remove();
      const carry: Element[] = [];
      while (
        content.lastElementChild &&
        HEADING.test(content.lastElementChild.tagName)
      ) {
        carry.unshift(content.lastElementChild);
        content.lastElementChild.remove();
      }
      const prev = content;
      content = newPage();
      content.append(...carry, block);
      if (!overflows(content)) {
        continue;
      }
      // Rule 3: the block doesn't fit even on an empty page. Start it on the
      // previous page instead, so that page isn't left half empty.
      if (canSplit(block)) {
        content.parentElement!.remove();
        content = prev;
        content.append(...carry, block);
        const rest = splitInto(content, block, false);
        if (rest === FITS) {
          continue;
        }
        if (rest) {
          queueRest(rest);
          content = newPage();
          continue;
        }
        // Not even one line fits after the existing content: back to a new page.
        content = newPage();
        content.append(...carry, block);
      }
    }

    // The block overflows a fresh page: split it, or scale it if it can't be split.
    const rest = splitInto(content, block, true);
    if (rest === FITS) {
      continue;
    }
    if (rest) {
      queueRest(rest);
      content = newPage();
    } else {
      scaleToFit(content, block);
    }
  }
  return pages.children.length;
}

// ---------------------------------------------------------------------------
// Fit and grow

// Largest size, stepping down from opts.fontSize, that lays out on 1 page;
// the minimum if none does. Leaves the frame laid out at the returned size.
export function fitDown(
  doc: Document,
  html: string,
  opts: LayoutOptions,
): Promise<number> {
  return withLock(doc, async () => {
    const { min, step } = LIMITS.fontSize;
    let size = clampStep(opts.fontSize, LIMITS.fontSize);
    if (Number.isNaN(size)) {
      size = DEFAULTS.fontSize;
    }
    for (;;) {
      const pages = await layoutNow(doc, html, { ...opts, fontSize: size });
      if (pages === 1 || size <= min) {
        return size;
      }
      size = clampStep(size - step, LIMITS.fontSize);
    }
  });
}

// Largest size, stepping up from opts.fontSize, that still lays out on 1 page,
// capped at the maximum. Leaves the frame laid out at the returned size.
export function growUp(
  doc: Document,
  html: string,
  opts: LayoutOptions,
): Promise<number> {
  return withLock(doc, async () => {
    const { max, step } = LIMITS.fontSize;
    let size = clampStep(opts.fontSize, LIMITS.fontSize);
    if (Number.isNaN(size)) {
      size = DEFAULTS.fontSize;
    }
    while (size < max) {
      const next = clampStep(size + step, LIMITS.fontSize);
      if ((await layoutNow(doc, html, { ...opts, fontSize: next })) > 1) {
        break;
      }
      size = next;
    }
    await layoutNow(doc, html, { ...opts, fontSize: size });
    return size;
  });
}

// ---------------------------------------------------------------------------
// Fonts

const FONT_FORMATS: Record<string, string> = {
  woff2: "woff2",
  woff: "woff",
  ttf: "truetype",
  otf: "opentype",
};

function primaryFamily(stack: string | null | undefined): string {
  return String(stack ?? "")
    .split(",")[0]
    .trim()
    .replace(/^['"]|['"]$/g, "");
}

function absolutizeUrls(cssText: string, base: string): string {
  return cssText.replace(
    /url\(\s*(['"]?)([^'")]+)\1\s*\)/g,
    (whole, _q, url: string) => {
      if (/^(data|blob):/i.test(url)) {
        return whole;
      }
      try {
        return `url("${new URL(url, base).href}")`;
      } catch {
        return whole;
      }
    },
  );
}

// @font-face CSS that makes `font` render inside the frame.
// Fonts with `faces` get rules for those space files, the way SilverBullet
// builds them (<base>.fs/<path>). Bundled fonts have no faces, so their rules
// are copied from the main document's stylesheets.
export function fontFaceCss(
  mainDoc: Document,
  font: FontEntry | undefined,
): string {
  const family = primaryFamily(font?.family);
  if (!family) {
    return "";
  }
  const base = mainDoc.baseURI.replace(/\/*$/, "/");
  if (Array.isArray(font!.faces) && font!.faces.length) {
    return font!.faces
      .filter((face) => typeof face?.src === "string")
      .map((face) => {
        const src = face.src!;
        const path = src.split("/").map(encodeURIComponent).join("/");
        const url = new URL(`.fs/${path}`, base).href;
        const ext = src.split(".").pop()!.toLowerCase();
        const format = FONT_FORMATS[ext]
          ? ` format("${FONT_FORMATS[ext]}")`
          : "";
        const weight =
          Number.isFinite(Number(face.weight)) && face.weight != null
            ? Number(face.weight)
            : 400;
        const style = face.style === "italic" ? "italic" : "normal";
        return `@font-face { font-family: "${family}"; src: url("${url}")${format}; font-weight: ${weight}; font-style: ${style}; }`;
      })
      .join("\n");
  }
  const rules: string[] = [];
  for (const sheet of mainDoc.styleSheets) {
    let cssRules;
    try {
      cssRules = sheet.cssRules;
    } catch {
      continue; // cross-origin
    }
    collectFontFaces(cssRules, family, sheet.href || mainDoc.baseURI, rules);
  }
  return rules.join("\n");
}

function collectFontFaces(
  cssRules: CSSRuleList,
  family: string,
  base: string,
  out: string[],
) {
  for (const rule of cssRules) {
    if (rule.constructor.name === "CSSFontFaceRule" || rule.type === 5) {
      const fam = primaryFamily(
        (rule as CSSFontFaceRule).style.getPropertyValue("font-family"),
      );
      if (fam.toLowerCase() === family.toLowerCase()) {
        out.push(absolutizeUrls(rule.cssText, base));
      }
    } else if ((rule as CSSGroupingRule).cssRules) {
      collectFontFaces((rule as CSSGroupingRule).cssRules, family, base, out); // @media, @supports, @layer
    }
  }
}

// ---------------------------------------------------------------------------
// Scheduling and printing

// Coalesce calls into at most one run per animation frame, using the latest
// arguments. Every caller's promise settles with the run that included its call.
export function createScheduler<A extends unknown[], R>(
  fn: (...args: A) => Promise<R>,
): (...args: A) => Promise<R> {
  // Next animation frame, or a short timer when frames don't come (a
  // background tab, headless browsers), whichever is first.
  const frame = (cb: () => void) => {
    let done = false;
    const go = () => {
      if (done) {
        return;
      }
      done = true;
      cb();
    };
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(go);
    }
    setTimeout(go, 50);
  };
  let args: A | null = null;
  let waiters: { resolve: (r: R) => void; reject: (e: unknown) => void }[] = [];
  let scheduled = false;
  let running = false;

  const schedule = () => {
    if (scheduled || running || !waiters.length) {
      return;
    }
    scheduled = true;
    frame(run);
  };
  const run = async () => {
    scheduled = false;
    const mine = waiters;
    const runArgs = args;
    waiters = [];
    running = true;
    try {
      const result = await fn(...runArgs!);
      mine.forEach((w) => w.resolve(result));
    } catch (e) {
      mine.forEach((w) => w.reject(e));
    } finally {
      running = false;
      schedule();
    }
  };
  return (...callArgs: A) =>
    new Promise<R>((resolve, reject) => {
      args = callArgs;
      waiters.push({ resolve, reject });
      schedule();
    });
}

export function printFrame(win: Window) {
  win.focus();
  win.print();
}
