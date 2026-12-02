// @ts-check
import js from "@eslint/js";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: [
      "**/node_modules/**",
      "**/dist/**",
      "**/coverage/**",
      "**/.turbo/**",
      "packages/database/migrations/**",
      "tests/e2e/results/**",
      "tests/e2e/report/**",
      "data/**",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: globals.node },
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_", caughtErrorsIgnorePattern: "^_" },
      ],
      "@typescript-eslint/consistent-type-imports": ["error", { fixStyle: "inline-type-imports" }],
      "no-console": ["error", { allow: ["info", "warn", "error"] }],
      eqeqeq: ["error", "smart"],
      "prefer-const": "error",
    },
  },
  // Code that runs in browsers: the dashboard and the embed widget.
  {
    files: ["apps/dashboard/**/*.{ts,tsx}", "packages/widget/src/**/*.ts"],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ["apps/dashboard/**/*.tsx", "apps/dashboard/**/*.ts"],
    plugins: { "react-hooks": reactHooks },
    rules: {
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "error",
    },
  },
  // Tests, build scripts and tools may log.
  {
    files: ["**/*.test.{ts,tsx}", "**/tests/**/*.{ts,mjs}", "**/*.mjs", "tools/**"],
    rules: { "no-console": "off" },
  },
  // Playwright: fixtures use `({}, use) =>`, and some helpers run in the page.
  {
    files: ["tests/e2e/**/*.ts"],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
    rules: { "no-empty-pattern": "off" },
  },
);
