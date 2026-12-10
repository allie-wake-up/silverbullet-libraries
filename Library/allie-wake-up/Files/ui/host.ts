import { config, editor, system } from "@silverbulletmd/silverbullet/syscalls";
import type { PanelViewDock } from "@silverbulletmd/silverbullet/type/manifest";

export type Host = {
  close(): Promise<void>;
  leave(): Promise<void>; // back to the editor
  open(path: string): Promise<void>;
  claimFocus(): Promise<boolean>;
  // The file open in the editor when files.followEditor is on, else null.
  followedPath(): Promise<string | null>;
};

// The worker's closeFiles and openFile: see there for why.
export const workerHost = (dock: PanelViewDock): Host => ({
  close: () => system.invokeFunction("files.closeFiles", dock),
  leave: () => system.invokeFunction("files.leaveFiles", dock),
  open: (path) => system.invokeFunction("files.openFile", path, dock),
  claimFocus: () => system.invokeFunction("files.claimFocus"),
  followedPath: async () =>
    (await config.get<boolean>("files.followEditor", false))
      ? await editor.getCurrentPath()
      : null,
});
