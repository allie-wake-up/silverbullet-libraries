import { useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import {
  createScheduler,
  fitDown,
  frameHtml,
  growUp,
  layout,
  type LayoutOptions,
} from "./engine.ts";

type Resize = typeof fitDown;

// The preview frame and everything that lays it out: relayout when the
// options change, fit and grow, print, and a settled() for tests.
export function usePreview({
  html,
  options,
  print,
  onFontSize,
}: {
  html: string;
  options: LayoutOptions;
  print: (w: Window) => void;
  onFontSize: (size: number) => void; // fit and grow change only the font size
}) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [frameDoc, setFrameDoc] = useState<Document | null>(null);
  const [pages, setPages] = useState(0);
  const schedule = useMemo(() => createScheduler(layout), []);
  const pending = useRef(new Set<Promise<unknown>>()); // layouts, fits and prints still running
  const resizing = useRef(false);
  const latest = useRef(options);
  latest.current = options;

  // Keep a promise in `pending` until it settles.
  const track = <T>(promise: Promise<T>): Promise<T> => {
    pending.current.add(promise);
    const done = () => pending.current.delete(promise);
    promise.then(done, done);
    return promise;
  };

  // The frame is its own document, so it doesn't inherit the page's scrollbar
  // look: copy the theme's scrollbar color and the light/dark color scheme
  // (which draws the native scrollbars when a theme sets no color).
  const matchScrollbar = (doc: Document) => {
    const frame = frameRef.current!;
    const page = frame.ownerDocument.defaultView!.getComputedStyle(frame);
    doc.documentElement.style.scrollbarColor = page.scrollbarColor;
    doc.documentElement.style.colorScheme = page.colorScheme;
  };

  const relayout = (): Promise<unknown> => {
    if (!frameDoc) {
      return Promise.resolve();
    }
    matchScrollbar(frameDoc);
    return track(schedule(frameDoc, html, latest.current).then(setPages));
  };

  // A layout effect, so the relayout is queued in the same task as the change.
  useLayoutEffect(() => {
    relayout();
  }, [frameDoc, options]);

  const loaded = useMemo(() => {
    let resolve!: () => void;
    const promise = new Promise<void>((r) => (resolve = r));
    return { promise, resolve };
  }, []);

  const onLoad = () => {
    setFrameDoc(frameRef.current!.contentDocument);
    loaded.resolve();
  };

  const resize = (fn: Resize) => {
    if (resizing.current || !frameDoc) {
      return;
    }
    resizing.current = true;
    track(
      fn(frameDoc, html, latest.current)
        .then(onFontSize)
        .finally(() => {
          resizing.current = false;
        }),
    );
  };

  // Finish any pending layout, fit or grow first, so the print is complete.
  const printNow = () =>
    track(
      Promise.allSettled([...pending.current])
        .then(relayout)
        .then(() => print(frameRef.current!.contentWindow!)),
    );

  // Resolves once the frame has loaded and nothing is pending.
  const settled = async () => {
    await loaded.promise;
    await new Promise((r) => setTimeout(r, 0)); // let a queued render commit
    while (pending.current.size) {
      await Promise.allSettled([...pending.current]);
      await new Promise((r) => setTimeout(r, 0));
    }
  };

  return {
    frameRef,
    frameDoc,
    srcdoc: useMemo(frameHtml, []),
    onLoad,
    pages,
    fit: () => resize(fitDown),
    grow: () => resize(growUp),
    print: printNow,
    settled,
  };
}
