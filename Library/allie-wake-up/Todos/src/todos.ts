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
  normalize,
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
  const timeZone: string = await config.get("todos.timeZone", "");
  try {
    return localTime(new Date(), timeZone);
  } catch {
    await fail(
      `todos.timeZone "${timeZone}" isn't a time zone. Using this device's.`,
    );
    return localTime(new Date());
  }
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function fail(error: unknown) {
  return editor.flashNotification(messageOf(error), "error");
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
  return frontmatter.tags?.includes("todo") ? normalize(frontmatter) : null;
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

// Applies a completion, records it for undo and says what happened.
async function applyCompletion(page: string, todo: Todo, patch: Patch) {
  await applyPatch(page, patch);
  try {
    await recordCompletion(page, todo, patch);
  } catch (error) {
    throw new Error(
      `"${todo.title}" is completed, but this can't be undone: ${messageOf(error)}`,
      { cause: error },
    );
  }
  if (!patch.completed) {
    await editor.flashNotification(`Done. Next due ${patch.due}`);
  }
}

export async function toggleCompleted(page: string) {
  try {
    const todo = await requireTodo(page);
    if (todo.completed) {
      await applyPatch(page, reopen());
    } else {
      await applyCompletion(page, todo, complete(todo, await now()));
    }
  } catch (error) {
    await fail(error);
  }
}

// Todo: Complete
export async function completeCurrent() {
  try {
    const page = await editor.getCurrentPage();
    const todo = await readTodo(page);
    if (!todo) {
      await fail("This page isn't a todo.");
    } else if (todo.completed) {
      await fail("This todo is already completed.");
    } else {
      await toggleCompleted(page);
    }
  } catch (error) {
    await fail(error);
  }
}

// Todo: Undo Completion
export async function undoCompletion() {
  try {
    const last: Completion | null = await datastore.get(LAST_COMPLETION);
    if (!last) {
      await fail("There is no completion to undo on this device.");
      return;
    }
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

// Finishes a completed value typed into the frontmatter. Runs on every save.
export async function settleSaved(page: string) {
  let todo: Todo | null;
  let settleable: boolean;
  try {
    todo = await readTodo(page);
    settleable =
      !!todo && problems(todo).length === 0 && todo.repeat !== "custom";
  } catch (error) {
    console.error(`Couldn't read ${page} to settle it:`, error);
    return;
  }
  if (!todo || !settleable) {
    return;
  }
  try {
    // Only a completion with no completedAt needs the time
    const patch = settle(
      todo,
      todo.completed && !todo.completedAt ? await now() : "",
    );
    if (!patch) {
      return;
    }
    if (todo.completed) {
      await applyCompletion(page, todo, patch);
    } else {
      await applyPatch(page, patch);
    }
  } catch (error) {
    await fail(error);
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
  let created: { page: string; uid: string };
  try {
    created = await createTodo(task.text);
  } catch (error) {
    await fail(error);
    return;
  }
  const { page, uid } = created;
  try {
    if ((await editor.getText()).slice(line.from, line.to) !== line.text) {
      throw new Error("the task moved");
    }
    await editor.replaceRange(
      line.from,
      line.to,
      task.marker + liveLink(page, shortId(uid)),
    );
  } catch (error) {
    await fail(
      `Created ${page}, but couldn't link it (${messageOf(error)}). Link it by hand.`,
    );
  }
}

// A todo made by hand has no uid until something needs it.
async function ensureUid(page: string, todo: Todo): Promise<string> {
  if (todo.uid) {
    return todo.uid;
  }
  const uid = crypto.randomUUID().toUpperCase();
  await applyPatch(page, { uid });
  return uid;
}

export async function linkTo(page: string): Promise<string> {
  const uid = await ensureUid(page, await requireTodo(page));
  return liveLink(page, shortId(uid));
}

export type HeaderInfo = { warnings: string[]; nameMatches: boolean };

export function headerInfo(page: string, values: object): HeaderInfo {
  const todo = normalize(values);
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
    const todo = await requireTodo(page);
    const { title } = todo;
    if (!title?.trim()) {
      throw new Error("This todo has no title.");
    }
    if (!nameMatchesTitle(page, title, todo.uid ?? "")) {
      const uid = await ensureUid(page, todo);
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
  try {
    await archiveOld(todos);
  } catch (error) {
    await fail(error);
  }
}

async function archiveOld(todos: (Todo & { name: string })[]) {
  const days = await config.get("todos.archiveAfterDays", 10);
  const old = archivable(todos.map(normalize), await now(), days);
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
  for (const todo of old) {
    const { name, title } = todo;
    try {
      const page = await uniqueName(
        COMPLETED_FOLDER,
        title || name.slice(FOLDER.length),
        await ensureUid(name, todo),
        pageExists,
      );
      // A false result has already been explained to the user by the rename
      if (!(await renamePage(name, page))) {
        failed.push(name);
      }
    } catch (error) {
      failed.push(`${name} (${messageOf(error)})`);
    }
  }
  if (failed.length > 0) {
    await fail(`Couldn't move ${failed.join(", ")}`);
  } else {
    await editor.flashNotification(`Moved ${count} to ${COMPLETED_FOLDER}`);
  }
}
