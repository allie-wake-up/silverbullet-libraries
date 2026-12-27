import { afterEach, describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { h, render } from "preact";
import { App } from "../../Library/allie-wake-up/Files/ui/components/app.tsx";
import { HelpWindow } from "../../Library/allie-wake-up/Files/ui/components/help.tsx";
import { LONG_PRESS_MS } from "../../Library/allie-wake-up/Files/ui/components/file_list.tsx";
import { keepOwnShortcuts } from "../../Library/allie-wake-up/Files/ui/shortcuts.ts";
import scss from "../../Library/allie-wake-up/Files/ui/files.scss?raw";
import { fakeSpace, text } from "./fake_space.js";

const tick = () => new Promise((r) => setTimeout(r, 0));
async function until(check, what) {
  for (let i = 0; i < 200; i++) {
    if (check()) {
      return;
    }
    await new Promise((r) => setTimeout(r, 5));
  }
  throw new Error(`Timed out waiting for ${what}`);
}

function loadStyles() {
  const style = document.createElement("style");
  style.id = "files-styles";
  style.textContent = scss.replace(/^\s*\/\/.*$/gm, "");
  document.head.append(style);
}

let root;
afterEach(() => {
  document.getElementById("files-styles")?.remove();
  render(null, root);
  root.remove();
  delete document.hidden;
});

function setHidden(hidden) {
  Object.defineProperty(document, "hidden", {
    configurable: true,
    value: hidden,
  });
  document.dispatchEvent(new Event("visibilitychange"));
}

async function open(spaceOpts, current = "", extra = {}) {
  const space = fakeSpace(spaceOpts);
  const host = { opened: [], closed: 0, left: 0, helpShown: 0 };
  host.showHelp = async () => host.helpShown++;
  host.open = async (p) => host.opened.push(p);
  host.close = async () => host.closed++;
  host.leave = async () => host.left++;
  host.editorFile = current;
  host.pathLooks = 0;
  host.editorPath = async () => {
    host.pathLooks++;
    return host.editorFile;
  };
  host.openInEditor = (path) => {
    host.editorFile = path;
    host.counts.opened++;
  };
  host.saved = null;
  host.save = async (contexts) => (host.saved = contexts);
  host.pageIcons = async () => extra.pageIcons ?? {};
  host.iconSvgs = async (names) =>
    Object.fromEntries(
      names
        .filter((n) => n !== "unknown")
        .map((n) => [n, `<svg data-icon="${n}" width="10" height="10"></svg>`]),
    );
  host.claimFocus = async () => !!extra.claim;
  host.counts = { files: 0, opened: 0 };
  host.changes = async () => ({ ...host.counts });
  host.waitsToFail = 0;
  host.nextChange = async (seen) => {
    while (
      host.counts.files === seen.files &&
      host.counts.opened === seen.opened
    ) {
      if (host.waitsToFail > 0) {
        host.waitsToFail--;
        throw new Error("Plug sandbox stopped");
      }
      await new Promise((r) => setTimeout(r, 5));
    }
    return { ...host.counts };
  };
  root = document.createElement("div");
  root.style.height = "400px";
  document.body.append(root);
  render(
    h(App, {
      current,
      saved: extra.saved,
      space,
      host,
      docked: extra.docked,
      retryAfter: 10,
      touch: extra.touch ?? false,
    }),
    root,
  );
  const q = (sel) => root.querySelector(sel);
  await until(() => q(".files-row") || q(".files-empty:not(:empty)"), "list");
  await until(() => !/Loading/.test(root.textContent), "loading");

  const focused = () => document.activeElement;
  const ui = {
    space,
    host,
    q,
    names: () =>
      [...root.querySelectorAll(".files-name")].map((n) => n.textContent),
    cursor: () => q(".files-cursor .files-name")?.textContent,
    path: () => q(".files-path").textContent,
    status: () => q(".files-status").textContent,
    selected: () =>
      [...root.querySelectorAll(".files-selected .files-name")].map(
        (n) => n.textContent,
      ),
    async key(key, opts = {}) {
      const target =
        focused() && root.contains(focused()) ? focused() : q(".files-root");
      target.dispatchEvent(
        new KeyboardEvent("keydown", {
          key,
          bubbles: true,
          cancelable: true,
          ...opts,
        }),
      );
      await tick();
      await tick();
    },
    async keys(...ks) {
      for (const k of ks) {
        await ui.key(k);
      }
    },
    async type(value) {
      const input = q(".files-input");
      input.value = value;
      input.dispatchEvent(new Event("input", { bubbles: true }));
      await tick();
    },
    settle: () => until(() => !/Working/.test(ui.status()), "operation"),
  };
  return ui;
}

async function pickFiles(ui, files) {
  const input = ui.q(".files-upload");
  const picked = new DataTransfer();
  for (const [name, content] of Object.entries(files)) {
    picked.items.add(new File([content], name));
  }
  input.files = picked.files;
  input.dispatchEvent(new Event("change", { bubbles: true }));
  await tick();
  await ui.settle();
}

const SPACE = {
  files: {
    "index.md": "home",
    "Songs/One.md": "one",
    "Songs/Two.md": "two",
    "Songs/Live/Three.md": "three",
    "pic.png": "png",
    ".hidden": "",
  },
  folders: ["Archive"],
};

describe("file browser", () => {
  it("starts in the open page's folder with the cursor on it", async () => {
    const ui = await open(SPACE, "Songs/Two.md");
    expect(ui.path()).toBe("/Songs");
    expect(ui.names()).toEqual(["Live/", "One.md", "Two.md"]);
    expect(ui.cursor()).toBe("Two.md");
    expect(document.activeElement).toBe(ui.q(".files-root"));
  });

  it("moves the cursor to a row by clicking it, and opens by clicking its name", async () => {
    const ui = await open(SPACE, "index.md");
    const row = (name) =>
      [...root.querySelectorAll(".files-row")].find(
        (r) => r.querySelector(".files-open").textContent === name,
      );
    row("pic.png").click();
    await tick();
    expect(ui.cursor()).toBe("pic.png");
    expect(ui.selected()).toEqual([]);
    row("pic.png").querySelector(".files-open").click();
    await tick();
    expect(ui.host.opened).toEqual(["pic.png"]);
    expect(ui.selected()).toEqual([]);
    row("Songs/").querySelector(".files-open").click();
    await tick();
    expect(ui.path()).toBe("/Songs");
  });

  it("shows each row's icon: a page's own, else one for its kind", async () => {
    await open(
      {
        files: {
          "Plain.md": "",
          "Starred.md": "",
          "Drawn.md": "",
          "Odd.md": "",
          "pic.png": "",
          "data.csv": "",
        },
        folders: ["Box"],
      },
      "",
      {
        pageIcons: {
          "Starred.md": "star",
          "Drawn.md": '<svg data-icon="drawn"></svg>',
          "Odd.md": "unknown",
        },
      },
    );
    await until(
      () => root.querySelectorAll(".files-row .files-icon svg").length === 6,
      "icons",
    );
    const icons = Object.fromEntries(
      [...root.querySelectorAll(".files-row")].map((r) => [
        r.querySelector(".files-open").textContent,
        r.querySelector(".files-icon svg")?.dataset.icon ?? null,
      ]),
    );
    expect(icons).toEqual({
      "Box/": "folder",
      "Drawn.md": "drawn",
      "Odd.md": null,
      "Plain.md": "file-text",
      "Starred.md": "star",
      "data.csv": "file",
      "pic.png": "image",
    });
  });

  it("goes to a folder by clicking its part of the path", async () => {
    const ui = await open(SPACE, "Songs/Live/Three.md");
    expect(ui.path()).toBe("/Songs/Live");
    const crumbs = () => [
      ...ui.q(".files-path").querySelectorAll(".files-crumb"),
    ];
    expect(crumbs().map((c) => c.textContent)).toEqual(["/", "Songs"]);
    await until(() => crumbs()[0].querySelector("svg"), "home icon");
    expect(crumbs()[0].querySelector("svg").dataset.icon).toBe("house");
    crumbs()[1].click();
    await tick();
    expect(ui.path()).toBe("/Songs");
    expect(ui.cursor()).toBe("Live/");
    crumbs()[0].click();
    await tick();
    expect(ui.path()).toBe("/");
    expect(ui.cursor()).toBe("Songs/");
    expect(crumbs()).toEqual([]);
  });

  it("moves with j/k/g/G and goes in and out of folders, landing where it left", async () => {
    const ui = await open(SPACE);
    expect(ui.names()).toEqual(["Archive/", "Songs/", "index.md", "pic.png"]);
    await ui.keys("j", "j", "G");
    expect(ui.cursor()).toBe("pic.png");
    await ui.keys("g", "j", "l");
    expect(ui.path()).toBe("/Songs");
    await ui.keys("l");
    expect(ui.path()).toBe("/Songs/Live");
    await ui.keys("h");
    expect(ui.cursor()).toBe("Live/");
    await ui.keys("ArrowLeft");
    expect(ui.cursor()).toBe("Songs/");
    await ui.keys("-");
    expect(ui.path()).toBe("/Songs");
    await ui.keys("~");
    expect(ui.path()).toBe("/");
  });

  it("wraps around when moving past the first or last entry", async () => {
    const ui = await open(SPACE);
    await ui.key("k");
    expect(ui.cursor()).toBe("pic.png");
    await ui.key("j");
    expect(ui.cursor()).toBe("Archive/");
    await ui.key("ArrowUp");
    expect(ui.cursor()).toBe("pic.png");
    await ui.key("ArrowDown");
    expect(ui.cursor()).toBe("Archive/");
  });

  it("wraps around the matches while filtering", async () => {
    const ui = await open(SPACE);
    await ui.key("/");
    await ui.type("i");
    expect(ui.names()).toEqual(["Archive/", "index.md", "pic.png"]);
    await ui.key("ArrowUp");
    expect(ui.cursor()).toBe("pic.png");
    await ui.key("ArrowDown");
    expect(ui.cursor()).toBe("Archive/");
  });

  it("stops at the ends when paging or selecting with Space", async () => {
    const ui = await open(SPACE);
    await ui.key("PageUp");
    expect(ui.cursor()).toBe("Archive/");
    await ui.keys("G", "PageDown");
    expect(ui.cursor()).toBe("pic.png");
    await ui.key(" ");
    expect(ui.cursor()).toBe("pic.png");
    expect(ui.selected()).toEqual(["pic.png"]);
  });

  it("opens a file through the host, and closes with q", async () => {
    const ui = await open(SPACE, "index.md");
    await ui.key("Enter");
    expect(ui.host.opened).toEqual(["index.md"]);
    await ui.key("q");
    expect(ui.host.closed).toBe(1);
  });

  it("goes back to the editor with Esc, rather than closing", async () => {
    const ui = await open(SPACE, "index.md", { docked: true });
    await ui.key("Escape");
    expect(ui.host.left).toBe(1);
    expect(ui.host.closed).toBe(0);
  });

  it("filters as you type; Enter keeps it, Escape clears it", async () => {
    const ui = await open(SPACE);
    await ui.key("/");
    expect(document.activeElement).toBe(ui.q(".files-input"));
    await ui.type("in");
    expect(ui.names()).toEqual(["index.md"]);
    await ui.key("Enter");
    expect(ui.status()).toContain("/in");
    expect(document.activeElement).toBe(ui.q(".files-root"));
    await ui.key("Escape");
    expect(ui.names()).toHaveLength(4);
    expect(ui.host.left).toBe(0);
  });

  it("never shows dotfiles", async () => {
    const ui = await open(SPACE);
    await ui.key(".");
    expect(ui.names()).not.toContain(".hidden");
  });

  it("sorts with t and a key, and reverses with t r", async () => {
    const ui = await open(SPACE);
    const label = () => ui.q(".files-sort").textContent;
    expect(label()).toBe("name ↓");
    await ui.keys("t", "s");
    expect(ui.names()).toEqual(["Songs/", "Archive/", "index.md", "pic.png"]);
    expect(label()).toBe("size ↓");
    await ui.keys("t", "r");
    expect(ui.names()).toEqual(["Archive/", "Songs/", "pic.png", "index.md"]);
    expect(label()).toBe("size ↑");
    ui.q(".files-sort").click();
    await tick();
    expect(label()).toBe("size ↓");
    expect(ui.names()).toEqual(["Songs/", "Archive/", "index.md", "pic.png"]);
  });

  it("selects with Space, a, A and u, across folders", async () => {
    const ui = await open(SPACE, "Songs/One.md");
    await ui.key(" ");
    expect(ui.selected()).toEqual(["One.md"]);
    expect(ui.cursor()).toBe("Two.md");
    await ui.key("A");
    expect(ui.selected()).toEqual(["Live/", "Two.md"]);
    await ui.keys("h");
    expect(ui.status()).toContain("2 selected");
    await ui.key("u");
    expect(ui.status()).not.toContain("selected");
    await ui.key("a");
    expect(ui.selected()).toHaveLength(4);
  });

  it("creates a page, a folder and a file with n", async () => {
    const ui = await open(SPACE, "Songs/One.md");
    await ui.key("n");
    await ui.type("Four");
    await ui.key("Enter");
    await ui.settle();
    expect(ui.space.store.has("Songs/Four.md")).toBe(true);
    expect(ui.cursor()).toBe("Four.md");
    await ui.key("n");
    await ui.type("Demos/");
    await ui.key("Enter");
    await ui.settle();
    expect(ui.cursor()).toBe("Demos/");
    await ui.key("n");
    await ui.type("bad//name");
    await ui.key("Enter");
    expect(ui.status()).toMatch(/empty folder/);
    await ui.key("Escape");
    expect(ui.q(".files-input")).toBeNull();
  });

  it("renames with r, the name before the extension selected", async () => {
    const ui = await open(SPACE, "Songs/One.md");
    await ui.key("r");
    const input = ui.q(".files-input");
    expect([input.selectionStart, input.selectionEnd]).toEqual([0, 3]);
    await ui.type("Uno.md");
    await ui.key("Enter");
    await ui.settle();
    expect(ui.space.calls).toContainEqual([
      "rename",
      "Songs/One.md",
      "Songs/Uno.md",
    ]);
    expect(ui.cursor()).toBe("Uno.md");
  });

  it("deletes after y, and keeps everything after any other key", async () => {
    const ui = await open(SPACE, "pic.png");
    await ui.key("x");
    expect(ui.status()).toContain("Delete pic.png?");
    await ui.key("n");
    expect(ui.space.store.has("pic.png")).toBe(true);
    await ui.keys("x", "y");
    await ui.settle();
    expect(ui.space.store.has("pic.png")).toBe(false);
    expect(ui.status()).toContain("Deleted 1 item.");
  });

  it("copies with p and moves with v into the folder you're in", async () => {
    const ui = await open(SPACE, "Songs/One.md");
    await ui.keys(" ", " ");
    await ui.keys("~", "g", "l"); // into Archive
    expect(ui.path()).toBe("/Archive");
    await ui.key("p");
    await ui.settle();
    expect(text(ui.space.store.get("Archive/One.md"))).toBe("one");
    expect(ui.space.store.has("Songs/One.md")).toBe(true);
    expect(ui.status()).not.toContain("selected");

    await ui.key("v");
    expect(ui.status()).toMatch(/Nothing selected/);
    await ui.keys("h", "j", "l", "g", " ", "h", "g", "l"); // select Songs/Live, back to Archive
    await ui.key("v");
    await ui.settle();
    expect(ui.space.calls).toContainEqual([
      "renamePrefix",
      "Songs/Live",
      "Archive/Live",
    ]);
    expect(ui.names()).toContain("Live/");
  });

  it("docked, leaves focus where it is but still takes keys sent to its body", async () => {
    const outside = document.createElement("input");
    document.body.append(outside);
    outside.focus();
    const ui = await open(SPACE, "index.md", { docked: true });
    expect(document.activeElement).toBe(outside);
    expect(ui.q(".files-docked")).not.toBeNull();
    outside.remove();
    document.body.dispatchEvent(
      new KeyboardEvent("keydown", { key: "k", bubbles: true }),
    );
    await tick();
    expect(ui.cursor()).toBe("Songs/");
  });

  it("docked, takes focus when Files: Browse just asked for it", async () => {
    const ui = await open(SPACE, "index.md", { docked: true, claim: true });
    await until(() => document.activeElement === ui.q(".files-root"), "focus");
  });

  it("follows a file opened elsewhere to its folder in context 1", async () => {
    const ui = await open(SPACE, "index.md", { docked: true });
    ui.host.openInEditor("Songs/Live/Three.md");
    await until(() => ui.path() === "/Songs/Live", "following");
    expect(ui.cursor()).toBe("Three.md");
    await ui.keys("h");
    await new Promise((r) => setTimeout(r, 50));
    expect(ui.path()).toBe("/Songs");
    ui.host.openInEditor("pic.png");
    await until(() => ui.path() === "/", "following back");
    expect(ui.cursor()).toBe("pic.png");
  });

  it("follows in context 1 only, even while in another", async () => {
    const ui = await open(SPACE, "index.md");
    await ui.key("2");
    ui.host.openInEditor("Songs/One.md");
    await new Promise((r) => setTimeout(r, 50));
    expect(ui.path()).toBe("/");
    await ui.key("1");
    expect(ui.path()).toBe("/Songs");
    expect(ui.cursor()).toBe("One.md");
  });

  it("keeps a folder, cursor, filter and sort per context, and the selection across them", async () => {
    const ui = await open(SPACE, "Songs/One.md");
    const contexts = () =>
      [...ui.q(".files-contexts").children].map(
        (c) =>
          c.textContent + (c.classList.contains("files-active") ? "*" : ""),
      );
    expect(contexts()).toEqual(["1•Songs*", "2", "3", "4"]);
    await ui.key(" ");
    await ui.key("2");
    expect(contexts()).toEqual(["1•Songs", "2Songs*", "3", "4"]);
    expect(ui.path()).toBe("/Songs"); // a new context starts where you are
    await ui.keys("h");
    expect(contexts()).toEqual(["1•Songs", "2/*", "3", "4"]);
    await ui.keys("t", "s", "/");
    await ui.type("o");
    await ui.key("Enter");
    expect(ui.names()).toEqual(["Songs/"]);
    await ui.key("1");
    expect(ui.path()).toBe("/Songs");
    expect(ui.cursor()).toBe("Two.md");
    expect(ui.q(".files-sort").textContent).toBe("name ↓");
    ui.q(".files-contexts").children[1].click();
    await tick();
    expect(ui.path()).toBe("/");
    expect(ui.q(".files-sort").textContent).toBe("size ↓");
    expect(ui.names()).toEqual(["Songs/"]);
    expect(ui.status()).toContain("/o");
    expect(ui.status()).toContain("1 selected");
  });

  it("comes back as it was left, with context 1 on the open file", async () => {
    const first = await open(SPACE, "index.md");
    await first.keys("2", "g", "j", "l");
    expect(first.path()).toBe("/Songs");
    await until(() => first.host.saved?.list[1]?.dir === "Songs", "saving");
    const saved = first.host.saved;
    render(null, root);
    root.remove();
    const ui = await open(SPACE, "Songs/Live/Three.md", { saved });
    expect(ui.path()).toBe("/Songs");
    await ui.key("1");
    expect(ui.path()).toBe("/Songs/Live");
    expect(ui.cursor()).toBe("Three.md");
  });

  it("doesn't follow while a prompt is open, but catches up after", async () => {
    const ui = await open(SPACE, "index.md", { docked: true });
    await ui.key("n");
    ui.host.openInEditor("Songs/One.md");
    await new Promise((r) => setTimeout(r, 50));
    expect(ui.path()).toBe("/");
    expect(ui.q(".files-input")).not.toBeNull();
    await ui.key("Escape");
    await until(() => ui.path() === "/Songs", "catching up");
  });

  it("keeps the cursor in view by scrolling only the list", async () => {
    const files = {};
    for (let i = 10; i < 70; i++) {
      files[`f${i}.md`] = "";
    }
    const ui = await open({ files });
    // SilverBullet's modal, clipping a panel a little taller than itself.
    const modal = document.createElement("div");
    modal.style.cssText = "height: 380px; overflow: hidden";
    root.replaceWith(modal);
    modal.append(root);
    const list = ui.q(".files-list");
    list.style.cssText = "height: 370px; overflow-y: auto";
    const inView = () => {
      const row = ui.q(".files-cursor").getBoundingClientRect();
      const box = list.getBoundingClientRect();
      return row.top >= box.top && row.bottom <= box.bottom;
    };
    await ui.key("G");
    expect(ui.cursor()).toBe("f69.md");
    expect(list.scrollTop).toBeGreaterThan(0);
    expect(inView()).toBe(true);
    await ui.key("g");
    expect(list.scrollTop).toBe(0);
    expect(inView()).toBe(true);
    expect(modal.scrollTop).toBe(0);
    modal.replaceWith(root);
  });

  it("opens the file picker with U and uploads what's picked into this folder", async () => {
    const ui = await open(SPACE, "Songs/One.md");
    let pickerOpened = false;
    ui.q(".files-upload").addEventListener("click", (e) => {
      pickerOpened = true;
      e.preventDefault();
    });
    await ui.key("U");
    expect(pickerOpened).toBe(true);
    await pickFiles(ui, { "One.md": "new one", "song.mp3": "mp3" });
    expect(text(ui.space.store.get("Songs/One.md"))).toBe("one");
    expect(text(ui.space.store.get("Songs/One copy.md"))).toBe("new one");
    expect(text(ui.space.store.get("Songs/song.mp3"))).toBe("mp3");
    expect(ui.status()).toContain("Uploaded 2 items.");
    expect(ui.cursor()).toBe("One copy.md");
    expect(document.activeElement).toBe(ui.q(".files-root"));
  });

  it("shows changes made elsewhere in the space", async () => {
    const ui = await open(SPACE, "index.md");
    await ui.space.writeFile("Notes.md", new TextEncoder().encode("hi"));
    await ui.space.deleteFile("pic.png");
    expect(ui.names()).not.toContain("Notes.md");
    ui.host.counts.files++;
    await until(() => ui.names().includes("Notes.md"), "the refresh");
    expect(ui.names()).not.toContain("pic.png");
  });

  it("asks nothing of the editor or the space while nothing changes", async () => {
    const ui = await open(SPACE, "index.md");
    await new Promise((r) => setTimeout(r, 50));
    const looks = ui.host.pathLooks;
    let listings = 0;
    const list = ui.space.list;
    ui.space.list = () => (listings++, list());
    await new Promise((r) => setTimeout(r, 700));
    expect(ui.host.pathLooks).toBe(looks);
    expect(listings).toBe(0);
  });

  it("follows a newly opened file without listing the space again", async () => {
    const ui = await open(SPACE, "index.md");
    let listings = 0;
    const list = ui.space.list;
    ui.space.list = () => (listings++, list());
    ui.host.openInEditor("Songs/One.md");
    await until(() => ui.path() === "/Songs", "following");
    expect(listings).toBe(0);
  });

  it("catches up once when shown again, not while hidden", async () => {
    const ui = await open(SPACE, "index.md");
    setHidden(true);
    let listings = 0;
    const list = ui.space.list;
    ui.space.list = () => (listings++, list());
    await ui.space.writeFile("Songs/New.md", new TextEncoder().encode("hi"));
    ui.host.counts.files++;
    ui.host.openInEditor("Songs/One.md");
    await new Promise((r) => setTimeout(r, 50));
    expect(listings).toBe(0);
    expect(ui.path()).toBe("/");
    setHidden(false);
    await until(() => ui.names().includes("New.md"), "catching up");
    expect(ui.path()).toBe("/Songs");
    expect(listings).toBe(1);
  });

  it("shows changes the worker forgot by restarting", async () => {
    const ui = await open(SPACE, "index.md");
    await new Promise((r) => setTimeout(r, 30));
    await ui.space.writeFile("Notes.md", new TextEncoder().encode("hi"));
    ui.host.waitsToFail = 1;
    await until(() => ui.names().includes("Notes.md"), "the refresh");
  });

  it("keeps watching for changes after the worker restarts", async () => {
    const ui = await open(SPACE, "index.md");
    ui.host.waitsToFail = 2;
    await until(() => ui.host.waitsToFail === 0, "the failed waits");
    await ui.space.writeFile("Notes.md", new TextEncoder().encode("hi"));
    ui.host.counts.files++;
    await until(() => ui.names().includes("Notes.md"), "the refresh");
  });

  it("toggles help with ?", async () => {
    const ui = await open(SPACE);
    await ui.key("?");
    expect(ui.q(".files-help")).not.toBeNull();
    await ui.key("j");
    expect(ui.q(".files-help")).not.toBeNull();
    await ui.key("?");
    expect(ui.q(".files-help")).toBeNull();
    expect(document.activeElement).toBe(ui.q(".files-root"));
    await ui.keys("?", "q");
    expect(ui.q(".files-help")).toBeNull();
    expect(ui.host.closed).toBe(0);
  });

  it("moves half a page at a time", async () => {
    loadStyles();
    const files = Object.fromEntries(
      Array.from({ length: 80 }, (_, i) => [
        `f${String(i).padStart(2, "0")}.txt`,
        "x",
      ]),
    );
    const ui = await open({ files }, "f00.txt");
    const list = ui.q(".files-list");
    const half = Math.floor(
      list.clientHeight / ui.q(".files-row").offsetHeight / 2,
    );
    expect(half).toBeGreaterThan(2);
    const at = (n) => `f${String(n).padStart(2, "0")}.txt`;
    await ui.key("PageDown");
    expect(ui.cursor()).toBe(at(half));
    await ui.key("d", { ctrlKey: true });
    expect(ui.cursor()).toBe(at(2 * half));
    await ui.key("PageUp");
    await ui.key("u", { ctrlKey: true });
    expect(ui.cursor()).toBe(at(0));
  });

  it("pops help out of a docked browser, which stays usable", async () => {
    const ui = await open(SPACE, "index.md", { docked: true });
    await ui.key("?");
    expect(ui.host.helpShown).toBe(1);
    ui.q(".files-help-button").click();
    await tick();
    expect(ui.host.helpShown).toBe(2);
    expect(ui.q(".files-help")).toBeNull();
    expect(ui.names().length).toBeGreaterThan(0);
  });

  it("keeps its Ctrl keys from SilverBullet's own shortcuts while focused", () => {
    root = document.createElement("div");
    document.body.append(root);
    const frame = document.createElement("iframe");
    const button = document.createElement("button");
    root.append(frame, button);
    keepOwnShortcuts(frame.contentWindow);
    const reached = [];
    const app = (e) => reached.push(e.key);
    window.addEventListener("keydown", app);
    const replay = (key) =>
      document.body.dispatchEvent(
        new KeyboardEvent("keydown", { key, ctrlKey: true, bubbles: true }),
      );
    try {
      frame.focus();
      ["d", "u", "b", "f", "l", "k"].forEach(replay);
      expect(reached).toEqual(["k"]);
      button.focus();
      replay("d");
      expect(reached).toEqual(["k", "d"]);
    } finally {
      window.removeEventListener("keydown", app);
    }
  });

  describe("the help window", () => {
    let closed;
    const q = (sel) => root.querySelector(sel);
    async function openHelp() {
      root = document.createElement("div");
      root.style.height = "200px";
      document.body.append(root);
      closed = 0;
      render(h(HelpWindow, { onClose: () => closed++ }), root);
      await until(() => q(".files-help"), "help");
    }
    async function press(key, opts) {
      document.activeElement.dispatchEvent(
        new KeyboardEvent("keydown", {
          key,
          bubbles: true,
          cancelable: true,
          ...opts,
        }),
      );
      await tick();
      await tick();
    }
    const keysShown = () =>
      [...root.querySelectorAll(".files-keys")].map((k) => k.textContent);

    it("closes on q, Esc and ?, but not a held ?, and with its button", async () => {
      await openHelp();
      expect(document.activeElement).toBe(q(".files-help"));
      await press("?", { repeat: true });
      await press("x");
      expect(closed).toBe(0);
      for (const key of ["q", "Escape", "?"]) {
        await press(key);
      }
      expect(closed).toBe(3);
      q("button").click();
      expect(closed).toBe(4);
    });

    it("scrolls by a line, half a page, and to the ends", async () => {
      loadStyles();
      await openHelp();
      const list = q(".files-help");
      const half = list.clientHeight / 2;
      const near = (n) => expect(Math.abs(list.scrollTop - n)).toBeLessThan(2);
      await press("j");
      near(q("tr").offsetHeight);
      await press("k");
      near(0);
      await press("PageDown");
      near(half);
      await press("d", { ctrlKey: true });
      near(2 * half);
      await press("PageUp");
      await press("u", { ctrlKey: true });
      near(0);
      await press("G");
      near(list.scrollHeight - list.clientHeight);
      await press("g");
      near(0);
    });

    it("searches with /", async () => {
      await openHelp();
      const all = keysShown().length;
      await press("/");
      expect(document.activeElement).toBe(q(".files-input"));
      await userEvent.keyboard("RENAME");
      expect(keysShown()).toEqual(["r  F2"]);
      await press("Enter");
      expect(document.activeElement).toBe(q(".files-help"));
      expect(q(".files-help-status").textContent).toContain("/RENAME");
      await press("Escape");
      expect(closed).toBe(0);
      expect(keysShown()).toHaveLength(all);
      await press("/");
      await userEvent.keyboard("qqq");
      expect(q(".files-help").textContent).toContain("Nothing matches.");
      await press("Escape");
      expect(closed).toBe(0);
      expect(keysShown()).toHaveLength(all);
    });
  });

  describe("with a mouse", () => {
    const row = (name) =>
      [...root.querySelectorAll(".files-row")].find(
        (r) => r.querySelector(".files-open").textContent === name,
      );
    const button = (label) =>
      [...root.querySelectorAll("button")].find((b) => b.textContent === label);
    const click = async (label) => {
      button(label).click();
      await tick();
    };
    const menu = () => root.querySelector(".files-menu");
    const FOLDER_MENU = [
      "Move here",
      "Copy here",
      "Select all",
      "Unselect all",
      "Delete selected",
    ];
    const labels = () =>
      [...root.querySelectorAll(".files-menu button")].map(
        (b) => b.textContent,
      );
    async function rightClick(el, x = 5, y = 5) {
      const event = new MouseEvent("contextmenu", {
        bubbles: true,
        cancelable: true,
        button: 2,
        clientX: x,
        clientY: y,
      });
      el.dispatchEvent(event);
      await tick();
      return event;
    }
    const frames = async (n) => {
      for (let i = 0; i < n; i++) {
        await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
      }
    };

    it("opens and closes help with the buttons", async () => {
      const ui = await open(SPACE, "index.md");
      await click("? for help");
      expect(ui.q(".files-help")).not.toBeNull();
      await click("Close (q)");
      expect(ui.q(".files-help")).toBeNull();
      expect(document.activeElement).toBe(ui.q(".files-root"));
    });

    it("confirms or cancels a delete with the buttons", async () => {
      const ui = await open(SPACE, "pic.png");
      await ui.key("x");
      await click("Cancel (N)");
      expect(ui.status()).toContain("Not deleted.");
      expect(ui.space.store.has("pic.png")).toBe(true);
      expect(document.activeElement).toBe(ui.q(".files-root"));
      await ui.key("x");
      await click("Delete (y)");
      await ui.settle();
      expect(ui.space.store.has("pic.png")).toBe(false);
    });

    it.each(["{Enter}", " "])(
      "cancels a delete with %j even on a focused Delete button",
      async (key) => {
        const ui = await open(SPACE, "pic.png");
        await ui.key("x");
        button("Delete (y)").focus();
        await userEvent.keyboard(key);
        await tick();
        expect(ui.status()).toContain("Not deleted.");
        expect(ui.space.store.has("pic.png")).toBe(true);
      },
    );

    it("opens a file's menu on its row, without a selection", async () => {
      const ui = await open(SPACE, "index.md");
      const event = await rightClick(row("pic.png"));
      expect(event.defaultPrevented).toBe(true);
      expect(ui.cursor()).toBe("pic.png");
      expect(labels()).toEqual([
        "Rename",
        "Select",
        "Select all",
        "Unselect all",
        "Delete this file",
      ]);
      expect(button("Unselect all").disabled).toBe(true);
    });

    it("selects, unselects and selects all from the menu", async () => {
      const ui = await open(SPACE, "index.md");
      await rightClick(row("pic.png"));
      await click("Select");
      expect(menu()).toBeNull();
      expect(ui.selected()).toEqual(["pic.png"]);
      await rightClick(row("pic.png"));
      await click("Unselect");
      expect(ui.selected()).toEqual([]);
      await rightClick(row("pic.png"));
      await click("Select all");
      expect(ui.selected()).toEqual(ui.names());
      await rightClick(row("pic.png"));
      await click("Unselect all");
      expect(ui.selected()).toEqual([]);
    });

    it("selects and unselects by clicking the circles", async () => {
      const ui = await open(SPACE, "index.md");
      const mark = (name) => row(name).querySelector(".files-mark");
      expect(mark("pic.png").textContent).toBe("");
      await ui.key(" ");
      expect(mark("index.md").textContent).toBe("●");
      expect(mark("pic.png").textContent).toBe("○");
      mark("Songs/").click();
      await tick();
      expect(ui.selected()).toEqual(["Songs/", "index.md"]);
      expect(ui.cursor()).toBe("Songs/");
      expect(ui.path()).toBe("/");
      mark("Songs/").click();
      await tick();
      expect(ui.selected()).toEqual(["index.md"]);
    });

    it("renames the clicked row, not the selection", async () => {
      const ui = await open(SPACE, "index.md");
      await ui.key(" ");
      await rightClick(row("pic.png"));
      await click("Rename");
      expect(document.activeElement).toBe(ui.q(".files-input"));
      expect(ui.q(".files-input").value).toBe("pic.png");
      await ui.type("photo.png");
      await ui.key("Enter");
      await ui.settle();
      expect(ui.names()).toContain("photo.png");
      expect(ui.selected()).toEqual(["index.md"]);
    });

    it("deletes only the clicked row with Delete this file", async () => {
      const ui = await open(SPACE, "index.md");
      await ui.key(" ");
      await rightClick(row("pic.png"));
      await click("Delete this file");
      expect(ui.status()).toContain("Delete pic.png?");
      await click("Delete (y)");
      await ui.settle();
      expect(ui.space.store.has("pic.png")).toBe(false);
      expect(ui.space.store.has("index.md")).toBe(true);
      expect(ui.selected()).toEqual(["index.md"]);
    });

    it("deletes only the selection with Delete selected", async () => {
      const ui = await open(SPACE, "index.md");
      await ui.key(" ");
      await rightClick(row("Songs/"));
      expect(labels().slice(-2)).toEqual([
        "Delete this folder",
        "Delete selected",
      ]);
      await click("Delete selected");
      await click("Delete (y)");
      await ui.settle();
      expect(ui.space.store.has("index.md")).toBe(false);
      expect(ui.space.store.has("Songs/One.md")).toBe(true);
    });

    it.each([
      ["Move here", false],
      ["Copy here", true],
    ])("offers %s off the rows", async (label, keepsOriginal) => {
      const ui = await open(SPACE, "pic.png");
      await ui.keys(" ", "g", "l"); // into Archive, which is empty
      expect(ui.path()).toBe("/Archive");
      await rightClick(ui.q(".files-list"));
      expect(labels()).toEqual(FOLDER_MENU);
      await click(label);
      await ui.settle();
      expect(ui.space.store.has("Archive/pic.png")).toBe(true);
      expect(ui.space.store.has("pic.png")).toBe(keepsOriginal);
    });

    it("selects all, unselects all and deletes the selection off the rows", async () => {
      const ui = await open(SPACE, "pic.png");
      await ui.key(" ");
      await rightClick(ui.q(".files-list"));
      await click("Select all");
      expect(ui.selected()).toEqual(ui.names());
      await rightClick(ui.q(".files-list"));
      await click("Unselect all");
      expect(ui.selected()).toEqual([]);
      await rightClick(row("pic.png"));
      await click("Select");
      await rightClick(ui.q(".files-list"));
      await click("Delete selected");
      expect(ui.status()).toContain("Delete pic.png?");
      await click("Delete (y)");
      await ui.settle();
      expect(ui.space.store.has("pic.png")).toBe(false);
      expect(ui.space.store.has("index.md")).toBe(true);
    });

    it("opens the folder menu on the header and status bar too", async () => {
      const ui = await open(SPACE, "pic.png");
      await ui.key(" ");
      for (const sel of [".files-header", ".files-status", ".files-contexts"]) {
        await rightClick(ui.q(sel));
        expect(labels()).toEqual(FOLDER_MENU);
      }
    });

    it("offers only Select all off the rows with nothing selected", async () => {
      const ui = await open(SPACE, "index.md");
      const event = await rightClick(ui.q(".files-list"));
      expect(event.defaultPrevented).toBe(true);
      expect(labels()).toEqual(FOLDER_MENU);
      const enabled = [...menu().querySelectorAll("button:enabled")];
      expect(enabled.map((b) => b.textContent)).toEqual(["Select all"]);
      await click("Select all");
      expect(ui.selected()).toEqual(ui.names());
    });

    it("offers nothing in an empty folder with nothing selected", async () => {
      const ui = await open(SPACE, "index.md");
      await ui.keys("g", "l"); // into Archive
      await rightClick(ui.q(".files-list"));
      expect(menu().querySelector("button:enabled")).toBeNull();
      await ui.keys("ArrowDown", "Enter", "Escape");
      expect(menu()).toBeNull();
    });

    it("opens no menu during a prompt", async () => {
      const ui = await open(SPACE, "index.md");
      await ui.keys(" ", "n");
      await rightClick(row("pic.png"));
      expect(menu()).toBeNull();
      const event = await rightClick(ui.q(".files-input"));
      expect(event.defaultPrevented).toBe(false);
      expect(menu()).toBeNull();
    });

    it("closes with Esc and stays in the browser", async () => {
      const ui = await open(SPACE, "index.md");
      await rightClick(row("pic.png"));
      await ui.key("Escape");
      expect(menu()).toBeNull();
      expect(ui.host.left).toBe(0);
      expect(document.activeElement).toBe(ui.q(".files-root"));
    });

    it("closes on a click elsewhere without opening what's there", async () => {
      const ui = await open(SPACE, "index.md");
      await rightClick(row("pic.png"));
      row("index.md").querySelector(".files-open").click();
      await tick();
      expect(menu()).toBeNull();
      expect(ui.host.opened).toEqual([]);
      expect(ui.cursor()).toBe("pic.png");
    });

    it("moves to another row's menu on a right click there", async () => {
      const ui = await open(SPACE, "index.md");
      await rightClick(row("pic.png"));
      await rightClick(row("Songs/"));
      expect(root.querySelectorAll(".files-menu").length).toBe(1);
      expect(labels()).toContain("Delete this folder");
      expect(ui.cursor()).toBe("Songs/");
    });

    it("runs an item from the keyboard, skipping disabled ones", async () => {
      const ui = await open(SPACE, "index.md");
      await rightClick(row("pic.png"));
      await ui.key("j"); // not an item's key: ignored
      expect(ui.cursor()).toBe("pic.png");
      await ui.key("ArrowDown");
      expect(document.activeElement).toBe(button("Rename"));
      await ui.key("ArrowUp");
      expect(document.activeElement).toBe(button("Delete this file"));
      await ui.key("ArrowUp");
      expect(document.activeElement).toBe(button("Select all"));
      await ui.key("Enter");
      expect(menu()).toBeNull();
      expect(ui.selected()).toEqual(ui.names());
    });

    it("closes when the panel loses focus, resizes or scrolls", async () => {
      const ui = await open(SPACE, "index.md");
      for (const [target, type] of [
        [window, "blur"],
        [window, "resize"],
        [ui.q(".files-list"), "scroll"],
      ]) {
        await rightClick(row("pic.png"));
        await frames(2);
        expect(menu()).not.toBeNull();
        target.dispatchEvent(new Event(type));
        await tick();
        expect(menu()).toBeNull();
      }
    });

    it("stays open when showing the clicked row scrolls the list", async () => {
      const files = Object.fromEntries(
        Array.from({ length: 40 }, (_, i) => [`${100 + i}.txt`, ""]),
      );
      const ui = await open({ files, folders: [] }, "100.txt");
      const list = ui.q(".files-list");
      list.style.cssText = "height: 100px; overflow-y: auto";
      await rightClick(row("120.txt"));
      expect(list.scrollTop).toBeGreaterThan(0);
      await frames(3);
      expect(menu()).not.toBeNull();
    });

    it("closes when the clicked file goes away", async () => {
      const ui = await open(SPACE, "index.md");
      await rightClick(row("pic.png"));
      ui.space.store.delete("pic.png");
      ui.host.counts.files++;
      await until(() => !ui.names().includes("pic.png"), "refresh");
      await until(() => !menu(), "the menu to close");
    });

    it("shows the whole delete confirmation in a narrow panel", async () => {
      const ui = await open(SPACE, "pic.png");
      root.style.width = "200px";
      const style = document.createElement("style");
      style.textContent = scss.replace(/^\s*\/\/.*$/gm, "");
      root.append(style);
      await ui.key("x");
      const { right } = ui.q(".files-root").getBoundingClientRect();
      for (const b of [button("Delete (y)"), button("Cancel (N)")]) {
        expect(b.getBoundingClientRect().right).toBeLessThanOrEqual(right);
      }
      const question = ui.q(".files-message");
      expect(question.clientWidth).toBeGreaterThan(0);
      expect(question.scrollWidth).toBeLessThanOrEqual(question.clientWidth);
    });

    it("keeps the menu inside a narrow panel", async () => {
      const ui = await open(SPACE, "index.md");
      root.style.width = "200px";
      const style = document.createElement("style");
      style.textContent = scss.replace(/^\s*\/\/.*$/gm, "");
      root.append(style);
      const box = ui.q(".files-root").getBoundingClientRect();
      await rightClick(row("pic.png"), box.right - 2, box.bottom - 2);
      const placed = menu().getBoundingClientRect();
      expect(placed.right).toBeLessThanOrEqual(box.right);
      expect(placed.bottom).toBeLessThanOrEqual(box.bottom);
      expect(placed.left).toBeGreaterThanOrEqual(box.left);
      await rightClick(row("pic.png"), box.left + 20, box.top + 30);
      expect(menu().getBoundingClientRect().left).toBeCloseTo(box.left + 20);
      expect(menu().getBoundingClientRect().top).toBeCloseTo(box.top + 30);
    });
  });

  describe("on a touch screen", () => {
    const row = (name) =>
      [...root.querySelectorAll(".files-row")].find(
        (r) => r.querySelector(".files-open").textContent === name,
      );
    const pointer = (el, type, x = 5, y = 5) =>
      el.dispatchEvent(
        new PointerEvent(type, { bubbles: true, clientX: x, clientY: y }),
      );
    async function longPress(name) {
      pointer(row(name), "pointerdown");
      await new Promise((r) => setTimeout(r, LONG_PRESS_MS + 50));
      pointer(row(name), "pointerup");
      row(name).click(); // some browsers still click after a long press
      await tick();
    }
    async function tap(name) {
      pointer(row(name), "pointerdown");
      pointer(row(name), "pointerup");
      row(name).click();
      await tick();
    }
    const actionsButton = () => root.querySelector(".files-actions-button");
    const actionLabels = () =>
      [...root.querySelectorAll(".files-action")].map((b) => b.textContent);
    async function act(label) {
      if (!root.querySelector(".files-action")) {
        actionsButton().click();
        await tick();
      }
      [...root.querySelectorAll(".files-action")]
        .find((b) => b.textContent === label)
        .click();
      await tick();
    }

    it("opens a file or folder with a tap anywhere on its row", async () => {
      const ui = await open(SPACE, "index.md", { touch: true });
      expect(ui.q(".files-touch")).not.toBeNull();
      await tap("pic.png");
      expect(ui.host.opened).toEqual(["pic.png"]);
      await tap("Songs/");
      expect(ui.path()).toBe("/Songs");
    });

    it("selects with a long press, then a tap selects more files", async () => {
      const ui = await open(SPACE, "index.md", { touch: true });
      await longPress("pic.png");
      expect(ui.selected()).toEqual(["pic.png"]);
      expect(ui.host.opened).toEqual([]);
      expect(actionsButton().textContent).toContain("1 selected");
      await tap("index.md");
      expect(ui.selected()).toEqual(["index.md", "pic.png"]);
      await tap("pic.png");
      expect(ui.selected()).toEqual(["index.md"]);
      expect(ui.host.opened).toEqual([]);
      await tap("index.md");
      expect(ui.selected()).toEqual([]);
      expect(actionsButton().textContent).toContain("Long-press to select");
    });

    it("doesn't select when the finger moves, as in a scroll", async () => {
      const ui = await open(SPACE, "index.md", { touch: true });
      pointer(row("pic.png"), "pointerdown");
      pointer(row("pic.png"), "pointermove", 5, 40);
      await new Promise((r) => setTimeout(r, LONG_PRESS_MS + 50));
      expect(ui.selected()).toEqual([]);
    });

    it("while selecting, still opens a folder, to move the selection into", async () => {
      const ui = await open(SPACE, "index.md", { touch: true });
      await longPress("pic.png");
      await tap("Archive/");
      expect(ui.path()).toBe("/Archive");
      await act("Move here");
      await ui.settle();
      expect(ui.names()).toEqual(["pic.png"]);
      expect(ui.space.store.has("pic.png")).toBe(false);
      expect(ui.selected()).toEqual([]);
    });

    it("offers rename for one selected item only", async () => {
      const ui = await open(SPACE, "index.md", { touch: true });
      await longPress("pic.png");
      actionsButton().click();
      await tick();
      expect(actionLabels()).toContain("Rename");
      await act("Rename");
      await ui.type("photo.png");
      ui.q(".files-input").dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
      );
      await tick();
      await ui.settle();
      expect(ui.names()).toContain("photo.png");
      expect(ui.selected()).toEqual(["photo.png"]);
      await longPress("index.md");
      actionsButton().click();
      await tick();
      expect(actionLabels()).not.toContain("Rename");
    });

    it("deletes the selection after a tap on Delete, or keeps it on Cancel", async () => {
      const ui = await open(SPACE, "index.md", { touch: true });
      await longPress("pic.png");
      await act("Delete");
      expect(ui.status()).toContain("Delete pic.png?");
      [...root.querySelectorAll(".files-status .files-button")]
        .find((b) => b.textContent === "Cancel")
        .click();
      await tick();
      expect(ui.space.store.has("pic.png")).toBe(true);
      await act("Delete");
      [...root.querySelectorAll(".files-status .files-button")]
        .find((b) => b.textContent === "Delete")
        .click();
      await tick();
      await ui.settle();
      expect(ui.space.store.has("pic.png")).toBe(false);
      expect(ui.selected()).toEqual([]);
    });

    it("shows the mark column only while selecting", async () => {
      const ui = await open(SPACE, "index.md", { touch: true });
      const markShown = () => !!ui.q(".files-selecting");
      expect(markShown()).toBe(false);
      await longPress("pic.png");
      expect(markShown()).toBe(true);
      expect(row("pic.png").querySelector(".files-mark").textContent).toBe("●");
      expect(row("index.md").querySelector(".files-mark").textContent).toBe(
        "○",
      );
      await tap("pic.png");
      expect(ui.selected()).toEqual([]);
      expect(markShown()).toBe(false);
    });

    it("while selecting, selects a folder with a tap left of its name", async () => {
      const ui = await open(SPACE, "index.md", { touch: true });
      await longPress("pic.png");
      row("Archive/").querySelector(".files-mark").click();
      await tick();
      expect(ui.path()).toBe("/");
      expect(ui.selected()).toEqual(["Archive/", "pic.png"]);
      row("Archive/").querySelector(".files-mark").click();
      await tick();
      expect(ui.selected()).toEqual(["pic.png"]);
    });

    it("offers new file, new folder and upload when nothing is selected", async () => {
      const ui = await open(SPACE, "index.md", { touch: true });
      actionsButton().click();
      await tick();
      expect(actionLabels()).toEqual(["New file", "New folder", "Upload file"]);
      await act("New file");
      expect(ui.status()).toContain("New file:");
      await ui.type("Ideas");
      await ui.key("Enter");
      await ui.settle();
      expect(ui.space.store.has("Ideas.md")).toBe(true);
      await act("New folder");
      expect(ui.status()).toContain("New folder:");
      await ui.type("Drafts");
      await ui.key("Enter");
      await ui.settle();
      expect(ui.names()).toContain("Drafts/");
      expect(ui.space.store.has("Drafts")).toBe(false);
    });

    it("opens the file picker from Upload file", async () => {
      const ui = await open(SPACE, "index.md", { touch: true });
      let pickerOpened = false;
      ui.q(".files-upload").addEventListener("click", (e) => {
        pickerOpened = true;
        e.preventDefault();
      });
      await act("Upload file");
      expect(pickerOpened).toBe(true);
    });

    it("opens no context menu", async () => {
      const ui = await open(SPACE, "index.md", { touch: true });
      await longPress("pic.png");
      for (const el of [row("index.md"), ui.q(".files-header")]) {
        el.dispatchEvent(
          new MouseEvent("contextmenu", { bubbles: true, cancelable: true }),
        );
        await tick();
        expect(ui.q(".files-menu")).toBeNull();
      }
    });

    it("closes the actions without doing anything on a tap on a row", async () => {
      const ui = await open(SPACE, "index.md", { touch: true });
      await longPress("pic.png");
      actionsButton().click();
      await tick();
      await tap("index.md");
      expect(root.querySelector(".files-actions")).toBeNull();
      expect(ui.selected()).toEqual(["pic.png"]);
    });
  });
});
