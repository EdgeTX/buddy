// The desktop app's main process and preload script
import "dotenv/config";
import { readFileSync, rmSync } from "fs";
import { builtinModules, createRequire } from "module";
import path from "path";
import { defineConfig } from "vite";
import type { EnvironmentOptions, Plugin } from "vite";
import { root, target } from "./shared.mts";

const require = createRequire(import.meta.url);

/**
 * usb looks for its native module in node_modules at run time, which isn't
 * packaged. Copy it next to main.js and load that copy.
 */
const usbBindingsPlugin = (): Plugin => ({
  name: "buddy-usb-bindings",
  load(id) {
    if (!/[\\/]usb[\\/]dist[\\/]usb[\\/]bindings\.js$/.test(id)) {
      return undefined;
    }

    const { path: findBinding } = require("node-gyp-build") as {
      path: (directory: string) => string;
    };
    this.emitFile({
      type: "asset",
      fileName: "usb_bindings.node",
      source: readFileSync(findBinding(path.resolve(id, "../../.."))),
    });
    return `process.dlopen(module, require("path").join(__dirname, "usb_bindings.node"));`;
  },
});

/**
 * native-file-system-adapter awaits replacements for anything the browser is
 * missing. Electron has it all, and CommonJS modules can't await.
 */
const nativeFileSystemPlugin = (): Plugin => ({
  name: "buddy-native-file-system",
  transform: (code, id) =>
    /[\\/]native-file-system-adapter[\\/]/.test(id)
      ? {
          code: code.replace(
            /^(const \w+ = globalThis\.\w+) \|\| await import\(.*$/gm,
            "$1;"
          ),
          map: null,
        }
      : undefined,
});

export default defineConfig(({ mode }) => {
  const environment = (name: string, entry: string): EnvironmentOptions => ({
    consumer: "server",
    // node_modules isn't packaged, so bundle every dependency
    resolve: { noExternal: true },
    build: {
      outDir: path.join(root, "build/main"),
      emptyOutDir: false,
      // Off by default for server code, but the USB module is one
      emitAssets: true,
      target,
      sourcemap: true,
      minify: mode === "production",
      rolldownOptions: {
        input: { [name]: path.join(root, entry) },
        platform: "node",
        external: [
          "electron",
          // Optional native speed-up for ws, not installed
          "bufferutil",
          // Only loaded in development
          "electron-devtools-installer",
          ...builtinModules,
          /^node:/,
        ],
        output: {
          format: "cjs",
          entryFileNames: "[name].js",
          chunkFileNames: "[name]-[hash].js",
        },
      },
    },
  });

  return {
    root,
    publicDir: false,
    plugins: [usbBindingsPlugin(), nativeFileSystemPlugin()],
    resolve: { tsconfigPaths: true },
    define: {
      "process.env.NODE_ENV": JSON.stringify(mode),
      "process.env.GITHUB_PR_BUILDS_KEY": JSON.stringify(
        process.env.GITHUB_PR_BUILDS_KEY ?? null
      ),
    },
    environments: {
      main: environment("main", "src/main/index.ts"),
      // Built on its own, as a sandboxed preload script can't load other files
      preload: environment("preload", "src/main/preload.ts"),
    },
    builder: {
      buildApp: async (builder) => {
        const { main, preload } = builder.environments;
        if (!main || !preload) {
          throw new Error("Missing build environment");
        }
        rmSync(path.join(root, "build/main"), { recursive: true, force: true });
        await builder.build(main);
        await builder.build(preload);
      },
    },
  };
});
