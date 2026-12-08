import { defineConfig } from "vitest/config";
import { browserOptions } from "./vitest.config.mts";

export default defineConfig({
  test: {
    include: ["tests/print/engine.perf.js"],
    browser: browserOptions,
  },
});
