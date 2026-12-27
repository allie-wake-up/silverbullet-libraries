import { useEffect, useLayoutEffect, useRef } from "preact/hooks";

export type MenuItem = {
  label: string;
  run(): void;
  disabled?: boolean;
  danger?: boolean;
};

type Props = {
  x: number; // in client coordinates, as the pointer's
  y: number;
  items: MenuItem[];
  onClose(): void;
};

// A menu at the pointer, kept inside its offset parent. Give each opening its
// own key: it's placed once.
export function ContextMenu({ x, y, items, onClose }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useLayoutEffect(() => {
    const menu = ref.current!;
    const panel = menu.offsetParent;
    if (panel) {
      const { left, top } = panel.getBoundingClientRect();
      const { width, height } = menu.getBoundingClientRect();
      const fit = (at: number, room: number) =>
        `${Math.max(0, Math.min(at, room))}px`;
      menu.style.left = fit(x - left, panel.clientWidth - width);
      menu.style.top = fit(y - top, panel.clientHeight - height);
    }
    menu.focus({ preventScroll: true });
  }, []);

  const moveFocus = (by: 1 | -1) => {
    const enabled = [
      ...ref.current!.querySelectorAll<HTMLElement>("button:enabled"),
    ];
    const at = enabled.indexOf(document.activeElement as HTMLElement);
    const next = at < 0 && by < 0 ? enabled.length - 1 : at + by;
    enabled[(next + enabled.length) % enabled.length]?.focus();
  };

  // Captured on the window, so what's under the menu gets neither.
  useLayoutEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      e.stopImmediatePropagation();
      if (e.ctrlKey || e.metaKey || e.altKey) {
        return;
      }
      e.preventDefault();
      if (e.key === "Escape") {
        close.current();
      } else if (e.key === "ArrowDown") {
        moveFocus(1);
      } else if (e.key === "ArrowUp") {
        moveFocus(-1);
      } else if (e.key === "Enter") {
        ref.current
          ?.querySelector<HTMLElement>("button:enabled:focus")
          ?.click();
      }
    };
    const onClick = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) {
        e.stopImmediatePropagation();
        e.preventDefault();
        close.current();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("click", onClick, true);
    };
  }, []);

  useEffect(() => {
    const onScroll = (e: Event) => {
      if (e.target !== ref.current) {
        close.current();
      }
    };
    const onLeave = () => close.current();
    // Opening can itself scroll the list; that event comes before this frame.
    const frame = requestAnimationFrame(() =>
      window.addEventListener("scroll", onScroll, true),
    );
    window.addEventListener("resize", onLeave);
    window.addEventListener("blur", onLeave);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onLeave);
      window.removeEventListener("blur", onLeave);
    };
  }, []);

  return (
    <div
      ref={ref}
      class="files-menu"
      role="menu"
      tabIndex={-1}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      {items.map(({ label, run, disabled, danger }) => (
        <button
          key={label}
          class={`files-action${danger ? " files-danger" : ""}`}
          role="menuitem"
          tabIndex={-1}
          disabled={disabled}
          onPointerEnter={(e) => e.currentTarget.focus({ preventScroll: true })}
          onClick={() => {
            onClose();
            run();
          }}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
