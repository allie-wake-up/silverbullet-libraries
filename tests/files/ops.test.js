import { describe, expect, it } from "vitest";
import {
  copy,
  copyName,
  create,
  move,
  remove,
  upload,
} from "../../Library/allie-wake-up/Files/ui/ops.ts";
import { fakeSpace, text } from "./fake_space.js";

describe("create", () => {
  it("writes an empty page, file or folder", async () => {
    const s = fakeSpace();
    await create(s, { kind: "page", path: "A/New.md" });
    await create(s, { kind: "folder", path: "B" });
    expect(text(s.store.get("A/New.md"))).toBe("");
    expect(s.kept.has("B")).toBe(true);
  });
  it("won't overwrite what exists", async () => {
    const s = fakeSpace({ files: { "a.md": "keep" } });
    const r = await create(s, { kind: "page", path: "a.md" });
    expect(r.failed).toHaveLength(1);
    expect(text(s.store.get("a.md"))).toBe("keep");
  });
  it("keeps a folder in the browser when the space doesn't keep folders", async () => {
    const s = fakeSpace({ folders: null });
    const r = await create(s, { kind: "folder", path: "B" });
    expect(r.virtualFolder).toBe("B");
    expect(s.calls).toEqual([]);
  });
});

describe("upload", () => {
  const bytes = (t) => new TextEncoder().encode(t);
  it("writes files into the folder, naming one that would collide a copy", async () => {
    const s = fakeSpace({ files: { "A/pic.png": "old" } });
    const r = await upload(s, "A", [
      { name: "pic.png", content: bytes("new") },
      { name: "notes.md", content: bytes("hi") },
    ]);
    expect(r.done).toEqual(["A/pic copy.png", "A/notes.md"]);
    expect(text(s.store.get("A/pic.png"))).toBe("old");
    expect(text(s.store.get("A/pic copy.png"))).toBe("new");
    expect(text(s.store.get("A/notes.md"))).toBe("hi");
  });
  it("names two picked files of the same name apart", async () => {
    const s = fakeSpace();
    const r = await upload(s, "", [
      { name: "a.png", content: bytes("1") },
      { name: "a.png", content: bytes("2") },
    ]);
    expect(r.done).toEqual(["a.png", "a copy.png"]);
  });
});

describe("remove", () => {
  it("deletes files, and a folder file by file before the folder", async () => {
    const s = fakeSpace({
      files: { "x.md": "", "F/a.md": "", "F/G/b.png": "" },
      folders: ["F/Empty"],
    });
    const r = await remove(s, ["x.md", "F"]);
    expect(r.done).toEqual(["x.md", "F"]);
    expect([...s.store.keys()]).toEqual([]);
    expect(s.calls[0]).toEqual(["leave", ["x.md", "F/a.md", "F/G/b.png"]]);
    expect(s.calls.filter((c) => c[0] === "delete").map((c) => c[1])).toEqual([
      "x.md",
      "F/a.md",
      "F/G/b.png",
    ]);
    expect(s.calls.at(-1)).toEqual(["rmdir", "F", true]);
    expect(s.kept.size).toBe(0);
  });
  it("leaves read-only files", async () => {
    const s = fakeSpace({ files: { "ro.md": "" }, readOnly: ["ro.md"] });
    const r = await remove(s, ["ro.md"]);
    expect(r.failed[0].error).toMatch(/read-only/);
    expect(s.store.has("ro.md")).toBe(true);
  });
});

describe("copy", () => {
  it("names a copy that would collide 'copy', then 'copy 2'", () => {
    const taken = new Set(["a/x.md", "a/x copy.md"]);
    expect(copyName("a/x.md", (p) => taken.has(p))).toBe("a/x copy 2.md");
    expect(copyName("a/y.md", (p) => taken.has(p))).toBe("a/y.md");
    expect(copyName("Folder", () => false)).toBe("Folder");
  });
  it("copies files and whole folders, empty folders included", async () => {
    const s = fakeSpace({
      files: { "a.md": "A", "F/b.md": "B", "F/G/c.png": "C" },
      folders: ["F/Empty"],
    });
    const r = await copy(s, ["a.md", "F"], "Dest");
    expect(r.done).toEqual(["Dest/a.md", "Dest/F"]);
    expect(text(s.store.get("Dest/F/G/c.png"))).toBe("C");
    expect(s.kept.has("Dest/F/Empty")).toBe(true);
    expect(s.store.has("a.md")).toBe(true);
  });
  it("copies into the same folder under a new name", async () => {
    const s = fakeSpace({ files: { "a.md": "A" } });
    const r = await copy(s, ["a.md"], "");
    expect(r.done).toEqual(["a copy.md"]);
  });
  it("won't copy a folder into itself", async () => {
    const s = fakeSpace({ files: { "F/a.md": "" } });
    const r = await copy(s, ["F"], "F/Sub");
    expect(r.failed[0].error).toMatch(/inside itself/);
  });
});

describe("move", () => {
  it("renames files through SilverBullet so links follow", async () => {
    const s = fakeSpace({ files: { "a.md": "A" } });
    const r = await move(s, [["a.md", "B/a.md"]]);
    expect(r.done).toEqual(["B/a.md"]);
    expect(s.calls).toContainEqual(["rename", "a.md", "B/a.md"]);
  });
  it("moves a folder's files, then its empty folders", async () => {
    const s = fakeSpace({ files: { "F/a.md": "A" }, folders: ["F/Empty"] });
    const r = await move(s, [["F", "Dest/F"]]);
    expect(r.failed).toEqual([]);
    expect(s.store.has("Dest/F/a.md")).toBe(true);
    expect([...s.kept].sort()).toEqual(["Dest", "Dest/F", "Dest/F/Empty"]);
  });
  it("refuses to overwrite, to nest a folder in itself, or to move read-only files", async () => {
    const s = fakeSpace({
      files: { "a.md": "", "B/a.md": "", "F/x.md": "", "ro.md": "" },
      readOnly: ["ro.md"],
    });
    const r = await move(s, [
      ["a.md", "B/a.md"],
      ["F", "F/G/F"],
      ["ro.md", "B/ro.md"],
    ]);
    expect(r.done).toEqual([]);
    expect(r.failed.map((f) => f.error)).toEqual([
      "B/a.md exists.",
      "A folder can't go inside itself.",
      "It is read-only.",
    ]);
  });
  it("allows a rename that only changes case", async () => {
    const s = fakeSpace({ files: { "a.md": "" } });
    expect((await move(s, [["a.md", "A.md"]])).done).toEqual(["A.md"]);
  });
  it("reports when SilverBullet refuses", async () => {
    const s = fakeSpace({ files: { "a.md": "" }, refuse: ["a.md"] });
    expect((await move(s, [["a.md", "b.md"]])).failed).toHaveLength(1);
  });
  it("copies and deletes when a page becomes a document", async () => {
    const s = fakeSpace({ files: { "a.md": "A" } });
    await move(s, [["a.md", "a.txt"]]);
    expect(text(s.store.get("a.txt"))).toBe("A");
    expect(s.store.has("a.md")).toBe(false);
  });
});
