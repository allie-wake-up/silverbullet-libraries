---
name: Library/allie-wake-up/Fonts/CommitMono
tags: meta/library
description: CommitMono, a neutral monospace font, to pick as your code font.
files:
- CommitMono/CommitMono-400-Italic.otf
- CommitMono/CommitMono-400-Regular.otf
- CommitMono/CommitMono-700-Italic.otf
- CommitMono/CommitMono-700-Regular.otf
- CommitMono/license.txt
---
**Commit Mono** is an anonymous and neutral coding font focused on creating a better reading experience. It is a project by Eigil Nikolajsen.

Installing this library adds CommitMono to the fonts in Configuration → Appearance. Choose it as the Code font there, or in [[Library/Config]] with `config.set("fonts.code", "CommitMono")`.

# License
CommitMono is licensed under the SIL Open Font License 1.1; the license text ships alongside the font files as `CommitMono/license.txt`. The files are byte for byte the project's own from https://commitmono.com/

# Implementation
```space-lua
config.set("fonts.available.commitmono", {
  name = "CommitMono",
  family = "CommitMono, ui-monospace, mono",
  kind = "mono",
  faces = {
    { src = "Library/allie-wake-up/Fonts/CommitMono/CommitMono-400-Regular.otf", weight = 400 },
    { src = "Library/allie-wake-up/Fonts/CommitMono/CommitMono-700-Regular.otf", weight = 700 },
    { src = "Library/allie-wake-up/Fonts/CommitMono/CommitMono-400-Italic.otf", weight = 400, style = "italic" },
    { src = "Library/allie-wake-up/Fonts/CommitMono/CommitMono-700-Italic.otf", weight = 700, style = "italic" },
  },
  license = "OFL-1.1",
})
```