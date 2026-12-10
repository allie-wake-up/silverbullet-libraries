import { editor, system } from "@silverbulletmd/silverbullet/syscalls";
import type { PanelViewDock } from "@silverbulletmd/silverbullet/type/manifest";
import type { Contexts } from "./contexts.ts";

export type Host = {
  close(): Promise<void>;
  leave(): Promise<void>; // back to the editor
  open(path: string): Promise<void>;
  claimFocus(): Promise<boolean>;
  editorPath(): Promise<string>; // the file open in the editor
  save(contexts: Contexts): Promise<void>; // for the next time it opens
};

// The worker's closeFiles and openFile: see there for why.
export const workerHost = (dock: PanelViewDock): Host => ({
  close: () => system.invokeFunction("files.closeFiles", dock),
  leave: () => system.invokeFunction("files.leaveFiles", dock),
  open: (path) => system.invokeFunction("files.openFile", path, dock),
  claimFocus: () => system.invokeFunction("files.claimFocus"),
  editorPath: () => editor.getCurrentPath(),
  save: (contexts) => system.invokeFunction("files.saveContexts", contexts),
});
