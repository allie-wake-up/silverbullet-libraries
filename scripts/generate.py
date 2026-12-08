#!/usr/bin/env python3
"""Generate the Everforest theme pages for SilverBullet.

Palette from https://github.com/sainnhe/everforest/blob/master/palette.md
Copyright (c) 2019 sainnhe, MIT License.
Run from the repository root:  python3 scripts/generate.py
"""

from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
THEME_DIR = ROOT / "Library" / "allie-wake-up" / "Themes" / "Everforest"
PAGE_PREFIX = "Library/allie-wake-up/Themes/Everforest"

BACKGROUNDS = {
    "dark": {
        "hard": {
            "bg_dim": "#1E2326", "bg0": "#272E33", "bg1": "#2E383C", "bg2": "#374145",
            "bg3": "#414B50", "bg4": "#495156", "bg5": "#4F5B58",
            "bg_red": "#493B40", "bg_yellow": "#45443C", "bg_green": "#3C4841",
            "bg_blue": "#384B55", "bg_purple": "#463F48", "bg_visual": "#4C3743",
        },
        "medium": {
            "bg_dim": "#232A2E", "bg0": "#2D353B", "bg1": "#343F44", "bg2": "#3D484D",
            "bg3": "#475258", "bg4": "#4F585E", "bg5": "#56635F",
            "bg_red": "#514045", "bg_yellow": "#4D4C43", "bg_green": "#425047",
            "bg_blue": "#3A515D", "bg_purple": "#4A444E", "bg_visual": "#543A48",
        },
        "soft": {
            "bg_dim": "#293136", "bg0": "#333C43", "bg1": "#3A464C", "bg2": "#434F55",
            "bg3": "#4D5960", "bg4": "#555F66", "bg5": "#5D6B66",
            "bg_red": "#59464C", "bg_yellow": "#55544A", "bg_green": "#48584E",
            "bg_blue": "#3F5865", "bg_purple": "#4E4953", "bg_visual": "#5C3F4F",
        },
    },
    "light": {
        "hard": {
            "bg_dim": "#F2EFDF", "bg0": "#FFFBEF", "bg1": "#F8F5E4", "bg2": "#F2EFDF",
            "bg3": "#EDEADA", "bg4": "#E8E5D5", "bg5": "#BEC5B2",
            "bg_red": "#FFE7DE", "bg_yellow": "#FEF2D5", "bg_green": "#F3F5D9",
            "bg_blue": "#ECF5ED", "bg_purple": "#FCECED", "bg_visual": "#F0F2D4",
        },
        "medium": {
            "bg_dim": "#EFEBD4", "bg0": "#FDF6E3", "bg1": "#F4F0D9", "bg2": "#EFEBD4",
            "bg3": "#E6E2CC", "bg4": "#E0DCC7", "bg5": "#BDC3AF",
            "bg_red": "#FDE3DA", "bg_yellow": "#FAEDCD", "bg_green": "#F0F1D2",
            "bg_blue": "#E9F0E9", "bg_purple": "#FAE8E2", "bg_visual": "#EAEDC8",
        },
        "soft": {
            "bg_dim": "#E5DFC5", "bg0": "#F3EAD3", "bg1": "#EAE4CA", "bg2": "#E5DFC5",
            "bg3": "#DDD8BE", "bg4": "#D8D3BA", "bg5": "#B9C0AB",
            "bg_red": "#FADBD0", "bg_yellow": "#F1E4C5", "bg_green": "#E5E6C5",
            "bg_blue": "#E1E7DD", "bg_purple": "#F1DDD4", "bg_visual": "#E1E4BD",
        },
    },
}

FOREGROUNDS = {
    "dark": {
        "fg": "#D3C6AA", "red": "#E67E80", "orange": "#E69875", "yellow": "#DBBC7F",
        "green": "#A7C080", "aqua": "#83C092", "blue": "#7FBBB3", "purple": "#D699B6",
        "grey0": "#7A8478", "grey1": "#859289", "grey2": "#9DA9A0",
        "statusline1": "#A7C080", "statusline2": "#D3C6AA", "statusline3": "#E67E80",
    },
    "light": {
        "fg": "#5C6A72", "red": "#F85552", "orange": "#F57D26", "yellow": "#DFA000",
        "green": "#8DA101", "aqua": "#35A77C", "blue": "#3A94C5", "purple": "#DF69BA",
        "grey0": "#A6B0A0", "grey1": "#939F91", "grey2": "#829181",
        "statusline1": "#93B259", "statusline2": "#708089", "statusline3": "#E66868",
    },
}

PALETTE_ORDER = [
    "bg_dim", "bg0", "bg1", "bg2", "bg3", "bg4", "bg5",
    "bg_red", "bg_yellow", "bg_green", "bg_blue", "bg_purple", "bg_visual",
    "fg", "red", "orange", "yellow", "green", "aqua", "blue", "purple",
    "grey0", "grey1", "grey2",
    "statusline1", "statusline2", "statusline3",
]


def v(name: str) -> str:
    return f"var(--everforest-{name.replace('_', '-')})"


# SilverBullet variable -> value, in terms of the palette. Shared by all six.
MAPPING_COMMON = [
    ("Surfaces and text", [
        ("--root-background-color", v("bg0")),
        ("--root-color", v("fg")),
        ("--subtle-color", v("grey1")),
        ("--subtle-background-color", v("bg1")),
        ("--ui-surface-section-background-color", v("bg0")),
        ("--ui-surface-border-color", None),  # per scheme
    ]),
    ("Accent", [
        ("--ui-accent-color", v("green")),
        ("--ui-accent-contrast-color", v("bg0")),
    ]),
    ("Links and meta", [
        ("--link-color", v("green")),
        ("--link-missing-color", v("orange")),
        ("--link-invalid-color", v("red")),
        ("--meta-color", v("grey1")),
        ("--meta-subtle-color", v("grey0")),
        ("--highlight-color", f"color-mix(in srgb, {v('yellow')} 30%, transparent)"),
    ]),
    ("Tones", [
        ("--tone-success", v("green")),
        ("--tone-success-soft", v("bg_green")),
        ("--tone-warning", v("yellow")),
        ("--tone-warning-soft", v("bg_yellow")),
        ("--tone-danger", v("red")),
        ("--tone-danger-soft", v("bg_red")),
        ("--tone-info", v("blue")),
        ("--tone-info-soft", v("bg_blue")),
        ("--tone-neutral", v("grey2")),
        ("--tone-neutral-soft", v("bg2")),
        ("--tone-accent", v("green")),
        ("--tone-accent-soft", v("bg_green")),
    ]),
    ("Code (Everforest syntax colors)", [
        ("--editor-code-color", v("fg")),
        ("--editor-code-variable-color", v("blue")),
        ("--editor-code-typename-color", v("yellow")),
        ("--editor-code-string-color", v("aqua")),
        ("--editor-code-number-color", v("purple")),
        ("--editor-code-operator-color", v("orange")),
        ("--editor-code-atom-color", v("purple")),
        ("--editor-code-comment-color", v("grey1")),
    ]),
]

SCHEME_OVERRIDES = {
    # Borders: light bg3/bg4 are almost invisible on bg0, so the light themes use bg5.
    "dark": {"--ui-surface-border-color": v("bg2")},
    "light": {"--ui-surface-border-color": v("bg3")},
}

# Extra variables per scheme, appended after the common mapping.
SCHEME_EXTRAS = {
    "dark": [],
    "light": [],
}

CONTRASTS = ["hard", "medium", "soft"]
SCHEMES = ["dark", "light"]


def page_name(scheme: str, contrast: str) -> str:
    return f"{scheme.capitalize()} {contrast.capitalize()}"


def theme_page(scheme: str, contrast: str) -> str:
    other = "light" if scheme == "dark" else "dark"
    name = page_name(scheme, contrast)
    display = f"Everforest {name}"
    palette = {**BACKGROUNDS[scheme][contrast], **FOREGROUNDS[scheme]}

    lines = [
        "---",
        "tags: meta/theme",
        f"displayName: {display}",
        f"description: Everforest, {scheme} background at {contrast} contrast.",
        f"scheme: {scheme}",
        f'counterpart: "[[{PAGE_PREFIX}/{page_name(other, contrast)}]]"',
        "---",
        f"The {scheme} {contrast} variant of [[{PAGE_PREFIX}]]. "
        "Colors from the [Everforest palette](https://github.com/sainnhe/everforest), "
        "Copyright (c) 2019 sainnhe, MIT License. "
        f"Its counterpart is [[{PAGE_PREFIX}/{page_name(other, contrast)}]]. "
        "This page is generated by `scripts/generate.py`; edit that instead.",
        "",
        "```space-style",
        "html {",
        "  /* Everforest palette */",
    ]
    for key in PALETTE_ORDER:
        lines.append(f"  --everforest-{key.replace('_', '-')}: {palette[key]};")
    for section, entries in MAPPING_COMMON:
        lines.append("")
        lines.append(f"  /* {section} */")
        for var, value in entries:
            value = SCHEME_OVERRIDES[scheme].get(var, value)
            lines.append(f"  {var}: {value};")
    if SCHEME_EXTRAS[scheme]:
        lines.append("")
        lines.append("  /* Scheme adjustments */")
        for var, value in SCHEME_EXTRAS[scheme]:
            lines.append(f"  {var}: {value};")
    lines += ["}", "```", ""]
    return "\n".join(lines)


def library_page() -> str:
    files = [f"Everforest/{page_name(s, c)}.md" for s in SCHEMES for c in CONTRASTS]
    theme_list = "\n".join(
        f"* [[{PAGE_PREFIX}/{page_name(s, c)}|Everforest {page_name(s, c)}]]"
        for s in SCHEMES for c in CONTRASTS
    )
    return f"""---
name: {PAGE_PREFIX}
tags: meta/library
description: "Everforest, a green-based warm and soft color scheme, as six themes: dark and light at hard, medium and soft contrast."
files:
{chr(10).join(f"- {f}" for f in files)}
---
**Everforest** is a green-based color scheme designed to be warm and soft, by [sainnhe](https://github.com/sainnhe/everforest). This library brings all six of its palettes to SilverBullet. The colors come from the [Everforest palette](https://github.com/sainnhe/everforest/blob/master/palette.md), Copyright (c) 2019 sainnhe, used under the [MIT License](https://github.com/sainnhe/everforest/blob/master/LICENSE).

{theme_list}

Pick one in Configuration → Appearance → Theme, or with ${{widgets.commandButton("Theme: Select")}}. ${{widgets.commandButton("Theme: Toggle Light/Dark")}} switches between the dark and light theme of the same contrast.

Every Everforest theme exposes its palette as CSS variables (`--everforest-bg0`, `--everforest-green`, `--everforest-bg-visual` and so on), so your own styles and widgets can use the active palette.

The styles below apply to all six themes: Everforest selection and tag colors, panels on the page background, Everforest scrollbars, picker rows whose icons and chips stay the same when selected, no browser focus ring around the editor, and selected items in the normal text color, `statusline1` for the "+ add attribute" button and picker hints, and `statusline2` for tags.

```space-style
:where(html[data-sb-theme^="{PAGE_PREFIX}/"]) {{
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
}}

/* "+ add attribute" button: statusline1 with bg0 text. */
:where(html[data-sb-theme^="{PAGE_PREFIX}/"]) :is(.sb-markdown-widget, .sb-lua-directive-block, .sb-lua-directive-inline) .sb-fm-add-attr {{
  background: var(--everforest-statusline1);
  color: var(--everforest-bg0);
}}

/* Tag chip remove "×": on hover, invert the pill (bg0 circle, statusline2 ×)
   instead of SilverBullet's bg_green circle, on which the bg0 × disappears. */
:where(html[data-sb-theme^="{PAGE_PREFIX}/"]) .sb-in-chip.sb-hashtag .sb-in-x:hover {{
  background: var(--everforest-bg0);
  color: var(--everforest-statusline2);
}}

/* CodeMirror makes .cm-scroller focusable but never styles its focus ring. */
:where(html[data-sb-theme^="{PAGE_PREFIX}/"]) .cm-scroller:focus-visible {{
  outline: none;
}}

```
"""


def main() -> None:
    THEME_DIR.mkdir(parents=True, exist_ok=True)
    (ROOT / "Library" / "allie-wake-up" / "Themes" / "Everforest.md").write_text(library_page())
    for s in SCHEMES:
        for c in CONTRASTS:
            (THEME_DIR / f"{page_name(s, c)}.md").write_text(theme_page(s, c))
    print("Generated 1 library page and 6 theme pages.")


if __name__ == "__main__":
    main()
