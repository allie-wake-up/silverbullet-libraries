import { useCallback, useEffect, useMemo, useState } from "preact/hooks";
import type { PrintData } from "../../src/print_html.ts";
import { titleFromPageName } from "../../src/text.ts";
import { fontFaceCss, type LayoutOptions, printFrame } from "../engine.ts";
import { fontChoices } from "../fonts.ts";
import { dismiss } from "../host.ts";
import {
  clampStep,
  LIMITS,
  normalizeOptions,
  type PrintOptions,
  type SteppedKey,
} from "../options.ts";
import { useEscape } from "../use_escape.ts";
import { useThemeBackground } from "../use_theme_background.ts";
import { usePreview } from "../use_preview.ts";
import { Preview } from "./preview.tsx";
import { Sidebar } from "./sidebar.tsx";

export type AppProps = PrintData & {
  print?: (w: Window) => void; // tests replace printing
  doc?: Document; // whose stylesheets hold the space's @font-face rules
  onDismiss?: () => void;
  onReady?: (api: { settled(): Promise<void> }) => void; // for tests
};

const closeDialog = () => dismiss();

// The Print dialog: the paper preview and its sidebar.
export function App({
  html,
  pageName,
  options: configured,
  fonts,
  print = printFrame,
  doc = document,
  onDismiss = closeDialog,
  onReady,
}: AppProps) {
  const [options, setOptions] = useState<PrintOptions>(() =>
    normalizeOptions(configured),
  );
  const set = useCallback(
    <K extends keyof PrintOptions>(key: K, value: PrintOptions[K]) =>
      setOptions((o) => ({ ...o, [key]: value })),
    [],
  );
  const step = useCallback(
    (key: SteppedKey, direction: -1 | 1) =>
      setOptions((o) => ({
        ...o,
        [key]: clampStep(o[key] + direction * LIMITS[key].step, LIMITS[key]),
      })),
    [],
  );

  // The font's family and @font-face rules, once per font.
  const fontCache = useMemo(
    () => new Map<string, { family: string; css: string }>(),
    [doc],
  );
  const fontFor = (key: string) => {
    if (!fontCache.has(key)) {
      const entry = fonts[key];
      fontCache.set(
        key,
        entry?.family
          ? { family: entry.family, css: fontFaceCss(doc, entry) }
          : { family: key, css: "" },
      ); // a free-form CSS family
    }
    return fontCache.get(key)!;
  };

  const background = useThemeBackground(doc);
  const layoutOptions = useMemo((): LayoutOptions => {
    const font = fontFor(options.font);
    return {
      ...options,
      fontFamily: font.family,
      fontCss: font.css,
      title: options.showTitle ? titleFromPageName(pageName) : undefined,
      background,
    };
  }, [options, background]);

  const preview = usePreview({
    html,
    options: layoutOptions,
    print,
    onFontSize: (size) => set("fontSize", size),
  });

  useEscape(doc.defaultView, onDismiss);
  useEscape(preview.frameDoc, onDismiss);
  useEffect(() => onReady?.({ settled: preview.settled }), []);

  return (
    <div class="print-root">
      <Preview
        frameRef={preview.frameRef}
        srcdoc={preview.srcdoc}
        onLoad={preview.onLoad}
      />
      <Sidebar
        options={options}
        set={set}
        step={step}
        fonts={useMemo(() => fontChoices(fonts, options.font), [fonts])}
        pages={preview.pages}
        onFit={preview.fit}
        onGrow={preview.grow}
        onPrint={preview.print}
      />
    </div>
  );
}
