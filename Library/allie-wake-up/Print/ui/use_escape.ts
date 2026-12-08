import { useEffect } from "preact/hooks";

// Escape on `target` calls onDismiss. The dialog listens on its own window
// and on the preview frame's, so Escape works after clicking the paper.
export function useEscape(
  target: EventTarget | null | undefined,
  onDismiss: () => void,
) {
  useEffect(() => {
    if (!target) {
      return;
    }
    const handler = (e: Event) => {
      if ((e as KeyboardEvent).key !== "Escape") {
        return;
      }
      e.preventDefault();
      onDismiss();
    };
    target.addEventListener("keydown", handler);
    return () => target.removeEventListener("keydown", handler);
  }, [target, onDismiss]);
}
