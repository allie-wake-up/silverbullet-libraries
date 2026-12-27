---
name: Library/allie-wake-up/Files/PLUG
tags: meta/library
description: A keyboard-driven file browser in the style of nnn. Move through folders, open, create, rename, delete, select, copy and move pages, documents and folders without touching the mouse.
files:
  - files.plug.js
---

**Files** is a file browser for your space, modeled on the terminal file manager [nnn](https://github.com/jarun/nnn). It lists the folder you're in, pages, documents and folders alike, and everything works from the keyboard.

# Using it

Run **Files: Browse** from the command palette (it has no key binding; add one in your configuration if you like). It opens in the context you were last in; the first time, that's context 1, in the folder of the page you're on with the cursor on that page. Press `?` in it, or click **? for help**, for this list (from a docked browser, it opens in a window of its own). In the help, `j` `k`, `PgUp` `PgDn`, `Ctrl-u` `Ctrl-d`, `g` and `G` scroll, `/` searches (`Enter` keeps the search, `Esc` clears it), and `q`, `Esc` or `?` closes it:

| Keys                            | Does                                                                         |
| ------------------------------- | ---------------------------------------------------------------------------- |
| `j` `k` `↓` `↑`                 | Move down, up                                                                |
| `g` `G` `Home` `End`            | First, last                                                                  |
| `PgUp` `PgDn` `Ctrl-u` `Ctrl-d` | Half a page up, down                                                         |
| `l` `→` `Enter`                 | Open the file, or go into the folder                                         |
| `h` `←` `Backspace`             | Go up to the parent folder                                                   |
| `~`                             | Go to the root of the space                                                  |
| `-`                             | Go back to the previous folder                                               |
| `/`                             | Filter the folder as you type: `Enter` keeps the filter, `Esc` clears it     |
| `Space`                         | Select or unselect, then move down                                           |
| `a` `A` `u`                     | Select all, invert the selection, unselect all                               |
| `n`                             | New: `Ideas` makes the page `Ideas.md`, `Ideas/` a folder, `data.csv` a file |
| `U`                             | Upload files into this folder: a name that's taken gets a copy's name        |
| `r` `F2`                        | Rename                                                                       |
| `x` `Delete`                    | Delete the selection, or the file under the cursor (asks y/N)                |
| `p`                             | Copy the selection into this folder                                          |
| `v`                             | Move the selection into this folder                                          |
| `t` then `n` `s` `t` `e` `r`    | Sort by name, size, time or extension; `r` reverses                          |
| `R` `Ctrl-l`                    | Refresh                                                                      |
| `1` `2` `3` `4`                 | Switch context; context 1 follows the open file                              |
| `q`                             | Close                                                                        |
| `Esc`                           | Back to the editor: closes the modal, but a docked browser stays open        |

The selection stays as you move between folders, as in nnn: select files in one folder, go to another, and press `p` or `v` to copy or move them there. A copy that would collide with an existing name is named `Name copy`, then `Name copy 2`, and so on.

**Contexts.** As in nnn, the browser has four contexts, `1` to `4` in its header, each in its own folder with its own cursor, filter and sort. The selection is shared, so you can select in one context and copy or move into another. Context 1, marked `1•`, always follows the file open in the editor: open a page with the page picker or a link and it goes to that page's folder, with the cursor on it. Contexts 2 to 4 stay where you leave them; one used for the first time starts where you are. The browser remembers its contexts, and which one you were in, when it closes, until SilverBullet reloads.

You can also click a row to put the cursor on it, click a name to open it, click a part of the path to go to that folder, click the sort to reverse it, and click a context's number to switch to it. While anything is selected, a circle shows left of each name: click it to select or unselect that row. Deleting asks first, with buttons to click or `y` to press.

Right-click a file or folder to rename it, select or unselect it, select or unselect all, or delete it. With a selection there are two deletes: **Delete this file** (or **folder**) deletes only the one you clicked, and **Delete selected** deletes the whole selection, wherever it is. Right-click anywhere else, such as the empty space below the files or the path, to select all or, with a selection, to move or copy it into the folder you're in, unselect all, or delete it.

**On a phone or tablet** the text is bigger and the rows taller. Tap a row to open it. Long-press a row to select it. While anything is selected, a circle shows left of each name: a tap on a file selects or unselects it, a tap on a folder still goes into it, so you can take the selection where you want it, and a tap on a folder's circle selects the folder instead. The status bar is an **Actions** button. With nothing selected, it makes a new file or folder here, or uploads a file into the folder you're in (from your files or the camera). With a selection, it moves or copies the selection into the folder you're in, renames it (one item), deletes it, selects all or unselects all.

**Where it shows.** It opens in the left sidebar. Use the placement button in its header, as with SilverBullet's own views, to move it to the right sidebar, the bottom panel or a modal window instead. Docked, it stays open (unless you set **Close the docked browser on open**, below): opening a file and `Esc` hand the keyboard back to the editor, **Files: Browse** gives it the keyboard again, and `q` closes it. In a narrow sidebar the time and size columns make way for the names.

**Icons.** A page shows its own icon, set with `pageDecoration.icon` as for the rest of SilverBullet; otherwise pages, folders, images and other documents get SilverBullet's default icons for them. The `/` at the start of the path shows the icon of the `index` page, or of `README` in a space without one, or else a house, and goes to the root of the space.

**Links follow moves.** Renaming or moving a page, document or folder goes through SilverBullet's own rename, so links to it across the space are updated, as with **Page: Rename**. Copies are new files: links keep pointing at the original.

**What it won't do:**

- overwrite: a move or rename onto a name that exists is refused;
- touch read-only files (marked `ro`, such as the standard library); a folder holding any is marked `ro` too;
- put a folder inside itself.

Deleting the page open in the editor first moves the editor to your most recent page, so it can't save the page back.

# Settings

In Configuration → **Files**, or in [[Library/Config]]:

```lua
config.set("files.closeOnOpen", true)
```

**Close the docked browser on open** (`closeOnOpen`, off by default): opening a file from a browser docked in a sidebar or the bottom panel closes it, as the modal does. Off, a docked browser stays open.

# Implementation

Files is a plug, `files.plug.js`, built from the TypeScript and Preact source next to this page:

- `src/` runs in the plug's worker: it opens the browser, and opens files, closes the browser and returns focus to the editor for it.
- `ui/` is the browser, in Preact. `ui/model.ts` lists, sorts and filters a folder; `ui/ops.ts` creates, deletes, copies and moves; `ui/space.ts` does it through SilverBullet's syscalls.

Build it from the repository root with `npm install` and `npm run build`; `npm test` runs the tests.

The settings are Space Lua, because a plug can't declare configuration.

```space-lua
config.defineCategory {
  name = "Files",
  description = "The Files browser.",
  priority = 0,
}

config.define("files", {
  type = "object",
  properties = {
    closeOnOpen = { type = "boolean", default = false, ui = { category = "Files", label = "Close the docked browser on open" } },
  },
})
```

In a window less than about 950px tall, SilverBullet sizes a view shown as a modal taller than the modal around it, which cuts off the browser's status line. This style shrinks the view to fit; it applies to any such view, as nothing marks which view a modal holds.

```space-style
.sb-modal-centered:has(> .sb-nav-root-native) {
  display: flex;
  flex-direction: column;
}
.sb-modal-centered > .sb-nav-root-native {
  flex-shrink: 1;
  min-height: 0;
}
```
