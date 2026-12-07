import { render } from "preact";

const root = document.getElementById("print-root");
if (!root) throw new Error("print-root not found");
render(<p>Print</p>, root);
