import type { SortKey } from "./model.ts";

export type Action =
  | "up"
  | "down"
  | "top"
  | "bottom"
  | "pageUp"
  | "pageDown"
  | "open"
  | "parent"
  | "root"
  | "back"
  | "filter"
  | "toggleHidden"
  | "select"
  | "selectAll"
  | "invertSelection"
  | "clearSelection"
  | "new"
  | "rename"
  | "delete"
  | "copy"
  | "move"
  | "sort"
  | "refresh"
  | "help"
  | "quit"
  | "leave";

type KeyLike = Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "altKey">;

const plain: Record<string, Action> = {
  j: "down",
  ArrowDown: "down",
  k: "up",
  ArrowUp: "up",
  g: "top",
  Home: "top",
  G: "bottom",
  End: "bottom",
  PageUp: "pageUp",
  PageDown: "pageDown",
  l: "open",
  ArrowRight: "open",
  Enter: "open",
  h: "parent",
  ArrowLeft: "parent",
  Backspace: "parent",
  "~": "root",
  "-": "back",
  "/": "filter",
  ".": "toggleHidden",
  " ": "select",
  a: "selectAll",
  A: "invertSelection",
  u: "clearSelection",
  n: "new",
  r: "rename",
  F2: "rename",
  x: "delete",
  Delete: "delete",
  p: "copy",
  v: "move",
  t: "sort",
  R: "refresh",
  "?": "help",
  q: "quit",
  Escape: "leave",
};

const withCtrl: Record<string, Action> = {
  d: "pageDown",
  u: "pageUp",
  f: "pageDown",
  b: "pageUp",
  l: "refresh",
};

export function actionFor(e: KeyLike): Action | undefined {
  if (e.metaKey || e.altKey) {
    return undefined;
  }
  return e.ctrlKey ? withCtrl[e.key] : plain[e.key];
}

// The key after "t" (sort), as nnn reads it; "r" reverses the order.
export function sortKeyFor(key: string): SortKey | "reverse" | undefined {
  return (
    { n: "name", s: "size", t: "time", e: "extension", r: "reverse" } as const
  )[key];
}

// The help screen's rows.
export const HELP: [string, string][] = [
  ["j k  ↓ ↑", "Move down, up"],
  ["g G  Home End", "First, last"],
  ["PgUp PgDn  ^u ^d", "Page up, down"],
  ["l  → Enter", "Open file or folder"],
  ["h  ← Backspace", "Parent folder"],
  ["~", "Space root"],
  ["-", "Previous folder"],
  ["/", "Filter (Enter keeps it, Esc clears it)"],
  [".", "Show or hide dotfiles"],
  ["Space", "Select or unselect, then move down"],
  ["a  A  u", "Select all, invert, unselect all"],
  ["n", "New: name/ makes a folder, no extension a page"],
  ["r  F2", "Rename"],
  ["x  Delete", "Delete selection, or the file under the cursor"],
  ["p", "Copy selection here"],
  ["v", "Move selection here (links follow)"],
  ["t then n s t e r", "Sort by name, size, time, extension; reverse"],
  ["R  ^l", "Refresh"],
  ["?", "This help"],
  ["q", "Close"],
  ["Esc", "Back to the editor (a docked browser stays open)"],
];
