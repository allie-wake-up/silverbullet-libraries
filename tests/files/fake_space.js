import {
  isInside,
  parentOf,
} from "../../Library/allie-wake-up/Files/ui/model.ts";

const bytes = (s) => new TextEncoder().encode(s);
export const text = (b) => new TextDecoder().decode(b);

// An in-memory SpaceApi. `files` maps paths to text; `folders` lists kept
// folders, or is null for a space that doesn't keep them.
export function fakeSpace({
  files = {},
  folders = [],
  readOnly = [],
  refuse = [],
} = {}) {
  const store = new Map(Object.entries(files).map(([k, v]) => [k, bytes(v)]));
  const kept = folders === null ? null : new Set(folders);
  const calls = [];
  const addParents = (path) => {
    if (!kept) {
      return;
    }
    for (let p = parentOf(path); p; p = parentOf(p)) {
      kept.add(p);
    }
  };
  for (const p of store.keys()) {
    addParents(p);
  }
  const space = {
    store,
    kept,
    calls,
    async list() {
      return {
        files: [...store].map(([name, data]) => ({
          name,
          created: 0,
          lastModified: 1000,
          contentType: name.endsWith(".md")
            ? "text/markdown"
            : name.endsWith(".png")
              ? "image/png"
              : "application/octet-stream",
          size: data.length,
          perm: readOnly.includes(name) ? "ro" : "rw",
        })),
        folders: kept ? [...kept] : null,
      };
    },
    async readFile(path) {
      if (!store.has(path)) {
        throw new Error(`Not found: ${path}`);
      }
      return store.get(path);
    },
    async writeFile(path, data) {
      calls.push(["write", path]);
      store.set(path, data);
      addParents(path);
    },
    async deleteFile(path) {
      calls.push(["delete", path]);
      store.delete(path);
    },
    async createFolder(path) {
      calls.push(["mkdir", path]);
      if (!kept) {
        throw new Error("No folders here");
      }
      kept.add(path);
      addParents(path);
    },
    async deleteFolder(path, recursive) {
      calls.push(["rmdir", path, recursive]);
      const inside = (p) => isInside(p, path);
      if (
        !recursive &&
        ([...store.keys()].some(inside) || [...kept].some(inside))
      ) {
        throw new Error("Not empty");
      }
      for (const p of [...store.keys()]) {
        if (inside(p)) {
          store.delete(p);
        }
      }
      for (const f of [...kept]) {
        if (f === path || inside(f)) {
          kept.delete(f);
        }
      }
    },
    async renameFile(from, to) {
      calls.push(["rename", from, to]);
      if (refuse.includes(from)) {
        return false;
      }
      store.set(to, store.get(from));
      store.delete(from);
      addParents(to);
      return true;
    },
    async leaveBeforeDeleting(gone) {
      calls.push(["leave", [...store.keys()].filter(gone)]);
    },
    async renameFolderFiles(from, to) {
      calls.push(["renamePrefix", from, to]);
      for (const p of [...store.keys()]) {
        if (isInside(p, from)) {
          const dest = to + p.slice(from.length);
          store.set(dest, store.get(p));
          store.delete(p);
          addParents(dest);
        }
      }
      return true;
    },
  };
  return space;
}
