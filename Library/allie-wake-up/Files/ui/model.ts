import type { FileMeta } from "@silverbulletmd/silverbullet/type/index";

export type EntryKind = "folder" | "page" | "document";

export type Entry = {
  name: string;
  path: string; // folders have no trailing slash
  kind: EntryKind;
  size: number; // a folder's is the total of the files in it
  modified: number;
  readOnly: boolean;
  contentType: string; // "" for a folder
};

export type SortKey = "name" | "size" | "time" | "extension";
export type Sort = { key: SortKey; reverse: boolean };

export const ROOT = "";

export const isPagePath = (path: string) => path.endsWith(".md");
export const pageName = (path: string) => path.slice(0, -3);

export function parentOf(path: string): string {
  const i = path.lastIndexOf("/");
  return i < 0 ? ROOT : path.slice(0, i);
}

export function baseName(path: string): string {
  return path.slice(path.lastIndexOf("/") + 1);
}

export function joinPath(dir: string, name: string): string {
  return dir === ROOT ? name : `${dir}/${name}`;
}

export function extensionOf(name: string): string {
  const i = name.lastIndexOf(".");
  return i <= 0 ? "" : name.slice(i + 1).toLowerCase();
}

export const isInside = (path: string, folder: string) =>
  folder === ROOT || path.startsWith(`${folder}/`);

// The folder `path` is in, and every folder above it, nearest first.
export function ancestorsOf(path: string): string[] {
  const out: string[] = [];
  for (let p = parentOf(path); p !== ROOT; p = parentOf(p)) {
    out.push(p);
  }
  return out;
}

// Every folder the space has: those it keeps, those its files imply, and
// `extra` (made in this session on a space that doesn't keep folders).
export function allFolders(
  files: FileMeta[],
  folders: string[] | null,
  extra: Iterable<string> = [],
): Set<string> {
  const out = new Set<string>();
  const add = (f: string) => {
    if (f === ROOT || out.has(f)) {
      return;
    }
    out.add(f);
    add(parentOf(f));
  };
  for (const f of folders ?? []) {
    add(f);
  }
  for (const f of extra) {
    add(f);
  }
  for (const file of files) {
    add(parentOf(file.name));
  }
  return out;
}

// The entries directly inside `dir`.
export function listDir(
  dir: string,
  files: FileMeta[],
  folders: Set<string>,
): Entry[] {
  const children = new Map<string, Entry>();
  for (const f of folders) {
    if (f !== dir && parentOf(f) === dir) {
      children.set(f, {
        name: baseName(f),
        path: f,
        kind: "folder",
        size: 0,
        modified: 0,
        readOnly: false,
        contentType: "",
      });
    }
  }
  for (const file of files) {
    if (!isInside(file.name, dir)) {
      continue;
    }
    const rest = dir === ROOT ? file.name : file.name.slice(dir.length + 1);
    const slash = rest.indexOf("/");
    if (slash < 0) {
      children.set(file.name, {
        name: rest,
        path: file.name,
        kind: isPagePath(file.name) ? "page" : "document",
        size: file.size,
        modified: file.lastModified,
        readOnly: file.perm === "ro",
        contentType: file.contentType,
      });
      continue;
    }
    const folder = children.get(joinPath(dir, rest.slice(0, slash)));
    if (folder) {
      folder.size += file.size;
      folder.modified = Math.max(folder.modified, file.lastModified);
      folder.readOnly ||= file.perm === "ro";
    }
  }
  return [...children.values()];
}

const collator = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: "base",
});

const compareBy: Record<SortKey, (a: Entry, b: Entry) => number> = {
  name: (a, b) => collator.compare(a.name, b.name),
  size: (a, b) => b.size - a.size,
  time: (a, b) => b.modified - a.modified,
  extension: (a, b) =>
    collator.compare(extensionOf(a.name), extensionOf(b.name)),
};

// Folders first, as nnn lists them; ties fall back to the name.
export function sortEntries(entries: Entry[], sort: Sort): Entry[] {
  const dir = sort.reverse ? -1 : 1;
  return [...entries].sort((a, b) => {
    if ((a.kind === "folder") !== (b.kind === "folder")) {
      return a.kind === "folder" ? -1 : 1;
    }
    return (
      dir * (compareBy[sort.key](a, b) || compareBy.name(a, b)) ||
      collator.compare(a.path, b.path)
    );
  });
}

export function visibleEntries(entries: Entry[], filter: string): Entry[] {
  const needle = filter.toLowerCase();
  return entries.filter(
    (e) =>
      !e.name.startsWith(".") &&
      (!needle || e.name.toLowerCase().includes(needle)),
  );
}

// Why `name` can't name a file or folder, or undefined when it can.
// `nested` allows a path below the current folder ("a/b").
export function nameProblem(name: string, nested = false): string | undefined {
  if (!name.trim()) {
    return "The name is empty.";
  }
  const parts = name.split("/");
  if (!nested && parts.length > 1) {
    return "A name can't contain /.";
  }
  for (const part of parts) {
    if (!part) {
      return "The name has an empty folder in it (//).";
    }
    if (part === "." || part === "..") {
      return `"${part}" can't be a name.`;
    }
    if (part !== part.trim()) {
      return "A name can't start or end with a space.";
    }
  }
  return undefined;
}

export type NewItem = { kind: "folder" | "page" | "document"; path: string };

// What "New" makes of a typed name: a trailing / makes a folder, a name with
// no extension a page, and anything else a file named as typed.
export function newItemFor(dir: string, typed: string): NewItem | string {
  const folder = typed.endsWith("/");
  const name = folder ? typed.slice(0, -1) : typed;
  const problem = nameProblem(name, true);
  if (problem) {
    return problem;
  }
  const path = joinPath(dir, name);
  if (folder) {
    return { kind: "folder", path };
  }
  if (!baseName(name).includes(".")) {
    return { kind: "page", path: `${path}.md` };
  }
  return { kind: isPagePath(path) ? "page" : "document", path };
}

export function formatSize(bytes: number): string {
  const units = ["B", "K", "M", "G"];
  let n = bytes;
  let u = 0;
  while (n >= 1024 && u < units.length - 1) {
    n /= 1024;
    u++;
  }
  return u === 0
    ? `${n}B`
    : `${n < 10 ? n.toFixed(1) : Math.round(n)}${units[u]}`;
}

export function formatTime(ms: number, now = Date.now()): string {
  if (!ms) {
    return "";
  }
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, "0");
  const date = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const sameDay = new Date(now).toDateString() === d.toDateString();
  return sameDay ? `${pad(d.getHours())}:${pad(d.getMinutes())}` : date;
}
