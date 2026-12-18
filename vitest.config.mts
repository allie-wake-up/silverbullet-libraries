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
          include: [
            "tests/print/{options,text,worker}.test.js",
            "tests/files/{model,ops,worker,contexts,icons}.test.js",
            "tests/todos/*.test.js",
          ],
        },
      },
      {
        test: {
          name: "browser",
          // Real layout is slow on busy machines; the old runner allowed 20 s.
          testTimeout: 20000,
          include: [
            "tests/print/{engine,ui}.test.js",
            "tests/files/ui.test.js",
          ],
          browser: browserOptions,
        },
      },
    ],
  },
});
