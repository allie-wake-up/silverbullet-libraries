import { useLayoutEffect, useRef } from "preact/hooks";
import { baseName, extensionOf } from "../model.ts";
import type { Message, Mode } from "./app.tsx";

export type TouchAction =
  | "move"
  | "copy"
  | "rename"
  | "delete"
  | "selectAll"
  | "clearSelection"
  | "newFile"
  | "newFolder"
  | "upload";

const FOLDER_ACTIONS: [TouchAction, string][] = [
  ["newFile", "New file"],
  ["newFolder", "New folder"],
  ["upload", "Upload file"],
];

const SELECTION_ACTIONS: [TouchAction, string][] = [
  ["move", "Move here"],
  ["copy", "Copy here"],
  ["rename", "Rename"],
  ["delete", "Delete"],
  ["selectAll", "Select all"],
  ["clearSelection", "Unselect all"],
];

type Props = {
  mode: Mode;
  message: Message | null;
  position: string;
  selected: number;
  filter: string;
  renaming: string;
  touch: boolean;
  onFilter(text: string): void;
  // True when it handled the key.
  onFilterKey(e: KeyboardEvent): boolean;
  onSubmit(text: string): void;
  onCancel(): void;
  onHelp(): void; // opens or closes it
  onActions(open: boolean): void;
  onAction(action: TouchAction): void;
  onConfirmDelete(yes: boolean): void;
};

const SORT_PROMPT = "Sort: [n]ame [s]ize [t]ime [e]xtension [r]everse";

export function StatusBar(props: Props) {
  const { mode, message, position, selected, filter, touch } = props;
  if (mode.kind === "filter") {
    return (
      <div class="files-status">
        <span class="files-prompt">/</span>
        <TextInput
          value={filter}
          onInput={props.onFilter}
          onKeyDown={(e) => {
            if (props.onFilterKey(e)) {
              e.preventDefault();
            }
          }}
        />
      </div>
    );
  }
  if (mode.kind === "new" || mode.kind === "rename") {
    return (
      <div class="files-status">
        <span class="files-prompt">
          {mode.kind === "rename"
            ? "Rename to:"
            : mode.as === "folder"
              ? "New folder:"
              : mode.as === "file"
                ? "New file:"
                : "New (name/ for a folder):"}
        </span>
        <TextInput
          initial={props.renaming}
          selectStem={mode.kind === "rename"}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              props.onSubmit((e.target as HTMLInputElement).value);
            } else if (e.key === "Escape") {
              e.preventDefault();
              props.onCancel();
            }
          }}
        />
        {touch ? (
          <button class="files-button" onClick={props.onCancel}>
            Cancel
          </button>
        ) : null}
        {message?.error ? (
          <span class="files-message files-error">{message.text}</span>
        ) : null}
      </div>
    );
  }
  if (mode.kind === "confirmDelete") {
    return (
      <div class="files-status files-confirm">
        <span class="files-message files-error">
          Delete {deleting(mode.paths)}?
        </span>
        <span class="files-buttons">
          <button
            class="files-button files-danger"
            onClick={() => props.onConfirmDelete(true)}
          >
            {touch ? "Delete" : "Delete (y)"}
          </button>
          <button
            class="files-button"
            onClick={() => props.onConfirmDelete(false)}
          >
            {touch ? "Cancel" : "Cancel (N)"}
          </button>
        </span>
      </div>
    );
  }
  if (touch && (mode.kind === "list" || mode.kind === "actions")) {
    const open = mode.kind === "actions";
    const actions = selected
      ? SELECTION_ACTIONS.filter(([a]) => a !== "rename" || selected === 1)
      : FOLDER_ACTIONS;
    return (
      <div class="files-actions-bar">
        {open ? (
          <div class="files-actions" role="menu">
            {actions.map(([action, label]) => (
              <button
                key={action}
                class={`files-action${action === "delete" ? " files-danger" : ""}`}
                role="menuitem"
                onClick={() => props.onAction(action)}
              >
                {label}
              </button>
            ))}
          </div>
        ) : null}
        <button
          class="files-status files-actions-button"
          aria-expanded={open}
          onClick={() => props.onActions(!open)}
        >
          <span class={`files-message${message?.error ? " files-error" : ""}`}>
            {message?.text ??
              (selected ? `${selected} selected` : "Long-press to select")}
          </span>
          <span class="files-counts">Actions {open ? "▾" : "▴"}</span>
        </button>
      </div>
    );
  }
  const shown: Message | null =
    mode.kind === "sort" ? { text: SORT_PROMPT } : message;
  return (
    <div class="files-status">
      {shown ? (
        <span class={`files-message${shown.error ? " files-error" : ""}`}>
          {shown.text}
        </span>
      ) : (
        <button class="files-button files-help-button" onClick={props.onHelp}>
          ? for help
        </button>
      )}
      <span class="files-counts">
        {filter ? <span class="files-filter">/{filter} </span> : null}
        {selected ? (
          <span class="files-selcount">{selected} selected </span>
        ) : null}
        {position}
      </span>
    </div>
  );
}

const deleting = (paths: string[]) =>
  paths.length === 1 ? baseName(paths[0]) : `${paths.length} items`;

// Controlled by `value` (the filter), or starting from `initial` (a name).
function TextInput({
  value,
  initial = "",
  selectStem = false,
  onInput,
  onKeyDown,
}: {
  value?: string;
  initial?: string;
  selectStem?: boolean;
  onInput?(text: string): void;
  onKeyDown(e: KeyboardEvent): void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    const input = ref.current!;
    input.focus({ preventScroll: true });
    // Rename selects the name before its extension, ready to retype.
    const text = input.value;
    const ext = extensionOf(text);
    const end = selectStem && ext ? text.length - ext.length - 1 : text.length;
    input.setSelectionRange(selectStem ? 0 : end, end);
  }, []);
  return (
    <input
      ref={ref}
      class="files-input"
      value={value}
      defaultValue={initial}
      spellcheck={false}
      autocomplete="off"
      onInput={(e) => onInput?.((e.target as HTMLInputElement).value)}
      onKeyDown={onKeyDown}
    />
  );
}
