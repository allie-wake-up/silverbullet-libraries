import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "preact/hooks";
import type { Host } from "../host.ts";
import { type Action, actionFor, sortKeyFor } from "../keys.ts";
import {
  allFolders,
  baseName,
  type Entry,
  isInside,
  joinPath,
  listDir,
  nameProblem,
  newItemFor,
  parentOf,
  ROOT,
  type Sort,
  sortEntries,
  visibleEntries,
} from "../model.ts";
import {
  copy,
  create,
  type Listing,
  move,
  type OpResult,
  remove,
  type SpaceApi,
} from "../ops.ts";
import { Help } from "./help.tsx";
import { FileList } from "./file_list.tsx";
import { StatusBar } from "./status_bar.tsx";

export type AppProps = {
  current: string; // the path open in the editor
  space: SpaceApi;
  host: Host;
  docked?: boolean; // in a sidebar or the bottom panel, not the modal
  followEvery?: number; // ms between looks at the file open in the editor
  now?: number;
};

export type Mode =
  | { kind: "list" }
  | { kind: "filter" }
  | { kind: "sort" }
  | { kind: "help" }
  | { kind: "new" }
  | { kind: "rename"; path: string }
  | { kind: "confirmDelete"; paths: string[] };

export type Message = { text: string; error?: boolean };

const LIST: Mode = { kind: "list" };

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function summary(verb: string, result: OpResult): Message {
  const parts = [];
  if (result.done.length) {
    parts.push(`${verb} ${plural(result.done.length, "item")}.`);
  }
  for (const f of result.failed) {
    parts.push(`${baseName(f.path)}: ${f.error}`);
  }
  return {
    text: parts.join(" ") || "Nothing to do.",
    error: result.failed.length > 0,
  };
}

// The file browser: a folder's entries, moved through with the keyboard.
export function App({
  current,
  space,
  host,
  docked = false,
  followEvery = 500,
  now,
}: AppProps) {
  const [listing, setListing] = useState<Listing | null>(null);
  const [virtualFolders, setVirtualFolders] = useState<Set<string>>(
    () => new Set(),
  );
  const [dir, setDir] = useState(() => parentOf(current));
  const [prevDir, setPrevDir] = useState<string | null>(null);
  const [cursor, setCursor] = useState<string | null>(current || null);
  const [selection, setSelection] = useState<Set<string>>(() => new Set());
  const [sort, setSort] = useState<Sort>({ key: "name", reverse: false });
  const [showHidden, setShowHidden] = useState(false);
  const [filter, setFilter] = useState("");
  const [mode, setMode] = useState<Mode>(LIST);
  const [message, setMessage] = useState<Message | null>(null);
  const [busy, setBusy] = useState(false);
  const cursorByDir = useRef(new Map<string, string>());
  const rootRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const folders = useMemo(
    () =>
      listing
        ? allFolders(listing.files, listing.folders, virtualFolders)
        : new Set<string>(),
    [listing, virtualFolders],
  );
  const entries = useMemo(
    () =>
      listing
        ? sortEntries(
            visibleEntries(listDir(dir, listing.files, folders), {
              showHidden,
              filter,
            }),
            sort,
          )
        : [],
    [listing, folders, dir, showHidden, filter, sort],
  );
  const found = entries.findIndex((e) => e.path === cursor);
  const index = found >= 0 ? found : 0;
  const entry: Entry | undefined = entries[index];

  const refresh = async () => {
    const next = await space.list();
    setListing(next);
    return next;
  };

  useEffect(() => {
    refresh().catch((e) =>
      setMessage({ text: `Couldn't list the space: ${e}`, error: true }),
    );
    if (!docked) {
      rootRef.current?.focus();
    } else {
      // Focusing here takes it from the editor, so only when asked for.
      host.claimFocus().then((claim) => claim && rootRef.current?.focus());
    }
  }, []);

  // A folder that went away (moved, deleted, renamed) leaves us in the
  // nearest one still there.
  useEffect(() => {
    if (listing && dir !== ROOT && !folders.has(dir)) {
      let d = parentOf(dir);
      while (d !== ROOT && !folders.has(d)) {
        d = parentOf(d);
      }
      setDir(d);
    }
  }, [listing, folders, dir]);

  // Takes the keyboard back from a closed prompt, which leaves it on the body.
  useLayoutEffect(() => {
    const root = rootRef.current;
    const doc = root?.ownerDocument;
    if (
      root &&
      doc?.hasFocus() &&
      (doc.activeElement === doc.body || root.contains(doc.activeElement)) &&
      (mode.kind === "list" || mode.kind === "sort")
    ) {
      root.focus();
    }
  }, [mode]);

  const go = (to: string, cursorTo?: string) => {
    if (entry) {
      cursorByDir.current.set(dir, entry.path);
    }
    setPrevDir(dir);
    setDir(to);
    setFilter("");
    setCursor(cursorTo ?? cursorByDir.current.get(to) ?? null);
  };

  const moveCursor = (to: number) => {
    const target = entries[Math.max(0, Math.min(entries.length - 1, to))];
    if (target) {
      setCursor(target.path);
    }
  };

  const pageRows = () => {
    const list = listRef.current;
    const row = list?.querySelector<HTMLElement>(".files-row");
    return list && row
      ? Math.max(1, Math.floor(list.clientHeight / row.offsetHeight) - 1)
      : 10;
  };

  const targets = () =>
    selection.size ? [...selection] : entry ? [entry.path] : [];

  // Runs an operation, then shows what came of it in the refreshed listing.
  const run = async <R extends OpResult>(
    verb: string,
    op: () => Promise<R>,
    after?: (result: R) => void,
  ) => {
    setBusy(true);
    setMessage({ text: "Working…" });
    try {
      const result = await op();
      await refresh();
      setMessage(summary(verb, result));
      after?.(result);
    } catch (e) {
      setMessage({ text: String(e), error: true });
    } finally {
      setBusy(false);
    }
  };

  const pasteHere = (verb: "Copied" | "Moved") => {
    if (!selection.size) {
      setMessage({ text: "Nothing selected: Space selects.", error: true });
      return;
    }
    const paths = [...selection];
    run(
      verb,
      () =>
        verb === "Copied"
          ? copy(space, paths, dir)
          : move(
              space,
              paths.map((p) => [p, joinPath(dir, baseName(p))]),
            ),
      (result) => {
        setSelection(new Set());
        if (result.done[0]) {
          setCursor(result.done[0]);
        }
      },
    );
  };

  const toggle = (set: Set<string>, path: string) => {
    const next = new Set(set);
    if (!next.delete(path)) {
      next.add(path);
    }
    return next;
  };

  const perform = (action: Action) => {
    switch (action) {
      case "down":
        return moveCursor(index + 1);
      case "up":
        return moveCursor(index - 1);
      case "top":
        return moveCursor(0);
      case "bottom":
        return moveCursor(entries.length - 1);
      case "pageDown":
        return moveCursor(index + pageRows());
      case "pageUp":
        return moveCursor(index - pageRows());
      case "open":
        if (!entry) {
          return;
        }
        if (entry.kind === "folder") {
          return go(entry.path);
        }
        return void host.open(entry.path);
      case "parent":
        if (dir !== ROOT) {
          go(parentOf(dir), dir);
        }
        return;
      case "root":
        return go(ROOT);
      case "back":
        if (prevDir !== null && (prevDir === ROOT || folders.has(prevDir))) {
          go(prevDir);
        }
        return;
      case "filter":
        return setMode({ kind: "filter" });
      case "toggleHidden":
        return setShowHidden((s) => !s);
      case "select":
        if (entry) {
          setSelection((s) => toggle(s, entry.path));
          moveCursor(index + 1);
        }
        return;
      case "selectAll":
        return setSelection(
          (s) => new Set([...s, ...entries.map((e) => e.path)]),
        );
      case "invertSelection":
        return setSelection((s) => {
          let next = s;
          for (const e of entries) {
            next = toggle(next, e.path);
          }
          return next;
        });
      case "clearSelection":
        return setSelection(new Set());
      case "new":
        return setMode({ kind: "new" });
      case "rename":
        if (entry) {
          setMode({ kind: "rename", path: entry.path });
        }
        return;
      case "delete": {
        const paths = targets();
        if (paths.length) {
          setMode({ kind: "confirmDelete", paths });
        }
        return;
      }
      case "copy":
        return pasteHere("Copied");
      case "move":
        return pasteHere("Moved");
      case "sort":
        return setMode({ kind: "sort" });
      case "refresh":
        return void refresh();
      case "help":
        return setMode({ kind: "help" });
      case "quit":
        return void host.close();
      case "leave":
        if (filter) {
          return setFilter("");
        }
        return void host.leave();
    }
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement) {
      return; // the status bar's input handles its own keys
    }
    if (mode.kind === "help") {
      e.preventDefault();
      setMode(LIST);
      return;
    }
    if (mode.kind === "sort") {
      e.preventDefault();
      const key = sortKeyFor(e.key);
      if (key === "reverse") {
        setSort((s) => ({ ...s, reverse: !s.reverse }));
      } else if (key) {
        setSort({ key, reverse: false });
      }
      setMode(LIST);
      return;
    }
    if (mode.kind === "confirmDelete") {
      e.preventDefault();
      const paths = mode.paths;
      setMode(LIST);
      if (e.key === "y" || e.key === "Y") {
        run(
          "Deleted",
          () => remove(space, paths),
          (result) =>
            setSelection((s) => {
              const next = new Set(s);
              for (const p of result.done) {
                for (const sel of s) {
                  if (sel === p || isInside(sel, p)) {
                    next.delete(sel);
                  }
                }
              }
              return next;
            }),
        );
      } else {
        setMessage({ text: "Not deleted." });
      }
      return;
    }
    const action = actionFor(e);
    if (!action || busy) {
      return;
    }
    e.preventDefault();
    setMessage(null);
    perform(action);
  };

  // On the panel's window, not the root: a docked browser's panel gets focus
  // on its body when SilverBullet opens it.
  const keyHandler = useRef(onKeyDown);
  keyHandler.current = onKeyDown;
  useEffect(() => {
    const win = rootRef.current!.ownerDocument.defaultView!;
    const listener = (e: KeyboardEvent) => keyHandler.current(e);
    win.addEventListener("keydown", listener);
    return () => win.removeEventListener("keydown", listener);
  }, []);

  // With files.followEditor on, a file opened elsewhere (the page picker, a
  // link) brings the browser to its folder, the cursor on it.
  const follow = (path: string) => {
    if (parentOf(path) === dir) {
      setCursor(path);
    } else {
      go(parentOf(path), path);
    }
  };
  const followRef = useRef(follow);
  followRef.current = follow;
  const idle = mode.kind === "list" && !busy;
  const idleRef = useRef(idle);
  idleRef.current = idle;
  useEffect(() => {
    let seen = current;
    let looking = false;
    const look = async () => {
      if (looking || !idleRef.current || document.hidden) {
        return;
      }
      looking = true;
      try {
        const path = await host.followedPath();
        if (path && path !== seen && idleRef.current) {
          seen = path;
          followRef.current(path);
        }
      } catch {
        // The editor between pages: look again next time.
      } finally {
        looking = false;
      }
    };
    const timer = setInterval(look, followEvery);
    return () => clearInterval(timer);
  }, []);

  const submitName = (typed: string) => {
    if (mode.kind === "new") {
      const item = newItemFor(dir, typed);
      if (typeof item === "string") {
        return setMessage({ text: item, error: true });
      }
      setMode(LIST);
      // The entry to land on: the new item, or the folder it was made in.
      const top = joinPath(
        dir,
        item.path.slice(dir ? dir.length + 1 : 0).split("/")[0],
      );
      run(
        "Created",
        () => create(space, item),
        (result) => {
          const virtual = result.virtualFolder;
          if (virtual) {
            setVirtualFolders((v) => new Set(v).add(virtual));
          }
          if (result.done.length) {
            setCursor(top);
          }
        },
      );
    } else if (mode.kind === "rename") {
      const problem = nameProblem(typed);
      if (problem) {
        return setMessage({ text: problem, error: true });
      }
      const from = mode.path;
      const to = joinPath(parentOf(from), typed);
      setMode(LIST);
      run(
        "Renamed",
        () => move(space, [[from, to]]),
        (result) => {
          if (result.done.length) {
            setCursor(to);
            setSelection((s) => {
              if (!s.has(from)) {
                return s;
              }
              const next = new Set(s);
              next.delete(from);
              return next.add(to);
            });
          }
        },
      );
    }
  };

  return (
    <div
      class={`files-root${docked ? " files-docked" : ""}`}
      tabIndex={-1}
      ref={rootRef}
    >
      <div class="files-header">
        <span class="files-path">
          {/* Each part goes to its folder, landing on the one you came from. */}
          {["", ...(dir ? dir.split("/") : [])].map((name, i, parts) => {
            const to = parts.slice(1, i + 1).join("/");
            const from = parts.slice(1, i + 2).join("/");
            return (
              <span key={to}>
                {i > 1 ? "/" : ""}
                {to === dir ? (
                  <span>{name || "/"}</span>
                ) : (
                  <a
                    class="files-crumb"
                    title={`/${to}`}
                    onClick={() => go(to, from)}
                  >
                    {name || "/"}
                  </a>
                )}
              </span>
            );
          })}
        </span>
        <span class="files-sort">
          {[
            `${sort.key} ${sort.reverse ? "↑" : "↓"}`,
            showHidden ? "dotfiles" : "",
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </div>
      {mode.kind === "help" ? (
        <Help />
      ) : (
        <FileList
          listRef={listRef}
          entries={entries}
          cursor={entry?.path}
          selection={selection}
          loading={!listing}
          filtered={!!filter}
          now={now}
          onPick={(path) => setCursor(path)}
          onOpen={(path) => {
            setCursor(path);
            const e = entries.find((x) => x.path === path);
            if (e?.kind === "folder") {
              go(e.path);
            } else if (e) {
              host.open(e.path);
            }
          }}
        />
      )}
      <StatusBar
        mode={mode}
        message={message}
        position={entries.length ? `${index + 1}/${entries.length}` : "0/0"}
        selected={selection.size}
        filter={filter}
        renaming={mode.kind === "rename" ? baseName(mode.path) : ""}
        onFilter={setFilter}
        onFilterKey={(e) => {
          if (e.key === "Enter") {
            setMode(LIST);
          } else if (e.key === "Escape") {
            setFilter("");
            setMode(LIST);
          } else if (e.key === "ArrowDown") {
            moveCursor(index + 1);
          } else if (e.key === "ArrowUp") {
            moveCursor(index - 1);
          } else {
            return false;
          }
          return true;
        }}
        onSubmit={submitName}
        onCancel={() => {
          setMode(LIST);
          setMessage(null);
        }}
      />
    </div>
  );
}
