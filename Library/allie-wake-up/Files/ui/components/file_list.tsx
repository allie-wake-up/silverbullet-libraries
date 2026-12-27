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
  touch: boolean; // a tap opens the row, a long press selects it
  onPick(path: string): void;
  onOpen(path: string): void;
  onTap(path: string): void;
  onLongPress(path: string): void;
  onMark(path: string): void; // a tap or click left of the name, while selecting
  onMenu(e: MouseEvent, path: string): void; // a right click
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
  touch,
  onPick,
  onOpen,
  onTap,
  onLongPress,
  onMark,
  onMenu,
  iconFor,
}: Props) {
  const selecting = selection.size > 0;
  const cursorRef = useRef<HTMLDivElement>(null);
  const press = useLongPress(onLongPress);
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
            onClick={() => {
              if (!touch) {
                onPick(e.path);
              } else if (!press.fired()) {
                onTap(e.path);
              }
            }}
            {...(touch
              ? press.handlers(e.path)
              : {
                  onContextMenu(ev: MouseEvent) {
                    ev.stopPropagation(); // the root's opens the folder's menu
                    onMenu(ev, e.path);
                  },
                })}
          >
            <span
              class="files-mark"
              onClick={(ev) => {
                if (selecting) {
                  ev.stopPropagation();
                  if (!press.fired()) {
                    onMark(e.path);
                  }
                }
              }}
            >
              {selecting ? (selected ? "●" : "○") : ""}
            </span>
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
                  if (!touch) {
                    ev.stopPropagation();
                    onOpen(e.path);
                  }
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

export const LONG_PRESS_MS = 500;
const SLOP_PX = 10; // further than this, the finger is scrolling

function useLongPress(onLongPress: (path: string) => void) {
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const start = useRef({ x: 0, y: 0 });
  const fired = useRef(false);
  const cancel = () => clearTimeout(timer.current);
  return {
    // True once per press that was long, so its click doesn't also tap.
    fired() {
      const was = fired.current;
      fired.current = false;
      return was;
    },
    handlers: (path: string) => ({
      onPointerDown(e: PointerEvent) {
        fired.current = false;
        start.current = { x: e.clientX, y: e.clientY };
        cancel();
        timer.current = setTimeout(() => {
          fired.current = true;
          navigator.vibrate?.(10);
          onLongPress(path);
        }, LONG_PRESS_MS);
      },
      onPointerMove(e: PointerEvent) {
        const { x, y } = start.current;
        if (Math.hypot(e.clientX - x, e.clientY - y) > SLOP_PX) {
          cancel();
        }
      },
      onPointerUp: cancel,
      onPointerCancel: cancel,
      onContextMenu: (e: Event) => e.preventDefault(),
    }),
  };
}
