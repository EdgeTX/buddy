import React from "react";
import { render } from "test-utils/testing-library";
import { screen, fireEvent, within, waitFor } from "@testing-library/react";
import { MockedProvider, MockedResponse } from "@apollo/client/testing";
import { describe, it, expect, afterEach } from "vitest";
import { Modal } from "antd";
import FolderCompare, {
  applyFolderChangesMutation,
  createBuddyIgnoreMutation,
  folderSyncFileContentsQuery,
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
  afterEach(() => {
    // Static modals (confirm, error) render outside the component tree
    Modal.destroyAll();
  });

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

  const applyMock = (paths: string[], jobId = "apply-1"): MockedResponse => ({
    request: {
      query: applyFolderChangesMutation,
      variables: { compareJobId: "cmp-1", paths },
    },
    result: { data: { applyFolderChanges: { id: jobId } } },
  });

  const allPaths = [
    "MODELS/model02.yml",
    "MODELS/model03.yml",
    "MODELS/model09.yml",
    "SCRIPTS/old.lua",
  ];

  const rowFor = (filePath: string): HTMLElement =>
    screen
      .getAllByRole("listitem")
      .find((item) => within(item).queryByText(filePath))!;

  const pickAndWait = async (): Promise<void> => {
    fireEvent.click(screen.getByRole("button", { name: "Select folder" }));
    await screen.findByText("Deleted files (2/2)");
  };

  const applyAndConfirm = async (count: number): Promise<void> => {
    fireEvent.click(
      screen.getByRole("button", {
        name: new RegExp(`Apply Changes \\(${count}\\)`),
      })
    );
    await screen.findByText("Apply changes to folder?");
    const dialog = screen
      .getAllByRole("dialog")
      .find((d) => within(d).queryByText("Apply changes to folder?"))!;
    fireEvent.click(
      within(dialog).getByRole("button", { name: /Apply changes/ })
    );
  };

  it("does nothing when the folder picker is cancelled", async () => {
    renderWithMocks([
      {
        request: { query: pickLocalFolderMutation },
        result: { data: { pickLocalFolder: null } },
      },
    ]);

    fireEvent.click(screen.getByRole("button", { name: "Select folder" }));

    expect(
      await screen.findByText("Select the folder to compare with the SD card")
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Select folder" })).toBeEnabled();
  });

  it("shows file sizes in B, KB and MB", async () => {
    renderWithMocks([
      pickMock,
      startCompareMock("cmp-1"),
      jobMock("cmp-1", {
        entries: [
          { path: "MODELS/model01.yml", status: "modified", size: 512 },
          { path: "IMAGES/logo.png", status: "added", size: 2048 },
          { path: "FIRMWARE/fw.bin", status: "added", size: 5 * 1024 * 1024 },
        ],
      }),
    ]);

    fireEvent.click(screen.getByRole("button", { name: "Select folder" }));

    expect(await screen.findByText("512 B")).toBeInTheDocument();
    expect(screen.getByText("2.0 KB")).toBeInTheDocument();
    expect(screen.getByText("5.0 MB")).toBeInTheDocument();
    // No deleted files, so no deleted list
    expect(screen.queryByText(/Deleted files/)).not.toBeInTheDocument();
  });

  it("ticks and unticks a whole list at once", async () => {
    renderWithMocks([
      pickMock,
      startCompareMock("cmp-1"),
      jobMock("cmp-1", { entries: compareEntries }),
    ]);
    await pickAndWait();

    const changedHeader = screen.getByRole("checkbox", {
      name: /Changed files/,
    });
    fireEvent.click(changedHeader);
    expect(screen.getByText("Changed files (0/2)")).toBeInTheDocument();
    expect(
      screen.getByRole("checkbox", { name: /MODELS\/model02\.yml/ })
    ).not.toBeChecked();
    expect(
      screen.getByRole("button", { name: /Apply Changes \(2\)/ })
    ).toBeEnabled();

    fireEvent.click(screen.getByRole("checkbox", { name: /Deleted files/ }));
    expect(
      screen.getByRole("button", { name: /Apply Changes \(0\)/ })
    ).toBeDisabled();

    fireEvent.click(screen.getByRole("checkbox", { name: /Changed files/ }));
    expect(screen.getByText("Changed files (2/2)")).toBeInTheDocument();
  });

  it("shows both versions of a file side by side", async () => {
    renderWithMocks([
      pickMock,
      startCompareMock("cmp-1"),
      jobMock("cmp-1", { entries: compareEntries }),
      {
        request: {
          query: folderSyncFileContentsQuery,
          variables: { compareJobId: "cmp-1", path: "MODELS/model02.yml" },
        },
        result: {
          data: {
            folderSyncFileContents: {
              sdcardContent: "name: on card",
              folderContent: "name: in folder",
            },
          },
        },
      },
    ]);
    await pickAndWait();

    const row = rowFor("MODELS/model02.yml");
    fireEvent.click(within(row).getByRole("button", { name: /View/ }));

    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByText("Compare file: MODELS/model02.yml", {
        exact: false,
      })
    ).toBeInTheDocument();
    expect(
      await within(dialog).findByText("name: on card")
    ).toBeInTheDocument();
    expect(within(dialog).getByText("name: in folder")).toBeInTheDocument();
    expect(within(dialog).getByText("In folder")).toBeInTheDocument();
    expect(within(dialog).getByText("On SD card")).toBeInTheDocument();

    fireEvent.click(
      within(dialog).getAllByRole("button", { name: /Close/ })[0]!
    );
    await waitFor(() =>
      expect(screen.queryByText("name: on card")).not.toBeInTheDocument()
    );
  });

  it.each([
    [
      "MODELS/model03.yml",
      "(not in folder)",
      "(binary or large file, not shown)",
    ],
    [
      "MODELS/model09.yml",
      "(binary or large file, not shown)",
      "(not on SD card)",
    ],
  ])(
    "explains a missing side when viewing %s",
    async (filePath, folderText, sdcardText) => {
      renderWithMocks([
        pickMock,
        startCompareMock("cmp-1"),
        jobMock("cmp-1", { entries: compareEntries }),
        {
          request: {
            query: folderSyncFileContentsQuery,
            variables: { compareJobId: "cmp-1", path: filePath },
          },
          result: {
            data: {
              folderSyncFileContents: {
                sdcardContent: null,
                folderContent: null,
              },
            },
          },
        },
      ]);
      await pickAndWait();

      const row = rowFor(filePath);
      fireEvent.click(within(row).getByRole("button", { name: /View/ }));

      const dialog = await screen.findByRole("dialog");
      const panels = await within(dialog).findAllByText(
        /^\((not in folder|not on SD card|binary or large file, not shown)\)$/
      );
      expect(panels.map((panel) => panel.textContent)).toEqual([
        folderText,
        sdcardText,
      ]);
    }
  );

  it("shows progress while scanning and comparing", async () => {
    renderWithMocks([
      pickMock,
      startCompareMock("cmp-1"),
      jobMock("cmp-1", {
        status: "running",
        stage: "scanning",
        total: 0,
        processed: 0,
      }),
      jobMock("cmp-1", {
        status: "running",
        stage: "comparing",
        total: 4,
        processed: 2,
      }),
      jobMock("cmp-1", { entries: compareEntries }),
    ]);

    fireEvent.click(screen.getByRole("button", { name: "Select folder" }));

    expect(await screen.findByText("Scanning files...")).toBeInTheDocument();
    expect(await screen.findByText("Comparing files...")).toBeInTheDocument();
    expect(screen.getByText("2/4")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Compare again/ })
    ).toBeDisabled();
    expect(
      await screen.findByText("Changed files (2/2)", {}, { timeout: 3000 })
    ).toBeInTheDocument();
  });

  it("compares again on request", async () => {
    renderWithMocks([
      pickMock,
      startCompareMock("cmp-1"),
      jobMock("cmp-1", { entries: compareEntries }),
      startCompareMock("cmp-2"),
      jobMock("cmp-2", { entries: [] }),
    ]);
    await pickAndWait();

    fireEvent.click(screen.getByRole("button", { name: /Compare again/ }));

    expect(
      await screen.findByText("The folder matches the SD card")
    ).toBeInTheDocument();
  });

  it("shows progress while applying", async () => {
    renderWithMocks([
      pickMock,
      startCompareMock("cmp-1"),
      jobMock("cmp-1", { entries: compareEntries }),
      applyMock(allPaths),
      jobMock("apply-1", {
        kind: "apply",
        status: "running",
        stage: "applying",
        total: 4,
        processed: 1,
      }),
      jobMock("apply-1", { kind: "apply", filesWritten: 2, filesDeleted: 2 }),
      startCompareMock("cmp-2"),
      jobMock("cmp-2", { entries: [] }),
    ]);
    await pickAndWait();
    await applyAndConfirm(4);

    expect(await screen.findByText("Applying changes...")).toBeInTheDocument();
    expect(screen.getByText("1/4")).toBeInTheDocument();
    expect(
      await screen.findByText(
        "Folder updated: 2 files written, 2 deleted",
        {},
        { timeout: 3000 }
      )
    ).toBeInTheDocument();
  });

  it("lists the files that could not be applied", async () => {
    renderWithMocks([
      pickMock,
      startCompareMock("cmp-1"),
      jobMock("cmp-1", { entries: compareEntries }),
      applyMock(allPaths),
      jobMock("apply-1", {
        kind: "apply",
        filesWritten: 2,
        filesDeleted: 1,
        errors: ["SCRIPTS/old.lua: NotFoundError"],
      }),
      startCompareMock("cmp-2"),
      jobMock("cmp-2", { entries: [] }),
    ]);
    await pickAndWait();
    await applyAndConfirm(4);

    expect(
      await screen.findByText("Some changes could not be applied")
    ).toBeInTheDocument();
    expect(
      screen.getByText("SCRIPTS/old.lua: NotFoundError")
    ).toBeInTheDocument();
  });

  it("reports a failed apply", async () => {
    renderWithMocks([
      pickMock,
      startCompareMock("cmp-1"),
      jobMock("cmp-1", { entries: compareEntries }),
      applyMock(allPaths),
      jobMock("apply-1", {
        kind: "apply",
        status: "failed",
        error: "Disk full",
      }),
      startCompareMock("cmp-2"),
      jobMock("cmp-2", { entries: [] }),
    ]);
    await pickAndWait();
    await applyAndConfirm(4);

    expect(
      await screen.findByText("Error applying changes: Disk full")
    ).toBeInTheDocument();
  });

  it("reports errors from starting a compare, applying, and creating .buddyignore", async () => {
    renderWithMocks([
      pickMock,
      startCompareMock("cmp-1"),
      jobMock("cmp-1", { entries: compareEntries, hasIgnoreFile: false }),
      {
        request: {
          query: createBuddyIgnoreMutation,
          variables: { folderId: "folder-1" },
        },
        error: new Error("Permission denied"),
      },
      {
        request: {
          query: applyFolderChangesMutation,
          variables: { compareJobId: "cmp-1", paths: allPaths },
        },
        error: new Error("Comparison not found"),
      },
      {
        request: {
          query: startFolderCompareMutation,
          variables: { sdcardDirectoryId: "sd-1", folderId: "folder-1" },
        },
        error: new Error("SD Card not found"),
      },
    ]);
    await pickAndWait();

    fireEvent.click(
      screen.getByRole("button", { name: "Create .buddyignore" })
    );
    expect(
      await screen.findByText("Error creating .buddyignore: Permission denied")
    ).toBeInTheDocument();

    await applyAndConfirm(4);
    expect(
      await screen.findByText("Error applying changes: Comparison not found")
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Compare again/ }));
    expect(
      await screen.findByText("Error comparing folder: SD Card not found")
    ).toBeInTheDocument();
  });
});
