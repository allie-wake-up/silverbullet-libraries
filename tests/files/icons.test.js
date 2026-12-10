import { describe, expect, it } from "vitest";
import {
  homeIcon,
  iconName,
  isMarkup,
} from "../../Library/allie-wake-up/Files/ui/icons.ts";

const entry = (path, kind, contentType = "") => ({
  name: path,
  path,
  kind,
  size: 0,
  modified: 0,
  readOnly: false,
  contentType,
});

describe("icons", () => {
  it("use a page's own icon, else a default for its kind", () => {
    const pageIcons = { "Starred.md": "star" };
    expect(iconName(entry("Box", "folder"), pageIcons)).toBe("folder");
    expect(iconName(entry("Starred.md", "page"), pageIcons)).toBe("star");
    expect(iconName(entry("Plain.md", "page"), pageIcons)).toBe("file-text");
    expect(iconName(entry("a.png", "document", "image/png"), pageIcons)).toBe(
      "image",
    );
    expect(iconName(entry("a.csv", "document", "text/csv"), pageIcons)).toBe(
      "file",
    );
  });

  it("show the home page's icon for the root: index, else README, else a house", () => {
    const icons = { "index.md": "rocket", "README.md": "book" };
    const only =
      (...names) =>
      (path) =>
        names.includes(path);
    expect(homeIcon(icons, only("index.md", "README.md"))).toBe("rocket");
    expect(homeIcon(icons, only("README.md"))).toBe("book");
    expect(homeIcon(icons, only())).toBe("house");
    expect(homeIcon({}, only("index.md"))).toBe("house");
    expect(
      homeIcon({ "README.md": "book" }, only("index.md", "README.md")),
    ).toBe("house");
  });

  it("tell SVG markup from an icon's name", () => {
    expect(isMarkup("  <svg viewBox='0 0 1 1'></svg>")).toBe(true);
    expect(isMarkup("star")).toBe(false);
  });
});
