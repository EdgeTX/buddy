// The page: the whole web app, and the window of the desktop app
import "dotenv/config";
import { execFileSync, spawn } from "child_process";
import { readFileSync } from "fs";
import path from "path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import type { Plugin } from "vite";
import faviconsPlugin from "./favicons.mts";
import { root, target } from "./shared.mts";

const { name, version } = JSON.parse(
  readFileSync(path.join(root, "package.json"), "utf8")
) as { name: string; version: string };

const getCommit = (): string | null => {
  try {
    return execFileSync("git", ["rev-parse", "HEAD"], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    // Not a git checkout (e.g. a source archive): show the version alone
    return null;
  }
};

/** Opens the desktop app on the dev server, and stops the server with it */
const electronPlugin = (): Plugin => ({
  name: "buddy-electron",
  apply: "serve",
  configureServer(server) {
    if (process.env.WEB_ONLY) {
      return;
    }

    server.httpServer?.once("listening", () => {
      spawn("electron", ["./build/main/main.js"], {
        cwd: root,
        shell: true,
        env: { NODE_ENV: "development", ...process.env },
        stdio: "inherit",
      })
        .on("close", () => process.exit(0))
        // eslint-disable-next-line no-console
        .on("error", (spawnError) => console.error(spawnError));
    });
  },
});

// Only used by the desktop app's main process, which shares this code
const external = ["got", "get-stream"];

export default defineConfig(({ mode }) => ({
  root: path.join(root, "src/renderer"),
  // The desktop app opens the page from disk, so every path must be relative
  base: "./",
  publicDir: false,
  cacheDir: path.join(root, "node_modules/.vite/renderer"),
  plugins: [
    react(),
    faviconsPlugin(path.join(root, "assets/icon.png"), name),
    electronPlugin(),
  ],
  resolve: { tsconfigPaths: true },
  define: {
    "process.env.NODE_ENV": JSON.stringify(mode),
    // If the build env knows the proxy url, use that, otherwise
    // default to the cors proxy
    "process.env.PROXY_URL": JSON.stringify(
      process.env.PROXY_URL ?? "https://buddy-cors-proxy.edgetx.workers.dev"
    ),
    "process.env.GITHUB_PR_BUILDS_KEY": JSON.stringify(
      process.env.GITHUB_PR_BUILDS_KEY ?? null
    ),
    // Shown in the footer
    "process.env.BUDDY_VERSION": JSON.stringify(version),
    "process.env.BUDDY_COMMIT": JSON.stringify(getCommit()),
    // Anything else is unset: there is no process in a browser
    "process.env": "{}",
  },
  worker: {
    format: "es",
    rolldownOptions: { external },
  },
  build: {
    outDir: path.join(root, "build/renderer"),
    emptyOutDir: true,
    target,
    sourcemap: true,
    minify: mode === "production",
    // The desktop package only includes the page's code, so images go inside it
    assetsInlineLimit: (file) =>
      /\.(png|jpe?g|gif|webp)$/i.test(file) ? true : undefined,
    chunkSizeWarningLimit: 3000,
    rolldownOptions: {
      external,
      output: {
        entryFileNames: "main-[hash].js",
        assetFileNames: "[name]-[hash][extname]",
        chunkFileNames: ({ moduleIds }) =>
          moduleIds.some((id) => /[\\/]locales?[\\/]/.test(id))
            ? "locales/[name]-[hash].js"
            : "[name]-[hash].js",
      },
    },
  },
  optimizeDeps: {
    // Find the worker's dependencies up front too, or the first start reloads
    entries: ["index.html", "../webworker/backend.worker.ts"],
  },
  server: {
    port: 8081,
    strictPort: true,
    open: true,
    fs: { allow: [root] },
  },
}));
