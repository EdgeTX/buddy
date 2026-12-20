/* eslint-disable import/no-extraneous-dependencies */
/// <reference types="vitest" />
/// <reference types="vite/client" />

import { defineConfig } from "vite";
import { configDefaults } from "vitest/config";
import react from "@vitejs/plugin-react";
import tsconfigPaths from "vite-tsconfig-paths";

const sharedExclude = [
  "**/node_modules/**",
  "**/dist/**",
  "**/cypress/**",
  "**/.{idea,git,cache,output,temp,.vscode}/**",
  "**/e2e/**",
  "**/test-utils/**",
];

// Specs that run code through @vitest/web-worker (see `projects` below).
const webWorker = ["src/webworker/**/*.spec.ts"];

export default defineConfig({
  plugins: [react(), tsconfigPaths({ projects: ["tsconfig.base.json"] })],
  test: {
    globals: true,
    environment: "jsdom",
    setupFiles: ["@vitest/web-worker", "./.vitest/setupAfterEnv.ts"],
    clearMocks: true,
    exclude: sharedExclude,
    // Tests that load modules through @vitest/web-worker run as their own
    // project. The worker shim wraps each module with extra parameters, so
    // the worker's copy of a module (e.g. shared/splash/codec.ts) has
    // different V8 offsets from the copy that normal tests load. coverage-v8
    // merges raw V8 coverage per project before remapping it, keeping one
    // offset per file. When both copies share a project, whichever is read
    // last wins and the other's coverage is mangled, so coverage flips
    // between runs. In separate projects they're remapped first and merged
    // safely.
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          exclude: [...configDefaults.exclude, ...sharedExclude, ...webWorker],
        },
      },
      {
        extends: true,
        test: {
          name: "webworker",
          include: webWorker,
        },
      },
    ],
    coverage: {
      reporter: ["lcov", "html", "text"],
      include: ["**/src/**/*.{ts,tsx}"],
      exclude: [
        "**/e2e/**",
        "**/node_modules/**",
        "**/stories/**",
        "**/__tests__/**",
        "**/*.spec.{ts,tsx}",
        "**/__generated__/**",
        "**/dist/**",
        "**/build/**",
        "**/*.d.ts",
        "**/.storybook/**",
        "**/test-utils/**",
      ],
    },
  },
});
