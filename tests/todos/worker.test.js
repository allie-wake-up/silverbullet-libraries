import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  archiveCompleted,
  completeCurrent,
  fromTask,
  headerInfo,
  linkTo,
  newTodo,
  renameToTitle,
  settleSaved,
  toggleCompleted,
  undoCompletion,
} from "../../Library/allie-wake-up/Todos/src/todos.ts";

const realSyscall = globalThis.syscall;
let space;

// Pages hold their frontmatter as an object; only the open page has text.
function fakeSpace({ pages = {}, open, text = "", answers = {} }) {
  const fake = {
    pages,
    open,
    text,
    answers,
    notes: [],
    store: {},
    renames: [],
    config: {},
    failures: {},
    reads: [],
  };
  const handlers = {
    "config.get": (key, fallback) => fake.config[key] ?? fallback,
    "editor.getCurrentPage": () => fake.open,
    "editor.getText": () => fake.text || fake.open,
    "space.readPage": (page) => page,
    "index.extractFrontmatter": (page) => ({
      frontmatter: structuredClone(fake.pages[page] ?? {}),
    }),
    "object.update": ({ page }, set, { remove }) => {
      Object.assign(fake.pages[page], structuredClone(set));
      for (const key of remove) {
        delete fake.pages[page][key];
      }
    },
    "object.createPage": (page, attributes) => {
      fake.pages[page] = { ...attributes, tags: ["todo"] };
    },
    "space.getPageMeta": (page) => {
      if (!fake.pages[page]) {
        throw new Error("Not found");
      }
      return { name: page };
    },
    "datastore.set": (key, value) => (fake.store[key] = structuredClone(value)),
    "datastore.get": (key) => fake.store[key] ?? null,
    "datastore.delete": (key) => delete fake.store[key],
    "editor.flashNotification": (note, type = "info") =>
      fake.notes.push([type, note]),
    "editor.prompt": () => fake.answers.prompt,
    "editor.confirm": () => fake.answers.confirm,
    "editor.navigate": (page) => (fake.open = page),
    "editor.getCurrentLine": () => {
      const line = fake.text.split("\n")[0];
      return { from: 0, to: line.length, text: line };
    },
    "editor.replaceRange": (from, to, insert) =>
      (fake.text = fake.text.slice(0, from) + insert + fake.text.slice(to)),
    "system.invokeFunction": (name, { oldPage, page }) => {
      expect(name).toBe("index.renamePageCommand");
      fake.renames.push([oldPage, page]);
      fake.pages[page] = fake.pages[oldPage];
      delete fake.pages[oldPage];
      return true;
    },
  };
  globalThis.syscall = async (name, ...args) => {
    fake.reads.push(name);
    if (fake.failures[name]) {
      throw new Error(fake.failures[name]);
    }
    if (!handlers[name]) {
      throw new Error(`Unexpected syscall ${name}`);
    }
    return handlers[name](...args);
  };
  return fake;
}

const todo = (fields = {}) => ({
  tags: ["todo"],
  title: "Water the plants",
  completed: false,
  uid: "5F0C2A1E-9B1D",
  ...fields,
});

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2027, 0, 10, 18, 30) });
});
afterEach(() => {
  vi.useRealTimers();
  globalThis.syscall = realSyscall;
});

describe("completing", () => {
  it("toggles a todo and back", async () => {
    space = fakeSpace({ pages: { "Todos/A": todo() } });
    await toggleCompleted("Todos/A");
    expect(space.pages["Todos/A"]).toEqual(
      todo({ completed: true, completedAt: "2027-01-10T18:30" }),
    );
    await toggleCompleted("Todos/A");
    expect(space.pages["Todos/A"]).toEqual(todo());
  });

  it("rolls a repeating todo forward, and undoes it", async () => {
    const before = todo({ due: "2027-01-01", repeat: "every week" });
    space = fakeSpace({ pages: { "Todos/A": structuredClone(before) } });
    await toggleCompleted("Todos/A");
    expect(space.pages["Todos/A"]).toEqual({
      ...before,
      due: "2027-01-15",
      completions: ["2027-01-10T18:30"],
    });
    await undoCompletion();
    expect(space.pages["Todos/A"]).toEqual(before);
    await undoCompletion();
    expect(space.notes.at(-1)[0]).toBe("error");
  });

  it("doesn't undo over a later edit", async () => {
    space = fakeSpace({ pages: { "Todos/A": todo() } });
    await toggleCompleted("Todos/A");
    space.pages["Todos/A"].completedAt = "2027-01-11T08:00";
    await undoCompletion();
    expect(space.pages["Todos/A"].completed).toBe(true);
    expect(space.notes.at(-1)[0]).toBe("error");
  });

  it("says why a todo can't be completed, changing nothing", async () => {
    const broken = todo({ repeat: "weekly", due: "2027-01-01" });
    space = fakeSpace({ pages: { "Todos/A": structuredClone(broken) } });
    await toggleCompleted("Todos/A");
    expect(space.pages["Todos/A"]).toEqual(broken);
    expect(space.notes).toHaveLength(1);
    expect(space.notes[0][0]).toBe("error");
  });

  it("Todo: Complete refuses a page that isn't an open todo", async () => {
    space = fakeSpace({
      pages: { Note: { tags: [] }, "Todos/A": todo({ completed: true }) },
      open: "Note",
    });
    await completeCurrent();
    space.open = "Todos/A";
    await completeCurrent();
    expect(space.notes.map(([type]) => type)).toEqual(["error", "error"]);
    expect(space.pages["Todos/A"].completed).toBe(true);
  });

  it("finishes a completed value typed by hand, which can be undone", async () => {
    const before = todo({ due: "2027-01-01", repeat: "every week" });
    space = fakeSpace({ pages: { "Todos/A": { ...before, completed: true } } });
    await settleSaved("Todos/A");
    expect(space.pages["Todos/A"].due).toBe("2027-01-15");
    expect(space.pages["Todos/A"].completed).toBe(false);
    await undoCompletion();
    expect(space.pages["Todos/A"]).toEqual(before);
  });

  it("falls back to the device time zone, saying so once", async () => {
    space = fakeSpace({ pages: { "Todos/A": todo() } });
    space.config["todos.timeZone"] = "Nowhere/Land";
    await toggleCompleted("Todos/A");
    expect(space.pages["Todos/A"].completed).toBe(true);
    expect(space.notes).toHaveLength(1);
    expect(space.notes[0]).toEqual([
      "error",
      expect.stringMatching(/todos\.timeZone/),
    ]);
  });

  it("reads no setting and shows nothing on an ordinary save", async () => {
    space = fakeSpace({ pages: { "Todos/A": todo() } });
    await settleSaved("Todos/A");
    expect(space.reads).not.toContain("config.get");
    expect(space.notes).toEqual([]);
  });

  it("logs a page it can't read without showing anything", async () => {
    space = fakeSpace({ pages: { "Todos/A": todo() } });
    space.failures["index.extractFrontmatter"] = "unreadable";
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(settleSaved("Todos/A")).resolves.toBeUndefined();
    expect(logged).toHaveBeenCalled();
    expect(space.notes).toEqual([]);
    logged.mockRestore();
  });

  it("flashes a todo it can't write when settling", async () => {
    space = fakeSpace({
      pages: { "Todos/A": todo({ completed: true }) },
    });
    space.failures["object.update"] = "read-only";
    await expect(settleSaved("Todos/A")).resolves.toBeUndefined();
    expect(space.notes).toEqual([["error", "read-only"]]);
  });

  it("announces the next date when a hand edit rolls a todo forward", async () => {
    space = fakeSpace({
      pages: {
        "Todos/A": todo({
          completed: true,
          due: "2027-01-01",
          repeat: "every week",
        }),
      },
    });
    await settleSaved("Todos/A");
    expect(space.notes).toEqual([["info", "Done. Next due 2027-01-15"]]);
  });

  it.each([
    ["toggleCompleted", toggleCompleted, false],
    ["settleSaved", settleSaved, true],
  ])("%s says a completion can't be undone", async (_, run, completed) => {
    space = fakeSpace({ pages: { "Todos/A": todo({ completed }) } });
    space.failures["datastore.set"] = "disk full";
    await run("Todos/A");
    expect(space.pages["Todos/A"].completedAt).toBe("2027-01-10T18:30");
    expect(space.notes).toHaveLength(1);
    expect(space.notes[0][1]).toMatch(/can't be undone/);
    expect(space.notes[0][1]).toMatch(/disk full/);
  });

  it("never rejects from the commands", async () => {
    space = fakeSpace({ pages: { "Todos/A": todo() }, open: "Todos/A" });
    space.failures["editor.getCurrentPage"] = "gone";
    await expect(completeCurrent()).resolves.toBeUndefined();
    space.failures["datastore.get"] = "gone";
    await expect(undoCompletion()).resolves.toBeUndefined();
    expect(space.notes.map(([type]) => type)).toEqual(["error", "error"]);
  });

  it("settles a todo whose YAML values aren't text", async () => {
    space = fakeSpace({
      pages: {
        "Todos/A": todo({
          title: 2027,
          completed: true,
          due: "2027-01-08",
          repeat: "every week",
          completions: "2027-01-01T08:00",
        }),
      },
    });
    await settleSaved("Todos/A");
    expect(space.pages["Todos/A"]).toMatchObject({
      completed: false,
      due: "2027-01-15",
      completions: ["2027-01-10T18:30", "2027-01-01T08:00"],
    });
  });

  it("ignores saved pages with nothing to settle", async () => {
    const broken = todo({ completed: true, repeat: "weekly" });
    space = fakeSpace({
      pages: { Note: { tags: [] }, "Todos/A": structuredClone(broken) },
    });
    await settleSaved("Note");
    await settleSaved("Todos/A");
    expect(space.pages["Todos/A"]).toEqual(broken);
    expect(space.notes).toEqual([]);
  });
});

describe("creating", () => {
  it("asks for a title and opens the page", async () => {
    space = fakeSpace({ answers: { prompt: " Buy milk " } });
    await newTodo();
    expect(space.open).toBe("Todos/Buy milk");
    expect(space.pages["Todos/Buy milk"]).toMatchObject({
      title: "Buy milk",
      completed: false,
      uid: expect.stringMatching(/^[0-9A-F-]{36}$/),
    });
  });

  it("creates nothing when the prompt is dismissed", async () => {
    space = fakeSpace({});
    await newTodo();
    expect(space.pages).toEqual({});
  });

  it("turns a task into a todo, keeping its marker", async () => {
    space = fakeSpace({ open: "Note", text: "  * [ ] Buy milk\nMore" });
    await fromTask();
    expect(space.text).toMatch(
      /^ {2}\* \[\[Todos\/Buy milk\|\$\{todos\.label\("[0-9a-f]{8}"\)\}\]\]\nMore$/,
    );
    expect(space.pages["Todos/Buy milk"].title).toBe("Buy milk");
  });

  it("names the created page when linking it fails", async () => {
    space = fakeSpace({ open: "Note", text: "* [ ] Buy milk" });
    space.failures["editor.replaceRange"] = "editor closed";
    await fromTask();
    expect(space.notes).toHaveLength(1);
    expect(space.notes[0][1]).toMatch(/Todos\/Buy milk/);
    expect(space.notes[0][1]).toMatch(/by hand/);
  });

  it.each(["* [x] Done", "Just text"])("refuses %j", async (text) => {
    space = fakeSpace({ open: "Note", text });
    await fromTask();
    expect(space.text).toBe(text);
    expect(space.pages).toEqual({});
    expect(space.notes[0][0]).toBe("error");
  });

  it("gives a todo made by hand a uid when linking to it", async () => {
    space = fakeSpace({ pages: { "Todos/A": todo({ uid: undefined }) } });
    const link = await linkTo("Todos/A");
    expect(space.pages["Todos/A"].uid).toMatch(/^[0-9A-F-]{36}$/);
    expect(await linkTo("Todos/A")).toBe(link);
  });
});

describe("naming", () => {
  it("tells the header about problems and a stale name", () => {
    expect(headerInfo("Todos/Water the plants", todo())).toEqual({
      warnings: [],
      nameMatches: true,
    });
    expect(headerInfo("Todos/Old", todo({ repeat: "weekly" }))).toEqual({
      warnings: [expect.any(String), expect.any(String)],
      nameMatches: false,
    });
  });

  it("tells the header about values that aren't text", () => {
    expect(headerInfo("Todos/2027", { title: 2027, repeat: 5 })).toEqual({
      warnings: [
        "A repeating todo needs a due date.",
        '"5" isn\'t a repeat SilverBullet understands.',
      ],
      nameMatches: true,
    });
  });

  it("gives a todo without a uid one before using it in a name", async () => {
    space = fakeSpace({
      open: "Todos/Old",
      pages: {
        "Todos/Old": { tags: ["todo"], title: "New", completed: false },
        "Todos/New": todo(),
      },
    });
    await renameToTitle();
    const [[, page]] = space.renames;
    expect(page).toMatch(/^Todos\/New \([0-9a-f]{4}\)$/);
    expect(space.pages[page].uid).toBeTruthy();
  });

  it("renames the page to its title, in its folder", async () => {
    space = fakeSpace({
      pages: { "Home/Old": todo(), "Home/Water the plants": {} },
      open: "Home/Old",
    });
    await renameToTitle();
    expect(space.renames).toEqual([
      ["Home/Old", "Home/Water the plants (5f0c)"],
    ]);
  });
});

describe("archiving", () => {
  const old = { completed: true, completedAt: "2026-12-01T10:00" };
  const listed = (pages) =>
    Object.entries(pages).map(([name, fields]) => ({ name, ...fields }));

  it("moves old completed todos once confirmed", async () => {
    const pages = {
      "Todos/Water the plants": todo(old),
      "Todos/Open": todo(),
      "Todos/Completed/Water the plants": todo(old),
    };
    space = fakeSpace({ pages, answers: { confirm: false } });
    await archiveCompleted(listed(pages));
    expect(space.renames).toEqual([]);
    space.answers.confirm = true;
    await archiveCompleted(listed(pages));
    expect(space.renames).toEqual([
      ["Todos/Water the plants", "Todos/Completed/Water the plants (5f0c)"],
    ]);
  });

  it("moves the rest and names each todo it couldn't", async () => {
    const pages = {
      "Todos/A": todo({ ...old, title: "A", uid: "AAAA" }),
      "Todos/B": todo({ ...old, title: "B", uid: "BBBB" }),
      "Todos/C": todo({ ...old, title: "C", uid: "CCCC" }),
    };
    space = fakeSpace({ pages, answers: { confirm: true } });
    const invoke = globalThis.syscall;
    globalThis.syscall = async (name, ...args) => {
      if (name === "system.invokeFunction" && args[1].oldPage === "Todos/A") {
        throw new Error("locked");
      }
      if (name === "system.invokeFunction" && args[1].oldPage === "Todos/B") {
        return false;
      }
      return invoke(name, ...args);
    };
    await expect(archiveCompleted(listed(pages))).resolves.toBeUndefined();
    expect(space.renames).toEqual([["Todos/C", "Todos/Completed/C"]]);
    const [type, message] = space.notes.at(-1);
    expect(type).toBe("error");
    expect(message).toMatch(/Todos\/A \(locked\)/);
    expect(message).toMatch(/Todos\/B/);
    expect(message).not.toMatch(/Todos\/C/);
  });

  it("says so when there is nothing to move", async () => {
    space = fakeSpace({});
    await archiveCompleted([]);
    expect(space.notes).toHaveLength(1);
  });
});
