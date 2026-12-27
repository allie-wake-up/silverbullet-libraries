import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "preact/hooks";
import type { Changes } from "../../src/files.ts";
import type { Host } from "../host.ts";
import {
  type Context,
  type Contexts,
  FOLLOWING,
  goTo,
  restore,
  settle,
  showFile,
  switchTo,
  update,
} from "../contexts.ts";
import { homeIcon, iconName, isMarkup } from "../icons.ts";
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
  upload,
  type Listing,
  move,
  type OpResult,
  remove,
  type SpaceApi,
} from "../ops.ts";
import { ContextMenu, type MenuItem } from "./context_menu.tsx";
import { Help } from "./help.tsx";
import { FileList } from "./file_list.tsx";
import { StatusBar, type TouchAction } from "./status_bar.tsx";

export type AppProps = {
  current: string; // the path open in the editor
  saved?: Contexts | null; // as the browser was left last time
  space: SpaceApi;
  host: Host;
  docked?: boolean; // in a sidebar or the bottom panel, not the modal
  retryAfter?: number; // ms before asking again when the worker is away
  now?: number;
  touch?: boolean; // defaults to whether the pointer is a finger
};

export type Mode =
  | { kind: "list" }
  | { kind: "filter" }
  | { kind: "sort" }
  | { kind: "help" }
  | { kind: "actions" }
  | { kind: "menu"; x: number; y: number; path?: string } // without `path`, the folder's
  | { kind: "new"; as?: "file" | "folder" } // without `as`, a trailing / makes a folder
  | { kind: "rename"; path: string }
  | { kind: "confirmDelete"; paths: string[] };

export type Message = { text: string; error?: boolean };

const LIST: Mode = { kind: "list" };

const coarsePointer = () =>
  globalThis.matchMedia?.("(pointer: coarse)").matches ?? false;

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
  saved = null,
  space,
  host,
  docked = false,
  retryAfter = 500,
  now,
  touch: touchProp,
}: AppProps) {
  const [touch] = useState(() => touchProp ?? coarsePointer());
  const [listing, setListing] = useState<Listing | null>(null);
  const [virtualFolders, setVirtualFolders] = useState<Set<string>>(
    () => new Set(),
  );
  const [contexts, setContexts] = useState(() => restore(saved, current));
  const [selection, setSelection] = useState<Set<string>>(() => new Set());
  const [mode, setMode] = useState<Mode>(LIST);
  const [message, setMessage] = useState<Message | null>(null);
  const [busy, setBusy] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const uploadRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const { dir, prevDir, cursor, filter, sort } =
    contexts.list[contexts.active]!;
  const change = (fn: (c: Context) => Context) =>
    setContexts((cs) => update(cs, cs.active, fn));
  const setCursor = (path: string) => change((c) => ({ ...c, cursor: path }));
  const setFilter = (f: string) => change((c) => ({ ...c, filter: f }));
  const setSort = (fn: (s: Sort) => Sort) =>
    change((c) => ({ ...c, sort: fn(c.sort) }));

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
            visibleEntries(listDir(dir, listing.files, folders), filter),
            sort,
          )
        : [],
    [listing, folders, dir, filter, sort],
  );
  const found = entries.findIndex((e) => e.path === cursor);
  const index = found >= 0 ? found : 0;
  const entry: Entry | undefined = entries[index];

  const listedAtChange = useRef<number | null>(null);
  const lastRefresh = useRef(0);
  const refresh = async () => {
    const started = ++lastRefresh.current;
    // Counted before listing: a change made during the listing shows next time.
    listedAtChange.current = await host.changes().then(
      (c) => c.files,
      () => null,
    );
    const [next, icons] = await Promise.all([
      space.list(),
      // Without the index, rows show the default icons.
      host.pageIcons().catch(() => ({})),
    ]);
    // A slow listing mustn't replace a later one.
    if (started === lastRefresh.current) {
      setPageIcons(icons);
      setListing(next);
    }
    return next;
  };

  const [pageIcons, setPageIcons] = useState<Record<string, string>>({});
  const [svgs, setSvgs] = useState<Record<string, string>>({});
  const asked = useRef(new Set<string>());
  const fileNames = useMemo(
    () => new Set(listing?.files.map((f) => f.name)),
    [listing],
  );
  // By path; the root's is the home icon in the header.
  const icons = useMemo(
    () =>
      new Map([
        [ROOT, homeIcon(pageIcons, (p) => fileNames.has(p))],
        ...entries.map((e) => [e.path, iconName(e, pageIcons)] as const),
      ]),
    [entries, pageIcons, fileNames],
  );
  useEffect(() => {
    const missing = [...new Set(icons.values())].filter(
      (name) => !isMarkup(name) && !asked.current.has(name),
    );
    if (!missing.length) {
      return;
    }
    for (const name of missing) {
      asked.current.add(name);
    }
    host
      .iconSvgs(missing)
      .then((found) => setSvgs((s) => ({ ...s, ...found })))
      .catch(() => {});
  }, [icons]);
  const iconFor = (path: string) => {
    const name = icons.get(path);
    return name && (isMarkup(name) ? name : svgs[name]);
  };

  useEffect(() => {
    refresh().catch((e) =>
      setMessage({ text: `Couldn't list the space: ${e}`, error: true }),
    );
    // preventScroll here and below: focus also scrolls SilverBullet's modal.
    if (!docked) {
      rootRef.current?.focus({ preventScroll: true });
    } else {
      // Focusing here takes it from the editor, so only when asked for.
      host
        .claimFocus()
        .then(
          (claim) => claim && rootRef.current?.focus({ preventScroll: true }),
        );
    }
  }, []);

  useEffect(() => {
    if (listing) {
      setContexts((cs) => settle(cs, folders));
    }
  }, [listing, folders]);

  useEffect(() => {
    host.save(contexts);
  }, [contexts]);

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
      root.focus({ preventScroll: true });
    }
  }, [mode]);

  const go = (to: string, cursorTo?: string) =>
    change((c) => goTo(c, to, entry?.path, cursorTo));

  const switchContext = (n: number) => setContexts((cs) => switchTo(cs, n));

  const moveCursor = (to: number) => {
    const target = entries[Math.max(0, Math.min(entries.length - 1, to))];
    if (target) {
      setCursor(target.path);
    }
  };

  const stepCursor = (by: 1 | -1) =>
    moveCursor((index + by + entries.length) % entries.length);

  const halfPageRows = () => {
    const list = listRef.current;
    const row = list?.querySelector<HTMLElement>(".files-row");
    return list && row
      ? Math.max(1, Math.floor(list.clientHeight / row.offsetHeight / 2))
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

  const uploadPicked = (input: HTMLInputElement) => {
    const picked = [...(input.files ?? [])];
    input.value = ""; // so picking the same file again still changes it
    rootRef.current?.focus({ preventScroll: true });
    if (!picked.length) {
      return;
    }
    run(
      "Uploaded",
      async () =>
        upload(
          space,
          dir,
          await Promise.all(
            picked.map(async (f) => ({
              name: f.name,
              content: new Uint8Array(await f.arrayBuffer()),
            })),
          ),
        ),
      (result) => {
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
        return stepCursor(1);
      case "up":
        return stepCursor(-1);
      case "top":
        return moveCursor(0);
      case "bottom":
        return moveCursor(entries.length - 1);
      case "pageDown":
        return moveCursor(index + halfPageRows());
      case "pageUp":
        return moveCursor(index - halfPageRows());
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
      case "upload":
        return uploadRef.current?.click();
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
        return docked ? void host.showHelp() : setMode({ kind: "help" });
      case "context1":
      case "context2":
      case "context3":
      case "context4":
        return switchContext(Number(action.slice(-1)) - 1);
      case "quit":
        return void host.close();
      case "leave":
        if (filter) {
          return setFilter("");
        }
        return void host.leave();
    }
  };

  const confirmDelete = (yes: boolean) => {
    if (mode.kind !== "confirmDelete") {
      return;
    }
    const paths = mode.paths;
    setMode(LIST);
    if (!yes) {
      setMessage({ text: "Not deleted." });
      return;
    }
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
  };

  const openPath = (path: string) => {
    setCursor(path);
    const e = entries.find((x) => x.path === path);
    if (e?.kind === "folder") {
      go(e.path);
    } else if (e) {
      host.open(e.path);
    }
  };

  // While selecting, a tap on a file selects it; folders still open, to move into.
  const tap = (path: string) => {
    if (busy) {
      return;
    }
    if (mode.kind !== "list") {
      setMode(LIST);
      return;
    }
    setMessage(null);
    const e = entries.find((x) => x.path === path);
    if (selection.size && e && e.kind !== "folder") {
      setCursor(path);
      setSelection((s) => toggle(s, path));
    } else {
      openPath(path);
    }
  };

  const toggleSelected = (path: string) => {
    if (busy || (mode.kind !== "list" && mode.kind !== "actions")) {
      return;
    }
    setMode(LIST);
    setMessage(null);
    setCursor(path);
    setSelection((s) => toggle(s, path));
  };

  const touchAction = (action: TouchAction) => {
    setMode(LIST);
    setMessage(null);
    if (action === "rename") {
      const [only] = selection;
      if (only) {
        setMode({ kind: "rename", path: only });
      }
    } else if (action === "newFile" || action === "newFolder") {
      setMode({ kind: "new", as: action === "newFile" ? "file" : "folder" });
    } else {
      perform(action);
    }
  };

  const openMenu = (e: MouseEvent, path?: string) => {
    if (touch || busy || (mode.kind !== "list" && mode.kind !== "menu")) {
      return;
    }
    e.preventDefault();
    setMessage(null);
    if (path !== undefined) {
      setCursor(path);
    }
    setMode({ kind: "menu", x: e.clientX, y: e.clientY, path });
  };

  const menuItems = (path?: string): MenuItem[] => {
    const deleteItem = (label: string, paths: string[]): MenuItem => ({
      label,
      run: () => setMode({ kind: "confirmDelete", paths }),
      danger: true,
    });
    const noneSelected = !selection.size;
    const deleteSelected = {
      ...deleteItem("Delete selected", [...selection]),
      disabled: noneSelected,
    };
    const selectItems: MenuItem[] = [
      {
        label: "Select all",
        run: () => perform("selectAll"),
        disabled: !entries.length,
      },
      {
        label: "Unselect all",
        run: () => perform("clearSelection"),
        disabled: noneSelected,
      },
    ];
    if (path === undefined) {
      return [
        {
          label: "Move here",
          run: () => pasteHere("Moved"),
          disabled: noneSelected,
        },
        {
          label: "Copy here",
          run: () => pasteHere("Copied"),
          disabled: noneSelected,
        },
        ...selectItems,
        deleteSelected,
      ];
    }
    const isFolder = entries.find((e) => e.path === path)?.kind === "folder";
    return [
      { label: "Rename", run: () => setMode({ kind: "rename", path }) },
      {
        label: selection.has(path) ? "Unselect" : "Select",
        run: () => setSelection((s) => toggle(s, path)),
      },
      ...selectItems,
      deleteItem(`Delete this ${isFolder ? "folder" : "file"}`, [path]),
      ...(noneSelected ? [] : [deleteSelected]),
    ];
  };

  const menuRowGone =
    mode.kind === "menu" &&
    mode.path !== undefined &&
    !entries.some((e) => e.path === mode.path);
  useEffect(() => {
    if (menuRowGone) {
      setMode(LIST);
    }
  }, [menuRowGone]);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement) {
      return; // the status bar's input handles its own keys
    }
    if (mode.kind === "help") {
      return; // it handles its own keys
    }
    if (mode.kind === "sort") {
      e.preventDefault();
      const key = sortKeyFor(e.key);
      if (key === "reverse") {
        setSort((s) => ({ ...s, reverse: !s.reverse }));
      } else if (key) {
        setSort(() => ({ key, reverse: false }));
      }
      setMode(LIST);
      return;
    }
    if (mode.kind === "confirmDelete") {
      e.preventDefault();
      confirmDelete(e.key === "y" || e.key === "Y");
      return;
    }
    if (mode.kind === "actions") {
      if (e.key === "Escape") {
        e.preventDefault();
        setMode(LIST);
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

  const [visible, setVisible] = useState(() => !document.hidden);
  useEffect(() => {
    const onChange = () => setVisible(!document.hidden);
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  }, []);

  const [changes, setChanges] = useState<Changes | null>(null);
  useEffect(() => {
    let stopped = false;
    (async () => {
      let seen: Changes | null = null;
      while (!stopped) {
        try {
          const next: Changes = seen
            ? await host.nextChange(seen)
            : await host.changes();
          if (stopped) return;
          seen = next;
          setChanges(next);
        } catch {
          // Reloading plugs stops the worker mid-wait, and its counts start over.
          seen = null;
          listedAtChange.current = null;
          await new Promise((r) => setTimeout(r, retryAfter));
        }
      }
    })();
    return () => {
      stopped = true;
    };
  }, []);

  // A file opened elsewhere (the page picker, a link) brings the following
  // context to its folder, the cursor on it; not under an open prompt.
  const canFollow =
    visible &&
    (contexts.active !== FOLLOWING || (mode.kind === "list" && !busy));
  const followed = useRef(current);
  useEffect(() => {
    if (!canFollow) {
      return;
    }
    let canceled = false;
    host
      .editorPath()
      .then((path) => {
        if (!canceled && path && path !== followed.current) {
          followed.current = path;
          setContexts((cs) => update(cs, FOLLOWING, (c) => showFile(c, path)));
        }
      })
      .catch(() => {});
    return () => {
      canceled = true;
    };
  }, [changes, canFollow]);

  // Changes made elsewhere (the editor, sync, another window) show up here;
  // not mid-operation, which refreshes when it's done.
  useEffect(() => {
    if (
      visible &&
      !busy &&
      changes &&
      changes.files !== listedAtChange.current
    ) {
      refresh().catch(() => {
        listedAtChange.current = null;
      });
    }
  }, [changes, visible, busy]);

  const submitName = (typed: string) => {
    if (mode.kind === "new") {
      const named =
        mode.as === "folder" && !typed.endsWith("/") ? `${typed}/` : typed;
      const item = newItemFor(dir, named);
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
      class={`files-root${docked ? " files-docked" : ""}${touch ? " files-touch" : ""}${selection.size ? " files-selecting" : ""}`}
      tabIndex={-1}
      ref={rootRef}
      onContextMenu={(e) => openMenu(e)}
    >
      <div class="files-contexts">
        {contexts.list.map((c, i) => (
          <a
            key={i}
            class={`files-context${i === contexts.active ? " files-active" : ""}${c ? "" : " files-unused"}`}
            title={`${i + 1}${c ? `: /${c.dir}` : ""}${i === FOLLOWING ? " (follows the open file)" : ""}`}
            onClick={() => mode.kind === "list" && switchContext(i)}
          >
            {i + 1}
            {i === FOLLOWING ? "•" : ""}
            {c ? (
              <span class="files-context-dir">{baseName(c.dir) || "/"}</span>
            ) : null}
          </a>
        ))}
      </div>
      <div class="files-header">
        <span class="files-path">
          {/* Each part goes to its folder, landing on the one you came from. */}
          {["", ...(dir ? dir.split("/") : [])].map((name, i, parts) => {
            const to = parts.slice(1, i + 1).join("/");
            const from = parts.slice(1, i + 2).join("/");
            const label = (
              <>
                {i === 0 ? (
                  <span
                    class="files-icon files-home"
                    aria-hidden="true"
                    dangerouslySetInnerHTML={{ __html: iconFor(ROOT) ?? "" }}
                  />
                ) : null}
                {name || "/"}
              </>
            );
            return (
              <span key={to}>
                {i > 1 ? "/" : ""}
                {to === dir ? (
                  <span>{label}</span>
                ) : (
                  <a
                    class="files-crumb"
                    title={`/${to}`}
                    onClick={() => go(to, from)}
                  >
                    {label}
                  </a>
                )}
              </span>
            );
          })}
        </span>
        <span
          class="files-sort"
          title="Reverse the order"
          onClick={() =>
            mode.kind === "list" &&
            setSort((s) => ({ ...s, reverse: !s.reverse }))
          }
        >
          {sort.key} {sort.reverse ? "↑" : "↓"}
        </span>
      </div>
      {mode.kind === "help" ? (
        <Help onBack={() => setMode(LIST)} />
      ) : (
        <FileList
          listRef={listRef}
          entries={entries}
          cursor={entry?.path}
          selection={selection}
          loading={!listing}
          filtered={!!filter}
          now={now}
          iconFor={iconFor}
          touch={touch}
          onPick={setCursor}
          onOpen={openPath}
          onTap={tap}
          onLongPress={toggleSelected}
          onMark={toggleSelected}
          onMenu={openMenu}
        />
      )}
      <input
        ref={uploadRef}
        class="files-upload"
        type="file"
        multiple
        hidden
        onChange={(e) => uploadPicked(e.currentTarget)}
      />
      {mode.kind === "help" ? null : (
        <StatusBar
          mode={mode}
          message={message}
          position={entries.length ? `${index + 1}/${entries.length}` : "0/0"}
          selected={selection.size}
          filter={filter}
          renaming={mode.kind === "rename" ? baseName(mode.path) : ""}
          touch={touch}
          onFilter={setFilter}
          onFilterKey={(e) => {
            if (e.key === "Enter") {
              setMode(LIST);
            } else if (e.key === "Escape") {
              setFilter("");
              setMode(LIST);
            } else if (e.key === "ArrowDown") {
              stepCursor(1);
            } else if (e.key === "ArrowUp") {
              stepCursor(-1);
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
          onHelp={() => perform("help")}
          onActions={(open) => {
            if (busy) {
              return;
            }
            setMessage(null);
            setMode(open ? { kind: "actions" } : LIST);
          }}
          onAction={touchAction}
          onConfirmDelete={confirmDelete}
        />
      )}
      {mode.kind === "menu" ? (
        <ContextMenu
          key={`${mode.x} ${mode.y} ${mode.path}`}
          x={mode.x}
          y={mode.y}
          items={menuItems(mode.path)}
          onClose={() => setMode(LIST)}
        />
      ) : null}
    </div>
  );
}
