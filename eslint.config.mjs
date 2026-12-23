import js from "@eslint/js";
import confusingBrowserGlobals from "confusing-browser-globals";
import prettier from "eslint-config-prettier";
import fileProgress from "eslint-plugin-file-progress";
import functional from "eslint-plugin-functional";
import importPlugin from "eslint-plugin-import";
import jest from "eslint-plugin-jest";
import jsxA11y from "eslint-plugin-jsx-a11y";
import react from "eslint-plugin-react";
import reactHooks from "eslint-plugin-react-hooks";
import testingLibrary from "eslint-plugin-testing-library";
import { defineConfig, globalIgnores } from "eslint/config";
import globals from "globals";
import tseslint from "typescript-eslint";
import airbnbRules from "./eslint.airbnb.mjs";

const sourceExtensions = [".js", ".mjs", ".jsx", ".ts", ".tsx", ".d.ts"];

export default defineConfig(
  globalIgnores([
    // We don't have many js files which should need checking here
    "**/*.{js,mjs,cjs}",
    "**/__generated__",
    "storybook-static/",
    ".vitest/",
    "**/build",
    "**/dist",
  ]),
  {
    files: ["**/*.{ts,tsx,mts}"],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommendedTypeChecked,
      { rules: airbnbRules },
      prettier,
    ],
    plugins: {
      "file-progress": fileProgress,
      functional,
      import: importPlugin,
      "jsx-a11y": jsxA11y,
      react,
      "react-hooks": reactHooks,
    },
    languageOptions: {
      globals: { ...globals.es2021, ...globals.node },
      parserOptions: {
        project: "./tsconfig.eslint.json",
        tsconfigRootDir: import.meta.dirname,
      },
    },
    settings: {
      react: { pragma: "React", version: "detect" },
      "import/extensions": sourceExtensions,
      "import/external-module-folders": ["node_modules", "node_modules/@types"],
      "import/ignore": [
        "node_modules",
        "\\.(coffee|scss|css|less|hbs|svg|json)$",
      ],
      "import/parsers": {
        "@typescript-eslint/parser": [".ts", ".tsx", ".d.ts"],
      },
      "import/resolver": {
        node: {
          // baseUrl
          moduleDirectory: ["node_modules", "./src"],
          extensions: [...sourceExtensions, ".json"],
        },
      },
    },
    rules: {
      "file-progress/activate": "warn",
      "@typescript-eslint/no-unused-vars": [
        "error",
        { ignoreRestSiblings: true, caughtErrors: "none" },
      ],
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-unnecessary-condition": [
        "error",
        { allowConstantLoopConditions: true },
      ],
      "@typescript-eslint/explicit-function-return-type": [
        "error",
        { allowExpressions: true, allowTypedFunctionExpressions: true },
      ],
      "@typescript-eslint/no-misused-promises": [
        "error",
        { checksVoidReturn: false },
      ],
      "react/function-component-definition": [
        "error",
        {
          namedComponents: "arrow-function",
          unnamedComponents: "arrow-function",
        },
      ],
      "functional/no-classes": "error",
      "functional/no-this-expressions": "error",
      "@typescript-eslint/consistent-type-definitions": ["error", "type"],
      "import/no-extraneous-dependencies": [
        "error",
        {
          devDependencies: [
            "**/*.spec.{ts,tsx}",
            "**/e2e/**/*.{ts,tsx}",
            "**/*.stories.{ts,tsx}",
            "src/test-utils/**/*",
            "**/.storybook/*.{ts,tsx}",
            "**/__mocks__/**/*.{ts,tsx}",
            "**/vitest.*.{ts,mts}",
            "vite/**",
          ],
        },
      ],
      "react/jsx-filename-extension": ["warn", { extensions: [".tsx"] }],
      "@typescript-eslint/no-require-imports": "error",
      "@typescript-eslint/array-type": ["error", { default: "array" }],
      "@typescript-eslint/prefer-nullish-coalescing": [
        "error",
        {
          ignoreIfStatements: true,
          ignorePrimitives: { boolean: true },
          ignoreTernaryTests: true,
        },
      ],
      "@typescript-eslint/prefer-optional-chain": "error",
      "@typescript-eslint/no-extra-non-null-assertion": "error",
      "@typescript-eslint/no-inferrable-types": "error",
      "@typescript-eslint/switch-exhaustiveness-check": [
        "error",
        { considerDefaultExhaustiveForUnions: true },
      ],
      "@typescript-eslint/return-await": "error",
    },
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["../*"],
              message: "Usage of relative parent imports is not allowed.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/{renderer,webworker}/**/*.{ts,tsx}"],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ["src/**/*.spec.tsx"],
    extends: [jest.configs["flat/recommended"]],
    rules: {
      "jest/no-deprecated-functions": "off",
    },
  },
  {
    files: ["src/webworker/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-globals": [
        "error",
        ...confusingBrowserGlobals.filter((entry) => entry !== "self"),
      ],
    },
  },
  {
    files: ["src/renderer/**/*.{ts,tsx}"],
    rules: {
      // Includes the React Compiler rules
      ...reactHooks.configs.flat.recommended.rules,
      "react-hooks/exhaustive-deps": "error",
      "import/prefer-default-export": "error",
    },
  },
  {
    // Vite gives plugins its build functions through `this`
    files: ["vite/**/*.mts"],
    rules: { "functional/no-this-expressions": "off" },
  },
  {
    files: ["src/renderer/**/*.spec.tsx"],
    extends: [testingLibrary.configs["flat/react"]],
  },
  {
    files: [
      "**/*.spec.{ts,tsx}",
      "**/__mocks__/**/*.{ts,tsx}",
      "src/test-utils/**/*.{ts,tsx}",
      "**/*.stories.{ts,tsx}",
      "**/e2e/**/*.{ts,tsx}",
    ],
    languageOptions: { globals: globals.jest },
    rules: {
      "@typescript-eslint/explicit-function-return-type": "off",
      "@typescript-eslint/no-explicit-any": "off",
      "@typescript-eslint/no-non-null-assertion": "off",
      "@typescript-eslint/unbound-method": "off",
      "@typescript-eslint/no-unsafe-member-access": "off",
      "@typescript-eslint/no-unsafe-assignment": "off",
      "react/jsx-props-no-spreading": "off",
      "no-constant-condition": "off",
      "no-empty": "off",
      "no-await-in-loop": "off",
    },
  },
  {
    files: ["**/*.d.ts"],
    rules: {
      // Fix to /// imports in .d.ts
      "spaced-comment": ["error", "always", { markers: ["/"] }],
      "@typescript-eslint/no-unused-vars": "off",
      "functional/no-classes": "off",
      "no-shadow": "off",
    },
  }
);
