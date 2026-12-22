import { FileSystemApi } from "shared/backend/types";
import { Context, createContext } from "shared/backend/context";
import { GithubClient } from "shared/api/github";
import { createDfuMock } from "./dfu";
import { createMockUsb } from "./usb";

export const createMockContext = (
  extras: {
    fileSystem: FileSystemApi;
    github: GithubClient;
  },
  options?: {
    faster?: boolean;
  }
): (() => Context) =>
  createContext({
    usb: createMockUsb(),
    dfu: createDfuMock(options?.faster),
    ...extras,
  });
