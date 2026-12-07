// Print dialog behaviour for the Library/allie-wake-up/Print library.
// The markup is dialog.html, next to this file; this module loads it, fills
// it in and wires up the controls. The page layout itself is engine.js.

import {
  LIMITS,
  normalizeOptions,
  clampStep,
  titleFromPageName,
  frameHtml,
  layout,
  fitDown,
  growUp,
  fontFaceCss,
  createScheduler,
  printFrame,
} from "./engine.js";

let markup = null;

async function loadMarkup() {
  if (markup === null) {
    const res = await fetch(new URL("./dialog.html", import.meta.url));
    if (!res.ok) throw new Error(`Print: couldn't load dialog.html (${res.status})`);
    markup = await res.text();
  }
  return markup;
}

// The Font menu: fonts.available sorted by name, plus a free-form CSS family
// from the configuration if that's what the current value is.
export function fontChoices(fonts, current) {
  const list = Object.entries(fonts || {})
    .filter(([, entry]) => entry && entry.family)
    .map(([key, entry]) => ({ key, name: String(entry.name || key) }))
    .sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
  if (current && !list.some((f) => f.key === current)) list.unshift({ key: current, name: current });
  return list;
}

// Build the dialog and return its root element (.print-root). The preview
// lays itself out once the element is in the document.
//   html      the rendered page
//   pageName  for the optional title
//   options   the configured defaults (normalized and clamped here)
//   fonts     fonts.available
//   mainDoc   the document whose stylesheets hold bundled @font-face rules
//   print     called with the frame's window to print (tests replace it)
export async function createDialog({ html, pageName, options, fonts = {}, mainDoc = document, print = printFrame }) {
  const template = mainDoc.createElement("template");
  template.innerHTML = await loadMarkup();
  // Import out of the template's inert document, so the frame loads normally.
  const root = mainDoc.importNode(template.content.querySelector(".print-root"), true);
  const find = (selector) => root.querySelector(selector);
  const frame = find(".print-frame");
  const fitButton = find("[data-action=fit]");
  const growButton = find("[data-action=grow]");

  const state = normalizeOptions(options);
  const schedule = createScheduler(layout);
  const pending = new Set(); // layouts, fits and prints still running
  let frameReady = false;
  let resizing = false;

  // Keep a promise in `pending` until it settles.
  function track(promise) {
    pending.add(promise);
    const done = () => pending.delete(promise);
    promise.then(done, done);
    return promise;
  }

  // ---- Showing the state in the controls ----

  function showState() {
    for (const row of root.querySelectorAll("[data-stepper]")) {
      const key = row.dataset.stepper;
      const range = row.querySelector(".print-range");
      const limit = LIMITS[key];
      range.value = String(state[key]);
      // How far along the slider is, for the filled part of its track.
      range.style.setProperty("--print-fill", (100 * (state[key] - limit.min) / (limit.max - limit.min)) + "%");
      row.querySelector(".print-value").textContent = state[key].toFixed(Number(row.dataset.decimals)) + row.dataset.unit;
    }
    for (const select of root.querySelectorAll("select[name]")) select.value = String(state[select.name]);
    find("input[name=showTitle]").checked = state.showTitle;
  }

  function showPageCount(pages) {
    fitButton.hidden = pages !== 2;
    growButton.hidden = pages !== 1;
  }

  // ---- Laying out the preview ----

  const fontCache = new Map();
  function fontFor(key) {
    if (!fontCache.has(key)) {
      const entry = fonts[key];
      fontCache.set(key, entry && entry.family
        ? { family: entry.family, css: fontFaceCss(mainDoc, entry) }
        : { family: key, css: "" }); // a free-form CSS family
    }
    return fontCache.get(key);
  }

  function layoutOptions() {
    const font = fontFor(state.font);
    const rootStyle = mainDoc.defaultView.getComputedStyle(mainDoc.documentElement);
    return {
      ...state,
      fontFamily: font.family,
      fontCss: font.css,
      title: state.showTitle ? titleFromPageName(pageName) : undefined,
      background: rootStyle.getPropertyValue("--root-background-color").trim(),
    };
  }

  // The frame is its own document, so it doesn't inherit the page's
  // scrollbar look: copy the theme's scrollbar color and the light/dark
  // color scheme (which draws the native scrollbars when a theme sets no color).
  function matchScrollbar() {
    const page = mainDoc.defaultView.getComputedStyle(frame);
    const frameRoot = frame.contentDocument.documentElement.style;
    frameRoot.scrollbarColor = page.scrollbarColor;
    frameRoot.colorScheme = page.colorScheme;
  }

  function relayout() {
    if (!frameReady) return Promise.resolve();
    matchScrollbar();
    return track(schedule(frame.contentDocument, html, layoutOptions()).then(showPageCount));
  }

  function set(key, value) {
    state[key] = value;
    showState();
    return relayout();
  }

  // Fit and grow change only the font size, as if − or + were pressed.
  function resize(fn) {
    if (resizing || !frameReady) return;
    resizing = true;
    track(fn(frame.contentDocument, html, layoutOptions())
      .then((size) => set("fontSize", size))
      .finally(() => { resizing = false; }));
  }

  // ---- Wiring up the controls ----

  for (const row of root.querySelectorAll("[data-stepper]")) {
    const key = row.dataset.stepper;
    const limit = LIMITS[key];
    const range = row.querySelector(".print-range");
    Object.assign(range, { min: limit.min, max: limit.max, step: limit.step });
    range.addEventListener("input", () => set(key, clampStep(Number(range.value), limit)));
    for (const button of row.querySelectorAll("[data-step]")) {
      button.addEventListener("click", () =>
        set(key, clampStep(state[key] + Number(button.dataset.step) * limit.step, limit)));
    }
  }

  const fontSelect = find("select[name=font]");
  for (const font of fontChoices(fonts, state.font)) {
    fontSelect.append(new Option(font.name, font.key)); // text, never HTML
  }

  find("select[name=columns]").addEventListener("change", (e) => set("columns", Number(e.target.value)));
  fontSelect.addEventListener("change", (e) => set("font", e.target.value));
  find("select[name=paper]").addEventListener("change", (e) => set("paper", e.target.value));
  find("input[name=showTitle]").addEventListener("change", (e) => set("showTitle", e.target.checked));

  fitButton.addEventListener("click", () => resize(fitDown));
  growButton.addEventListener("click", () => resize(growUp));
  find("[data-action=print]").addEventListener("click", () => track(
    // Finish any pending layout, fit or grow first, so the print is complete.
    Promise.allSettled([...pending]).then(relayout).then(() => print(frame.contentWindow)),
  ));

  // The frame's document is written once and never reloaded.
  const loaded = new Promise((resolve) => frame.addEventListener("load", () => {
    frameReady = true;
    relayout();
    resolve();
  }, { once: true }));
  frame.srcdoc = frameHtml();
  showState();

  root.printDialog = {
    // Resolves once the frame has loaded and nothing is pending (for tests).
    async settled() {
      await loaded;
      await Promise.resolve();
      while (pending.size) await Promise.allSettled([...pending]);
    },
  };
  return root;
}
