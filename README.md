---
pageDecoration:
  icon: sparkles
tags:
  - star
---
# Installation

Open **Workbench → Libraries** and add this repository:

```
github:allie-wake-up/silverbullet-libraries@main/Library/Repository/allie-wake-up.md
```

Then install any of the libraries below from the available libraries. You can
also install one directly with its URI, listed with each library.

# Available libraries

* [Print](Library/allie-wake-up/Print/PLUG.md): a print dialog with a live,
  paginated preview. Adjust font size, line height, paragraph spacing, margins,
  columns, font and paper, then print exactly what you see.
  `github:allie-wake-up/silverbullet-libraries@main/Library/allie-wake-up/Print/PLUG.md`
* [Files](Library/allie-wake-up/Files/PLUG.md): a keyboard-driven file browser
  in the style of nnn. Move through folders, open, create, rename, delete,
  select, copy and move pages, documents and folders; links follow moves.
  `github:allie-wake-up/silverbullet-libraries@main/Library/allie-wake-up/Files/PLUG.md`
* [Stars](Library/allie-wake-up/Stars.md): star pages with a `star` tag, jump to
  a starred page, and list your starred pages as links.
  `github:allie-wake-up/silverbullet-libraries@main/Library/allie-wake-up/Stars.md`
* [Timers](Library/allie-wake-up/Timers.md): a countdown or endless timer on any
  page. It keeps running while you visit other pages, sounds an alarm, and logs
  when it ran in the page's frontmatter.
  `github:allie-wake-up/silverbullet-libraries@main/Library/allie-wake-up/Timers.md`
* [CommitMono](Library/allie-wake-up/Fonts/CommitMono.md): a neutral monospace
  font for the code font. Adds it to Configuration → Appearance; SIL Open Font
  License, files included.
  `github:allie-wake-up/silverbullet-libraries@main/Library/allie-wake-up/Fonts/CommitMono.md`
* [Everforest](Library/allie-wake-up/Themes/Everforest.md): the Everforest
  color scheme as six themes, dark and light at hard, medium and soft contrast.
  Pick one in Configuration → Appearance → Theme.
  `github:allie-wake-up/silverbullet-libraries@main/Library/allie-wake-up/Themes/Everforest.md`

# Building the plugs

`Library/allie-wake-up/Print` and `Library/allie-wake-up/Files` are SilverBullet
plugs written in TypeScript and Preact. Their compiled `.plug.js` files are
committed, so installing a library needs no build. To change one, install
[Node.js](https://nodejs.org/), then from the repository root:

```shell
npm install
npm run build   # writes print.plug.js and files.plug.js
npm test        # the tests, some in headless Chromium
```

Commit the rebuilt `.plug.js` along with the source. `npm run check:build`
confirms the committed plugs match a fresh build.

Timers has no build. `npm run test:timers` installs it into a space named
`testing` and runs its tests there with SilverBullet's `sb` command. Set
`SB_SPACE` to use another space; the tests create and delete pages under `Spike/`.

# License

Everything in this repository is licensed under the [MIT License](LICENSE),
except for font files. Each font is distributed under its own license, which
is included next to the font files (for example,
`Library/allie-wake-up/Fonts/CommitMono/license.txt`, SIL Open Font License 1.1).

## Credits

The Everforest themes use the color palette from
[sainnhe/everforest](https://github.com/sainnhe/everforest),
Copyright (c) 2019 sainnhe, also under the MIT License (see [LICENSE](LICENSE)).
