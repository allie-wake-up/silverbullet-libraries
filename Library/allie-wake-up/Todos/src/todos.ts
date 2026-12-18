import { syscall } from "@silverbulletmd/silverbullet/syscall";
import {
  config,
  datastore,
  editor,
  space,
  system,
} from "@silverbulletmd/silverbullet/syscalls";
import { folderOf, nameMatchesTitle, shortId, uniqueName } from "./names.ts";
import {
  archivable,
  complete,
  hasValues,
  inverse,
  liveLink,
  localTime,
  parseTaskLine,
  type Patch,
  problems,
  reopen,
  settle,
  type Todo,
} from "./todo.ts";

const FOLDER = "Todos/";
const COMPLETED_FOLDER = "Todos/Completed/";
const LAST_COMPLETION = ["todos", "lastCompletion"];

type Completion = { page: string; uid?: string; before: Patch; after: Patch };

async function now(): Promise<string> {
  return localTime(new Date(), await config.get("todos.timeZone", ""));
}

function fail(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return editor.flashNotification(message, "error");
}

async function pageExists(name: string): Promise<boolean> {
  // space.pageExists also matches a page of the same name in another folder
  return space.getPageMeta(name).then(
    () => true,
    () => false,
  );
}

async function currentText(page: string): Promise<string> {
  const open = await editor.getCurrentPage().catch(() => undefined);
  return open === page ? editor.getText() : space.readPage(page);
}

async function readTodo(page: string): Promise<Todo | null> {
  const { frontmatter } = await syscall(
    "index.extractFrontmatter",
    await currentText(page),
  );
  return frontmatter.tags?.includes("todo") ? frontmatter : null;
}

async function requireTodo(page: string): Promise<Todo> {
  const todo = await readTodo(page);
  if (!todo) {
    throw new Error(`${page} isn't a todo.`);
  }
  return todo;
}

async function applyPatch(page: string, patch: Patch) {
  const entries = Object.entries(patch);
  await syscall(
    "object.update",
    { page, ref: page },
    Object.fromEntries(entries.filter(([, value]) => value !== null)),
    { remove: entries.filter(([, value]) => value === null).map(([k]) => k) },
  );
}

async function recordCompletion(page: string, todo: Todo, patch: Patch) {
  const completion: Completion = {
    page,
    uid: todo.uid,
    before: inverse({ ...todo, completed: false }, patch),
    after: patch,
  };
  await datastore.set(LAST_COMPLETION, completion);
}

export async function toggleCompleted(page: string) {
  try {
    const todo = await requireTodo(page);
    if (todo.completed) {
      await applyPatch(page, reopen());
      return;
    }
    const patch = complete(todo, await now());
    await applyPatch(page, patch);
    await recordCompletion(page, todo, patch);
    if (!patch.completed) {
      await editor.flashNotification(`Done. Next due ${patch.due}`);
    }
  } catch (error) {
    await fail(error);
  }
}

// Todo: Complete
export async function completeCurrent() {
  const page = await editor.getCurrentPage();
  const todo = await readTodo(page);
  if (!todo) {
    await fail("This page isn't a todo.");
  } else if (todo.completed) {
    await fail("This todo is already completed.");
  } else {
    await toggleCompleted(page);
  }
}

// Todo: Undo Completion
export async function undoCompletion() {
  const last: Completion | null = await datastore.get(LAST_COMPLETION);
  if (!last) {
    await fail("There is no completion to undo on this device.");
    return;
  }
  try {
    const todo = await requireTodo(last.page);
    if (todo.uid !== last.uid || !hasValues(todo, last.after)) {
      throw new Error("This todo has changed since it was completed.");
    }
    await applyPatch(last.page, last.before);
    await datastore.del(LAST_COMPLETION);
    await editor.flashNotification(`"${todo.title}" is open again`);
  } catch (error) {
    await fail(error);
  }
}

// Finishes a completed value typed into the frontmatter.
export async function settleSaved(page: string) {
  const todo = await readTodo(page);
  if (!todo || problems(todo).length > 0 || todo.repeat === "custom") {
    return;
  }
  const patch = settle(todo, await now());
  if (patch) {
    await applyPatch(page, patch);
    if (todo.completed) {
      await recordCompletion(page, todo, patch);
    }
  }
}

async function createTodo(
  title: string,
): Promise<{ page: string; uid: string }> {
  const uid = crypto.randomUUID().toUpperCase();
  const page = await uniqueName(FOLDER, title, uid, pageExists);
  await syscall("object.createPage", page, {
    tags: "todo",
    title,
    completed: false,
    uid,
  });
  return { page, uid };
}

// Todo: New
export async function newTodo() {
  const title = (await editor.prompt("New todo"))?.trim();
  if (!title) {
    return;
  }
  try {
    await editor.navigate((await createTodo(title)).page);
  } catch (error) {
    await fail(error);
  }
}

// Todo: From Task
export async function fromTask() {
  const line = await syscall("editor.getCurrentLine");
  const task = parseTaskLine(line.text);
  if (!task) {
    await fail("Put the cursor on a task first.");
    return;
  }
  if (task.state !== " ") {
    await fail("Only an open task can become a todo.");
    return;
  }
  try {
    const { page, uid } = await createTodo(task.text);
    if ((await editor.getText()).slice(line.from, line.to) !== line.text) {
      throw new Error(`Created ${page}, but the task moved: link it yourself.`);
    }
    await editor.replaceRange(
      line.from,
      line.to,
      task.marker + liveLink(page, shortId(uid)),
    );
  } catch (error) {
    await fail(error);
  }
}

// The live link to a todo, giving it a uid if it was made by hand.
export async function linkTo(page: string): Promise<string> {
  let { uid } = await requireTodo(page);
  if (!uid) {
    uid = crypto.randomUUID().toUpperCase();
    await applyPatch(page, { uid });
  }
  return liveLink(page, shortId(uid));
}

export type HeaderInfo = { warnings: string[]; nameMatches: boolean };

export function headerInfo(page: string, todo: Todo): HeaderInfo {
  return {
    warnings: problems(todo),
    nameMatches:
      !todo.title?.trim() || nameMatchesTitle(page, todo.title, todo.uid ?? ""),
  };
}

function renamePage(oldPage: string, page: string): Promise<boolean> {
  return system.invokeFunction("index.renamePageCommand", { oldPage, page });
}

// Todo: Rename Page to Title
export async function renameToTitle() {
  try {
    const page = await editor.getCurrentPage();
    const { title, uid = "" } = await requireTodo(page);
    if (!title?.trim()) {
      throw new Error("This todo has no title.");
    }
    if (!nameMatchesTitle(page, title, uid)) {
      await renamePage(
        page,
        await uniqueName(folderOf(page), title, uid, pageExists),
      );
    }
  } catch (error) {
    await fail(error);
  }
}

// Todos: Archive Completed. The todos come from a query in Space Lua.
export async function archiveCompleted(todos: (Todo & { name: string })[]) {
  const days = await config.get("todos.archiveAfterDays", 10);
  const old = archivable(todos, await now(), days);
  const count = `${old.length} ${old.length === 1 ? "todo" : "todos"}`;
  if (old.length === 0) {
    await editor.flashNotification(
      `No todos were completed more than ${days} days ago`,
    );
    return;
  }
  if (
    !(await editor.confirm(
      `Move ${count} completed more than ${days} days ago to ${COMPLETED_FOLDER}?`,
    ))
  ) {
    return;
  }
  const failed: string[] = [];
  for (const { name, title, uid = "" } of old) {
    const page = await uniqueName(
      COMPLETED_FOLDER,
      title || name.slice(FOLDER.length),
      uid,
      pageExists,
    );
    if (!(await renamePage(name, page).catch(() => false))) {
      failed.push(name);
    }
  }
  if (failed.length > 0) {
    await fail(`Couldn't move ${failed.join(", ")}`);
  } else {
    await editor.flashNotification(`Moved ${count} to ${COMPLETED_FOLDER}`);
  }
}
