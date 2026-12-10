import { afterEach, describe, expect, it } from "vitest";
import { h, render } from "preact";
import { App } from "../../Library/allie-wake-up/Files/ui/components/app.tsx";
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

let root;
afterEach(() => {
  render(null, root);
  root.remove();
});

async function open(spaceOpts, current = "", extra = {}) {
  const space = fakeSpace(spaceOpts);
  const host = { opened: [], closed: 0, left: 0 };
  host.open = async (p) => host.opened.push(p);
  host.close = async () => host.closed++;
  host.leave = async () => host.left++;
  host.editorFile = current;
  host.editorPath = async () => host.editorFile;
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
      followEvery: 10,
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
    expect(ui.status()).toContain("Delete pic.png? (y/N)");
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
    ui.host.editorFile = "Songs/Live/Three.md";
    await until(() => ui.path() === "/Songs/Live", "following");
    expect(ui.cursor()).toBe("Three.md");
    await ui.keys("h");
    await new Promise((r) => setTimeout(r, 50));
    expect(ui.path()).toBe("/Songs");
    ui.host.editorFile = "pic.png";
    await until(() => ui.path() === "/", "following back");
    expect(ui.cursor()).toBe("pic.png");
  });

  it("follows in context 1 only, even while in another", async () => {
    const ui = await open(SPACE, "index.md");
    await ui.key("2");
    ui.host.editorFile = "Songs/One.md";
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
    ui.host.editorFile = "Songs/One.md";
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

  it("toggles help with ?", async () => {
    const ui = await open(SPACE);
    await ui.key("?");
    expect(ui.q(".files-help")).not.toBeNull();
    await ui.key("j");
    expect(ui.q(".files-help")).toBeNull();
  });
});
