import { h, render } from "preact";
import { App, type AppProps } from "./components/app.tsx";

// Resolves once every stylesheet <link> in `doc` has loaded (or failed), or
// after `timeoutMs`. In the panel, SilverBullet's component styles, which
// hold its bundled fonts (Lora, Inter), are still loading when the script runs.
export function stylesheetsReady(
  doc: Document,
  timeoutMs = 3000,
): Promise<void> {
  const loaded = new Set([...doc.styleSheets].map((s) => s.ownerNode));
  const pending = [
    ...doc.querySelectorAll<HTMLLinkElement>("link[rel=stylesheet]"),
  ]
    .filter((link) => !loaded.has(link))
    .map(
      (link) =>
        new Promise<void>((resolve) => {
          link.addEventListener("load", () => resolve(), { once: true });
          link.addEventListener("error", () => resolve(), { once: true });
        }),
    );
  if (!pending.length) {
    return Promise.resolve();
  }
  return Promise.race([
    Promise.all(pending).then(() => {}),
    new Promise<void>((resolve) => setTimeout(resolve, timeoutMs)),
  ]);
}

// Renders the dialog into `root` once the styles it reads fonts from are in.
export async function mountDialog(
  root: HTMLElement,
  props: AppProps,
): Promise<void> {
  await stylesheetsReady(props.doc ?? root.ownerDocument);
  render(h(App, props), root);
}
