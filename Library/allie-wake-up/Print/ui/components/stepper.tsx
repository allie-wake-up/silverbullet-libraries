import type { Limit, SteppedKey } from "../options.ts";
import { clampStep } from "../options.ts";

// A setting with a slider and − / + buttons that move it one step.
export function Stepper({
  name,
  label,
  value,
  limit,
  decimals,
  unit,
  onChange,
  onStep,
}: {
  name: SteppedKey;
  label: string;
  value: number;
  limit: Limit;
  decimals: number;
  unit: string;
  onChange: (value: number) => void;
  onStep: (direction: -1 | 1) => void; // from the latest value, so quick clicks add up
}) {
  // How far along the slider is, for the filled part of its track.
  const fill = `${(100 * (value - limit.min)) / (limit.max - limit.min)}%`;
  const lower = label.toLowerCase();
  return (
    <div class="print-control" data-stepper={name}>
      <div class="print-label">
        <span>{label}</span>
        <span class="print-value">{value.toFixed(decimals) + unit}</span>
      </div>
      <div class="print-stepper">
        <button
          class="sb-button print-step"
          data-step="-1"
          title={`Decrease ${lower}`}
          aria-label={`Decrease ${lower}`}
          onClick={() => onStep(-1)}
        >
          −
        </button>
        <input
          class="print-range"
          type="range"
          aria-label={label}
          min={limit.min}
          max={limit.max}
          step={limit.step}
          value={String(value)}
          style={{ "--print-fill": fill }}
          onInput={(e) =>
            onChange(clampStep(Number(e.currentTarget.value), limit))
          }
        />
        <button
          class="sb-button print-step"
          data-step="1"
          title={`Increase ${lower}`}
          aria-label={`Increase ${lower}`}
          onClick={() => onStep(1)}
        >
          +
        </button>
      </div>
    </div>
  );
}
