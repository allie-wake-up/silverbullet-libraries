import { system } from "@silverbulletmd/silverbullet/syscalls";

// Closes the Print modal and returns focus to the editor, as SilverBullet's
// own modals do on Escape. The worker's closePrint does it: see there.
export async function dismiss(host: Pick<typeof system, "invokeFunction"> = system): Promise<void> {
  await host.invokeFunction("print.closePrint");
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
