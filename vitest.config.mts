import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";

export const browserOptions = {
  enabled: true,
  headless: true,
  provider: playwright({
    launchOptions: {
      executablePath: process.env.CHROMIUM_PATH ?? "/usr/bin/chromium",
    },
  }),
  instances: [{ browser: "chromium" as const }],
};

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "unit",
          environment: "node",
          include: ["tests/print/{options,text,worker}.test.js"],
        },
      },
      {
        test: {
          name: "browser",
          include: ["tests/print/{engine,ui}.test.js"],
          browser: browserOptions,
        },
      },
    ],
  },
});
