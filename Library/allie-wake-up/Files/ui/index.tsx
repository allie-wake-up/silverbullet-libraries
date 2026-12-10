import { h, render } from "preact";
import type { FilesData } from "../src/files.ts";
import { App } from "./components/app.tsx";
import { workerHost } from "./host.ts";
import { syscallSpace } from "./space.ts";

declare const __FILES: FilesData;

const root = document.getElementById("files-root");
if (!root) throw new Error("files-root not found");

render(
  h(App, {
    current: __FILES.current,
    saved: __FILES.saved,
    space: syscallSpace,
    host: workerHost(__FILES.dock),
    docked: __FILES.dock !== "modal",
  }),
  root,
);
