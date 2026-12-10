// nnn's contexts: four browsers in one, each in its own folder. The first
// follows the file open in the editor.
import { parentOf, ROOT, type Sort } from "./model.ts";

export type Context = {
  dir: string;
  prevDir: string | null; // where - goes back to
  cursor: string | null;
  cursorByDir: Record<string, string>; // where the cursor was left in each folder
  filter: string;
  sort: Sort;
};

// Kept by the worker between openings, so plain data.
export type Contexts = {
  list: (Context | null)[]; // null: not used yet
  active: number;
};

export const CONTEXTS = 4;
export const FOLLOWING = 0;

export const fresh = (dir: string, cursor: string | null): Context => ({
  dir,
  prevDir: null,
  cursor,
  cursorByDir: {},
  filter: "",
  sort: { key: "name", reverse: false },
});

// Into `to`, leaving the cursor's place behind to come back to.
export function goTo(
  c: Context,
  to: string,
  leaving: string | undefined,
  cursorTo?: string,
): Context {
  const cursorByDir = leaving
    ? { ...c.cursorByDir, [c.dir]: leaving }
    : c.cursorByDir;
  return {
    ...c,
    prevDir: c.dir,
    dir: to,
    filter: "",
    cursor: cursorTo ?? cursorByDir[to] ?? null,
    cursorByDir,
  };
}

// The cursor on `path`, going to its folder if need be.
export function showFile(c: Context, path: string): Context {
  if (!path) {
    return c;
  }
  return parentOf(path) === c.dir
    ? { ...c, cursor: path }
    : goTo(c, parentOf(path), c.cursor ?? undefined, path);
}

// The following context starts at the open file; the others where they were left.
export function restore(saved: Contexts | null, current: string): Contexts {
  const list: (Context | null)[] =
    saved?.list.slice() ?? Array(CONTEXTS).fill(null);
  list[FOLLOWING] = showFile(
    list[FOLLOWING] ?? fresh(parentOf(current), null),
    current,
  );
  return { list, active: saved?.active ?? FOLLOWING };
}

// A context used for the first time starts where the active one is.
export function switchTo(cs: Contexts, n: number): Contexts {
  if (cs.list[n]) {
    return { ...cs, active: n };
  }
  const from = cs.list[cs.active]!;
  const list = cs.list.slice();
  list[n] = { ...fresh(from.dir, from.cursor), sort: from.sort };
  return { list, active: n };
}

export function update(
  cs: Contexts,
  n: number,
  fn: (c: Context) => Context,
): Contexts {
  const c = cs.list[n];
  if (!c) {
    return cs;
  }
  const next = fn(c);
  return next === c
    ? cs
    : { ...cs, list: cs.list.map((x, i) => (i === n ? next : x)) };
}

// A folder that went away (moved, deleted, renamed) leaves each context in
// the nearest one still there.
export function settle(cs: Contexts, folders: Set<string>): Contexts {
  let next = cs;
  cs.list.forEach((c, i) => {
    if (c && c.dir !== ROOT && !folders.has(c.dir)) {
      let d = parentOf(c.dir);
      while (d !== ROOT && !folders.has(d)) {
        d = parentOf(d);
      }
      next = update(next, i, (x) => ({ ...x, dir: d }));
    }
  });
  return next;
}
