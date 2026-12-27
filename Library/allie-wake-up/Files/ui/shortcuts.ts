import { actionFor } from "./keys.ts";

// SilverBullet replays a panel's Ctrl keys on its own page before the panel
// sees them, where Ctrl-d deletes a line of the open page. This stops the replay of ours.
export function keepOwnShortcuts(panel: Window) {
  const app = panel.parent;
  const onReplay = (e: KeyboardEvent) => {
    const frame = panel.frameElement;
    if (
      frame &&
      app.document.activeElement === frame &&
      e.target === app.document.body &&
      e.ctrlKey &&
      actionFor(e)
    ) {
      e.stopImmediatePropagation();
    }
  };
  app.addEventListener("keydown", onReplay, true);
  panel.addEventListener("pagehide", () =>
    app.removeEventListener("keydown", onReplay, true),
  );
}
