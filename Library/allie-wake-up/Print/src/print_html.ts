import { panelStyles } from "@silverbulletmd/silverbullet/lib/panel_styles";
import { asset } from "@silverbulletmd/silverbullet/syscalls";
import type { FontEntry } from "../ui/engine.ts";

const PLUG_NAME = "print";

// Everything the dialog needs, handed to the panel as the global __PRINT.
export type PrintData = {
  html: string; // the rendered page
  pageName: string;
  options: unknown; // config.get("print"), normalized by the dialog
  fonts: Record<string, FontEntry>; // fonts.available
};

// The panel's script: the data, then the bundled dialog that reads it.
// `var` so the declaration is visible to the bundle's IIFE when evaluated.
export function panelScript(data: PrintData, bundle: string): string {
  return `var __PRINT = ${JSON.stringify(data)};\n${bundle}`;
}

export async function buildPrintHtml(
  data: PrintData,
): Promise<{ html: string; script: string }> {
  const [preamble, css, bundle] = await Promise.all([
    // SilverBullet's component styles (.sb-*) and the space's styles, so the
    // dialog is themed; our own CSS follows so it takes precedence.
    panelStyles(),
    asset.readAsset(PLUG_NAME, "assets/print.css"),
    asset.readAsset(PLUG_NAME, "assets/print.js"),
  ]);
  return {
    html: `${preamble}<style>${css}</style><div id="print-root"></div>`,
    script: panelScript(data, bundle),
  };
}
