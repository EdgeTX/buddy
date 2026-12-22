/* eslint-disable @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-explicit-any */
import gql from "graphql-tag";
import { MockedFunction } from "vitest";
import { createExecutor } from "test-utils/backend";
import getOriginPrivateDirectory from "native-file-system-adapter/src/getOriginPrivateDirectory";
import nodeAdapter from "native-file-system-adapter/src/adapters/node";
import tmp from "tmp-promise";
import fs from "fs/promises";
import path from "path";
import type { FolderSyncJob } from "shared/backend/services/folderSync";

const requestWritableDirectory = vitest.fn() as MockedFunction<
  typeof window.showDirectoryPicker
>;

const backend = createExecutor({
  fileSystem: {
    requestWritableDirectory,
  },
});

const writeFiles = async (
  root: string,
  files: Record<string, string>
): Promise<void> => {
  await Promise.all(
    Object.entries(files).map(async ([filePath, content]) => {
      const fullPath = path.join(root, filePath);
      await fs.mkdir(path.dirname(fullPath), { recursive: true });
      await fs.writeFile(fullPath, content);
    })
  );
};

const exists = (filePath: string): Promise<boolean> =>
  fs
    .access(filePath)
    .then(() => true)
    .catch(() => false);

const pickSdcard = async (dir: string): Promise<string> => {
  requestWritableDirectory.mockResolvedValueOnce(
    await getOriginPrivateDirectory(nodeAdapter, dir)
  );
  const { data } = await backend.mutate({
    mutation: gql`
      mutation {
        pickSdcardDirectory {
          id
        }
      }
    `,
  });
  return (data?.pickSdcardDirectory as any).id as string;
};

const pickFolder = async (dir: string): Promise<string> => {
  requestWritableDirectory.mockResolvedValueOnce(
    await getOriginPrivateDirectory(nodeAdapter, dir)
  );
  const { data, errors } = await backend.mutate({
    mutation: gql`
      mutation {
        pickLocalFolder {
          id
          name
        }
      }
    `,
  });
  expect(errors).toBeFalsy();
  expect(requestWritableDirectory).toHaveBeenLastCalledWith({
    id: "edgetx-compare-folder",
  });
  return (data?.pickLocalFolder as any).id as string;
};

const JOB_FIELDS = `
  id
  kind
  status
  stage
  processed
  total
  error
  folderLooksLikeBackup
  hasIgnoreFile
  filesWritten
  filesDeleted
  errors
  entries {
    path
    status
    size
  }
`;

const waitForJob = async (id: string): Promise<FolderSyncJob> => {
  for (let i = 0; i < 200; i += 1) {
    // eslint-disable-next-line no-await-in-loop
    const { data, errors } = await backend.query({
      query: gql`
        query ($id: ID!) {
          folderSyncJob(id: $id) {
            ${JOB_FIELDS}
          }
        }
      `,
      variables: { id },
    });
    expect(errors).toBeFalsy();
    const job = data?.folderSyncJob as FolderSyncJob;
    if (job.status !== "running") {
      return job;
    }
    // eslint-disable-next-line no-await-in-loop
    await new Promise((resolve) => {
      setTimeout(resolve, 10);
    });
  }
  throw new Error("Job did not finish");
};

const compare = async (
  sdcardId: string,
  folderId: string
): Promise<FolderSyncJob> => {
  const { data, errors } = await backend.mutate({
    mutation: gql`
      mutation ($sdcardDirectoryId: ID!, $folderId: ID!) {
        startFolderCompare(
          sdcardDirectoryId: $sdcardDirectoryId
          folderId: $folderId
        ) {
          id
        }
      }
    `,
    variables: { sdcardDirectoryId: sdcardId, folderId },
  });
  expect(errors).toBeFalsy();
  return waitForJob((data?.startFolderCompare as any).id as string);
};

const apply = async (
  compareJobId: string,
  paths: string[]
): Promise<FolderSyncJob> => {
  const { data, errors } = await backend.mutate({
    mutation: gql`
      mutation ($compareJobId: ID!, $paths: [String!]!) {
        applyFolderChanges(compareJobId: $compareJobId, paths: $paths) {
          id
        }
      }
    `,
    variables: { compareJobId, paths },
  });
  expect(errors).toBeFalsy();
  return waitForJob((data?.applyFolderChanges as any).id as string);
};

describe("Folder sync", () => {
  let sdDir: tmp.DirectoryResult;
  let folderDir: tmp.DirectoryResult;

  beforeEach(async () => {
    sdDir = await tmp.dir({ unsafeCleanup: true });
    folderDir = await tmp.dir({ unsafeCleanup: true });
  });

  afterEach(async () => {
    await sdDir.cleanup();
    await folderDir.cleanup();
  });

  const setupExample = async (): Promise<void> => {
    await writeFiles(sdDir.path, {
      "MODELS/model01.yml": "name: same",
      "MODELS/model02.yml": "name: changed on radio",
      "MODELS/model03.yml": "name: new on radio",
      "RADIO/radio.yml": "radio: 1",
      "SOUNDS/en/hello.wav": "\u0000binary",
      ".Trashes/junk": "ignored",
      "System Volume Information/IndexerVolumeGuid": "ignored",
    });
    await writeFiles(folderDir.path, {
      "MODELS/model01.yml": "name: same",
      "MODELS/model02.yml": "name: old",
      "MODELS/model09.yml": "name: deleted from radio",
      "RADIO/radio.yml": "radio: 1",
      "SCRIPTS/OLD/old.lua": "-- deleted from radio",
      ".git/HEAD": "ref: refs/heads/main",
      ".gitignore": "*.bak",
    });
  };

  it("lists added, modified and deleted files, skipping hidden entries", async () => {
    await setupExample();
    const job = await compare(
      await pickSdcard(sdDir.path),
      await pickFolder(folderDir.path)
    );

    expect(job).toMatchObject({
      kind: "compare",
      status: "completed",
      stage: "done",
      error: null,
      folderLooksLikeBackup: true,
      hasIgnoreFile: false,
      processed: 3,
      total: 3,
    });
    expect(job.entries).toEqual([
      { path: "MODELS/model02.yml", status: "modified", size: 22 },
      { path: "MODELS/model03.yml", status: "added", size: 18 },
      { path: "MODELS/model09.yml", status: "deleted", size: 24 },
      { path: "SCRIPTS/OLD/old.lua", status: "deleted", size: 21 },
      { path: "SOUNDS/en/hello.wav", status: "added", size: 7 },
    ]);
  });

  it("applies only the chosen changes and leaves the SD card untouched", async () => {
    await setupExample();
    const compareJob = await compare(
      await pickSdcard(sdDir.path),
      await pickFolder(folderDir.path)
    );

    const applyJob = await apply(compareJob.id, [
      "MODELS/model02.yml",
      "SOUNDS/en/hello.wav",
      "SCRIPTS/OLD/old.lua",
      "not/in/comparison.txt",
    ]);

    expect(applyJob).toMatchObject({
      kind: "apply",
      status: "completed",
      filesWritten: 2,
      filesDeleted: 1,
      errors: [],
      processed: 3,
      total: 3,
    });

    const folder = (p: string): string => path.join(folderDir.path, p);
    await expect(
      fs.readFile(folder("MODELS/model02.yml"), "utf-8")
    ).resolves.toBe("name: changed on radio");
    await expect(
      fs.readFile(folder("SOUNDS/en/hello.wav"), "utf-8")
    ).resolves.toBe("\u0000binary");
    // Deleted file and the folders it left empty are gone
    expect(await exists(folder("SCRIPTS"))).toBe(false);
    // Unchosen changes are not applied
    expect(await exists(folder("MODELS/model03.yml"))).toBe(false);
    expect(await exists(folder("MODELS/model09.yml"))).toBe(true);
    // Hidden entries are never touched
    expect(await exists(folder(".git/HEAD"))).toBe(true);
    expect(await exists(folder(".gitignore"))).toBe(true);
    // SD card is read only
    await expect(
      fs.readFile(path.join(sdDir.path, "MODELS/model02.yml"), "utf-8")
    ).resolves.toBe("name: changed on radio");
  });

  it("shows no differences after applying everything", async () => {
    await setupExample();
    const sdcardId = await pickSdcard(sdDir.path);
    const folderId = await pickFolder(folderDir.path);
    const first = await compare(sdcardId, folderId);
    await apply(
      first.id,
      (first.entries as { path: string }[]).map((e) => e.path)
    );

    const second = await compare(sdcardId, folderId);
    expect(second.entries).toEqual([]);
  });

  it("returns text contents of both sides for a diff", async () => {
    await setupExample();
    const job = await compare(
      await pickSdcard(sdDir.path),
      await pickFolder(folderDir.path)
    );

    const contents = async (filePath: string): Promise<any> => {
      const { data, errors } = await backend.query({
        query: gql`
          query ($compareJobId: ID!, $path: String!) {
            folderSyncFileContents(compareJobId: $compareJobId, path: $path) {
              sdcardContent
              folderContent
            }
          }
        `,
        variables: { compareJobId: job.id, path: filePath },
      });
      expect(errors).toBeFalsy();
      return data?.folderSyncFileContents;
    };

    expect(await contents("MODELS/model02.yml")).toEqual({
      sdcardContent: "name: changed on radio",
      folderContent: "name: old",
    });
    // Binary files have no text content
    expect(await contents("SOUNDS/en/hello.wav")).toEqual({
      sdcardContent: null,
      folderContent: null,
    });
  });

  it("flags a non-empty folder that does not look like an SD card copy", async () => {
    await writeFiles(sdDir.path, { "MODELS/model01.yml": "a" });
    await writeFiles(folderDir.path, { "Documents/letter.txt": "hello" });

    const job = await compare(
      await pickSdcard(sdDir.path),
      await pickFolder(folderDir.path)
    );

    expect(job.folderLooksLikeBackup).toBe(false);
  });

  it("treats an empty folder as a valid target", async () => {
    await writeFiles(sdDir.path, { "MODELS/model01.yml": "a" });

    const job = await compare(
      await pickSdcard(sdDir.path),
      await pickFolder(folderDir.path)
    );

    expect(job.folderLooksLikeBackup).toBe(true);
    expect(job.entries).toEqual([
      { path: "MODELS/model01.yml", status: "added", size: 1 },
    ]);
  });

  it("refuses a folder inside the SD card", async () => {
    await writeFiles(sdDir.path, { "MODELS/model01.yml": "a" });
    await fs.mkdir(path.join(sdDir.path, "BACKUP"));

    const sdcardId = await pickSdcard(sdDir.path);
    // Pick the folder through the SD card's own handle so it is a descendant
    const sdHandle = await getOriginPrivateDirectory(nodeAdapter, sdDir.path);
    requestWritableDirectory.mockResolvedValueOnce(
      await sdHandle.getDirectoryHandle("BACKUP")
    );
    const { data } = await backend.mutate({
      mutation: gql`
        mutation {
          pickLocalFolder {
            id
          }
        }
      `,
    });

    const job = await compare(
      sdcardId,
      (data?.pickLocalFolder as any).id as string
    );
    expect(job.status).toBe("failed");
    expect(job.error).toContain("must not be the SD card");
  });

  it("rejects applying an unknown comparison", async () => {
    const { errors } = await backend.mutate({
      mutation: gql`
        mutation {
          applyFolderChanges(compareJobId: "nope", paths: []) {
            id
          }
        }
      `,
    });
    expect(errors?.[0]?.message).toContain("Comparison not found");
  });

  describe(".buddyignore", () => {
    const createIgnoreFile = async (folderId: string): Promise<unknown> => {
      const { data, errors } = await backend.mutate({
        mutation: gql`
          mutation ($folderId: ID!) {
            createBuddyIgnore(folderId: $folderId)
          }
        `,
        variables: { folderId },
      });
      expect(errors).toBeFalsy();
      return data?.createBuddyIgnore;
    };

    it("creates a starter file that skips README, LICENSE and LOGS", async () => {
      await writeFiles(sdDir.path, {
        "MODELS/model01.yml": "a",
        "LOGS/Quad-2026-12-20.csv": "Date,Time,RSSI",
      });
      await writeFiles(folderDir.path, {
        "MODELS/model01.yml": "a",
        "README.md": "# radio",
        LICENSE: "MIT",
        "docs/readme.txt": "nested, different case",
        "notes.txt": "not ignored",
      });
      const sdcardId = await pickSdcard(sdDir.path);
      const folderId = await pickFolder(folderDir.path);

      const before = await compare(sdcardId, folderId);
      expect(before.hasIgnoreFile).toBe(false);
      expect(before.entries.map((e) => e.path)).toEqual([
        "docs/readme.txt",
        "LICENSE",
        "LOGS/Quad-2026-12-20.csv",
        "notes.txt",
        "README.md",
      ]);

      expect(await createIgnoreFile(folderId)).toBe(true);
      const content = await fs.readFile(
        path.join(folderDir.path, ".buddyignore"),
        "utf-8"
      );
      expect(content).toContain("README*");
      expect(content).toContain("LICENSE*");
      expect(content).toContain("LOGS/");

      const after = await compare(sdcardId, folderId);
      expect(after.hasIgnoreFile).toBe(true);
      expect(after.entries).toEqual([
        { path: "notes.txt", status: "deleted", size: 11 },
      ]);
    });

    it("never overwrites an existing .buddyignore", async () => {
      await writeFiles(folderDir.path, { ".buddyignore": "custom\n" });
      const folderId = await pickFolder(folderDir.path);

      expect(await createIgnoreFile(folderId)).toBe(false);
      await expect(
        fs.readFile(path.join(folderDir.path, ".buddyignore"), "utf-8")
      ).resolves.toBe("custom\n");
    });

    it("skips matching paths on both sides, including whole folders", async () => {
      await writeFiles(sdDir.path, {
        "MODELS/model01.yml": "new",
        "LOGS/flight-1.csv": "log",
        "SOUNDS/en/hello.wav": "wav",
        "SCREENSHOTS/shot.bmp": "bmp",
      });
      await writeFiles(folderDir.path, {
        ".buddyignore": "# my rules\nLOGS/\n/SOUNDS\n*.bmp\n",
        "MODELS/model01.yml": "old",
        "LOGS/old.csv": "kept",
      });

      const sdcardId = await pickSdcard(sdDir.path);
      const folderId = await pickFolder(folderDir.path);
      const job = await compare(sdcardId, folderId);

      expect(job.entries).toEqual([
        { path: "MODELS/model01.yml", status: "modified", size: 3 },
      ]);

      await apply(
        job.id,
        job.entries.map((e) => e.path)
      );
      expect(await exists(path.join(folderDir.path, "LOGS/old.csv"))).toBe(
        true
      );
      expect(await exists(path.join(folderDir.path, ".buddyignore"))).toBe(
        true
      );
    });
  });

  describe("edge cases and errors", () => {
    const fileContents = async (compareJobId: string, filePath: string) =>
      backend.query({
        query: gql`
          query ($compareJobId: ID!, $path: String!) {
            folderSyncFileContents(compareJobId: $compareJobId, path: $path) {
              sdcardContent
              folderContent
            }
          }
        `,
        variables: { compareJobId, path: filePath },
      });

    it("returns null when the folder picker is cancelled", async () => {
      requestWritableDirectory.mockRejectedValueOnce(new Error("AbortError"));
      const { data, errors } = await backend.mutate({
        mutation: gql`
          mutation {
            pickLocalFolder {
              id
            }
          }
        `,
      });
      expect(errors).toBeFalsy();
      expect(data?.pickLocalFolder).toBeNull();
    });

    it("asks to select again when a handle is unknown", async () => {
      const { errors } = await backend.mutate({
        mutation: gql`
          mutation {
            startFolderCompare(sdcardDirectoryId: "nope", folderId: "nope") {
              id
            }
          }
        `,
      });
      expect(errors?.[0]?.message).toBe(
        "SD Card not found. Please select it again."
      );

      const created = await backend.mutate({
        mutation: gql`
          mutation {
            createBuddyIgnore(folderId: "nope")
          }
        `,
      });
      expect(created.errors?.[0]?.message).toBe(
        "Folder not found. Please select it again."
      );
    });

    it("returns null for an unknown job", async () => {
      const { data, errors } = await backend.query({
        query: gql`
          query {
            folderSyncJob(id: "nope") {
              id
            }
          }
        `,
      });
      expect(errors).toBeFalsy();
      expect(data?.folderSyncJob).toBeNull();
    });

    it("refuses file contents outside the comparison", async () => {
      await writeFiles(sdDir.path, { "MODELS/model01.yml": "a" });
      const job = await compare(
        await pickSdcard(sdDir.path),
        await pickFolder(folderDir.path)
      );

      const unknownPath = await fileContents(job.id, "MODELS/other.yml");
      expect(unknownPath.errors?.[0]?.message).toBe(
        "File is not part of this comparison"
      );
      const unknownJob = await fileContents("nope", "MODELS/model01.yml");
      expect(unknownJob.errors?.[0]?.message).toBe(
        "File is not part of this comparison"
      );
    });

    it("does not return the text of large files, or of files gone since", async () => {
      await writeFiles(sdDir.path, {
        "SCRIPTS/big.lua": "x".repeat(600 * 1024),
        "MODELS/model01.yml": "new",
      });
      await writeFiles(folderDir.path, { "MODELS/model01.yml": "old" });
      const job = await compare(
        await pickSdcard(sdDir.path),
        await pickFolder(folderDir.path)
      );

      expect((await fileContents(job.id, "SCRIPTS/big.lua")).data).toEqual({
        folderSyncFileContents: { sdcardContent: null, folderContent: null },
      });

      await fs.rm(path.join(folderDir.path, "MODELS/model01.yml"));
      expect((await fileContents(job.id, "MODELS/model01.yml")).data).toEqual({
        folderSyncFileContents: { sdcardContent: "new", folderContent: null },
      });
    });

    it("refuses to apply a comparison that has not finished", async () => {
      await writeFiles(sdDir.path, { "MODELS/model01.yml": "a" });
      const sdcardId = await pickSdcard(sdDir.path);
      const folderId = await pickFolder(folderDir.path);

      const started = await backend.mutate({
        mutation: gql`
          mutation ($sdcardDirectoryId: ID!, $folderId: ID!) {
            startFolderCompare(
              sdcardDirectoryId: $sdcardDirectoryId
              folderId: $folderId
            ) {
              id
              status
            }
          }
        `,
        variables: { sdcardDirectoryId: sdcardId, folderId },
      });
      const job = started.data?.startFolderCompare as FolderSyncJob;
      expect(job.status).toBe("running");

      const { errors } = await backend.mutate({
        mutation: gql`
          mutation ($compareJobId: ID!) {
            applyFolderChanges(compareJobId: $compareJobId, paths: []) {
              id
            }
          }
        `,
        variables: { compareJobId: job.id },
      });
      expect(errors?.[0]?.message).toBe("Comparison has not finished");
      await waitForJob(job.id);
    });

    it("reports files that changed between compare and apply, and applies the rest", async () => {
      await writeFiles(sdDir.path, {
        "MODELS/model01.yml": "new",
        "MODELS/model02.yml": "new",
      });
      await writeFiles(folderDir.path, { "MODELS/model09.yml": "old" });
      const job = await compare(
        await pickSdcard(sdDir.path),
        await pickFolder(folderDir.path)
      );

      // Gone from the card, and from the folder, before applying
      await fs.rm(path.join(sdDir.path, "MODELS/model01.yml"));
      await fs.rm(path.join(folderDir.path, "MODELS/model09.yml"));

      const applied = await apply(
        job.id,
        job.entries.map((e) => e.path)
      );
      expect(applied).toMatchObject({
        status: "completed",
        filesWritten: 1,
        filesDeleted: 0,
        processed: 3,
        total: 3,
      });
      expect(applied.errors).toHaveLength(2);
      expect(applied.errors[0]).toMatch(/^MODELS\/model01\.yml: /);
      expect(applied.errors[1]).toMatch(/^MODELS\/model09\.yml: /);
      await expect(
        fs.readFile(path.join(folderDir.path, "MODELS/model02.yml"), "utf-8")
      ).resolves.toBe("new");
    });

    it("forgets the oldest jobs once more than ten exist", async () => {
      const sdcardId = await pickSdcard(sdDir.path);
      const folderId = await pickFolder(folderDir.path);
      const first = await compare(sdcardId, folderId);

      for (let i = 0; i < 10; i += 1) {
        // eslint-disable-next-line no-await-in-loop
        await compare(sdcardId, folderId);
      }

      const { data } = await backend.query({
        query: gql`
          query ($id: ID!) {
            folderSyncJob(id: $id) {
              id
            }
          }
        `,
        variables: { id: first.id },
      });
      expect(data?.folderSyncJob).toBeNull();
    });
  });
});
