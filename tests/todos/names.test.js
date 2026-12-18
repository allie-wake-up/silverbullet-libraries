import { describe, expect, it } from "vitest";
import {
  nameFromTitle,
  nameMatchesTitle,
  shortId,
  uniqueName,
} from "../../Library/allie-wake-up/Todos/src/names.ts";

const UID = "5F0C2A1E-9B1D-4C55-8D0A-0123456789AB";
const taken =
  (...names) =>
  async (name) =>
    names.includes(name);

describe("page names", () => {
  it.each([
    ["Water the plants", "Water the plants"],
    ["  Two   spaces ", "Two spaces"],
    ["Plan A/B test", "Plan A-B test"],
    ["Email bob@example #urgent [now]", "Email bob-example -urgent -now-"],
    ["Buy v1.2", "Buy v1-2"],
    ["Read notes.md", "Read notes-md"],
    ["...later", "later"],
    ["^caret $cash <tag> a|b", "-caret -cash -tag- a-b"],
    ["Café ☕", "Café ☕"],
    ["", "Untitled"],
    ["...", "Untitled"],
  ])("names %j %j", (title, name) => {
    expect(nameFromTitle(title)).toBe(name);
  });

  it("shortens a long title", () => {
    expect(nameFromTitle("a".repeat(300))).toBe("a".repeat(100));
  });

  it("adds as much of the uid as a taken name needs", async () => {
    const name = (isTaken) => uniqueName("Todos/", "Buy milk", UID, isTaken);
    expect(await name(taken())).toBe("Todos/Buy milk");
    expect(await name(taken("Todos/Buy milk"))).toBe("Todos/Buy milk (5f0c)");
    expect(await name(taken("Todos/Buy milk", "Todos/Buy milk (5f0c)"))).toBe(
      "Todos/Buy milk (5f0c2a1e)",
    );
  });

  it("keeps the first eight characters of a uid, from any client", () => {
    expect(shortId(UID)).toBe("5f0c2a1e");
    expect(shortId("ab-c")).toBe("abc");
  });

  it.each([
    ["Todos/Buy milk", true],
    ["Errands/2026/Buy milk", true],
    ["Todos/Buy milk (5f0c)", true],
    ["Todos/Buy milk (5f0c2a1e)", true],
    ["Todos/Buy milk (dead)", false],
    ["Todos/Buy bread", false],
  ])("%s matches the title: %s", (page, matches) => {
    expect(nameMatchesTitle(page, "Buy milk", UID)).toBe(matches);
  });
});
