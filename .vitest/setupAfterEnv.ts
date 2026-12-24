import "@testing-library/jest-dom/vitest";
import "jest-styled-components";
import dotenv from "dotenv";
import { vi } from "vitest";
import nock from "nock";
import { defaultConfig } from "antd/lib/theme/internal";
import isCI from "is-ci";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

// Text Encoder doesn't existing on jsdom
import { TextEncoder, TextDecoder } from "node:util";
if (typeof global.TextDecoder === undefined) {
  global.TextEncoder = TextEncoder as unknown as typeof global.TextEncoder;
  global.TextDecoder = TextDecoder as unknown as typeof global.TextDecoder;
}

import { Blob } from "node:buffer";
global.Blob = Blob as unknown as typeof globalThis.Blob;

dotenv.config();

// Leaves out the class name antd makes from its version and theme, which would
// change the snapshots with every antd update
defaultConfig.hashed = false;

// Tests don't look at antd's styles, and with them jsdom takes many times
// longer to find elements
defaultConfig.zeroRuntime = true;

vi.mock("shared/dfu", () => ({
  WebDFU: () => {},
}));

// vi.mock("styled-components", () => {
//   const actual = vi.importActual(
//     "styled-components"
//   ) as unknown as typeof import("styled-components");

//   return actual;
// });

// vi.mock("use-media", () => {
//   const actual = vi.importActual(
//     "use-media"
//   ) as unknown as typeof import("use-media");
//   const useMedia = actual.default;

//   return Object.assign(useMedia, actual);
// });

Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: vi.fn().mockImplementation((query) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(), // Deprecated
    removeListener: vi.fn(), // Deprecated
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
});

// Not in jsdom, and antd needs it
global.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

// jsdom logs an error when asked for the style of a pseudo element
const { getComputedStyle } = window;
window.getComputedStyle = (element) => getComputedStyle(element);

vi.mock("copy-text-to-clipboard");

vi.mock("js-file-download");

// @ts-expect-error Oh well
navigator.usb = {
  requestDevice: () => {},
  deviceList: () => {},
};

nock.back.fixtures = `${dirname(
  fileURLToPath(import.meta.url)
)}/../__fixtures__`;

beforeEach(() => {
  nock.back.setMode(isCI ? "lockdown" : "record");
});

const origConsoleError = console.error;

console.error = (message, ...others) => {
  // Ant is doing something weird with popinner, oh well don't spam the console
  if (others.includes("PopupInner")) {
    return;
  }

  return origConsoleError.call(console, message, ...others);
};

afterAll(() => {
  console.error = origConsoleError;
});
