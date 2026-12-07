---
name: Library/allie-wake-up/Print
tags: meta/library
description: A print dialog with a live, paginated preview. Adjust font size, line height, margins, columns, font and paper, then print exactly what you see.
files:
- Print/dialog.html
- Print/engine.js
- Print/ui.js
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
The dialog's markup is `Print/dialog.html`; `Print/ui.js` fills it in and wires it up, and `Print/engine.js` lays the rendered page out inside a frame. That frame is both the preview and the document that gets printed. The Space Lua below reads the page and your configuration and opens the dialog; the styles after it use SilverBullet's theme variables.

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

printDialog = printDialog or {}

-- The dialog itself is plain JavaScript in Print/ui.js (with the page layout
-- in Print/engine.js). This side reads what only Space Lua can: the page,
-- the configuration and the rendered markdown.
function printDialog.module(name)
  printDialog._modules = printDialog._modules or {}
  if not printDialog._modules[name] then
    printDialog._modules[name] = js.importFromSpace("Library/allie-wake-up/Print/" .. name .. ".js")
  end
  return printDialog._modules[name]
end

function printDialog.content()
  local pageName = editor.getCurrentPage()
  if not pageName then
    return dom.div { class = "print-empty", dom.text("Open a page to print.") }
  end
  local engine = printDialog.module("engine")
  local text = engine.resolveImagePaths(engine.stripFrontmatter(editor.getText()), pageName)
  return printDialog.module("ui").createDialog(js.tojs({
    html = markdown.markdownToHtml(text, { expand = true }),
    pageName = pageName,
    options = config.get("print", {}),
    fonts = config.get("fonts.available", {}),
  }))
end

view.define {
  name = "print.preview",
  title = "Print",
  command = "Print: Page",
  dock = "modal",
  content = printDialog.content,
}
```

```space-style
/* Widen the modal for the print dialog, the way the Workbench does, and size
   it from the space around it rather than from 100vh. */
.sb-modal.sb-modal-centered:has(.print-root) {
  /* Start below the top bar like SilverBullet's own modals: in the desktop app
     the top bar is a window drag region, which would swallow clicks on ✕. */
  top: calc(var(--sb-top-height, 55px) + var(--sb-standalone-top-offset, 0px) + 8px) !important;
  bottom: 16px !important;
  height: auto !important;
  max-height: none !important;
  -webkit-app-region: no-drag;
}
/* Leave the editor's bottom panel (vim's status line) visible below the dialog. */
html:has(.cm-panels-bottom) .sb-modal.sb-modal-centered:has(.print-root) {
  bottom: 40px !important;
}
@media (min-width: 601px) {
  .sb-modal.sb-modal-centered:has(.print-root) {
    width: min(1300px, 96vw);
    max-width: none;
  }
}
.sb-nav-root-modal:has(.print-root) {
  box-sizing: border-box;
  height: 100%;
}
/* SilverBullet draws a search icon in every modal's header; this one has no search. */
.sb-nav-root-modal:has(.print-root) .sb-nav-header-row::before {
  display: none;
}
.sb-nav-root-modal:has(.print-root) .sb-nav-body {
  max-height: none !important;
  flex: 1 1 auto;
  min-height: 0;
  overflow: hidden;
}
.sb-nav-root-modal:has(.print-root) .sb-nav-content {
  height: 100%;
}

.print-root {
  display: flex;
  height: 100%;
  font-family: var(--ui-font);
  color: var(--modal-color);
}
.print-stage {
  flex: 1;
  min-width: 0;
  background: var(--root-background-color);
}
.print-frame {
  display: block;
  width: 100%;
  height: 100%;
  border: 0;
}
.print-side {
  width: 260px;
  flex-shrink: 0;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 14px;
  overflow-y: auto;
  background: var(--modal-background-color);
  color: var(--modal-color);
  border-left: 1px solid var(--modal-border-color);
}
.print-control {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.print-label {
  display: flex;
  justify-content: space-between;
  font-size: 0.85em;
  opacity: 0.85;
}
.print-value {
  font-variant-numeric: tabular-nums;
  font-weight: 600;
  opacity: 1;
}
.print-stepper {
  display: flex;
  align-items: center;
  gap: 6px;
}
/* The sliders, drawn the same in Chrome and Firefox from the theme's colors:
   the accent up to the value (--print-fill, kept by ui.js) and a faint
   text color after it, with an accent handle ringed in the dialog's background. */
.print-range {
  --print-track: color-mix(in srgb, var(--modal-color) 25%, transparent);
  -webkit-appearance: none;
  appearance: none;
  flex: 1;
  min-width: 0;
  height: 18px;
  margin: 0;
  background: transparent;
  cursor: pointer;
}
.print-range::-webkit-slider-runnable-track {
  height: 4px;
  border-radius: 2px;
  background: linear-gradient(to right,
    var(--ui-accent-color) var(--print-fill, 0%),
    var(--print-track) var(--print-fill, 0%));
}
.print-range::-moz-range-track {
  height: 4px;
  border-radius: 2px;
  background: var(--print-track);
}
.print-range::-moz-range-progress {
  height: 4px;
  border-radius: 2px;
  background: var(--ui-accent-color);
}
.print-range::-webkit-slider-thumb {
  -webkit-appearance: none;
  width: 14px;
  height: 14px;
  margin-top: -5px;
  border-radius: 50%;
  background: var(--ui-accent-color);
  border: 2px solid var(--modal-background-color);
  box-shadow: 0 0 0 1px var(--ui-accent-color);
  box-sizing: border-box;
}
.print-range::-moz-range-thumb {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: var(--ui-accent-color);
  border: 2px solid var(--modal-background-color);
  box-shadow: 0 0 0 1px var(--ui-accent-color);
  box-sizing: border-box;
}
.print-range:focus-visible {
  outline: none;
}
.print-range:focus-visible::-webkit-slider-thumb {
  box-shadow: 0 0 0 1px var(--ui-accent-color), 0 0 0 4px var(--tone-accent-soft, transparent);
}
.print-range:focus-visible::-moz-range-thumb {
  box-shadow: 0 0 0 1px var(--ui-accent-color), 0 0 0 4px var(--tone-accent-soft, transparent);
}
/* Buttons, selects and the checkbox are SilverBullet's sb-* components;
   these only size and place them. */
.print-side .print-step {
  width: 26px;
  height: 26px;
  padding: 0;
  flex-shrink: 0;
  font-size: 15px;
  line-height: 1;
}
.print-select {
  width: 100%;
}
.print-check {
  display: flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
}
.print-primary {
  margin-top: auto;
}
.print-empty {
  padding: 24px;
}

@media (max-width: 600px) {
  /* The preview and the sidebar stack, so let the dialog scroll to Print. */
  .sb-nav-root-modal:has(.print-root) .sb-nav-body {
    overflow-y: auto;
  }
  .print-root {
    flex-direction: column;
    height: auto;
  }
  .print-stage {
    min-height: 60vh;
  }
  .print-side {
    width: 100%;
    border-left: 0;
    border-top: 1px solid var(--modal-border-color);
    overflow: visible;
  }
}
```
