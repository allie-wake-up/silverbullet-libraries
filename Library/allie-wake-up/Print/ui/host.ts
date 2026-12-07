import { editor } from "@silverbulletmd/silverbullet/syscalls";

// Closes the Print modal.
export async function dismiss(): Promise<void> {
  await editor.hidePanel("modal");
}

// Marks the SilverBullet modal this dialog sits in with `className` while it's
// open. Nothing else on the modal says which view it holds, and the styles on
// PLUG.md that size it for printing need to apply to Print's modal only.
export function markModal(doc: Document, className: string): () => void {
  let modal: Element | null | undefined = null;
  try {
    modal = doc.defaultView?.frameElement?.closest(".sb-modal");
  } catch {
    // not reachable (another origin): the modal keeps SilverBullet's sizing
  }
  modal?.classList.add(className);
  return () => modal?.classList.remove(className);
}
