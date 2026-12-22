import {
  FolderOpenTwoTone,
  DownloadOutlined,
  CheckCircleOutlined,
} from "@ant-design/icons";
import {
  Button,
  Tooltip,
  message,
  Card,
  List,
  Checkbox,
  Typography,
  Progress,
  Radio,
  Space,
} from "antd";
import type { RadioChangeEvent } from "antd";
import React, { useState } from "react";
import { useMutation, useQuery } from "@apollo/client";
import { gql } from "renderer/__generated__/gql";
import environment from "shared/environment";
import checks from "renderer/compatibility/checks";
import { useTranslation } from "react-i18next";
import legacyDownload from "js-file-download";
import { delay } from "shared/tools";
import FolderCompare from "./FolderCompare";

const notAvailable = !environment.isElectron && !checks.hasFilesystemApi;

type ModelInfo = {
  fileName: string;
  displayName: string;
};

const BackupCreateFlow: React.FC = () => {
  const { t } = useTranslation("backup");

  const [directory, setDirectory] = useState<string | null>(null);
  const [selectedModels, setSelectedModels] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);
  const [progress, setProgress] = useState(0);
  const [downloadFormat, setDownloadFormat] = useState<
    "etx" | "zip" | "individual" | "folder"
  >("etx");
  const [includeLabels, setIncludeLabels] = useState(false);

  const [selectDirectory] = useMutation(
    gql(/* GraphQL */ `
      mutation PickSdcardDirectory {
        pickSdcardDirectory {
          id
        }
      }
    `)
  );

  const [createBackup] = useMutation(
    gql(/* GraphQL */ `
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
    `)
  );

  const [downloadIndividualModels] = useMutation(
    gql(/* GraphQL */ `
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
    `)
  );

  const { data: directoryInfo } = useQuery(
    gql(/* GraphQL */ `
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
    `),
    {
      variables: {
        directoryId: directory ?? "",
      },
      skip: !directory,
      fetchPolicy: "cache-and-network",
    }
  );

  const { data: modelsData } = useQuery(
    gql(/* GraphQL */ `
      query SdcardModelsWithNames($directoryId: ID!) {
        sdcardModelsWithNames(directoryId: $directoryId) {
          fileName
          displayName
        }
      }
    `),
    {
      variables: {
        directoryId: directory ?? "",
      },
      skip: !directory,
      fetchPolicy: "cache-and-network",
    }
  );

  const directoryData = directoryInfo?.sdcardModelsDirectory;
  const availableModels: ModelInfo[] = (modelsData?.sdcardModelsWithNames ??
    []) as ModelInfo[];

  const handleSelectDirectory = (): void => {
    void selectDirectory().then((result) => {
      if (result.data?.pickSdcardDirectory) {
        const pickedDirectoryData = result.data.pickSdcardDirectory;
        setDirectory(pickedDirectoryData.id);
        void message.success(t(`SD Card selected successfully`));
      }
    });
  };

  const handleSelectAll = (checked: boolean): void => {
    if (checked) {
      setSelectedModels(availableModels.map((m: ModelInfo) => m.fileName));
    } else {
      setSelectedModels([]);
    }
  };

  const handleModelToggle = (fileName: string, checked: boolean): void => {
    if (checked) {
      setSelectedModels([...selectedModels, fileName]);
    } else {
      setSelectedModels(selectedModels.filter((m) => m !== fileName));
    }
  };

  const handleCreateBackup = (): void => {
    if (!directory) {
      void message.error(t(`Please select SD Card first`));
      return;
    }

    if (selectedModels.length === 0) {
      void message.error(t(`Please select at least one model`));
      return;
    }

    setCreating(true);
    setProgress(0);

    const isoString = new Date().toISOString();
    const timestamp = isoString.replace(/[:.]/g, "-").split("T")[0]!;

    // Simulate progress
    const interval = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 90) {
          clearInterval(interval);
          return prev;
        }
        return prev + 10;
      });
    }, 200);

    if (downloadFormat === "individual") {
      // Download individual files
      void downloadIndividualModels({
        variables: {
          directoryId: directory,
          selectedModels,
          includeLabels,
        },
      })
        .then(async (result) => {
          clearInterval(interval);
          setProgress(100);

          if (result.data?.downloadIndividualModels) {
            const files = result.data.downloadIndividualModels as {
              fileName: string;
              base64Data: string;
            }[];

            // Trigger downloads sequentially with a 200ms gap between each.
            // Chromium blocks programmatic downloads when more than ~10 are
            // fired simultaneously; a sequential approach avoids that entirely.
            // eslint-disable-next-line no-restricted-syntax
            for (const file of files) {
              legacyDownload(
                Buffer.from(file.base64Data, "base64"),
                file.fileName,
                "application/octet-stream"
              );
              // eslint-disable-next-line no-await-in-loop
              await delay(process.env.NODE_ENV === "test" ? 1 : 200);
            }

            void message.success(
              t(`{{count}} files downloaded`, { count: files.length })
            );

            setTimeout(() => {
              setCreating(false);
              setProgress(0);
              setSelectedModels([]);
            }, 1000);
          }
        })
        .catch((e: Error) => {
          clearInterval(interval);
          void message.error(`${t(`Error creating backup`)}: ${e.message}`);
          setCreating(false);
          setProgress(0);
        });
    } else {
      // Download as .etx or .zip
      const extension = downloadFormat === "etx" ? "etx" : "zip";
      const fileName = `backup-${timestamp}.${extension}`;

      // For .etx format, always include labels when the radio has them (Companion compatibility)
      const hasLabels = (directoryData as { hasLabels?: boolean } | undefined)
        ?.hasLabels;
      const effectiveIncludeLabels =
        downloadFormat === "etx" && hasLabels ? true : includeLabels;

      void createBackup({
        variables: {
          directoryId: directory,
          selectedModels,
          fileName,
          includeLabels: effectiveIncludeLabels,
        },
      })
        .then((result) => {
          clearInterval(interval);
          setProgress(100);

          if (result.data?.createBackupFromSdcard) {
            const { base64Data, name } = result.data.createBackupFromSdcard;

            // Download the file
            const blob = new Blob([Buffer.from(base64Data, "base64")], {
              type: "application/octet-stream",
            });
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = url;
            link.download = name;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);

            void message.success(t(`Backup created successfully`));

            setTimeout(() => {
              setCreating(false);
              setProgress(0);
              setSelectedModels([]);
            }, 1000);
          }
        })
        .catch((e: Error) => {
          clearInterval(interval);
          void message.error(`${t(`Error creating backup`)}: ${e.message}`);
          setCreating(false);
          setProgress(0);
        });
    }
  };

  const sdCardSelectionArea = (
    <Card size="small">
      <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
        {!directory ? (
          <>
            <FolderOpenTwoTone
              style={{
                fontSize: "32px",
                opacity: notAvailable ? "0.2" : undefined,
              }}
            />
            <div style={{ flex: 1 }}>
              <Typography.Text strong>{t(`SD Card`)}</Typography.Text>
              <div>
                <Typography.Text type="secondary" style={{ fontSize: "12px" }}>
                  {t(`Select your SD Card to create a backup`)}
                </Typography.Text>
              </div>
            </div>
            <Tooltip
              trigger={notAvailable ? ["hover", "click"] : []}
              placement="left"
              title={t(`This feature is not supported by your browser`)}
            >
              <Button
                type="primary"
                disabled={notAvailable || creating}
                onClick={handleSelectDirectory}
              >
                {t(`Select SD Card`)}
              </Button>
            </Tooltip>
          </>
        ) : (
          <>
            <CheckCircleOutlined
              style={{
                fontSize: "32px",
                color: "#52c41a",
              }}
            />
            <div style={{ flex: 1 }}>
              <Typography.Text strong>
                {directoryData?.name ?? t(`SD Card`)}
              </Typography.Text>
              <div>
                <Typography.Text type="secondary" style={{ fontSize: "12px" }}>
                  {availableModels.length > 0
                    ? `${availableModels.length} ${t(`models available`)}`
                    : t(`No models found`)}
                </Typography.Text>
              </div>
            </div>
            <Button
              size="small"
              disabled={creating}
              onClick={handleSelectDirectory}
            >
              {t(`Change`)}
            </Button>
          </>
        )}
      </div>
    </Card>
  );

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "16px",
        width: "100%",
        padding: "8px 0",
      }}
    >
      {sdCardSelectionArea}

      {directory && (
        <Card
          style={{ width: "100%" }}
          title={
            downloadFormat === "folder"
              ? t(`Folder compare`)
              : t(`Select models to backup`)
          }
        >
          <div style={{ marginBottom: "16px" }}>
            <Typography.Text strong>{t(`Export format`)}</Typography.Text>
            <Radio.Group
              value={downloadFormat}
              onChange={(e: RadioChangeEvent) => {
                const value = e.target.value as
                  | "etx"
                  | "zip"
                  | "individual"
                  | "folder";
                setDownloadFormat(value);
              }}
              style={{ display: "block", marginTop: "8px" }}
            >
              <Space direction="vertical">
                <Radio value="etx">
                  {t(`Single .etx file (EdgeTX backup)`)}
                </Radio>
                <Radio value="zip">{t(`Single .zip file`)}</Radio>
                <Radio value="individual">{t(`Individual .yml files`)}</Radio>
                <Radio value="folder">
                  {t(`Folder compare (update a local folder or git clone)`)}
                </Radio>
              </Space>
            </Radio.Group>
          </div>

          {downloadFormat === "folder" && (
            <FolderCompare sdcardDirectoryId={directory} />
          )}
          {downloadFormat !== "folder" && availableModels.length === 0 && (
            <Typography.Text type="secondary">
              {t(`No models found`)}
            </Typography.Text>
          )}
          {downloadFormat !== "folder" && availableModels.length > 0 && (
            <>
              <div style={{ marginBottom: "16px" }}>
                <Checkbox
                  checked={
                    selectedModels.length === availableModels.length &&
                    availableModels.length > 0
                  }
                  indeterminate={
                    selectedModels.length > 0 &&
                    selectedModels.length < availableModels.length
                  }
                  onChange={(e) => handleSelectAll(e.target.checked)}
                >
                  {t(`Select all`)}
                </Checkbox>
              </div>

              <List
                bordered
                style={{ maxHeight: "300px", overflowY: "auto" }}
                dataSource={availableModels}
                renderItem={(model: ModelInfo) => (
                  <List.Item>
                    <Checkbox
                      checked={selectedModels.includes(model.fileName)}
                      onChange={(e) =>
                        handleModelToggle(model.fileName, e.target.checked)
                      }
                    >
                      {model.displayName}
                    </Checkbox>
                  </List.Item>
                )}
              />

              {(directoryData as { hasLabels?: boolean } | undefined)
                ?.hasLabels && (
                <div style={{ marginTop: "16px" }}>
                  {downloadFormat === "etx" ? (
                    <Tooltip
                      title={t(
                        "labels.yml is always included in .etx backups for Companion compatibility"
                      )}
                    >
                      <Checkbox checked disabled>
                        {t(`Include labels.yml file`)}
                      </Checkbox>
                    </Tooltip>
                  ) : (
                    <Checkbox
                      checked={includeLabels}
                      onChange={(e) => setIncludeLabels(e.target.checked)}
                    >
                      {t(`Include labels.yml file`)}
                    </Checkbox>
                  )}
                </div>
              )}

              <div style={{ marginTop: "16px" }}>
                <Button
                  type="primary"
                  icon={<DownloadOutlined />}
                  onClick={handleCreateBackup}
                  disabled={selectedModels.length === 0 || creating}
                  loading={creating}
                  block
                >
                  {t(`Create backup`)} ({selectedModels.length} {t(`models`)})
                </Button>
              </div>

              {creating && (
                <div style={{ marginTop: "16px" }}>
                  <Typography.Text>{t(`Creating backup...`)}</Typography.Text>
                  <Progress percent={progress} status="active" />
                </div>
              )}
            </>
          )}
        </Card>
      )}
    </div>
  );
};

export default BackupCreateFlow;
