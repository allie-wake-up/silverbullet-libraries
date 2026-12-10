import { useLayoutEffect, useRef } from "preact/hooks";
import { baseName, extensionOf } from "../model.ts";
import type { Message, Mode } from "./app.tsx";

type Props = {
  mode: Mode;
  message: Message | null;
  position: string;
  selected: number;
  filter: string;
  renaming: string;
  onFilter(text: string): void;
  // True when it handled the key.
  onFilterKey(e: KeyboardEvent): boolean;
  onSubmit(text: string): void;
  onCancel(): void;
};

const SORT_PROMPT = "Sort: [n]ame [s]ize [t]ime [e]xtension [r]everse";

export function StatusBar(props: Props) {
  const { mode, message, position, selected, filter } = props;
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
          {mode.kind === "new" ? "New (name/ for a folder):" : "Rename to:"}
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
        {message?.error ? (
          <span class="files-message files-error">{message.text}</span>
        ) : null}
      </div>
    );
  }
  let text: string;
  let error = false;
  if (mode.kind === "confirmDelete") {
    const n = mode.paths.length;
    const what = n === 1 ? baseName(mode.paths[0]) : `${n} items`;
    text = `Delete ${what}? (y/N)`;
    error = true;
  } else if (mode.kind === "sort") {
    text = SORT_PROMPT;
  } else {
    text = message?.text ?? "? for help";
    error = !!message?.error;
  }
  return (
    <div class="files-status">
      <span class={`files-message${error ? " files-error" : ""}`}>{text}</span>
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
