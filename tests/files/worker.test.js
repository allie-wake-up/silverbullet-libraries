import { describe, expect, it } from "vitest";
import {
  changes,
  claimFocus,
  closeFiles,
  closeHelp,
  filesPanel,
  helpPanel,
  leaveFiles,
  nextChange,
  noteChange,
  noteOpened,
  openFile,
  panelScript,
  saveContexts,
  showFiles,
  showHelp,
} from "../../Library/allie-wake-up/Files/src/files.ts";

function fakeEditor() {
  const calls = [];
  return {
    calls,
    hidePanel: async (id) => calls.push(["hide", id]),
    focus: async () => calls.push(["focus"]),
    navigate: async (ref) => calls.push(["navigate", ref]),
  };
}

describe("worker side", () => {
  it("lets a docked browser take focus only just after Files: Browse", async () => {
    expect(claimFocus()).toBe(false);
    const realSyscall = globalThis.syscall;
    globalThis.syscall = async () => true;
    try {
      await showFiles();
    } finally {
      globalThis.syscall = realSyscall;
    }
    expect(claimFocus()).toBe(true);
    expect(claimFocus()).toBe(false);
  });

  it("Files: Browse focuses a docked browser and keeps the editor from taking it back", async () => {
    const calls = [];
    const realSyscall = globalThis.syscall;
    globalThis.syscall = async (...args) => {
      calls.push(args);
      return true;
    };
    try {
      await filesPanel({ dock: "rhs", page: "A" }).catch(() => {});
      calls.length = 0;
      expect(await showFiles()).toBe(false);
    } finally {
      globalThis.syscall = realSyscall;
    }
    expect(calls).toEqual([
      ["view.open", "files.browser"],
      ["view.focus", "rhs"],
    ]);
    claimFocus();
  });

  it("opens help in its own view, and closing it returns to the docked browser", async () => {
    const calls = [];
    const realSyscall = globalThis.syscall;
    globalThis.syscall = async (name, ...args) => {
      calls.push([name, ...args]);
      return name === "asset.readAsset" ? "data:text/plain;base64," : "";
    };
    const ed = fakeEditor();
    let panel;
    try {
      panel = await helpPanel();
      calls.length = 0;
      await showHelp("rhs");
      await closeHelp(ed);
    } finally {
      globalThis.syscall = realSyscall;
    }
    expect(panel.script).toContain('var __FILES = {"help":true};');
    expect(calls).toEqual([
      ["view.open", "files.help"],
      ["view.focus", "rhs"],
    ]);
    expect(ed.calls).toEqual([["hide", "modal"]]);
  });

  it("hands the panel its data", () => {
    const data = {
      current: "Songs/A</script>.md",
      dock: "rhs",
      saved: { list: [null], active: 0 },
    };
    new Function(panelScript(data, "globalThis.__seen = __FILES;"))();
    expect(globalThis.__seen).toEqual(data);
  });

  it("hands the panel the contexts it saved last time", async () => {
    const saved = { list: [null, null, null, null], active: 2 };
    saveContexts(saved);
    const realSyscall = globalThis.syscall;
    globalThis.syscall = async (name) =>
      name === "editor.getCurrentPath"
        ? "A.md"
        : name === "asset.readAsset"
          ? "data:text/plain;base64,"
          : "";
    let panel;
    try {
      panel = await filesPanel({ dock: "modal" });
    } finally {
      globalThis.syscall = realSyscall;
    }
    expect(panel.script).toContain(
      `var __FILES = ${JSON.stringify({ current: "A.md", dock: "modal", saved })};`,
    );
  });

  it("counts file changes and opened files apart", () => {
    const before = changes();
    noteChange();
    noteChange();
    noteOpened();
    expect(changes()).toEqual({
      files: before.files + 2,
      opened: before.opened + 1,
    });
  });

  it.each([
    ["a file change", noteChange],
    ["an opened file", noteOpened],
  ])("answers a wait for the next change on %s", async (_, note) => {
    const seen = changes();
    const waited = nextChange(seen);
    note();
    expect(await waited).toEqual(changes());
    expect(await waited).not.toEqual(seen);
    expect(await nextChange(seen)).toEqual(changes());
  });

  it("gives up waiting for a change after the timeout", async () => {
    const seen = changes();
    expect(await nextChange(seen, 5)).toEqual(seen);
  });

  it("closes the browser wherever it is", async () => {
    const docked = fakeEditor();
    await closeFiles("lhs", docked);
    expect(docked.calls).toEqual([["hide", "lhs"], ["focus"]]);
  });

  it("goes back to the editor, closing only the modal", async () => {
    const modal = fakeEditor();
    await leaveFiles("modal", modal);
    expect(modal.calls).toEqual([["hide", "modal"], ["focus"]]);
    const docked = fakeEditor();
    await leaveFiles("rhs", docked);
    expect(docked.calls).toEqual([["focus"]]);
  });

  it("opens pages by name and documents by path, leaving a dock open", async () => {
    const modal = fakeEditor();
    await openFile("Songs/A.md", "modal", modal);
    expect(modal.calls).toEqual([
      ["hide", "modal"],
      ["navigate", "Songs/A"],
      ["focus"],
    ]);
    const docked = fakeEditor();
    await openFile("img/x.png", "bhs", docked, false);
    expect(docked.calls).toEqual([["navigate", "img/x.png"], ["focus"]]);
  });

  it("closes a dock on opening a file when files.closeOnOpen is on", async () => {
    const docked = fakeEditor();
    await openFile("Songs/A.md", "lhs", docked, true);
    expect(docked.calls).toEqual([
      ["hide", "lhs"],
      ["navigate", "Songs/A"],
      ["focus"],
    ]);
  });
});
