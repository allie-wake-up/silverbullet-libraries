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
  | "select"
  | "selectAll"
  | "invertSelection"
  | "clearSelection"
  | "new"
  | "upload"
  | "rename"
  | "delete"
  | "copy"
  | "move"
  | "sort"
  | "refresh"
  | "help"
  | "context1"
  | "context2"
  | "context3"
  | "context4"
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
  " ": "select",
  a: "selectAll",
  A: "invertSelection",
  u: "clearSelection",
  n: "new",
  U: "upload",
  r: "rename",
  F2: "rename",
  x: "delete",
  Delete: "delete",
  p: "copy",
  v: "move",
  t: "sort",
  R: "refresh",
  "?": "help",
  "1": "context1",
  "2": "context2",
  "3": "context3",
  "4": "context4",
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
  ["j k  ↓ ↑", "Move down, up; wraps around at the ends"],
  ["g G  Home End", "First, last"],
  ["PgUp PgDn  ^u ^d", "Half a page up, down"],
  ["l  → Enter", "Open file or folder"],
  ["h  ← Backspace", "Parent folder"],
  ["~", "Space root"],
  ["-", "Previous folder"],
  ["/", "Filter (Enter keeps it, Esc clears it)"],
  ["Space", "Select or unselect, then move down"],
  ["a  A  u", "Select all, invert, unselect all"],
  ["n", "New: name/ makes a folder, no extension a page"],
  ["U", "Upload files here"],
  ["r  F2", "Rename"],
  ["x  Delete", "Delete selection, or the file under the cursor"],
  ["p", "Copy selection here"],
  ["v", "Move selection here (links follow)"],
  ["t then n s t e r", "Sort by name, size, time, extension; reverse"],
  ["R  ^l", "Refresh"],
  ["1 2 3 4", "Switch context; 1• follows the open file"],
  ["?", "This help"],
  ["q", "Close"],
  ["Esc", "Back to the editor (a docked browser stays open)"],
];
