import { createBuilder } from "shared/backend/utils/builder";
import { GraphQLError } from "graphql";
import * as uuid from "uuid";
import {
  getDirectoryHandleById,
  registerDirectory,
} from "./sdcard-directory-store";

const builder = createBuilder();

const LocalFolder = builder.simpleObject("LocalFolder", {
  fields: (t) => ({
    id: t.id(),
    name: t.string(),
  }),
});

const FolderSyncEntry = builder.simpleObject("FolderSyncEntry", {
  fields: (t) => ({
    path: t.string(),
    // "added" | "modified" | "deleted"
    status: t.string(),
    size: t.float(),
  }),
});

const FolderSyncJob = builder.simpleObject("FolderSyncJob", {
  fields: (t) => ({
    id: t.id(),
    // "compare" | "apply"
    kind: t.string(),
    // "running" | "completed" | "failed"
    status: t.string(),
    // "scanning" | "comparing" | "applying" | "done"
    stage: t.string(),
    processed: t.int(),
    total: t.int(),
    error: t.string({ nullable: true }),
    entries: t.field({ type: [FolderSyncEntry] }),
    folderLooksLikeBackup: t.boolean(),
    hasIgnoreFile: t.boolean(),
    filesWritten: t.int(),
    filesDeleted: t.int(),
    errors: t.stringList(),
  }),
});

const FolderSyncFileContents = builder.simpleObject("FolderSyncFileContents", {
  fields: (t) => ({
    sdcardContent: t.string({ nullable: true }),
    folderContent: t.string({ nullable: true }),
  }),
});

const getHandle = (id: string, what: string): FileSystemDirectoryHandle => {
  const handle = getDirectoryHandleById(id);
  if (!handle) {
    throw new GraphQLError(`${what} not found. Please select it again.`);
  }
  return handle;
};

builder.queryType({
  fields: (t) => ({
    folderSyncJob: t.field({
      type: FolderSyncJob,
      nullable: true,
      args: {
        id: t.arg.id({ required: true }),
      },
      resolve: (_, { id }, { folderSync }) =>
        folderSync.getFolderSyncJob(id.toString()) ?? null,
    }),
    folderSyncFileContents: t.field({
      type: FolderSyncFileContents,
      args: {
        compareJobId: t.arg.id({ required: true }),
        path: t.arg.string({ required: true }),
      },
      resolve: async (_, { compareJobId, path }, { folderSync }) =>
        folderSync
          .getFileContents(compareJobId.toString(), path)
          .catch((e: Error) => {
            throw new GraphQLError(e.message);
          }),
    }),
  }),
});

builder.mutationType({
  fields: (t) => ({
    pickLocalFolder: t.field({
      type: LocalFolder,
      nullable: true,
      resolve: async (_, __, { fileSystem }) => {
        const handle = await fileSystem
          .requestWritableDirectory({
            // Separate from the SD card picker so each remembers its location
            id: "edgetx-compare-folder",
          })
          .catch(() => undefined);

        if (!handle) {
          return null;
        }

        const id = uuid.v4();
        registerDirectory(id, handle);
        return { id, name: handle.name };
      },
    }),
    createBuddyIgnore: t.boolean({
      description:
        "Writes a starter .buddyignore into the folder unless it has one. False when one was already there.",
      args: {
        folderId: t.arg.id({ required: true }),
      },
      resolve: async (_, { folderId }, { folderSync }) =>
        folderSync
          .createIgnoreFile(getHandle(folderId.toString(), "Folder"))
          .catch((e: Error) => {
            throw new GraphQLError(e.message);
          }),
    }),
    startFolderCompare: t.field({
      type: FolderSyncJob,
      args: {
        sdcardDirectoryId: t.arg.id({ required: true }),
        folderId: t.arg.id({ required: true }),
      },
      resolve: (_, { sdcardDirectoryId, folderId }, { folderSync }) =>
        folderSync.startCompare(
          getHandle(sdcardDirectoryId.toString(), "SD Card"),
          getHandle(folderId.toString(), "Folder")
        ),
    }),
    applyFolderChanges: t.field({
      type: FolderSyncJob,
      args: {
        compareJobId: t.arg.id({ required: true }),
        paths: t.arg.stringList({ required: true }),
      },
      resolve: (_, { compareJobId, paths }, { folderSync }) => {
        try {
          return folderSync.startApply(compareJobId.toString(), paths);
        } catch (e) {
          throw new GraphQLError((e as Error).message);
        }
      },
    }),
  }),
});

export default {
  schema: builder.toSchema({}),
};
