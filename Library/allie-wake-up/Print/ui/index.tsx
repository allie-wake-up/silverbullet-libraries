import { render } from "preact";
import type { PrintData } from "../src/print_html.ts";
import { App } from "./components/app.tsx";

declare const __PRINT: PrintData;

const root = document.getElementById("print-root");
if (!root) throw new Error("print-root not found");

// Focus the panel before rendering so the first keydown (often Escape) comes
// to the dialog rather than the editor behind it.
root.setAttribute("tabindex", "-1");
root.focus();

render(<App {...__PRINT} />, root);
