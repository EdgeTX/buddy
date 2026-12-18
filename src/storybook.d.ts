// Storybook 9+ publishes its entry points (e.g. "storybook/actions") only
// through package.json "exports", which TypeScript's "node" module resolution
// doesn't read. Point TypeScript at the types directly; webpack resolves the
// runtime import through "exports" as normal. Remove this once tsconfig uses
// "moduleResolution": "bundler" (TypeScript 5+).
declare module "storybook/actions" {
  export * from "storybook/dist/actions";
}
