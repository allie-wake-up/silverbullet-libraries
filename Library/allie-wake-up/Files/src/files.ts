import { syscall } from "@silverbulletmd/silverbullet/syscall";
import { asset, config, editor } from "@silverbulletmd/silverbullet/syscalls";
import { panelStyles } from "@silverbulletmd/silverbullet/lib/panel_styles";
import type {
  PanelViewContext,
  PanelViewDock,
  PanelViewResult,
} from "@silverbulletmd/silverbullet/type/manifest";
import type { Contexts } from "../ui/contexts.ts";
import { isPagePath, pageName } from "../ui/model.ts";

const VIEW = "files.browser";
const HELP_VIEW = "files.help";
const PLUG_NAME = "files";

// Everything the browser needs at the start, handed to the panel as __FILES.
export type FilesData = {
  current: string; // the path open in the editor, where the browser starts
  dock: PanelViewDock;
  saved: Contexts | null; // the browser as it was left
};

export type HelpData = { help: true };

let browseRequestedAt = 0;
let builtIn: PanelViewDock | undefined; // where the browser was last built
let saved: Contexts | null = null;
let helpOpenedFrom: PanelViewDock | undefined;

// How often each has happened since the worker started.
export type Changes = {
  files: number; // the space's files, folders or index changed
  opened: number; // the editor opened another file
};

// The panel can't hear events, so it waits on these counts and catches up when they move.
let counts: Changes = { files: 0, opened: 0 };
let waiting: ((counts: Changes) => void)[] = [];

function count(what: keyof Changes) {
  counts = { ...counts, [what]: counts[what] + 1 };
  const woken = waiting;
  waiting = [];
  for (const wake of woken) {
    wake(counts);
  }
}

export function noteChange() {
  count("files");
}

export function noteOpened() {
  count("opened");
}

export function changes(): Changes {
  return counts;
}

// Answers once the counts differ from seen; the timeout frees calls a closed panel left behind.
export function nextChange(seen: Changes, timeout = 120_000): Promise<Changes> {
  if (counts.files !== seen.files || counts.opened !== seen.opened) {
    return Promise.resolve(counts);
  }
  return new Promise((resolve) => {
    const wake = (now: Changes) => {
      clearTimeout(timer);
      resolve(now);
    };
    const timer = setTimeout(() => {
      waiting = waiting.filter((w) => w !== wake);
      resolve(counts);
    }, timeout);
    waiting.push(wake);
  });
}

// The browser's iframe goes when it closes, so it keeps its contexts here.
export function saveContexts(contexts: Contexts) {
  saved = contexts;
}

// Files: Browse. Returns false so SilverBullet doesn't refocus the editor
// over a docked browser once the command is done.
export async function showFiles(): Promise<false> {
  browseRequestedAt = Date.now();
  await syscall("view.open", VIEW);
  if (builtIn && builtIn !== "modal") {
    await syscall("view.focus", builtIn);
  }
  return false;
}

// Whether a docked browser being built was asked for just now, so should
// take the keyboard, rather than restored when SilverBullet starts.
export function claimFocus(now = Date.now()): boolean {
  const requested = now - browseRequestedAt < 5000;
  browseRequestedAt = 0;
  return requested;
}

type Editor = Pick<typeof editor, "hidePanel" | "focus" | "navigate">;

// The browser can't do these itself: closing the panel removes it, and
// SilverBullet won't focus the editor while the modal is open.
export async function closeFiles(
  dock: PanelViewDock = "modal",
  ed: Editor = editor,
) {
  await ed.hidePanel(dock);
  await ed.focus();
}

// Hands the keyboard back to the editor; a docked browser stays open.
export async function leaveFiles(
  dock: PanelViewDock = "modal",
  ed: Editor = editor,
) {
  if (dock === "modal") {
    await ed.hidePanel("modal");
  }
  await ed.focus();
}

// A docked browser is too narrow for its help, so that gets its own modal.
export async function showHelp(dock: PanelViewDock) {
  helpOpenedFrom = dock;
  await syscall("view.open", HELP_VIEW);
}

export async function closeHelp(ed: Editor = editor) {
  await ed.hidePanel("modal");
  if (helpOpenedFrom) {
    await syscall("view.focus", helpOpenedFrom);
  } else {
    await ed.focus();
  }
}

export async function openFile(
  path: string,
  dock: PanelViewDock = "modal",
  ed: Editor = editor,
  closeDocked?: boolean,
) {
  if (
    dock === "modal" ||
    (closeDocked ?? (await config.get<boolean>("files.closeOnOpen", false)))
  ) {
    await ed.hidePanel(dock);
  }
  await ed.navigate(isPagePath(path) ? pageName(path) : path);
  await ed.focus();
}

export function panelScript(
  data: FilesData | HelpData,
  bundle: string,
): string {
  return `var __FILES = ${JSON.stringify(data)};\n${bundle}`;
}

export async function filesPanel(
  ctx: PanelViewContext,
): Promise<PanelViewResult> {
  builtIn = ctx.dock;
  const current = await editor.getCurrentPath().catch(() => "");
  return buildPanel({ current, dock: ctx.dock, saved });
}

export function helpPanel(): Promise<PanelViewResult> {
  return buildPanel({ help: true });
}

async function buildPanel(
  data: FilesData | HelpData,
): Promise<PanelViewResult> {
  const [preamble, css, bundle] = await Promise.all([
    panelStyles(),
    asset.readAsset(PLUG_NAME, "assets/files.css"),
    asset.readAsset(PLUG_NAME, "assets/files.js"),
  ]);
  return {
    html: `${preamble}<style>${css}</style><div id="files-root"></div>`,
    script: panelScript(data, bundle),
  };
}
