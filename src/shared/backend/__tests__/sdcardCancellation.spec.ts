import { setImmediate } from "node:timers/promises";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import getOriginPrivateDirectory from "native-file-system-adapter/src/getOriginPrivateDirectory";
import nodeAdapter from "native-file-system-adapter/src/adapters/node";
import tmp from "tmp-promise";
import {
  cancelSdcardJob,
  createSdcardJob,
  getSdcardJob,
  startExecution,
} from "shared/backend/services/sdcardJobs";
import { createExecutor } from "test-utils/backend";
import type { ZipEntry } from "unzipit";

const { context } = createExecutor();
const version = "edgetx.sdcard.version";
const target = "edgetx.sdcard.target";
const sounds = "edgetx.sounds.version";

// Keep the single-chunk source deterministic. Node's Blob otherwise schedules
// reads across multiple turns, even for one byte.
beforeEach(() => {
  vi.spyOn(Blob.prototype, "stream").mockImplementation(
    () =>
      new ReadableStream({
        start(controller) {
          controller.enqueue(new Uint8Array(1));
          controller.close();
        },
      })
  );
});

afterEach(() => {
  vi.restoreAllMocks();
});

const start = async (
  names: string[],
  onOperation?: (operation: string) => void | Promise<void>
) => {
  const operations: string[] = [];
  const record = (operation: string) => {
    operations.push(operation);
    return onOperation?.(operation);
  };
  const entries = names.map((name) => ({
    name,
    size: 1,
    arrayBuffer: async () => {
      await record(`extract ${name}`);
      return new ArrayBuffer(1);
    },
  })) as ZipEntry[];

  const directoryHandle = {
    async getDirectoryHandle(name: string) {
      await record(`directory ${name}`);
      return directoryHandle;
    },
    async getFileHandle(name: string) {
      await record(`handle ${name}`);
      return {
        async createWritable() {
          await record(`open ${name}`);
          const write = () => record(`write ${name}`);
          return Object.assign(
            new WritableStream({
              write,
              close: () => record(`close ${name}`),
              abort: () => record(`abort ${name}`),
            }),
            { write }
          );
        },
      };
    },
  } as unknown as FileSystemDirectoryHandle;
  const id = createSdcardJob(["download", "write"]).id.toString();
  await startExecution(
    id,
    {
      assetUrls: [],
      directoryHandle,
      clean: false,
      writeMeta: {
        pack: { version: "v1", target: "t8" },
        sounds: { version: "v2" },
      },
    },
    {
      ...context,
      sdcardAssets: {
        ...context.sdcardAssets,
        downloadContents: async () => {
          await record("download");
          return entries;
        },
      },
    }
  );

  return {
    operations,
    cancel: () => cancelSdcardJob(id),
    status: () => getSdcardJob(id),
  };
};

// startExecution launches a background task. These operations only use
// microtasks, so one event loop turn drains everything up to the barrier.
const pause = async (names: string[], at: string) => {
  let resume!: () => void;
  const gate = new Promise<void>((resolve) => {
    resume = resolve;
  });
  const job = await start(names, (operation) =>
    operation.startsWith(at) ? gate : undefined
  );
  await setImmediate();
  expect(job.operations.some((operation) => operation.startsWith(at))).toBe(
    true
  );
  return {
    ...job,
    resume: async () => {
      const index = job.operations.length;
      resume();
      await setImmediate();
      return job.operations.slice(index);
    },
  };
};

it("does not start queued writes after cancellation", async () => {
  const job = await pause(
    Array.from({ length: 25 }, (_, i) => String(i)),
    "write "
  );
  expect(job.operations.filter((op) => op.startsWith("write "))).toHaveLength(
    10
  );
  job.cancel();
  const after = await job.resume();
  expect(after.filter((op) => op.startsWith("open "))).toEqual([]);
  expect(after.filter((op) => op.startsWith("abort "))).toHaveLength(10);
  expect(after).toHaveLength(10);
});

it.each([
  "download",
  "directory first",
  "handle file",
  "extract first/second/file",
  "open file",
  "write file",
  "close file",
])("keeps cancellation terminal during %s", async (at) => {
  const job = await pause(["first/second/file"], at);
  job.cancel();
  const cancelled = job.status();
  expect(cancelled?.cancelled).toBe(true);
  expect(cancelled?.stages.write.completed).toBe(false);
  const after = await job.resume();
  expect
    .soft(after)
    .toEqual(["open file", "write file"].includes(at) ? ["abort file"] : []);
  expect(job.status()).toEqual(cancelled);
});

it.each([
  "directory SOUNDS",
  `handle ${version}`,
  `open ${target}`,
  `write ${sounds}`,
])("stops metadata processing during %s", async (at) => {
  const job = await pause(["file"], at);
  job.cancel();
  const after = await job.resume();
  const [action, name] = at.split(" ");
  expect(after).toEqual(
    action === "open" || action === "write" ? [`abort ${name}`] : []
  );
  expect(job.status()?.stages.write.completed).toBe(false);
});

it.each(["write file", "close file", `write ${version}`])(
  "reports an error during %s",
  async (at) => {
    const job = await start(["file"], (operation) => {
      if (operation === at) throw new Error("Disk full");
    });
    await setImmediate();
    expect(job.status()?.stages.write).toMatchObject({
      completed: false,
      error: "Disk full",
    });
    if (at.endsWith(" file")) {
      expect(job.operations).not.toContain(`handle ${version}`);
    }
  }
);

it("keeps a completed job successful when the modal unmounts", async () => {
  const job = await start(["file"]);
  await setImmediate();
  expect(job.status()?.stages.write.completed).toBe(true);
  job.cancel();
  expect(job.status()?.cancelled).toBe(false);
});

it.each([true, false])(
  "preserves or replaces an existing version with the Electron adapter (cancel on open: %s)",
  async (cancel) => {
    await tmp.withDir(
      async ({ path }) => {
        const file = join(path, version);
        await writeFile(file, "previous version");
        const directoryHandle = await getOriginPrivateDirectory(
          nodeAdapter,
          path
        );
        const handle = await directoryHandle.getFileHandle(version);
        vi.spyOn(directoryHandle, "getFileHandle").mockResolvedValue(handle);
        const id = createSdcardJob(["download", "write"]).id.toString();
        const open = handle.createWritable.bind(handle);
        let finished!: () => void;
        const done = new Promise<void>((resolve) => {
          finished = resolve;
        });
        vi.spyOn(handle, "createWritable").mockImplementation(
          async (options) => {
            const stream = await open(options);
            const method = cancel ? "abort" : "close";
            const finish = stream[method].bind(stream);
            vi.spyOn(stream, method).mockImplementation(async () => {
              await finish();
              finished();
            });
            if (cancel) cancelSdcardJob(id);
            return stream;
          }
        );
        await startExecution(
          id,
          {
            assetUrls: [],
            directoryHandle,
            clean: false,
            writeMeta: { pack: { version: "v2" } },
          },
          context
        );
        await done;
        expect(await readFile(file, "utf8")).toBe(
          cancel ? "previous version" : "v2"
        );
      },
      { unsafeCleanup: true }
    );
  }
);

it("isolates concurrent jobs and allows another update after repeated cancellation", async () => {
  const first = await pause(["file"], "open file");
  const second = await pause(["file"], "open file");
  first.cancel();
  first.cancel();
  await Promise.all([first.resume(), second.resume()]);
  expect(first.status()?.stages.write.completed).toBe(false);
  const third = await start(["file"]);
  await setImmediate();
  [second, third].forEach((job) => {
    expect(job.status()).toMatchObject({
      cancelled: false,
      stages: { write: { completed: true, progress: 100 } },
    });
    expect(
      job.operations.filter((op) => op.startsWith("close ")).sort()
    ).toEqual(
      ["file", version, target, sounds].map((name) => `close ${name}`).sort()
    );
  });
});
