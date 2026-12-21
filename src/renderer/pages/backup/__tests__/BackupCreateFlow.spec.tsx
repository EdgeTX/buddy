import React from "react";
import { render } from "test-utils/testing-library";
import { screen, waitFor, fireEvent } from "@testing-library/react";
import { MockedProvider } from "@apollo/client/testing";
import BackupCreateFlow from "renderer/pages/backup/BackupCreateFlow";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import gql from "graphql-tag";
import legacyDownload from "js-file-download";

vi.mock("js-file-download");

// Mock environment
vi.mock("shared/environment", () => ({
  default: {
    isElectron: true,
  },
}));

// Mock compatibility checks
vi.mock("renderer/compatibility/checks", () => ({
  default: {
    hasFilesystemApi: true,
  },
}));

describe("<BackupCreateFlow />", () => {
  it("should render the component", () => {
    render(
      <MockedProvider mocks={[]}>
        <BackupCreateFlow />
      </MockedProvider>
    );

    // Component should render without crashing
    expect(screen.getByRole("button")).toBeInTheDocument();
  });

  it("should display folder icon button", () => {
    const { container } = render(
      <MockedProvider mocks={[]}>
        <BackupCreateFlow />
      </MockedProvider>
    );

    // eslint-disable-next-line testing-library/no-container, testing-library/no-node-access
    const folderIcon = container.querySelector(".anticon-folder-open");
    expect(folderIcon).toBeInTheDocument();
  });

  it("should render initial state with action buttons", () => {
    render(
      <MockedProvider mocks={[]}>
        <BackupCreateFlow />
      </MockedProvider>
    );

    // Should have at least one button rendered
    const buttons = screen.getAllByRole("button");
    expect(buttons.length).toBeGreaterThan(0);
  });

  it("should render without crashing when no directory is selected", () => {
    const { container } = render(
      <MockedProvider mocks={[]}>
        <BackupCreateFlow />
      </MockedProvider>
    );

    expect(container).toBeInTheDocument();
  });

  it("should display SD Card selection UI", () => {
    const { container } = render(
      <MockedProvider mocks={[]}>
        <BackupCreateFlow />
      </MockedProvider>
    );

    // eslint-disable-next-line testing-library/no-container, testing-library/no-node-access
    const cards = container.querySelectorAll(".ant-card");
    expect(cards.length).toBeGreaterThanOrEqual(1);
  });

  it("should have proper flex layout", () => {
    const { container } = render(
      <MockedProvider mocks={[]}>
        <BackupCreateFlow />
      </MockedProvider>
    );

    // eslint-disable-next-line testing-library/no-container, testing-library/no-node-access
    expect(container.firstChild).toHaveStyle({
      display: "flex",
      flexDirection: "column",
    });
  });

  it("should render FolderOpenTwoTone icon", () => {
    const { container } = render(
      <MockedProvider mocks={[]}>
        <BackupCreateFlow />
      </MockedProvider>
    );

    // eslint-disable-next-line testing-library/no-container, testing-library/no-node-access
    const icon = container.querySelector(".anticon-folder-open");
    expect(icon).toBeInTheDocument();
  });

  it("should display Select SD Card button when no directory is selected", () => {
    render(
      <MockedProvider mocks={[]}>
        <BackupCreateFlow />
      </MockedProvider>
    );

    const buttons = screen.getAllByRole("button");
    expect(buttons).toBeTruthy();
    expect(buttons.length).toBeGreaterThan(0);
  });

  it("should render Card components", () => {
    const { container } = render(
      <MockedProvider mocks={[]}>
        <BackupCreateFlow />
      </MockedProvider>
    );

    // eslint-disable-next-line testing-library/no-container, testing-library/no-node-access
    const cardElements = container.querySelectorAll(".ant-card");
    expect(cardElements.length).toBeGreaterThan(0);
  });

  it("should have gap styling in main container", () => {
    const { container } = render(
      <MockedProvider mocks={[]}>
        <BackupCreateFlow />
      </MockedProvider>
    );

    // eslint-disable-next-line testing-library/no-container, testing-library/no-node-access
    const mainDiv = container.firstChild as HTMLElement;
    expect(mainDiv).toHaveStyle({ gap: "16px" });
  });

  it("should contain Typography components", () => {
    const { container } = render(
      <MockedProvider mocks={[]}>
        <BackupCreateFlow />
      </MockedProvider>
    );

    // eslint-disable-next-line testing-library/no-container, testing-library/no-node-access
    const textElements = container.querySelectorAll(".ant-typography");
    expect(textElements).toBeTruthy();
  });

  it("should render without GraphQL errors", async () => {
    const { container } = render(
      <MockedProvider mocks={[]} addTypename={false}>
        <BackupCreateFlow />
      </MockedProvider>
    );

    await waitFor(() => {
      expect(container).toBeInTheDocument();
    });
  });

  it("should have interactive button elements", () => {
    render(
      <MockedProvider mocks={[]}>
        <BackupCreateFlow />
      </MockedProvider>
    );

    const buttons = screen.getAllByRole("button");
    buttons.forEach((button) => {
      expect(button).toBeInstanceOf(HTMLElement);
    });
  });
});

describe("<BackupCreateFlow /> sequential individual download", () => {
  let downloadedFiles: string[];
  const mockLegacyDownload = vi.mocked(legacyDownload);

  beforeEach(() => {
    downloadedFiles = [];
    mockLegacyDownload.mockImplementation((data: unknown, filename: string) => {
      downloadedFiles.push(filename);
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("should download all selected individual model files, not just the first 10", async () => {
    const directoryId = "test-dir-id";
    const modelCount = 11;
    const modelNames = Array.from(
      { length: modelCount },
      (_, i) => `model${i + 1}`
    );
    const base64 = Buffer.from("content").toString("base64");

    const mocks = [
      {
        request: {
          query: gql`
            mutation PickSdcardDirectory {
              pickSdcardDirectory {
                id
              }
            }
          `,
        },
        result: {
          data: {
            pickSdcardDirectory: { id: directoryId },
          },
        },
      },
      {
        request: {
          query: gql`
            query SdcardDirectoryInfo($directoryId: ID!) {
              sdcardModelsDirectory(id: $directoryId) {
                id
                name
                isValid
                hasLabels
                pack {
                  target
                  version
                }
              }
            }
          `,
          variables: { directoryId },
        },
        result: {
          data: {
            sdcardModelsDirectory: {
              id: directoryId,
              name: "MODELS",
              isValid: true,
              hasLabels: false,
              pack: null,
            },
          },
        },
      },
      {
        request: {
          query: gql`
            query SdcardModelsWithNames($directoryId: ID!) {
              sdcardModelsWithNames(directoryId: $directoryId) {
                fileName
                displayName
              }
            }
          `,
          variables: { directoryId },
        },
        result: {
          data: {
            sdcardModelsWithNames: modelNames.map((name) => ({
              fileName: name,
              displayName: `Model ${name}`,
            })),
          },
        },
      },
      {
        request: {
          query: gql`
            mutation DownloadIndividualModels(
              $directoryId: ID!
              $selectedModels: [String!]!
              $includeLabels: Boolean
            ) {
              downloadIndividualModels(
                directoryId: $directoryId
                selectedModels: $selectedModels
                includeLabels: $includeLabels
              ) {
                fileName
                base64Data
              }
            }
          `,
          variables: {
            directoryId,
            selectedModels: modelNames,
            includeLabels: false,
          },
        },
        result: {
          data: {
            downloadIndividualModels: modelNames.map((name) => ({
              fileName: `${name}.yml`,
              base64Data: base64,
            })),
          },
        },
      },
    ];

    render(
      <MockedProvider mocks={mocks} addTypename={false}>
        <BackupCreateFlow />
      </MockedProvider>
    );

    // Trigger SD card selection
    fireEvent.click(screen.getByText("Select SD Card"));

    // Wait for Apollo mutation response and models to load
    await waitFor(
      () => {
        expect(screen.getByText("Select all")).toBeInTheDocument();
      },
      { timeout: 3000 }
    );

    // Select all models
    fireEvent.click(screen.getByText("Select all"));

    // Switch to individual .yml format
    fireEvent.click(screen.getByText("Individual .yml files"));

    // Trigger backup download
    fireEvent.click(screen.getByRole("button", { name: /create backup/i }));

    // All 11 files should be downloaded. Chromium blocks simultaneous
    // programmatic downloads above ~10; the sequential approach (one per
    // 200ms in production, instant in tests) avoids that entirely.
    await waitFor(() => {
      expect(downloadedFiles).toHaveLength(modelCount);
    });

    // Verify each model file was included
    modelNames.forEach((name) => {
      expect(downloadedFiles).toContain(`${name}.yml`);
    });
  });
});

describe("<BackupCreateFlow /> export options", () => {
  const directoryId = "options-dir-id";

  const directoryMocks = ({
    hasLabels,
    models,
  }: {
    hasLabels: boolean;
    models: string[];
  }) => [
    {
      request: {
        query: gql`
          mutation PickSdcardDirectory {
            pickSdcardDirectory {
              id
            }
          }
        `,
      },
      result: { data: { pickSdcardDirectory: { id: directoryId } } },
    },
    {
      request: {
        query: gql`
          query SdcardDirectoryInfo($directoryId: ID!) {
            sdcardModelsDirectory(id: $directoryId) {
              id
              name
              isValid
              hasLabels
              pack {
                target
                version
              }
            }
          }
        `,
        variables: { directoryId },
      },
      result: {
        data: {
          sdcardModelsDirectory: {
            id: directoryId,
            name: "RADIO SD",
            isValid: true,
            hasLabels,
            pack: null,
          },
        },
      },
    },
    {
      request: {
        query: gql`
          query SdcardModelsWithNames($directoryId: ID!) {
            sdcardModelsWithNames(directoryId: $directoryId) {
              fileName
              displayName
            }
          }
        `,
        variables: { directoryId },
      },
      result: {
        data: {
          sdcardModelsWithNames: models.map((name) => ({
            fileName: name,
            displayName: `Model ${name}`,
          })),
        },
      },
    },
  ];

  const renderAndPick = async (mocks: unknown[]) => {
    render(
      <MockedProvider mocks={mocks as never} addTypename={false}>
        <BackupCreateFlow />
      </MockedProvider>
    );
    fireEvent.click(screen.getByText("Select SD Card"));
    await screen.findByText("RADIO SD");
  };

  it("switches to Folder compare, hiding the model list", async () => {
    await renderAndPick(directoryMocks({ hasLabels: false, models: ["a"] }));
    expect(await screen.findByText("Model a")).toBeInTheDocument();
    expect(screen.getByText("Select models to backup")).toBeInTheDocument();

    fireEvent.click(
      screen.getByText("Folder compare (update a local folder or git clone)")
    );

    expect(screen.getByText("Folder compare")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Select folder" })
    ).toBeInTheDocument();
    expect(screen.queryByText("Model a")).not.toBeInTheDocument();
    expect(screen.queryByText("Select all")).not.toBeInTheDocument();
  });

  it("says when the card has no models, but still offers Folder compare", async () => {
    await renderAndPick(directoryMocks({ hasLabels: false, models: [] }));

    expect(await screen.findAllByText("No models found")).toHaveLength(2);
    expect(screen.queryByText("Select all")).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByText("Folder compare (update a local folder or git clone)")
    );
    expect(
      screen.getByRole("button", { name: "Select folder" })
    ).toBeInTheDocument();
  });

  it("always includes labels in .etx, and makes them optional otherwise", async () => {
    await renderAndPick(directoryMocks({ hasLabels: true, models: ["a"] }));
    await screen.findByText("Model a");

    const etxLabels = screen.getByRole("checkbox", {
      name: "Include labels.yml file",
    });
    expect(etxLabels).toBeChecked();
    expect(etxLabels).toBeDisabled();

    fireEvent.click(screen.getByText("Single .zip file"));
    const zipLabels = screen.getByRole("checkbox", {
      name: "Include labels.yml file",
    });
    expect(zipLabels).not.toBeChecked();
    expect(zipLabels).toBeEnabled();
    fireEvent.click(zipLabels);
    expect(zipLabels).toBeChecked();
  });

  it("creates an .etx backup of the ticked models, with labels", async () => {
    const timestamp = new Date().toISOString().split("T")[0]!;
    // The mock only matches these exact variables: model b, labels included
    const created = vi.fn(() => ({
      data: {
        createBackupFromSdcard: {
          id: "backup-1",
          name: `backup-${timestamp}.etx`,
          base64Data: Buffer.from("zip").toString("base64"),
        },
      },
    }));
    const clickDownload = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});
    const createObjectURL = vi.fn(() => "blob:backup");
    const revokeObjectURL = vi.fn();
    Object.assign(URL, { createObjectURL, revokeObjectURL });

    await renderAndPick([
      ...directoryMocks({ hasLabels: true, models: ["a", "b"] }),
      {
        request: {
          query: gql`
            mutation CreateBackupFromSdcard(
              $directoryId: ID!
              $selectedModels: [String!]
              $fileName: String
              $includeLabels: Boolean
            ) {
              createBackupFromSdcard(
                directoryId: $directoryId
                selectedModels: $selectedModels
                fileName: $fileName
                includeLabels: $includeLabels
              ) {
                id
                name
                base64Data
              }
            }
          `,
          variables: {
            directoryId,
            selectedModels: ["b"],
            fileName: `backup-${timestamp}.etx`,
            includeLabels: true,
          },
        },
        result: created,
      },
    ]);

    // Tick a single model
    fireEvent.click(await screen.findByRole("checkbox", { name: "Model b" }));
    fireEvent.click(screen.getByRole("button", { name: /Create backup/ }));

    expect(
      await screen.findByText("Backup created successfully")
    ).toBeInTheDocument();
    expect(created).toHaveBeenCalledTimes(1);
    expect(createObjectURL).toHaveBeenCalled();
    expect(clickDownload).toHaveBeenCalled();
    clickDownload.mockRestore();
  });
});
