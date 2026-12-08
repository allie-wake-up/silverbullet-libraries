import { describe, expect, it } from "vitest";
import { panelScript } from "../../Library/allie-wake-up/Print/src/print_html.ts";
import {
  closePrint,
  printPanel,
} from "../../Library/allie-wake-up/Print/src/print.ts";

describe("worker side", () => {
  it("panel_script_round_trips_data", () => {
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
  it("panel_without_page_says_open_a_page", async () => {
    expect(await printPanel({ page: "" })).toEqual({
      error: "Open a page to print.",
    });
  });
  it("close_print_hides_then_focuses_editor", async () => {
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
