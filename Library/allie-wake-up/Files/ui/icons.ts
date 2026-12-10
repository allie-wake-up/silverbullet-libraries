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

// Plugs can't see a configured index page, so the likely ones, in order.
const HOME_PAGES = ["index.md", "README.md"];

// The space's root shows its home page's icon.
export function homeIcon(
  pageIcons: Record<string, string>,
  exists: (path: string) => boolean,
): string {
  const page = HOME_PAGES.find(exists);
  return (page && pageIcons[page]) || "house";
}

// A decoration can be SVG markup itself rather than an icon's name.
export const isMarkup = (icon: string) => icon.trimStart().startsWith("<svg");
