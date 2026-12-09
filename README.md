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
* [CommitMono](Library/allie-wake-up/Fonts/CommitMono.md): a neutral monospace
  font for the code font. Adds it to Configuration → Appearance; SIL Open Font
  License, files included.
  `github:allie-wake-up/silverbullet-libraries@main/Library/allie-wake-up/Fonts/CommitMono.md`
* [Everforest](Library/allie-wake-up/Themes/Everforest.md): the Everforest
  color scheme as six themes, dark and light at hard, medium and soft contrast.
  Pick one in Configuration → Appearance → Theme.
  `github:allie-wake-up/silverbullet-libraries@main/Library/allie-wake-up/Themes/Everforest.md`

# Building the Print plug

`Library/allie-wake-up/Print` is a SilverBullet plug written in TypeScript and
Preact. Its compiled `print.plug.js` is committed, so installing the library
needs no build. To change it, install [Node.js](https://nodejs.org/), then from
the repository root:

```shell
npm install
npm run build   # writes Library/allie-wake-up/Print/print.plug.js
npm test        # the engine and dialog tests, in headless Chromium
```

Commit the rebuilt `print.plug.js` along with the source. `npm run check:build`
confirms the committed plug matches a fresh build.

# License

Everything in this repository is licensed under the [MIT License](LICENSE),
except for font files. Each font is distributed under its own license, which
is included next to the font files (for example,
`Library/allie-wake-up/Fonts/CommitMono/license.txt`, SIL Open Font License 1.1).

## Credits

The Everforest themes use the color palette from
[sainnhe/everforest](https://github.com/sainnhe/everforest),
Copyright (c) 2019 sainnhe, also under the MIT License (see [LICENSE](LICENSE)).
