import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { type Action, actionFor, HELP } from "../keys.ts";
import { TextInput } from "./status_bar.tsx";

export function Help({ onBack }: { onBack(): void }) {
  const [search, setSearch] = useState("");
  const [searching, setSearching] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  const wanted = search.toLowerCase();
  const rows = HELP.filter((row) =>
    row.some((text) => text.toLowerCase().includes(wanted)),
  );

  const scroll = (action?: Action) => {
    const list = listRef.current!;
    const line = list.querySelector("tr")?.offsetHeight ?? 20;
    const halfPage = list.clientHeight / 2;
    switch (action) {
      case "down":
        return list.scrollBy(0, line);
      case "up":
        return list.scrollBy(0, -line);
      case "pageDown":
        return list.scrollBy(0, halfPage);
      case "pageUp":
        return list.scrollBy(0, -halfPage);
      case "top":
        return list.scrollTo(0, 0);
      case "bottom":
        return list.scrollTo(0, list.scrollHeight);
    }
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement) {
      return; // the search handles its own keys
    }
    const action = actionFor(e);
    if (!action) {
      return;
    }
    e.preventDefault();
    if (action === "filter") {
      setSearching(true);
    } else if (action === "leave" && search) {
      setSearch("");
    } else if (action === "leave" || action === "quit" || action === "help") {
      // The ? that opened it may still be held down.
      if (!e.repeat) {
        onBack();
      }
    } else {
      scroll(action);
    }
  };
  const keyHandler = useRef(onKeyDown);
  keyHandler.current = onKeyDown;
  useLayoutEffect(() => {
    const listener = (e: KeyboardEvent) => keyHandler.current(e);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  // In its own window, SilverBullet leaves the keyboard on the modal's header.
  useLayoutEffect(() => {
    if (!searching) {
      listRef.current!.focus({ preventScroll: true });
    }
  }, [searching]);

  useLayoutEffect(() => {
    listRef.current!.scrollTo(0, 0);
  }, [search]);

  const onSearchKey = (e: KeyboardEvent) => {
    if (e.key === "Enter") {
      setSearching(false);
    } else if (e.key === "Escape") {
      setSearch("");
      setSearching(false);
    } else if (/^(Arrow(Up|Down)|Page(Up|Down))$/.test(e.key)) {
      scroll(actionFor(e));
    } else {
      return;
    }
    e.preventDefault();
  };

  return (
    <>
      <div class="files-list files-help" tabIndex={-1} ref={listRef}>
        {rows.length ? (
          <table>
            <tbody>
              {rows.map(([keys, what]) => (
                <tr key={keys}>
                  <td class="files-keys">{keys}</td>
                  <td>{what}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div class="files-empty">Nothing matches.</div>
        )}
      </div>
      <div class="files-status files-help-status">
        {searching ? (
          <>
            <span class="files-prompt">/</span>
            <TextInput
              value={search}
              onInput={setSearch}
              onKeyDown={onSearchKey}
            />
          </>
        ) : (
          <span class="files-message">
            {search ? `/${search}` : "j k scroll, / searches"}
          </span>
        )}
        <span class="files-buttons">
          <button class="files-button" onClick={onBack}>
            Close (q)
          </button>
        </span>
      </div>
    </>
  );
}

// Help in a window of its own, opened from a docked browser.
export function HelpWindow({ onClose }: { onClose(): void }) {
  return (
    <div class="files-root">
      <Help onBack={onClose} />
    </div>
  );
}
