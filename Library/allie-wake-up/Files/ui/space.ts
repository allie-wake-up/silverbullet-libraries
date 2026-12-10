import { leaveBeforeDeleting } from "@silverbulletmd/silverbullet/lib/leave_deleted";
import { space, system } from "@silverbulletmd/silverbullet/syscalls";
import { isPagePath, pageName } from "./model.ts";
import type { SpaceApi } from "./ops.ts";

// The space through syscalls. Pages go through the page calls so
// SilverBullet indexes them as it does its own edits.
export const syscallSpace: SpaceApi = {
  async list() {
    const [files, folders] = await Promise.all([
      space.listFiles(),
      space.listFolders(),
    ]);
    return { files, folders };
  },
  readFile: (path) => space.readFile(path),
  async writeFile(path, data) {
    if (isPagePath(path)) {
      await space.writePage(pageName(path), new TextDecoder().decode(data));
    } else {
      await space.writeDocument(path, data);
    }
  },
  deleteFile: (path) =>
    isPagePath(path)
      ? space.deletePage(pageName(path))
      : space.deleteDocument(path),
  createFolder: (path) => space.createFolder(path),
  deleteFolder: (path, recursive) => space.deleteFolder(path, { recursive }),
  renameFile: (from, to) =>
    isPagePath(from)
      ? system.invokeFunction("index.renamePageCommand", {
          oldPage: pageName(from),
          page: pageName(to),
        })
      : system.invokeFunction("index.renameDocumentCommand", {
          oldDocument: from,
          document: to,
        }),
  renameFolderFiles: (from, to) =>
    system.invokeFunction("index.renamePrefixCommand", {
      oldPrefix: `${from}/`,
      newPrefix: `${to}/`,
      disableConfirmation: true,
    }),
  leaveBeforeDeleting,
};
