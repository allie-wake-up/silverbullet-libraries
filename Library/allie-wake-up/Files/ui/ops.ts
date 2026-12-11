import type { FileMeta } from "@silverbulletmd/silverbullet/type/index";
import {
  allFolders,
  baseName,
  extensionOf,
  isInside,
  isPagePath,
  joinPath,
  type NewItem,
  parentOf,
} from "./model.ts";

export type Listing = { files: FileMeta[]; folders: string[] | null };

// What the browser needs from SilverBullet; ui/space.ts implements it with
// syscalls, the tests with an in-memory space.
export interface SpaceApi {
  list(): Promise<Listing>;
  readFile(path: string): Promise<Uint8Array>;
  writeFile(path: string, data: Uint8Array): Promise<void>;
  deleteFile(path: string): Promise<void>;
  createFolder(path: string): Promise<void>;
  deleteFolder(path: string, recursive: boolean): Promise<void>;
  // Moves a file or every file in a folder, updating links to them.
  // Resolves false when SilverBullet refused (it says why itself).
  renameFile(from: string, to: string): Promise<boolean>;
  renameFolderFiles(from: string, to: string): Promise<boolean>;
  // Moves the editor off a file about to go, so it can't save it back.
  leaveBeforeDeleting(gone: (path: string) => boolean): Promise<void>;
}

export type OpResult = {
  done: string[]; // the paths created, or the new paths of copies and moves
  failed: { path: string; error: string }[];
};

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

// The space as an operation found it, kept current as the operation goes.
class Snapshot {
  private files: Map<string, FileMeta>;
  readonly keepsFolders: boolean;
  private folders: Set<string>;

  constructor(listing: Listing) {
    this.files = new Map(listing.files.map((f) => [f.name, f]));
    this.keepsFolders = listing.folders !== null;
    this.folders = allFolders(listing.files, listing.folders);
  }
  isFolder = (path: string) => this.folders.has(path);
  exists = (path: string) => this.files.has(path) || this.folders.has(path);
  filesIn = (folder: string) =>
    [...this.files.values()].filter((f) => isInside(f.name, folder));
  foldersIn = (folder: string) =>
    [...this.folders].filter((f) => f === folder || isInside(f, folder));
  readOnly = (path: string) =>
    this.isFolder(path)
      ? this.filesIn(path).some((f) => f.perm === "ro")
      : this.files.get(path)?.perm === "ro";
  addFile(path: string) {
    this.files.set(path, {
      name: path,
      created: 0,
      lastModified: 0,
      contentType: "",
      size: 0,
      perm: "rw",
    });
    this.addFolder(parentOf(path));
  }
  addFolder(path: string) {
    for (let p = path; p !== "" && !this.folders.has(p); p = parentOf(p)) {
      this.folders.add(p);
    }
  }
}

// "Name copy.md", then "Name copy 2.md", ... until one is free.
export function copyName(path: string, exists: (p: string) => boolean) {
  if (!exists(path)) {
    return path;
  }
  const dir = parentOf(path);
  const name = baseName(path);
  const ext = extensionOf(name);
  const stem = ext ? name.slice(0, -(ext.length + 1)) : name;
  const suffix = ext ? `.${ext}` : "";
  for (let n = 1; ; n++) {
    const candidate = joinPath(
      dir,
      `${stem} copy${n === 1 ? "" : ` ${n}`}${suffix}`,
    );
    if (!exists(candidate)) {
      return candidate;
    }
  }
}

export async function create(
  space: SpaceApi,
  item: NewItem,
): Promise<OpResult & { virtualFolder?: string }> {
  const snap = new Snapshot(await space.list());
  if (snap.exists(item.path)) {
    return { done: [], failed: [{ path: item.path, error: "It exists." }] };
  }
  try {
    if (item.kind === "folder") {
      if (!snap.keepsFolders) {
        // Kept only in the browser until a file goes in it.
        return { done: [item.path], failed: [], virtualFolder: item.path };
      }
      await space.createFolder(item.path);
    } else {
      await space.writeFile(item.path, new Uint8Array());
    }
    return { done: [item.path], failed: [] };
  } catch (e) {
    return { done: [], failed: [{ path: item.path, error: message(e) }] };
  }
}

// An upload never overwrites: a taken name gets a copy's name.
export async function upload(
  space: SpaceApi,
  dir: string,
  files: { name: string; content: Uint8Array }[],
): Promise<OpResult> {
  const snap = new Snapshot(await space.list());
  const result: OpResult = { done: [], failed: [] };
  for (const file of files) {
    const path = copyName(joinPath(dir, file.name), snap.exists);
    try {
      await space.writeFile(path, file.content);
      snap.addFile(path);
      result.done.push(path);
    } catch (e) {
      result.failed.push({ path, error: message(e) });
    }
  }
  return result;
}

export async function remove(
  space: SpaceApi,
  paths: string[],
): Promise<OpResult> {
  const snap = new Snapshot(await space.list());
  const result: OpResult = { done: [], failed: [] };
  const deletable = paths.filter((p) => !snap.readOnly(p));
  await space.leaveBeforeDeleting((p) =>
    deletable.some((d) => p === d || isInside(p, d)),
  );
  for (const path of paths) {
    if (snap.readOnly(path)) {
      result.failed.push({ path, error: "It is read-only." });
      continue;
    }
    try {
      if (snap.isFolder(path)) {
        // File by file, so SilverBullet drops each from its index.
        for (const file of snap.filesIn(path)) {
          await space.deleteFile(file.name);
        }
        if (snap.keepsFolders) {
          await space.deleteFolder(path, true);
        }
      } else {
        await space.deleteFile(path);
      }
      result.done.push(path);
    } catch (e) {
      result.failed.push({ path, error: message(e) });
    }
  }
  return result;
}

export async function copy(
  space: SpaceApi,
  paths: string[],
  destDir: string,
): Promise<OpResult> {
  const snap = new Snapshot(await space.list());
  const result: OpResult = { done: [], failed: [] };
  for (const path of paths) {
    if (snap.isFolder(path) && (destDir === path || isInside(destDir, path))) {
      result.failed.push({ path, error: "A folder can't go inside itself." });
      continue;
    }
    const dest = copyName(joinPath(destDir, baseName(path)), snap.exists);
    try {
      if (snap.isFolder(path)) {
        for (const folder of snap.foldersIn(path)) {
          const to = dest + folder.slice(path.length);
          if (snap.keepsFolders) {
            await space.createFolder(to);
          }
          snap.addFolder(to);
        }
        for (const file of snap.filesIn(path)) {
          const to = dest + file.name.slice(path.length);
          await space.writeFile(to, await space.readFile(file.name));
          snap.addFile(to);
        }
      } else {
        await space.writeFile(dest, await space.readFile(path));
        snap.addFile(dest);
      }
      result.done.push(dest);
    } catch (e) {
      result.failed.push({ path, error: message(e) });
    }
  }
  return result;
}

// Moves each of `moves` ([from, to]), updating links to what moves.
export async function move(
  space: SpaceApi,
  moves: [string, string][],
): Promise<OpResult> {
  const snap = new Snapshot(await space.list());
  const result: OpResult = { done: [], failed: [] };
  for (const [from, to] of moves) {
    if (from === to) {
      continue;
    }
    const fail = (error: string) => result.failed.push({ path: from, error });
    const folder = snap.isFolder(from);
    if (folder && isInside(to, from)) {
      fail("A folder can't go inside itself.");
      continue;
    }
    if (snap.exists(to) && from.toLowerCase() !== to.toLowerCase()) {
      fail(`${to} exists.`);
      continue;
    }
    if (snap.readOnly(from)) {
      fail("It is read-only.");
      continue;
    }
    try {
      let ok: boolean;
      if (folder) {
        ok = await space.renameFolderFiles(from, to);
        if (ok && snap.keepsFolders) {
          await moveEmptyFolders(space, snap.foldersIn(from), from, to);
        }
      } else if (isPagePath(from) !== isPagePath(to)) {
        // A page becoming a document or back: SilverBullet can't rename
        // across, so this copies and deletes, and links aren't updated.
        await space.writeFile(to, await space.readFile(from));
        await space.deleteFile(from);
        ok = true;
      } else {
        ok = await space.renameFile(from, to);
      }
      if (ok) {
        result.done.push(to);
      } else {
        fail("SilverBullet didn't move it.");
      }
    } catch (e) {
      fail(message(e));
    }
  }
  return result;
}

// Moving a folder's files leaves its (now empty) folders behind: recreate
// them under the new name, then remove the old ones, deepest first.
async function moveEmptyFolders(
  space: SpaceApi,
  folders: string[],
  from: string,
  to: string,
) {
  const shallowFirst = [...folders].sort(
    (a, b) => a.split("/").length - b.split("/").length,
  );
  for (const f of shallowFirst) {
    await space.createFolder(to + f.slice(from.length));
  }
  for (const f of shallowFirst.reverse()) {
    try {
      await space.deleteFolder(f, false);
    } catch {
      // Something was left in it: keep the folder rather than lose it.
    }
  }
}
