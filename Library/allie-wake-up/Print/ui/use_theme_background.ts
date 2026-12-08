import { useEffect, useState } from "preact/hooks";

const read = (doc: Document) =>
  doc
    .defaultView!.getComputedStyle(doc.documentElement)
    .getPropertyValue("--root-background-color")
    .trim();

// The theme's background color in `doc`, kept current. In the plug's panel,
// SilverBullet applies the theme after the panel loads (the root's
// data-sb-scheme and the #sb-theme styles), and again when the theme changes.
export function useThemeBackground(doc: Document): string {
  const [background, setBackground] = useState(() => read(doc));
  useEffect(() => {
    const update = () => setBackground(read(doc));
    const observer = new MutationObserver(update);
    observer.observe(doc.documentElement, { attributes: true });
    const theme = doc.getElementById("sb-theme");
    if (theme) {
      observer.observe(theme, {
        childList: true,
        subtree: true,
        characterData: true,
      });
    }
    update();
    return () => observer.disconnect();
  }, [doc]);
  return background;
}
