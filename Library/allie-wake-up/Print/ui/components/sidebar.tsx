import type { FontChoice } from "../fonts.ts";
import {
  LIMITS,
  type PaperKey,
  type PrintOptions,
  type SteppedKey,
} from "../options.ts";
import { Stepper } from "./stepper.tsx";

type Set = <K extends keyof PrintOptions>(
  key: K,
  value: PrintOptions[K],
) => void;
type Step = (key: SteppedKey, direction: -1 | 1) => void;

const PAPER_NAMES: Record<PaperKey, string> = {
  letter: "Letter",
  a4: "A4",
  legal: "Legal",
};

function Select({
  name,
  label,
  value,
  choices,
  onChange,
}: {
  name: string;
  label: string;
  value: string;
  choices: { key: string; name: string }[];
  onChange: (value: string) => void;
}) {
  return (
    <label class="print-control">
      <span class="print-label">{label}</span>
      <select
        class="sb-select print-select"
        name={name}
        value={value}
        onChange={(e) => onChange(e.currentTarget.value)}
      >
        {choices.map((c) => (
          <option key={c.key} value={c.key}>
            {c.name}
          </option>
        ))}
      </select>
    </label>
  );
}

export function Sidebar({
  options,
  set,
  step,
  fonts,
  pages,
  onFit,
  onGrow,
  onPrint,
}: {
  options: PrintOptions;
  set: Set;
  step: Step;
  fonts: FontChoice[];
  pages: number;
  onFit: () => void;
  onGrow: () => void;
  onPrint: () => void;
}) {
  return (
    <div class="print-side">
      <Stepper
        name="fontSize"
        label="Font size"
        value={options.fontSize}
        limit={LIMITS.fontSize}
        decimals={Number.isInteger(options.fontSize) ? 0 : 1}
        unit="pt"
        onChange={(v) => set("fontSize", v)}
        onStep={(d) => step("fontSize", d)}
      />
      <Stepper
        name="lineHeight"
        label="Line height"
        value={options.lineHeight}
        limit={LIMITS.lineHeight}
        decimals={2}
        unit=""
        onChange={(v) => set("lineHeight", v)}
        onStep={(d) => step("lineHeight", d)}
      />
      <Stepper
        name="paragraphSpacing"
        label="Paragraph spacing"
        value={options.paragraphSpacing}
        limit={LIMITS.paragraphSpacing}
        decimals={1}
        unit="em"
        onChange={(v) => set("paragraphSpacing", v)}
        onStep={(d) => step("paragraphSpacing", d)}
      />
      <Stepper
        name="margin"
        label="Margins"
        value={options.margin}
        limit={LIMITS.margin}
        decimals={1}
        unit="in"
        onChange={(v) => set("margin", v)}
        onStep={(d) => step("margin", d)}
      />

      <Select
        name="columns"
        label="Columns"
        value={String(options.columns)}
        choices={[
          { key: "1", name: "1" },
          { key: "2", name: "2" },
        ]}
        onChange={(v) => set("columns", v === "2" ? 2 : 1)}
      />
      <Select
        name="font"
        label="Font"
        value={options.font}
        choices={fonts}
        onChange={(v) => set("font", v)}
      />
      <Select
        name="paper"
        label="Paper"
        value={options.paper}
        choices={Object.entries(PAPER_NAMES).map(([key, name]) => ({
          key,
          name,
        }))}
        onChange={(v) => set("paper", v as PaperKey)}
      />

      <label class="print-check">
        <input
          class="sb-checkbox"
          type="checkbox"
          name="showTitle"
          checked={options.showTitle}
          onChange={(e) => set("showTitle", e.currentTarget.checked)}
        />
        <span>Show title</span>
      </label>

      <button
        class="sb-button print-button"
        data-action="fit"
        hidden={pages !== 2}
        onClick={onFit}
      >
        Shrink to fit 1 page
      </button>
      <button
        class="sb-button print-button"
        data-action="grow"
        hidden={pages !== 1}
        onClick={onGrow}
      >
        Grow to fill page
      </button>
      <button
        class="sb-button sb-button-primary print-button print-primary"
        data-action="print"
        onClick={onPrint}
      >
        Print
      </button>
    </div>
  );
}
