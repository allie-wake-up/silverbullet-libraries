import { describe, expect, it } from "vitest";
import {
  resolveImagePaths,
  stripFrontmatter,
  titleFromPageName,
} from "../../Library/allie-wake-up/Print/src/text.ts";

describe("text", () => {
  it("strip frontmatter", () => {
    expect(stripFrontmatter("---\ntags: song\n---\n# Hi\n")).toBe("# Hi\n");
    expect(stripFrontmatter("# Hi\n---\nx\n---\n")).toBe("# Hi\n---\nx\n---\n");
  });

  it("strip frontmatter only", () => {
    expect(stripFrontmatter("---\na: 1\n---\n").trim()).toBe("");
  });

  it("title from page name", () => {
    expect(titleFromPageName("Songs/Paper Lanterns")).toBe("Paper Lanterns");
    expect(titleFromPageName("Index")).toBe("Index");
  });

  it("resolve image paths relative to page folder", () => {
    expect(resolveImagePaths("![dot](dot.svg)", "Tests/Mixed")).toBe(
      "![dot](Tests/dot.svg)",
    );
    expect(resolveImagePaths('![a](img/x.png "t")', "A/B/Page")).toBe(
      '![a](A/B/img/x.png "t")',
    );
    expect(
      resolveImagePaths(
        "![a](/abs.png) ![b](https://x.org/y.png) ![c](<sp ace.png>)",
        "F/P",
      ),
    ).toBe("![a](/abs.png) ![b](https://x.org/y.png) ![c](<F/sp ace.png>)");
    expect(resolveImagePaths("![dot](dot.svg)", "Index")).toBe(
      "![dot](dot.svg)",
    );
    expect(resolveImagePaths("```\n![x](y.png)\n```\n![x](y.png)", "F/P")).toBe(
      "```\n![x](y.png)\n```\n![x](F/y.png)",
    );
  });
});
