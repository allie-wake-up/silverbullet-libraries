// Which Lucide icon a row shows, by SilverBullet's own rules: a page's
// pageDecoration.icon, else a default for its kind.
import type { Entry } from "./model.ts";

export function iconName(e: Entry, pageIcons: Record<string, string>): string {
  if (e.kind === "folder") {
    return "folder";
  }
  if (e.kind === "page") {
    return pageIcons[e.path] || "file-text";
  }
  return e.contentType.startsWith("image/") ? "image" : "file";
}

// A decoration can be SVG markup itself rather than an icon's name.
export const isMarkup = (icon: string) => icon.trimStart().startsWith("<svg");
