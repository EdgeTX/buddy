import { Buffer } from "buffer";

// Browsers have no Buffer. Import this first, on the page and in the worker.
// eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
globalThis.Buffer ??= Buffer;
