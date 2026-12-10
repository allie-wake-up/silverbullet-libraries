import { describe, expect, it } from "vitest";
import {
  allFolders,
  extensionOf,
  formatSize,
  listDir,
  nameProblem,
  newItemFor,
  parentOf,
  sortEntries,
  visibleEntries,
} from "../../Library/allie-wake-up/Files/ui/model.ts";

const file = (name, size = 1, lastModified = 0, perm = "rw") => ({
  name,
  size,
  lastModified,
  created: 0,
  contentType: "",
  perm,
});

describe("paths", () => {
  it("finds a path's folder, the root's being empty", () => {
    expect(parentOf("a/b/c.md")).toBe("a/b");
    expect(parentOf("c.md")).toBe("");
  });
  it("reads an extension, but not a dotfile's name as one", () => {
    expect(extensionOf("Notes.MD")).toBe("md");
    expect(extensionOf(".hidden")).toBe("");
    expect(extensionOf("README")).toBe("");
  });
});

describe("listing a folder", () => {
  const files = [
    file("index.md", 10, 5),
    file("Songs/One.md", 3, 7),
    file("Songs/Live/Two.md", 4, 9),
    file("img.png", 100, 1),
  ];
  const folders = allFolders(files, ["Empty", "Songs"]);

  it("knows the folders files imply, kept ones and their parents", () => {
    expect([...folders].sort()).toEqual(["Empty", "Songs", "Songs/Live"]);
  });

  it("lists only what is directly inside, with folder totals", () => {
    const root = listDir("", files, folders);
    expect(root.map((e) => [e.name, e.kind]).sort()).toEqual([
      ["Empty", "folder"],
      ["Songs", "folder"],
      ["img.png", "document"],
      ["index.md", "page"],
    ]);
    const songs = root.find((e) => e.name === "Songs");
    expect(songs.size).toBe(7);
    expect(songs.modified).toBe(9);
    expect(
      listDir("Songs", files, folders)
        .map((e) => e.name)
        .sort(),
    ).toEqual(["Live", "One.md"]);
  });

  it("carries a file's content type, and none for a folder", () => {
    const typed = [
      { ...file("a.png"), contentType: "image/png" },
      file("B/c.md"),
    ];
    const entries = listDir("", typed, allFolders(typed, null));
    expect(entries.map((e) => [e.name, e.contentType]).sort()).toEqual([
      ["B", ""],
      ["a.png", "image/png"],
    ]);
  });

  it("marks a folder holding a read-only file read-only", () => {
    const ro = [file("Lib/x.md", 1, 0, "ro")];
    expect(listDir("", ro, allFolders(ro, null))[0].readOnly).toBe(true);
  });
});

describe("sorting and filtering", () => {
  const entries = [
    { name: "b10.md", path: "b10.md", kind: "page", size: 5, modified: 1 },
    { name: "b9.txt", path: "b9.txt", kind: "document", size: 50, modified: 3 },
    { name: "Zed", path: "Zed", kind: "folder", size: 1, modified: 2 },
    { name: ".dot", path: ".dot", kind: "document", size: 1, modified: 0 },
  ];
  const names = (list) => list.map((e) => e.name);

  it("puts folders first, then sorts names naturally", () => {
    expect(
      names(sortEntries(entries, { key: "name", reverse: false })),
    ).toEqual(["Zed", ".dot", "b9.txt", "b10.md"]);
  });
  it("sorts by size and time largest and newest first, and reverses", () => {
    expect(
      names(sortEntries(entries, { key: "size", reverse: false })),
    ).toEqual(["Zed", "b9.txt", "b10.md", ".dot"]);
    expect(names(sortEntries(entries, { key: "time", reverse: true }))).toEqual(
      ["Zed", ".dot", "b10.md", "b9.txt"],
    );
  });
  it("sorts by extension", () => {
    expect(
      names(sortEntries(entries, { key: "extension", reverse: false })),
    ).toEqual(["Zed", ".dot", "b10.md", "b9.txt"]);
  });
  it("hides dotfiles, and filters by name ignoring case", () => {
    expect(names(visibleEntries(entries, ""))).not.toContain(".dot");
    expect(names(visibleEntries(entries, "B1"))).toEqual(["b10.md"]);
  });
});

describe("names", () => {
  it("refuses empty names, slashes in a rename, and dot segments", () => {
    expect(nameProblem("")).toBeTruthy();
    expect(nameProblem("a/b")).toBeTruthy();
    expect(nameProblem("a/b", true)).toBeUndefined();
    expect(nameProblem("a//b", true)).toBeTruthy();
    expect(nameProblem("..", true)).toBeTruthy();
    expect(nameProblem(" a")).toBeTruthy();
    expect(nameProblem("Notes v1.2.md")).toBeUndefined();
  });
  it("makes a folder of name/, a page of a bare name, a file otherwise", () => {
    expect(newItemFor("Songs", "Live/")).toEqual({
      kind: "folder",
      path: "Songs/Live",
    });
    expect(newItemFor("Songs", "Three")).toEqual({
      kind: "page",
      path: "Songs/Three.md",
    });
    expect(newItemFor("", "a/b")).toEqual({ kind: "page", path: "a/b.md" });
    expect(newItemFor("", "data.csv")).toEqual({
      kind: "document",
      path: "data.csv",
    });
    expect(newItemFor("", "v1.2.md")).toEqual({
      kind: "page",
      path: "v1.2.md",
    });
    expect(typeof newItemFor("", "/")).toBe("string");
  });
  it("formats sizes compactly", () => {
    expect(formatSize(512)).toBe("512B");
    expect(formatSize(1536)).toBe("1.5K");
    expect(formatSize(20 * 1024 * 1024)).toBe("20M");
  });
});
