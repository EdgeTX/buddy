import { subscribe } from "graphql";
import gql from "graphql-tag";
import { schema } from "shared/backend";
import type { SdcardWriteJobType } from "shared/backend/graph/sdcard";
import {
  cancelSdcardJob,
  createSdcardJob,
  getSdcardJob,
  jobUpdates,
  startExecution,
} from "shared/backend/services/sdcardJobs";
import { createExecutor } from "test-utils/backend";
import type { ZipEntry } from "unzipit";
import { onTestFinished, vi } from "vitest";

const { context } = createExecutor();

// Use real Blob streams and control when each file finishes closing.
const startJob = async (sizes: number[], interval = 4, failAt?: number) => {
  const entries = sizes.map((size, index) => ({
    name: String(index),
    size,
    arrayBuffer: () => Promise.resolve(new ArrayBuffer(size)),
  })) as ZipEntry[];
  const start = Date.now();
  const closeFile = (index: number) =>
    new Promise<void>((resolve, reject) => {
      setTimeout(() => {
        if (index === failAt) {
          reject(new Error("Disk full"));
        } else {
          resolve();
        }
      }, start + (index + 1) * interval - Date.now());
    });
  const directoryHandle = {
    getFileHandle: (name: string) =>
      Promise.resolve({
        createWritable: () =>
          Promise.resolve(
            new WritableStream({ close: () => closeFile(Number(name)) })
          ),
      }),
  } as unknown as FileSystemDirectoryHandle;
  const id = createSdcardJob(["download", "write"]).id.toString();
  const updates: SdcardWriteJobType[] = [];
  const subscription = await jobUpdates.subscribe(
    id,
    (job: SdcardWriteJobType) => {
      updates.push(job);
    }
  );
  onTestFinished(() => jobUpdates.unsubscribe(subscription));
  await startExecution(
    id,
    { assetUrls: [], directoryHandle, clean: false },
    {
      ...context,
      sdcardAssets: {
        ...context.sdcardAssets,
        downloadContents: () => Promise.resolve(entries),
      },
    }
  );
  return { id, updates };
};

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(async () => {
  await vi.runAllTimersAsync();
  vi.useRealTimers();
});

it("publishes progress and completed files throughout sustained writes", async () => {
  const { id, updates } = await startJob(Array<number>(400).fill(1));
  await vi.advanceTimersByTimeAsync(1000);
  expect(getSdcardJob(id)?.stages.write.progress).toBe(62.5);
  const writing = updates
    .map((job) => job.stages.write)
    .filter((stage) => stage.progress > 0);
  expect(writing.length).toBeGreaterThan(1);
  expect(writing.length).toBeLessThan(50);
  const latest = writing.at(-1)!;
  expect(latest.completed).toBe(false);
  expect(latest.progress).toBeGreaterThan(50);
  expect(
    latest.writes.find((file) => file.name === "0")?.completedTime
  ).toBeTruthy();
  expect(latest.writes.some((file) => !file.completedTime)).toBe(true);

  await vi.advanceTimersByTimeAsync(1000);
  const final = updates.at(-1)?.stages.write;
  expect(final).toMatchObject({ progress: 100, completed: true });
  expect(final?.writes.filter((file) => file.completedTime)).toHaveLength(400);
  expect(latest.writes.some((file) => !file.completedTime)).toBe(true);
  expect(vi.getTimerCount()).toBe(0);
});

it("reports completed bytes during slow mixed-size writes", async () => {
  const { updates } = await startJob([1, 3], 500);
  await vi.advanceTimersByTimeAsync(750);
  expect(updates.at(-1)?.stages.write).toMatchObject({
    progress: 25,
    completed: false,
  });
  await vi.advanceTimersByTimeAsync(500);
  expect(updates.at(-1)?.stages.write).toMatchObject({
    progress: 100,
    completed: true,
  });
});

it("delivers each concurrent and subsequent job's final state", async () => {
  const first = await startJob([1]);
  const second = await startJob([1]);
  await vi.advanceTimersByTimeAsync(200);
  const third = await startJob([]);
  await vi.advanceTimersByTimeAsync(200);
  [first, second, third].forEach(({ id, updates }) => {
    expect(updates.at(-1)).toMatchObject({
      id,
      stages: { write: { progress: 100, completed: true } },
    });
  });
});

it("keeps zero-byte progress finite until the last close", async () => {
  const { updates } = await startJob([0, 0], 500);
  await vi.advanceTimersByTimeAsync(750);
  expect(updates.at(-1)?.stages.write.progress).toBe(0);
  await vi.advanceTimersByTimeAsync(500);
  expect(updates.at(-1)?.stages.write).toMatchObject({
    progress: 100,
    completed: true,
  });
});

it.each(["cancel", "fail"])("ignores late writes after %s", async (action) => {
  const { id, updates } = await startJob(
    [1, 1, 1],
    200,
    action === "fail" ? 1 : undefined
  );
  await vi.advanceTimersByTimeAsync(300);
  if (action === "cancel") {
    cancelSdcardJob(id);
  }
  await vi.advanceTimersByTimeAsync(150);
  const terminal = updates.at(-1);
  const count = updates.length;
  expect(terminal).toMatchObject({
    cancelled: action === "cancel",
    stages: {
      write: {
        completed: false,
        ...(action === "fail" && { error: "Disk full" }),
      },
    },
  });
  await vi.advanceTimersByTimeAsync(1000);
  expect(updates).toHaveLength(count);
  expect(getSdcardJob(id)).toEqual(terminal);
  expect(vi.getTimerCount()).toBe(0);
});

const subscribeToJob = async (id: string) => {
  const result = await subscribe({
    schema,
    contextValue: context,
    document: gql`
      subscription Updates($id: ID!) {
        sdcardWriteJobUpdates(jobId: $id) {
          stages {
            write {
              completed
              progress
            }
          }
        }
      }
    `,
    variableValues: { id },
  });
  if (!(Symbol.asyncIterator in result)) {
    throw new Error(JSON.stringify(result.errors));
  }
  const iterator = result[Symbol.asyncIterator]();
  onTestFinished(async () => {
    await iterator.return();
  });
  return iterator;
};

it("discards queued updates when the subscription is closed", async () => {
  const { id } = await startJob([1, 1], 500);
  const iterator = await subscribeToJob(id);
  expect((await iterator.next()).done).toBe(false);
  await vi.advanceTimersByTimeAsync(750);
  await iterator.return();
  expect((await iterator.next()).done).toBe(true);
});

it("delivers completion even if the job finishes between query and subscription", async () => {
  const { id } = await startJob([1]);
  expect(getSdcardJob(id)?.stages.write.completed).toBe(false);
  await vi.advanceTimersByTimeAsync(200);
  const iterator = await subscribeToJob(id);
  const received = vi.fn();
  void iterator.next().then(received);
  await vi.advanceTimersByTimeAsync(200);
  expect(received).toHaveBeenCalledWith({
    done: false,
    value: {
      data: {
        sdcardWriteJobUpdates: {
          stages: { write: { completed: true, progress: 100 } },
        },
      },
    },
  });
  expect((await iterator.next()).done).toBe(true);
});
