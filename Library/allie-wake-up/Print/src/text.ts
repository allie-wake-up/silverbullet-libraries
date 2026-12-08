// Preparing a page's markdown for printing, and naming it.

export function stripFrontmatter(text: string | null | undefined): string {
  const t = text ?? "";
  const m = /^---\r?\n(?:[\s\S]*?\r?\n)?---[ \t]*(\r?\n|$)/.exec(t);
  return m ? t.slice(m[0].length) : t;
}

// markdownToHtml resolves image paths from the space root, but the editor
// resolves relative ones from the page's folder. Prefix relative image paths
// with that folder so the print shows what the editor shows.
export function resolveImagePaths(text: string, pageName: string): string {
  const slash = String(pageName ?? "").lastIndexOf("/");
  if (slash < 0) {
    return text;
  }
  const folder = pageName.slice(0, slash + 1);
  const relative = (url: string) => !/^([a-z][a-z0-9+.-]*:|\/|#)/i.test(url);
  let fence: string | null = null;
  return String(text ?? "")
    .split("\n")
    .map((line) => {
      const f = /^\s*(`{3,}|~{3,})/.exec(line);
      if (f) {
        if (!fence) {
          fence = f[1][0];
        } else if (f[1][0] === fence) {
          fence = null;
        }
        return line;
      }
      if (fence) {
        return line;
      }
      return line.replace(
        /(!\[[^\]]*\]\(\s*)(<[^>]+>|[^\s)]+)/g,
        (whole, head: string, url: string) => {
          if (url.startsWith("<")) {
            const inner = url.slice(1, -1);
            return relative(inner) ? `${head}<${folder}${inner}>` : whole;
          }
          return relative(url) ? `${head}${folder}${url}` : whole;
        },
      );
    })
    .join("\n");
}

// The last segment of a page name: "Songs/Paper Lanterns" → "Paper Lanterns".
export function titleFromPageName(name: string | null | undefined): string {
  const parts = String(name ?? "").split("/");
  return parts[parts.length - 1];
}
