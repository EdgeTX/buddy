/**
 * Folder compare: compares the whole SD card with a local folder that
 * mirrors its layout (e.g. a git clone), then applies the chosen
 * changes to the folder. The SD card is only ever read.
 */
import ignore from "ignore";
import pLimit from "p-limit";
import * as uuid from "uuid";

export type FolderSyncEntryStatus = "added" | "modified" | "deleted";

export type FolderSyncEntry = {
  path: string;
  status: FolderSyncEntryStatus;
  size: number;
};

export type FolderSyncJob = {
  id: string;
  kind: "compare" | "apply";
  status: "running" | "completed" | "failed";
  stage: "scanning" | "comparing" | "applying" | "done";
  processed: number;
  total: number;
  error: string | null;
  entries: FolderSyncEntry[];
  folderLooksLikeBackup: boolean;
  hasIgnoreFile: boolean;
  filesWritten: number;
  filesDeleted: number;
  errors: string[];
};

type JobInternals = {
  job: FolderSyncJob;
  sdcard: FileSystemDirectoryHandle;
  folder: FileSystemDirectoryHandle;
};

const jobs: Record<string, JobInternals> = {};
const maxJobs = 10;
const jobOrder: string[] = [];

const COMPARE_CONCURRENCY = 8;
const MAX_TEXT_CONTENT_SIZE = 512 * 1024;
const BACKUP_ROOT_DIRECTORIES = ["MODELS", "RADIO"];

/**
 * Optional file at the root of the chosen folder listing paths to leave
 * alone, on both sides, in .gitignore syntax.
 */
export const IGNORE_FILE_NAME = ".buddyignore";

export const DEFAULT_IGNORE_FILE_CONTENT = `# Paths that EdgeTX Buddy's Folder compare leaves alone, on the SD card
# and in this folder. Same syntax as .gitignore. Hidden files and folders,
# such as .git, are always skipped.
README*
LICENSE*

# Flight logs the radio writes to the SD card (telemetry and switch
# positions, as .csv files), when a Logs special or global function is on
LOGS/
`;

type IgnoreFilter = (filePath: string, isDirectory: boolean) => boolean;

const readIgnoreFile = async (
  folder: FileSystemDirectoryHandle
): Promise<IgnoreFilter | undefined> => {
  const handle = await folder
    .getFileHandle(IGNORE_FILE_NAME)
    .catch(() => undefined);
  if (!handle) {
    return undefined;
  }
  const matcher = ignore().add(await (await handle.getFile()).text());
  return (filePath, isDirectory) =>
    matcher.ignores(isDirectory ? `${filePath}/` : filePath);
};

/**
 * Writes the starter .buddyignore into the folder, unless it has one.
 * Returns false when a file was already there.
 */
export const createIgnoreFile = async (
  folder: FileSystemDirectoryHandle
): Promise<boolean> => {
  if (await folder.getFileHandle(IGNORE_FILE_NAME).catch(() => undefined)) {
    return false;
  }
  const handle = await folder.getFileHandle(IGNORE_FILE_NAME, {
    create: true,
  });
  const writable = await handle.createWritable();
  await writable.write(DEFAULT_IGNORE_FILE_CONTENT);
  await writable.close();
  return true;
};

/**
 * Entries never compared or touched, on either side: hidden files and
 * folders (.git, .gitignore, .Trashes, .Spotlight-V100, ...) and OS clutter.
 */
export const isIgnoredName = (name: string): boolean =>
  name.startsWith(".") ||
  name.startsWith("$") ||
  name.toLowerCase() === "system volume information" ||
  name === "Thumbs.db" ||
  name === "desktop.ini";

const storeJob = (internals: JobInternals): void => {
  jobs[internals.job.id] = internals;
  jobOrder.push(internals.job.id);
  if (jobOrder.length > maxJobs) {
    const oldest = jobOrder.shift();
    if (oldest) {
      delete jobs[oldest];
    }
  }
};

export const getFolderSyncJob = (id: string): FolderSyncJob | undefined =>
  jobs[id]?.job;

/**
 * Recursively lists files under a directory, keyed by "/"-separated path.
 */
export const listFiles = async (
  directory: FileSystemDirectoryHandle,
  isIgnored?: IgnoreFilter,
  prefix = "",
  into = new Map<string, FileSystemFileHandle>()
): Promise<Map<string, FileSystemFileHandle>> => {
  const children: FileSystemHandle[] = [];
  // eslint-disable-next-line no-restricted-syntax
  for await (const entry of directory.values()) {
    if (!isIgnoredName(entry.name)) {
      children.push(entry);
    }
  }

  // Sequential on purpose: avoids hammering slow SD card readers
  // eslint-disable-next-line no-restricted-syntax
  for (const entry of children) {
    const entryPath = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (isIgnored?.(entryPath, entry.kind === "directory")) {
      // Skipped, and ignored folders are not even scanned
    } else if (entry.kind === "directory") {
      // eslint-disable-next-line no-await-in-loop
      await listFiles(
        entry as FileSystemDirectoryHandle,
        isIgnored,
        entryPath,
        into
      );
    } else {
      into.set(entryPath, entry as FileSystemFileHandle);
    }
  }

  return into;
};

const filesEqual = async (a: File, b: File): Promise<boolean> => {
  if (a.size !== b.size) {
    return false;
  }
  const [bufferA, bufferB] = await Promise.all([
    a.arrayBuffer(),
    b.arrayBuffer(),
  ]);
  return Buffer.from(bufferA).equals(Buffer.from(bufferB));
};

const sortEntries = (entries: FolderSyncEntry[]): FolderSyncEntry[] =>
  entries.sort((a, b) => a.path.localeCompare(b.path));

const handlesOverlap = async (
  a: FileSystemDirectoryHandle,
  b: FileSystemDirectoryHandle
): Promise<boolean> => {
  if (await a.isSameEntry(b).catch(() => false)) {
    return true;
  }
  const aInB = await b.resolve(a).catch(() => null);
  const bInA = await a.resolve(b).catch(() => null);
  return Boolean(aInB ?? bInA);
};

const newJob = (kind: FolderSyncJob["kind"]): FolderSyncJob => ({
  id: uuid.v4(),
  kind,
  status: "running",
  stage: kind === "compare" ? "scanning" : "applying",
  processed: 0,
  total: 0,
  error: null,
  entries: [],
  folderLooksLikeBackup: true,
  hasIgnoreFile: false,
  filesWritten: 0,
  filesDeleted: 0,
  errors: [],
});

const runCompare = async (internals: JobInternals): Promise<void> => {
  const { job, sdcard, folder } = internals;

  if (await handlesOverlap(sdcard, folder)) {
    throw new Error(
      "The folder must not be the SD card itself, or inside or around it"
    );
  }

  const isIgnored = await readIgnoreFile(folder);
  job.hasIgnoreFile = !!isIgnored;

  const [sdFiles, folderFiles] = await Promise.all([
    listFiles(sdcard, isIgnored),
    listFiles(folder, isIgnored),
  ]);

  const folderRoots = new Set(
    [...folderFiles.keys()].map((filePath) => filePath.split("/")[0]!)
  );
  job.folderLooksLikeBackup =
    folderFiles.size === 0 ||
    BACKUP_ROOT_DIRECTORIES.some((name) => folderRoots.has(name));

  const entries: FolderSyncEntry[] = [];
  const common: string[] = [];

  // eslint-disable-next-line no-restricted-syntax
  for (const [filePath] of sdFiles) {
    if (folderFiles.has(filePath)) {
      common.push(filePath);
    }
  }

  await Promise.all(
    [...sdFiles]
      .filter(([filePath]) => !folderFiles.has(filePath))
      .map(async ([filePath, handle]) => {
        const file = await handle.getFile();
        entries.push({ path: filePath, status: "added", size: file.size });
      })
  );

  await Promise.all(
    [...folderFiles]
      .filter(([filePath]) => !sdFiles.has(filePath))
      .map(async ([filePath, handle]) => {
        const file = await handle.getFile();
        entries.push({ path: filePath, status: "deleted", size: file.size });
      })
  );

  job.stage = "comparing";
  job.total = common.length;

  const limit = pLimit(COMPARE_CONCURRENCY);
  await Promise.all(
    common.map((filePath) =>
      limit(async () => {
        const [sdFile, folderFile] = await Promise.all([
          sdFiles.get(filePath)!.getFile(),
          folderFiles.get(filePath)!.getFile(),
        ]);
        if (!(await filesEqual(sdFile, folderFile))) {
          entries.push({
            path: filePath,
            status: "modified",
            size: sdFile.size,
          });
        }
        job.processed += 1;
      })
    )
  );

  job.entries = sortEntries(entries);
};

const finish = (internals: JobInternals, run: Promise<void>): void => {
  const { job } = internals;
  run
    .then(() => {
      job.status = "completed";
      job.stage = "done";
    })
    .catch((e: unknown) => {
      job.status = "failed";
      job.error = e instanceof Error ? e.message : String(e);
    });
};

/**
 * Starts comparing the SD card with the folder. Poll the returned job
 * until its status is no longer "running".
 */
export const startCompare = (
  sdcard: FileSystemDirectoryHandle,
  folder: FileSystemDirectoryHandle
): FolderSyncJob => {
  const job = newJob("compare");
  const internals = { job, sdcard, folder };
  storeJob(internals);
  finish(internals, runCompare(internals));
  return job;
};

const getParentDirectory = async (
  root: FileSystemDirectoryHandle,
  filePath: string,
  create: boolean
): Promise<{ directory: FileSystemDirectoryHandle; name: string }> => {
  const parts = filePath.split("/");
  const name = parts.pop()!;
  let directory = root;
  // eslint-disable-next-line no-restricted-syntax
  for (const part of parts) {
    // eslint-disable-next-line no-await-in-loop
    directory = await directory.getDirectoryHandle(part, { create });
  }
  return { directory, name };
};

const copyFile = async (
  sdcard: FileSystemDirectoryHandle,
  folder: FileSystemDirectoryHandle,
  filePath: string
): Promise<void> => {
  const source = await getParentDirectory(sdcard, filePath, false);
  const file = await (
    await source.directory.getFileHandle(source.name)
  ).getFile();

  const target = await getParentDirectory(folder, filePath, true);
  const targetHandle = await target.directory.getFileHandle(target.name, {
    create: true,
  });
  const writable = await targetHandle.createWritable();
  await writable.write(await file.arrayBuffer());
  await writable.close();
};

const isDirectoryEmpty = async (
  directory: FileSystemDirectoryHandle
): Promise<boolean> => {
  const first = await directory.values().next();
  return first.done === true;
};

/**
 * Deletes a file, then removes parent folders that are left empty
 * (never the chosen folder itself).
 */
const deleteFile = async (
  folder: FileSystemDirectoryHandle,
  filePath: string
): Promise<void> => {
  const parts = filePath.split("/");
  const name = parts.pop()!;
  const chain: FileSystemDirectoryHandle[] = [folder];
  // eslint-disable-next-line no-restricted-syntax
  for (const part of parts) {
    // eslint-disable-next-line no-await-in-loop
    chain.push(await chain[chain.length - 1]!.getDirectoryHandle(part));
  }

  await chain[chain.length - 1]!.removeEntry(name);

  for (let i = chain.length - 1; i > 0; i -= 1) {
    // eslint-disable-next-line no-await-in-loop
    if (!(await isDirectoryEmpty(chain[i]!))) {
      break;
    }
    // eslint-disable-next-line no-await-in-loop
    await chain[i - 1]!.removeEntry(parts[i - 1]!);
  }
};

const runApply = async (
  internals: JobInternals,
  entries: FolderSyncEntry[]
): Promise<void> => {
  const { job, sdcard, folder } = internals;
  job.total = entries.length;

  // One at a time: keeps the empty-folder clean-up predictable
  // eslint-disable-next-line no-restricted-syntax
  for (const entry of entries) {
    try {
      if (entry.status === "deleted") {
        // eslint-disable-next-line no-await-in-loop
        await deleteFile(folder, entry.path);
        job.filesDeleted += 1;
      } else {
        // eslint-disable-next-line no-await-in-loop
        await copyFile(sdcard, folder, entry.path);
        job.filesWritten += 1;
      }
    } catch (e) {
      job.errors.push(
        `${entry.path}: ${e instanceof Error ? e.message : String(e)}`
      );
    }
    job.processed += 1;
  }
};

/**
 * Applies the chosen entries of a finished comparison to its folder:
 * added and modified files are copied from the SD card, deleted files
 * are removed from the folder. Paths not in the comparison are ignored.
 */
export const startApply = (
  compareJobId: string,
  paths: string[]
): FolderSyncJob => {
  const compare = jobs[compareJobId];
  if (!compare || compare.job.kind !== "compare") {
    throw new Error("Comparison not found. Please compare again.");
  }
  if (compare.job.status !== "completed") {
    throw new Error("Comparison has not finished");
  }

  const wanted = new Set(paths);
  const entries = compare.job.entries.filter((entry) => wanted.has(entry.path));

  const job = newJob("apply");
  const internals = { job, sdcard: compare.sdcard, folder: compare.folder };
  storeJob(internals);
  finish(internals, runApply(internals, entries));
  return job;
};

const readTextIfSmall = async (
  root: FileSystemDirectoryHandle,
  filePath: string
): Promise<string | null> => {
  try {
    const { directory, name } = await getParentDirectory(root, filePath, false);
    const file = await (await directory.getFileHandle(name)).getFile();
    if (file.size > MAX_TEXT_CONTENT_SIZE) {
      return null;
    }
    const buffer = Buffer.from(await file.arrayBuffer());
    // Treat files containing NUL bytes as binary
    if (buffer.includes(0)) {
      return null;
    }
    return buffer.toString("utf-8");
  } catch {
    return null;
  }
};

/**
 * Text content of one compared file on both sides, for a diff view.
 * A side is null when the file is missing there, large or binary.
 */
export const getFileContents = async (
  compareJobId: string,
  filePath: string
): Promise<{ sdcardContent: string | null; folderContent: string | null }> => {
  const compare = jobs[compareJobId];
  const entry = compare?.job.entries.find((e) => e.path === filePath);
  if (!compare || !entry) {
    throw new Error("File is not part of this comparison");
  }

  const [sdcardContent, folderContent] = await Promise.all([
    entry.status === "deleted"
      ? Promise.resolve(null)
      : readTextIfSmall(compare.sdcard, filePath),
    entry.status === "added"
      ? Promise.resolve(null)
      : readTextIfSmall(compare.folder, filePath),
  ]);

  return { sdcardContent, folderContent };
};
