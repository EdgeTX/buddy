import React from "react";
import {
  ApolloClient,
  ApolloLink,
  InMemoryCache,
  Observable,
} from "@apollo/client";
import { ApolloProvider } from "@apollo/client/react";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { render } from "test-utils/testing-library";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Modal } from "antd";
import BackupRestoreFlow from "renderer/pages/backup/BackupRestoreFlow";

vi.mock("shared/environment", () => ({ default: { isElectron: true } }));

vi.mock("renderer/pages/backup/file/BackupUploader", () => ({
  default: ({
    onFileUploaded,
    onRestoreModels,
  }: {
    onFileUploaded: (id: string) => void;
    onRestoreModels: (models: unknown[]) => void;
  }) => (
    <>
      <button type="button" onClick={() => onFileUploaded("backup-id")}>
        Upload
      </button>
      <button
        type="button"
        onClick={() =>
          onRestoreModels([
            { id: "1", fileName: "model1", displayName: "Model", content: {} },
          ])
        }
      >
        Restore
      </button>
    </>
  ),
}));

const directory = {
  __typename: "SdcardDirectory",
  id: "sdcard-id",
  name: "SDCARD",
  isValid: true,
  pack: null,
  models: ["model1"],
  hasLabels: false,
};

const collision = {
  __typename: "ModelCollisionInfo",
  fileName: "model1",
  displayName: "My plane",
  existingContent: "a: 1",
  backupContent: "a: 2",
};

/** Renders the page with an SD card and an .etx backup already picked */
const renderReadyToRestore = async (
  checkCollisions: () => (typeof collision)[]
) => {
  const restore = vi.fn(() => ({
    __typename: "BackupRestoreJob",
    id: "backup-id",
    status: "completed",
    progress: 100,
    error: null,
    filesWritten: 1,
    totalFiles: 1,
  }));
  const answers: Record<string, () => Record<string, unknown>> = {
    PickSdcardDirectory: () => ({ pickSdcardDirectory: directory }),
    SdcardModelsInfo: () => ({ sdcardModelsDirectory: directory }),
    CheckCollisions: () => ({ checkModelCollisions: checkCollisions() }),
    RestoreBackupToSdcardDirect: () => ({ restoreBackupToSdcard: restore() }),
  };
  const link = new ApolloLink(
    ({ operationName }) =>
      new Observable((observer) => {
        try {
          observer.next({ data: answers[operationName ?? ""]!() });
          observer.complete();
        } catch (error) {
          observer.error(error);
        }
      })
  );

  render(
    <MemoryRouter>
      <ApolloProvider
        client={new ApolloClient({ cache: new InMemoryCache(), link })}
      >
        <BackupRestoreFlow />
      </ApolloProvider>
    </MemoryRouter>
  );
  fireEvent.click(screen.getByText("Select SD Card"));
  await screen.findByText("Change");
  fireEvent.click(screen.getByText("Upload"));

  return { restore };
};

describe("Restoring a backup over existing files", () => {
  afterEach(() => {
    Modal.destroyAll();
  });

  it("should check the SD card again on every restore", async () => {
    const checkCollisions = vi
      .fn<() => (typeof collision)[]>()
      .mockReturnValueOnce([collision])
      .mockReturnValueOnce([]);
    const { restore } = await renderReadyToRestore(checkCollisions);

    fireEvent.click(screen.getByText("Restore"));
    expect(await screen.findByText("My plane")).toBeVisible();
    fireEvent.click(screen.getByText("Cancel"));
    expect(restore).not.toHaveBeenCalled();

    // The user has now deleted the files from the card
    fireEvent.click(screen.getByText("Restore"));

    await waitFor(() => expect(restore).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("progressbar")).toBeInTheDocument();
    expect(checkCollisions).toHaveBeenCalledTimes(2);

    // Wait for the restore to finish, or its timers would run during a later
    // test, or not at all
    expect(
      await screen.findByText("Models restored successfully")
    ).toBeInTheDocument();
    await waitFor(
      () => expect(screen.queryByRole("progressbar")).not.toBeInTheDocument(),
      { timeout: 3000 }
    );
  });

  it("should stop and say so when the SD card can't be checked", async () => {
    const { restore } = await renderReadyToRestore(() => {
      throw new Error("Card was removed");
    });

    fireEvent.click(screen.getByText("Restore"));

    expect(await screen.findByText("Card was removed")).toBeInTheDocument();
    expect(restore).not.toHaveBeenCalled();
  });
});
