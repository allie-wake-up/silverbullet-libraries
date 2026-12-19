import { advance, isRealDate, parseRepeat } from "./repeat.ts";

export type Todo = {
  title?: string;
  completed?: boolean;
  due?: string;
  priority?: string;
  list?: string;
  repeat?: string;
  completedAt?: string;
  completions?: string[];
  uid?: string;
};

// A null removes the field.
export type Patch = { [K in keyof Todo]?: Todo[K] | null };

const DUE = /^(\d{4}-\d{2}-\d{2})(?:T([01]\d|2[0-3]):[0-5]\d)?$/;
const TEXT_FIELDS = [
  "title",
  "due",
  "priority",
  "list",
  "repeat",
  "completedAt",
  "uid",
] as const;
const NO_TITLE = "This todo has no title.";

function isRealDue(due: string): boolean {
  const match = DUE.exec(due);
  return !!match && isRealDate(match[1]);
}

// YAML reads a hand-written title: 2027 as a number, among others.
export function normalize<T extends object>(frontmatter: T): T & Todo {
  const todo = { ...frontmatter } as Record<string, unknown>;
  for (const field of TEXT_FIELDS) {
    if (todo[field] !== undefined && todo[field] !== null) {
      todo[field] = String(todo[field]);
    }
  }
  if (todo.completions !== undefined && todo.completions !== null) {
    todo.completions = [todo.completions].flat().map(String);
  }
  return todo as T & Todo;
}

export function problems(todo: Todo): string[] {
  const found: string[] = [];
  if (!todo.title?.trim()) {
    found.push(NO_TITLE);
  }
  if (todo.due && !isRealDue(todo.due)) {
    found.push("The due date must look like 2026-12-20 or 2026-12-20T09:00.");
  }
  if (todo.repeat) {
    if (!todo.due) {
      found.push("A repeating todo needs a due date.");
    }
    if (todo.repeat !== "custom" && !parseRepeat(todo.repeat)) {
      found.push(`"${todo.repeat}" isn't a repeat SilverBullet understands.`);
    }
  }
  return found;
}

// What completing a todo changes. now is a local "2026-12-18T10:05".
export function complete(todo: Todo, now: string): Patch {
  if (!todo.repeat) {
    return { completed: true, completedAt: now };
  }
  if (todo.repeat === "custom") {
    throw new Error("A custom repeat can't be completed here yet.");
  }
  const problem = problems(todo).find((found) => found !== NO_TITLE);
  if (problem) {
    throw new Error(problem);
  }
  const completions = [now, ...(todo.completions ?? [])];
  const next = advance(todo.due!, todo.repeat, now.slice(0, 10));
  return next
    ? { completed: false, completedAt: null, completions, ...next }
    : { completed: true, completedAt: now, completions };
}

export function reopen(): Patch {
  return { completed: false, completedAt: null };
}

// What a hand edit of completed leaves to do, or null when it's consistent.
export function settle(todo: Todo, now: string): Patch | null {
  if (todo.completed === true && !todo.completedAt) {
    return complete(todo, now);
  }
  return todo.completed === false && todo.completedAt
    ? { completedAt: null }
    : null;
}

// The patch that takes a todo back to how it was before another patch.
export function inverse(before: Todo, patch: Patch): Patch {
  const undone: Record<string, unknown> = {};
  for (const key of Object.keys(patch) as (keyof Todo)[]) {
    undone[key] = before[key] ?? null;
  }
  return undone as Patch;
}

// Whether a todo still has every value a patch gave it.
export function hasValues(todo: Todo, patch: Patch): boolean {
  return (Object.keys(patch) as (keyof Todo)[]).every(
    (key) =>
      JSON.stringify(todo[key] ?? null) === JSON.stringify(patch[key] ?? null),
  );
}

// "2026-12-18T10:05" in a time zone, or the device's own without one.
export function localTime(date: Date, timeZone?: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timeZone || undefined,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const part = (type: string) => parts.find((p) => p.type === type)!.value;
  return `${part("year")}-${part("month")}-${part("day")}T${part("hour")}:${part("minute")}`;
}

export type TaskLine = { marker: string; state: string; text: string };

export function parseTaskLine(line: string): TaskLine | null {
  const match = /^(\s*(?:[-*+]|\d+[.)])\s+)\[([^\]]+)\]\s+(.*\S)\s*$/.exec(
    line,
  );
  return match && { marker: match[1], state: match[2], text: match[3] };
}

export function liveLink(page: string, id: string): string {
  return `[[${page}|\${todos.label("${id}")}]]`;
}

// Completed todos directly in Todos/ whose completion is older than the cutoff.
export function archivable<T extends Todo & { name: string }>(
  todos: T[],
  now: string,
  days: number,
): T[] {
  const cutoff = new Date(`${now}:00Z`);
  cutoff.setUTCDate(cutoff.getUTCDate() - days);
  const before = cutoff.toISOString().slice(0, 16);
  return todos.filter(
    (todo) =>
      /^Todos\/[^/]+$/.test(todo.name) &&
      todo.completed === true &&
      !!todo.completedAt &&
      todo.completedAt < before,
  );
}
