// Tests for the plug's worker side (src/), registered into engine.test.js's runner.
import { panelScript } from "../../Library/allie-wake-up/Print/src/print_html.ts";
import { printPanel } from "../../Library/allie-wake-up/Print/src/print.ts";

export function workerTests(test, assert, assertEqual) {
  test("test_panel_script_round_trips_data", () => {
    const data = { html: "<p>a</script>b c ${x}</p>", pageName: "Songs/A", options: { fontSize: 14 }, fonts: {} };
    const script = panelScript(data, "globalThis.__seen = __PRINT;");
    new Function(script)();
    assertEqual(JSON.stringify(globalThis.__seen), JSON.stringify(data));
  });
  test("test_panel_without_page_says_open_a_page", async () => {
    assertEqual(JSON.stringify(await printPanel({ page: "" })), JSON.stringify({ error: "Open a page to print." }));
  });
}
