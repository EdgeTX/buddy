import path from "path";
import { fileURLToPath } from "url";

export const root = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  ".."
);

/** Matches `target` in tsconfig.base.json */
export const target = "es2022";
