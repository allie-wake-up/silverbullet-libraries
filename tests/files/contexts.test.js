import { describe, expect, it } from "vitest";
import {
  fresh,
  goTo,
  restore,
  settle,
  showFile,
  switchTo,
} from "../../Library/allie-wake-up/Files/ui/contexts.ts";

describe("contexts", () => {
  it("start with context 1 on the open file and the others unused", () => {
    const cs = restore(null, "Songs/One.md");
    expect(cs.active).toBe(0);
    expect(cs.list[0]).toMatchObject({ dir: "Songs", cursor: "Songs/One.md" });
    expect(cs.list.slice(1)).toEqual([null, null, null]);
  });

  it("come back as left, but with context 1 moved to the open file", () => {
    const left = switchTo(restore(null, "index.md"), 2);
    left.list[2] = { ...left.list[2], dir: "Songs", filter: "o" };
    const cs = restore(left, "Songs/Live/Three.md");
    expect(cs.active).toBe(2);
    expect(cs.list[2]).toMatchObject({ dir: "Songs", filter: "o" });
    expect(cs.list[0]).toMatchObject({
      dir: "Songs/Live",
      cursor: "Songs/Live/Three.md",
      prevDir: "",
    });
  });

  it("start a context used for the first time where the active one is, with its sort", () => {
    const cs = restore(null, "Songs/One.md");
    cs.list[0] = { ...cs.list[0], sort: { key: "size", reverse: true } };
    const next = switchTo(cs, 3);
    expect(next.active).toBe(3);
    expect(next.list[3]).toEqual({
      ...fresh("Songs", "Songs/One.md"),
      sort: { key: "size", reverse: true },
    });
    expect(switchTo(next, 0).list[3]).toBe(next.list[3]);
  });

  it("remember the cursor in the folder left, and clear the filter", () => {
    const c = goTo(
      { ...fresh("Songs", null), filter: "x" },
      "",
      "Songs/Two.md",
    );
    expect(c).toMatchObject({ dir: "", prevDir: "Songs", filter: "" });
    expect(goTo(c, "Songs", undefined).cursor).toBe("Songs/Two.md");
  });

  it("move the cursor to a file in the same folder without going anywhere", () => {
    const c = { ...fresh("Songs", "Songs/One.md"), prevDir: "x", filter: "T" };
    expect(showFile(c, "Songs/Two.md")).toEqual({
      ...c,
      cursor: "Songs/Two.md",
    });
    expect(showFile(c, "")).toBe(c);
  });

  it("settle in the nearest folder still there", () => {
    const cs = restore(null, "a/b/c/x.md");
    const settled = settle(cs, new Set(["a"]));
    expect(settled.list[0].dir).toBe("a");
    expect(settle(settled, new Set(["a"]))).toBe(settled);
  });
});
