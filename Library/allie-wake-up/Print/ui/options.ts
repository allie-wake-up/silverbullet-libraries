// The Print settings: their limits, defaults and the paper sizes, and how a
// configured value becomes a valid one.

export type Limit = { min: number; max: number; step: number };
export type SteppedKey =
  "fontSize" | "lineHeight" | "paragraphSpacing" | "margin";
export type PaperKey = "letter" | "a4" | "legal";

export type PrintOptions = {
  fontSize: number;
  lineHeight: number;
  paragraphSpacing: number;
  margin: number;
  columns: 1 | 2;
  paper: PaperKey;
  font: string;
  showTitle: boolean;
};

export const LIMITS: Record<SteppedKey, Limit> = {
  fontSize: { min: 6, max: 36, step: 0.5 },
  lineHeight: { min: 1, max: 2.5, step: 0.05 },
  paragraphSpacing: { min: 0, max: 3, step: 0.1 },
  margin: { min: 0.2, max: 2, step: 0.1 },
};

// Dimensions in inches; css is the @page size keyword.
export const PAPERS: Record<PaperKey, { w: number; h: number; css: string }> = {
  letter: { w: 8.5, h: 11, css: "letter" },
  a4: { w: 8.27, h: 11.69, css: "A4" },
  legal: { w: 8.5, h: 14, css: "legal" },
};

export const DEFAULTS: PrintOptions = {
  fontSize: 12,
  lineHeight: 1.35,
  paragraphSpacing: 1,
  margin: 0.6,
  columns: 1,
  paper: "letter",
  font: "system-serif",
  showTitle: false,
};

function decimals(step: number): number {
  const s = String(step);
  return s.includes(".") ? s.split(".")[1].length : 0;
}

// Round to the nearest step from min, clamp, and drop float drift.
// Non-numbers return NaN so callers can substitute a default.
export function clampStep(value: unknown, limit: Limit): number {
  const v =
    typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  if (typeof v !== "number" || !Number.isFinite(v)) {
    return NaN;
  }
  const steps = Math.round((v - limit.min) / limit.step);
  const rounded = limit.min + steps * limit.step;
  const clamped = Math.min(limit.max, Math.max(limit.min, rounded));
  return Number(clamped.toFixed(decimals(limit.step)));
}

// Any configured value (from config.get("print")) as valid options.
export function normalizeOptions(raw: unknown): PrintOptions {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<
    string,
    unknown
  >;
  const o: PrintOptions = { ...DEFAULTS };
  for (const key of Object.keys(LIMITS) as SteppedKey[]) {
    if (r[key] === undefined || r[key] === null) {
      continue;
    }
    const v = clampStep(r[key], LIMITS[key]);
    if (!Number.isNaN(v)) {
      o[key] = v;
    }
  }
  o.columns = Number(r.columns) === 2 ? 2 : 1;
  const paper = typeof r.paper === "string" ? r.paper.toLowerCase() : "";
  o.paper = Object.hasOwn(PAPERS, paper) ? (paper as PaperKey) : DEFAULTS.paper;
  if (r.showTitle !== undefined && r.showTitle !== null) {
    o.showTitle = !!r.showTitle;
  }
  if (typeof r.font === "string" && r.font.trim() !== "") {
    o.font = r.font;
  }
  return o;
}
