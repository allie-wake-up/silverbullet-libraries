---
name: Library/allie-wake-up/Print/PLUG
tags: meta/library
description: A print dialog with a live, paginated preview. Adjust font size, line height, margins, columns, font and paper, then print exactly what you see.
files:
- print.plug.js
---
**Print** adds a print dialog to SilverBullet. It shows the current page as real sheets of paper, with the page breaks where they will fall, and a sidebar to adjust how it looks. What you see in the preview is exactly what gets printed: the same breaks, the same font, and no SilverBullet interface.

# Using it
Run **Print: Page** from the command palette (it has no key binding; add one in your configuration if you like). The dialog opens with your default settings:

* **Font size**, **Line height** and **Margins**: drag the slider, or use − and + to move one step (1pt, 0.05 and 0.1in).
* **Columns**: 1 or 2.
* **Font**: any font in Configuration → Appearance, including fonts added by libraries.
* **Paper**: Letter, A4 or Legal.
* **Show title**: prints the page's name above page 1.
* **Shrink to fit 1 page** appears when the preview is 2 pages, and lowers the font size until it fits on one.
* **Grow to fill page** appears when the preview is 1 page, and raises the font size as far as it can while staying on one page.
* **Print** opens your browser's print dialog for the preview. Leave the browser's margin setting at Default: the margins above are already part of each page.

Press Escape or the ✕ to close the dialog. Changes made in the dialog are not saved; every print starts from your defaults.

**Firefox:** if your printout has a date, title or URL at the top and bottom of each sheet, untick **Print headers and footers** in Firefox's print dialog (under "More settings"). Firefox remembers it from then on.

# Defaults
Set your defaults in Configuration → **Print**, or in [[Library/Config]]:

```lua
config.set("print.fontSize", 14)     -- 6 to 36 (pt)
config.set("print.lineHeight", 1.4)  -- 1.00 to 2.50
config.set("print.margin", 0.5)      -- 0.20 to 2.00 (in)
config.set("print.columns", "2")     -- "1" or "2"
config.set("print.font", "lora")     -- a key from fonts.available, or a CSS font family
config.set("print.paper", "a4")      -- "letter", "a4" or "legal"
config.set("print.showTitle", true)
```

Values outside the ranges are brought back to the nearest limit.

# Implementation
Print is a plug, `print.plug.js`, built from the TypeScript and Preact source next to this page:

* `src/` runs in the plug's worker. It reads the open page and your configuration, renders the page, and hands both to the dialog.
* `ui/` is the dialog, in Preact. `ui/engine.ts` lays the rendered page out inside a frame, which is both the preview and the document that gets printed.

Build it from the repository root with `npm install` and `npm run build`; `npm test` runs the tests. The configuration below is Space Lua, because a plug can't declare configuration.

```space-lua
config.defineCategory {
  name = "Print",
  description = "Defaults for the Print dialog.",
  priority = 0,
}

config.define("print", {
  type = "object",
  properties = {
    fontSize = { type = "number", default = 12, ui = { category = "Print", label = "Font size (pt)" } },
    lineHeight = { type = "number", default = 1.35, ui = { category = "Print", label = "Line height" } },
    margin = { type = "number", default = 0.6, ui = { category = "Print", label = "Margins (in)" } },
    columns = { type = "string", enum = { "1", "2" }, default = "1", ui = { category = "Print", label = "Columns" } },
    font = { type = "string", default = "system-serif", ui = { category = "Print", label = "Font", font = "editor" } },
    paper = { type = "string", enum = { "letter", "a4", "legal" }, default = "letter", ui = { category = "Print", label = "Paper size" } },
    showTitle = { type = "boolean", default = false, ui = { category = "Print", label = "Show title" } },
  },
})
```

The styles below fit SilverBullet's modal to the dialog. The dialog marks its modal with `print-modal` while it's open, so they apply to Print only.

```space-style
/* Start below the top bar, as SilverBullet's other modals do: in SilverBullet
   Desktop the top bar is a window drag region, which swallows clicks on ✕.
   Size from the space around the modal rather than the window height, so
   Print is never cut off. The :has() matches SilverBullet's own large-modal
   rule, so these win over it. */
.sb-modal.sb-modal-centered.print-modal:has(.sb-panel-view[data-modal-size]) {
  top: calc(var(--sb-top-height, 55px) + var(--sb-standalone-top-offset, 0px) + 8px) !important;
  bottom: 16px !important;
  height: auto !important;
  max-height: none !important;
  -webkit-app-region: no-drag;
}
/* Leave the editor's bottom panel (vim's status line) visible below it. */
html:has(.cm-panels-bottom) .sb-modal.sb-modal-centered.print-modal:has(.sb-panel-view[data-modal-size]) {
  bottom: 40px !important;
}
.sb-modal.print-modal .sb-nav-root-modal.sb-nav-root-native:has(.sb-panel-view[data-modal-size]) {
  box-sizing: border-box;
  height: 100% !important;
}
/* SilverBullet draws a search icon in every modal's header; this one has no search. */
.sb-modal.print-modal .sb-nav-header-row::before {
  display: none;
}
```
