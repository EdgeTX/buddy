import type { ResourceKey } from "i18next";
import { describe, expect, it } from "vitest";
import LazyImportPlugin from "renderer/i18n/LazyImportPlugin";

const read = async (language: string, namespace: string) =>
  new Promise<ResourceKey | boolean | null | undefined>((resolve) => {
    LazyImportPlugin.read(language, namespace, (_, strings) =>
      resolve(strings)
    );
  });

describe("LazyImportPlugin", () => {
  it("should load the translations themselves, not the module around them", async () => {
    const strings = await read("zh", "backup");

    expect(strings).toHaveProperty(["Clear all"], "清除全部");
    expect(strings).not.toHaveProperty("default");
  });

  it("should have nothing to load for English, whose keys are the text", async () => {
    expect(await read("en", "backup")).toEqual({});
  });
});
