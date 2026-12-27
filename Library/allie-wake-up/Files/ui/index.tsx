import { h, render } from "preact";
import type { FilesData, HelpData } from "../src/files.ts";
import { App } from "./components/app.tsx";
import { HelpWindow } from "./components/help.tsx";
import { closeHelp, workerHost } from "./host.ts";
import { keepOwnShortcuts } from "./shortcuts.ts";
import { syscallSpace } from "./space.ts";

declare const __FILES: FilesData | HelpData;

const root = document.getElementById("files-root");
if (!root) throw new Error("files-root not found");

keepOwnShortcuts(window);

render(
  "help" in __FILES
    ? h(HelpWindow, { onClose: closeHelp })
    : h(App, {
        current: __FILES.current,
        saved: __FILES.saved,
        space: syscallSpace,
        host: workerHost(__FILES.dock),
        docked: __FILES.dock !== "modal",
      }),
  root,
);
