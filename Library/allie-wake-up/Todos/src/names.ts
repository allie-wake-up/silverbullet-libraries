import {
  isMarkdownPath,
  isValidName,
  parseToRef,
} from "@silverbulletmd/silverbullet/lib/ref";

const MAX_LENGTH = 100;

export function shortId(uid: string): string {
  return uid
    .replace(/[^a-z0-9]/gi, "")
    .slice(0, 8)
    .toLowerCase();
}

function isPageName(name: string): boolean {
  const ref = parseToRef(name);
  return isValidName(name) && !!ref && isMarkdownPath(ref.path);
}

// The last part of a page's name for a title, without the folder.
export function nameFromTitle(title: string): string {
  const name = [
    ...title
      .replace(/[\\/@#|<>$^[\]]/g, "-")
      .replace(/\s+/g, " ")
      .trim(),
  ]
    .slice(0, MAX_LENGTH)
    .join("")
    .replace(/^\.+/, "")
    // "Buy v1.2" would otherwise be a document with the extension "2"
    .replace(/\.(?=[a-z0-9]+$)/i, "-")
    .trim();
  return isPageName(name) ? name : "Untitled";
}

export async function uniqueName(
  folder: string,
  title: string,
  uid: string,
  isTaken: (name: string) => Promise<boolean>,
): Promise<string> {
  const name = folder + nameFromTitle(title);
  if (!(await isTaken(name))) {
    return name;
  }
  const id = shortId(uid);
  const short = `${name} (${id.slice(0, 4)})`;
  return (await isTaken(short)) ? `${name} (${id})` : short;
}

export function folderOf(page: string): string {
  return page.slice(0, page.lastIndexOf("/") + 1);
}

export function nameMatchesTitle(
  page: string,
  title: string,
  uid: string,
): boolean {
  const leaf = page.slice(folderOf(page).length);
  const name = nameFromTitle(title);
  const id = shortId(uid);
  return [name, `${name} (${id.slice(0, 4)})`, `${name} (${id})`].includes(
    leaf,
  );
}
