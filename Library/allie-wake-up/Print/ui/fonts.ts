import type { FontEntry } from "./engine.ts";

export type FontChoice = { key: string; name: string };

// The Font menu: fonts.available sorted by name, plus a free-form CSS family
// from the configuration if that's what the current value is.
export function fontChoices(
  fonts: Record<string, FontEntry> | undefined,
  current: string,
): FontChoice[] {
  const list = Object.entries(fonts || {})
    .filter(([, entry]) => entry && entry.family)
    .map(([key, entry]) => ({ key, name: String(entry.name || key) }))
    .sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
  if (current && !list.some((f) => f.key === current)) {
    list.unshift({ key: current, name: current });
  }
  return list;
}
