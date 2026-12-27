import {
  editor,
  icon,
  lua,
  system,
} from "@silverbulletmd/silverbullet/syscalls";
import type { PanelViewDock } from "@silverbulletmd/silverbullet/type/manifest";
import type { Changes } from "../src/files.ts";
import type { Contexts } from "./contexts.ts";

export type Host = {
  close(): Promise<void>;
  leave(): Promise<void>; // back to the editor
  open(path: string): Promise<void>;
  showHelp(): Promise<void>; // in its own window
  claimFocus(): Promise<boolean>;
  editorPath(): Promise<string>; // the file open in the editor
  save(contexts: Contexts): Promise<void>; // for the next time it opens
  pageIcons(): Promise<Record<string, string>>; // by page path
  iconSvgs(names: string[]): Promise<Record<string, string>>; // unknown left out
  changes(): Promise<Changes>;
  nextChange(seen: Changes): Promise<Changes>; // changes(), once it isn't seen
};

const PAGE_ICONS = `query[[from p = index.pages()
  where p.pageDecoration and p.pageDecoration.icon
  select {name = p.name, icon = p.pageDecoration.icon}]]`;

export const closeHelp = (): Promise<void> =>
  system.invokeFunction("files.closeHelp");

// The worker's closeFiles and openFile: see there for why.
export const workerHost = (dock: PanelViewDock): Host => ({
  close: () => system.invokeFunction("files.closeFiles", dock),
  leave: () => system.invokeFunction("files.leaveFiles", dock),
  open: (path) => system.invokeFunction("files.openFile", path, dock),
  showHelp: () => system.invokeFunction("files.showHelp", dock),
  claimFocus: () => system.invokeFunction("files.claimFocus"),
  editorPath: () => editor.getCurrentPath(),
  save: (contexts) => system.invokeFunction("files.saveContexts", contexts),
  async pageIcons() {
    const rows: { name: string; icon: string }[] =
      (await lua.evalExpression(PAGE_ICONS)) ?? [];
    return Object.fromEntries(rows.map((r) => [`${r.name}.md`, r.icon]));
  },
  iconSvgs: (names) => icon.resolve(names),
  changes: () => system.invokeFunction("files.changes"),
  nextChange: (seen) => system.invokeFunction("files.nextChange", seen),
});
