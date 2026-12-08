import js from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";
import { defineConfig, globalIgnores } from "eslint/config";

export default defineConfig([
  globalIgnores(["**/assets/", "**/build/", "**/*.plug.js"]),
  {
    files: ["**/*.{js,mjs,cjs,ts,mts,cts}"],
    plugins: { js },
    extends: ["js/recommended"],
    languageOptions: { globals: globals.browser },
    rules: {
      curly: "error",
    },
  },
  tseslint.configs.recommended,
  {
    files: ["scripts/**"],
    languageOptions: { globals: globals.node },
  },
]);
