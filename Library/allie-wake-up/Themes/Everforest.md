---
name: Library/allie-wake-up/Themes/Everforest
tags: meta/library
description: "Everforest, a green-based warm and soft color scheme, as six themes: dark and light at hard, medium and soft contrast."
files:
- Everforest/Dark Hard.md
- Everforest/Dark Medium.md
- Everforest/Dark Soft.md
- Everforest/Light Hard.md
- Everforest/Light Medium.md
- Everforest/Light Soft.md
---
**Everforest** is a green-based color scheme designed to be warm and soft, by [sainnhe](https://github.com/sainnhe/everforest). This library brings all six of its palettes to SilverBullet. The colors come from the [Everforest palette](https://github.com/sainnhe/everforest/blob/master/palette.md), Copyright (c) 2019 sainnhe, used under the [MIT License](https://github.com/sainnhe/everforest/blob/master/LICENSE).

![Everforest Dark Medium](./Everforest/screenshots/dark-medium.png)

![Everforest Light Medium](./Everforest/screenshots/light-medium.png)

# Installation

Run **Library: Install** with this library's URI:

```
github:allie-wake-up/silverbullet-libraries@main/Library/allie-wake-up/Themes/Everforest.md
```

# Themes

* [[Library/allie-wake-up/Themes/Everforest/Dark Hard|Everforest Dark Hard]]
* [[Library/allie-wake-up/Themes/Everforest/Dark Medium|Everforest Dark Medium]]
* [[Library/allie-wake-up/Themes/Everforest/Dark Soft|Everforest Dark Soft]]
* [[Library/allie-wake-up/Themes/Everforest/Light Hard|Everforest Light Hard]]
* [[Library/allie-wake-up/Themes/Everforest/Light Medium|Everforest Light Medium]]
* [[Library/allie-wake-up/Themes/Everforest/Light Soft|Everforest Light Soft]]

Pick one in Configuration → Appearance → Theme, or with ${widgets.commandButton("Theme: Select")}. ${widgets.commandButton("Theme: Toggle Light/Dark")} switches between the dark and light theme of the same contrast.

Every Everforest theme exposes its palette as CSS variables (`--everforest-bg0`, `--everforest-green`, `--everforest-bg-visual` and so on), so your own styles and widgets can use the active palette.

# Implementation

The styles below apply to all six themes: Everforest selection and tag colors, panels on the page background, Everforest scrollbars, picker rows whose icons and chips stay the same when selected, no browser focus ring around the editor, and selected items in the normal text color, `statusline1` for the "+ add attribute" button and picker hints, and `statusline2` for tags.

```space-style
:where(html[data-sb-theme^="Library/allie-wake-up/Themes/Everforest/"]) {
  --editor-selection-background-color: var(--everforest-bg-visual);
  --editor-caret-color: var(--everforest-fg);
  --editor-heading-meta-color: var(--everforest-grey0);
  --editor-list-bullet-color: var(--everforest-grey1);
  --editor-task-marker-color: var(--everforest-grey1);
  --editor-blockquote-border-color: var(--everforest-bg5);
  --editor-blockquote-color: var(--everforest-grey2);

  /* Tags: statusline2 pills with bg0 text */
  --editor-hashtag-background-color: var(--everforest-statusline2);
  --editor-hashtag-color: var(--everforest-bg0);
  --editor-page-var-tag-background-color: var(--everforest-statusline2);
  --editor-page-var-tag-color: var(--everforest-bg0);

  /* Hint chips in pickers ("page" in the add-attribute picker, "Create"):
     statusline1 with bg0 text, matching the "+ add attribute" button */
  --modal-hint-background-color: var(--everforest-statusline1);
  --modal-hint-color: var(--everforest-bg0);

  --editor-widget-background-color: var(--everforest-bg1);
  --editor-table-head-background-color: var(--everforest-bg2);
  --editor-table-even-background-color: var(--everforest-bg1);
  --editor-ruler-color: var(--everforest-bg4);

  --modal-background-color: var(--everforest-bg1);
  /* Selected items (Workbench and sidebar trees) keep the normal text color on
     the green highlight; green text on bg_green is too hard to read. */
  --modal-selected-option-color: var(--everforest-green);
  --modal-selected-option-background-color: var(--everforest-bg2);
  --modal-selected-option-description-color: var(--everforest-grey2);
  --panel-background-color: var(--everforest-bg-dim);
  --editor-panels-bottom-background-color: var(--everforest-bg0);
  --notification-info-background-color: var(--everforest-bg1);
  --notification-warning-background-color: var(--everforest-bg1);
  --notification-error-background-color: var(--everforest-bg1);

  /* Scrollbars: inherited, so this reaches the editor, panels and modals */
  scrollbar-color: var(--everforest-bg5) transparent;
}

/* "+ add attribute" button: statusline1 with bg0 text. */
:where(html[data-sb-theme^="Library/allie-wake-up/Themes/Everforest/"]) :is(.sb-markdown-widget, .sb-lua-directive-block, .sb-lua-directive-inline) .sb-fm-add-attr {
  background: var(--everforest-statusline1);
  color: var(--everforest-bg0);
}

/* Tag chip remove "×": on hover, invert the pill (bg0 circle, statusline2 ×)
   instead of SilverBullet's bg_green circle, on which the bg0 × disappears. */
:where(html[data-sb-theme^="Library/allie-wake-up/Themes/Everforest/"]) .sb-in-chip.sb-hashtag .sb-in-x:hover {
  background: var(--everforest-bg0);
  color: var(--everforest-statusline2);
}

/* CodeMirror makes .cm-scroller focusable but never styles its focus ring. */
:where(html[data-sb-theme^="Library/allie-wake-up/Themes/Everforest/"]) .cm-scroller:focus-visible {
  outline: none;
}

```
