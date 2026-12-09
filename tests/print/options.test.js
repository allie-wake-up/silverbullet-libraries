import { describe, expect, it } from "vitest";
import {
  clampStep,
  DEFAULTS,
  LIMITS,
  normalizeOptions,
} from "../../Library/allie-wake-up/Print/ui/options.ts";

describe("options", () => {
  it("clamp step", () => {
    expect(clampStep(0.6 + 0.1, LIMITS.margin)).toBe(0.7);
    expect(clampStep(1.35 + 0.05, LIMITS.lineHeight)).toBe(1.4);
    expect(clampStep(99, LIMITS.fontSize)).toBe(36);
    expect(clampStep(0.1, LIMITS.margin)).toBe(0.2);
    expect(clampStep(12.4, LIMITS.fontSize)).toBe(12.5);
    expect(clampStep(12.2, LIMITS.fontSize)).toBe(12);
    expect(clampStep(1 + 0.1, LIMITS.paragraphSpacing)).toBe(1.1);
    expect(clampStep(-1, LIMITS.paragraphSpacing)).toBe(0);
  });

  it("normalize defaults", () => {
    expect(JSON.stringify(normalizeOptions({}))).toBe(JSON.stringify(DEFAULTS));
  });

  it("normalize garbage", () => {
    const o = normalizeOptions({
      fontSize: 99,
      paper: "tabloid",
      columns: 3,
      lineHeight: "big",
      showTitle: "yes",
      font: "",
    });
    expect(o.fontSize).toBe(36);
    expect(o.paper).toBe("letter");
    expect(o.columns).toBe(1);
    expect(o.lineHeight).toBe(1.35);
    expect(o.showTitle).toBe(true);
    expect(o.font).toBe("system-serif");
  });
});
