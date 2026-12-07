import { syscall } from "@silverbulletmd/silverbullet/syscall";
import { config, editor } from "@silverbulletmd/silverbullet/syscalls";
import type {
  PanelViewContext,
  PanelViewResult,
} from "@silverbulletmd/silverbullet/type/manifest";
import type { FontEntry } from "../ui/engine.ts";
import { buildPrintHtml } from "./print_html.ts";
import { resolveImagePaths, stripFrontmatter } from "./text.ts";

const VIEW = "print.preview";

// Print: Page
export async function showPrint() {
  await syscall("view.open", VIEW);
}

// Builds the Print view's panel (declared on this function in the manifest)
// for the page open in the editor.
export async function printPanel(ctx: PanelViewContext): Promise<PanelViewResult> {
  if (!ctx.page) return { error: "Open a page to print." };
  const text = resolveImagePaths(stripFrontmatter(await editor.getText()), ctx.page);
  const [html, options, fonts] = await Promise.all([
    // `expand` evaluates Lua expressions and transclusions, as the page shows them.
    syscall("markdown.markdownToHtml", text, { expand: true }) as Promise<string>,
    config.get<unknown>("print", {}),
    config.get<Record<string, FontEntry>>("fonts.available", {}),
  ]);
  return buildPrintHtml({ html, pageName: ctx.page, options, fonts });
}
