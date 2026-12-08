import { describe, expect, it } from "vitest";
import { panelScript } from "../../Library/allie-wake-up/Print/src/print_html.ts";
import {
  closePrint,
  printPanel,
} from "../../Library/allie-wake-up/Print/src/print.ts";

describe("worker side", () => {
  it("panel script round trips data", () => {
    const data = {
      html: "<p>a</script>b c ${x}</p>",
      pageName: "Songs/A",
      options: { fontSize: 14 },
      fonts: {},
    };
    const script = panelScript(data, "globalThis.__seen = __PRINT;");
    new Function(script)();
    expect(globalThis.__seen).toEqual(data);
  });

  it("panel without page says open a page", async () => {
    expect(await printPanel({ page: "" })).toEqual({
      error: "Open a page to print.",
    });
  });

  it("close print hides then focuses editor", async () => {
    // focus is ignored while the modal is open, so it must come second.
    const calls = [];
    await closePrint({
      hidePanel: async (id) => {
        calls.push("hide " + id);
      },
      focus: async () => {
        calls.push("focus");
      },
    });
    expect(calls.join(", ")).toBe("hide modal, focus");
  });
});
