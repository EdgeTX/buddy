import React from "react";
import { render } from "test-utils/testing-library";
import { screen, fireEvent, within } from "@testing-library/react";
import { MockedProvider, MockedResponse } from "@apollo/client/testing";
import { describe, it, expect } from "vitest";
import FolderCompare, {
  applyFolderChangesMutation,
  createBuddyIgnoreMutation,
  folderSyncJobQuery,
  pickLocalFolderMutation,
  startFolderCompareMutation,
} from "renderer/pages/backup/FolderCompare";

const job = (overrides: Record<string, unknown>) => ({
  id: "job",
  kind: "compare",
  status: "completed",
  stage: "done",
  processed: 1,
  total: 1,
  error: null,
  folderLooksLikeBackup: true,
  hasIgnoreFile: true,
  filesWritten: 0,
  filesDeleted: 0,
  errors: [],
  entries: [],
  ...overrides,
});

const compareEntries = [
  { path: "MODELS/model02.yml", status: "modified", size: 22 },
  { path: "MODELS/model03.yml", status: "added", size: 18 },
  { path: "MODELS/model09.yml", status: "deleted", size: 24 },
  { path: "SCRIPTS/old.lua", status: "deleted", size: 21 },
];

const pickMock: MockedResponse = {
  request: { query: pickLocalFolderMutation },
  result: { data: { pickLocalFolder: { id: "folder-1", name: "my-repo" } } },
};

const startCompareMock = (jobId: string): MockedResponse => ({
  request: {
    query: startFolderCompareMutation,
    variables: { sdcardDirectoryId: "sd-1", folderId: "folder-1" },
  },
  result: { data: { startFolderCompare: { id: jobId } } },
});

const jobMock = (
  id: string,
  overrides: Record<string, unknown>
): MockedResponse => ({
  request: { query: folderSyncJobQuery, variables: { id } },
  result: { data: { folderSyncJob: job({ id, ...overrides }) } },
});

const renderWithMocks = (mocks: MockedResponse[]) =>
  render(
    <MockedProvider mocks={mocks} addTypename={false}>
      <FolderCompare sdcardDirectoryId="sd-1" />
    </MockedProvider>
  );

describe("<FolderCompare />", () => {
  it("lists changed and deleted files, all checked by default", async () => {
    renderWithMocks([
      pickMock,
      startCompareMock("cmp-1"),
      jobMock("cmp-1", { entries: compareEntries }),
    ]);

    fireEvent.click(screen.getByRole("button", { name: "Select folder" }));

    expect(await screen.findByText("Changed files (2/2)")).toBeInTheDocument();
    expect(screen.getByText("Deleted files (2/2)")).toBeInTheDocument();
    expect(screen.getByText("my-repo")).toBeInTheDocument();
    expect(screen.getByText("New")).toBeInTheDocument();
    expect(screen.getByText("Modified")).toBeInTheDocument();

    const fileCheckboxes = compareEntries.map((entry) =>
      screen.getByRole("checkbox", { name: new RegExp(entry.path) })
    );
    fileCheckboxes.forEach((checkbox) => expect(checkbox).toBeChecked());

    expect(
      screen.getByRole("button", { name: /Apply Changes \(4\)/ })
    ).toBeEnabled();
  });

  it("applies only the checked changes, then compares again", async () => {
    renderWithMocks([
      pickMock,
      startCompareMock("cmp-1"),
      jobMock("cmp-1", { entries: compareEntries }),
      {
        request: {
          query: applyFolderChangesMutation,
          variables: {
            compareJobId: "cmp-1",
            paths: [
              "MODELS/model02.yml",
              "MODELS/model03.yml",
              "SCRIPTS/old.lua",
            ],
          },
        },
        result: { data: { applyFolderChanges: { id: "apply-1" } } },
      },
      jobMock("apply-1", {
        kind: "apply",
        filesWritten: 2,
        filesDeleted: 1,
      }),
      startCompareMock("cmp-2"),
      jobMock("cmp-2", { entries: [] }),
    ]);

    fireEvent.click(screen.getByRole("button", { name: "Select folder" }));
    await screen.findByText("Deleted files (2/2)");

    fireEvent.click(
      screen.getByRole("checkbox", { name: /MODELS\/model09\.yml/ })
    );
    expect(screen.getByText("Deleted files (1/2)")).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /Apply Changes \(3\)/ })
    );

    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByText(
        `In "my-repo", 2 files will be written from the SD card and 1 files will be deleted.`
      )
    ).toBeInTheDocument();
    fireEvent.click(
      within(dialog).getByRole("button", { name: /Apply changes/ })
    );

    expect(
      await screen.findByText("The folder matches the SD card")
    ).toBeInTheDocument();
    expect(
      await screen.findByText("Folder updated: 2 files written, 1 deleted")
    ).toBeInTheDocument();
  });

  it("warns when the folder does not look like an SD card copy", async () => {
    renderWithMocks([
      pickMock,
      startCompareMock("cmp-1"),
      jobMock("cmp-1", {
        entries: compareEntries,
        folderLooksLikeBackup: false,
      }),
    ]);

    fireEvent.click(screen.getByRole("button", { name: "Select folder" }));

    expect(
      await screen.findByText(
        "This folder does not look like a copy of an SD card"
      )
    ).toBeInTheDocument();
  });

  it("shows a failed comparison", async () => {
    renderWithMocks([
      pickMock,
      startCompareMock("cmp-1"),
      jobMock("cmp-1", {
        status: "failed",
        error: "The folder must not be the SD card itself",
      }),
    ]);

    fireEvent.click(screen.getByRole("button", { name: "Select folder" }));

    expect(await screen.findByText("Comparison failed")).toBeInTheDocument();
    expect(
      screen.getByText("The folder must not be the SD card itself")
    ).toBeInTheDocument();
  });

  it("offers to create a .buddyignore when the folder has none", async () => {
    renderWithMocks([
      pickMock,
      startCompareMock("cmp-1"),
      jobMock("cmp-1", { entries: compareEntries, hasIgnoreFile: false }),
      {
        request: {
          query: createBuddyIgnoreMutation,
          variables: { folderId: "folder-1" },
        },
        result: { data: { createBuddyIgnore: true } },
      },
      startCompareMock("cmp-2"),
      jobMock("cmp-2", { entries: [], hasIgnoreFile: true }),
    ]);

    fireEvent.click(screen.getByRole("button", { name: "Select folder" }));
    fireEvent.click(
      await screen.findByRole("button", { name: "Create .buddyignore" })
    );

    expect(
      await screen.findByText(
        "Skipping paths listed in the folder's .buddyignore file."
      )
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Create .buddyignore" })
    ).not.toBeInTheDocument();
  });
});
