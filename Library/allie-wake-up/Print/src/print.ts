import { syscall } from "@silverbulletmd/silverbullet/syscall";
import { panelStyles } from "@silverbulletmd/silverbullet/lib/panel_styles";
import { asset } from "@silverbulletmd/silverbullet/syscalls";
import type {
  PanelViewContext,
  PanelViewResult,
} from "@silverbulletmd/silverbullet/type/manifest";

const PLUG_NAME = "print";

export async function showPrint() {
  await syscall("view.open", "print.preview");
}

export async function printPanel(_ctx: PanelViewContext): Promise<PanelViewResult> {
  const [preamble, css, bundle] = await Promise.all([
    panelStyles(),
    asset.readAsset(PLUG_NAME, "assets/print.css"),
    asset.readAsset(PLUG_NAME, "assets/print.js"),
  ]);
  return {
    html: `${preamble}<style>${css}</style><div id="print-root"></div>`,
    script: `var __PRINT = {};\n${bundle}`,
  };
}
