import type { RefObject } from "preact";
import { useLayoutEffect, useRef } from "preact/hooks";
import { type Entry, formatSize, formatTime } from "../model.ts";

type Props = {
  listRef: RefObject<HTMLDivElement>;
  entries: Entry[];
  cursor: string | undefined;
  selection: Set<string>;
  loading: boolean;
  filtered: boolean;
  now?: number;
  onPick(path: string): void;
  onOpen(path: string): void;
  iconFor(path: string): string | undefined; // SVG markup
};

export function FileList({
  listRef,
  entries,
  cursor,
  selection,
  loading,
  filtered,
  now,
  onPick,
  onOpen,
  iconFor,
}: Props) {
  const cursorRef = useRef<HTMLDivElement>(null);
  // Not scrollIntoView: that also scrolls SilverBullet's modal around the panel.
  useLayoutEffect(() => {
    const list = listRef.current;
    const row = cursorRef.current;
    if (!list || !row) {
      return;
    }
    const top = row.offsetTop - list.offsetTop;
    const bottom = top + row.offsetHeight;
    if (top < list.scrollTop) {
      list.scrollTop = top;
    } else if (bottom > list.scrollTop + list.clientHeight) {
      list.scrollTop = bottom - list.clientHeight;
    }
  }, [cursor, entries]);

  if (!entries.length) {
    return (
      <div class="files-list" ref={listRef}>
        <div class="files-empty">
          {loading ? "Loading…" : filtered ? "No match." : "Empty folder."}
        </div>
      </div>
    );
  }
  return (
    <div class="files-list" ref={listRef} role="listbox">
      {entries.map((e) => {
        const isCursor = e.path === cursor;
        const selected = selection.has(e.path);
        const icon = iconFor(e.path);
        return (
          <div
            key={e.path}
            ref={isCursor ? cursorRef : undefined}
            class={`files-row files-${e.kind}${isCursor ? " files-cursor" : ""}${selected ? " files-selected" : ""}`}
            role="option"
            aria-selected={isCursor}
            data-path={e.path}
            onClick={() => onPick(e.path)}
          >
            <span class="files-mark">{selected ? "+" : ""}</span>
            <span class="files-name">
              {/* SilverBullet's own icon markup, or the page's decoration;
                  the span holds its place while the icon loads. */}
              <span
                class="files-icon"
                aria-hidden="true"
                dangerouslySetInnerHTML={{ __html: icon ?? "" }}
              />
              <span
                class="files-open"
                onClick={(ev) => {
                  ev.stopPropagation();
                  onOpen(e.path);
                }}
              >
                {e.name}
                {e.kind === "folder" ? "/" : ""}
              </span>
              {e.readOnly ? <span class="files-ro"> ro</span> : null}
            </span>
            <span class="files-size">{formatSize(e.size)}</span>
            <span class="files-time">{formatTime(e.modified, now)}</span>
          </div>
        );
      })}
    </div>
  );
}
