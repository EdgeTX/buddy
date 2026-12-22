import {
  CheckCircleOutlined,
  FolderOpenTwoTone,
  ReloadOutlined,
  SwapOutlined,
  SyncOutlined,
} from "@ant-design/icons";
import {
  Alert,
  Button,
  Card,
  Checkbox,
  List,
  Modal,
  Progress,
  Space,
  Tag,
  Typography,
  message,
} from "antd";
import React, { useEffect, useMemo, useState } from "react";
import { useLazyQuery, useMutation, useQuery } from "@apollo/client";
import { gql } from "renderer/__generated__/gql";
import { useTranslation } from "react-i18next";
import DiffViewerModal from "./DiffViewerModal";

type Entry = {
  path: string;
  status: string;
  size: number;
};

type Job = {
  id: string;
  kind: string;
  status: string;
  stage: string;
  processed: number;
  total: number;
  error?: string | null;
  folderLooksLikeBackup: boolean;
  hasIgnoreFile: boolean;
  filesWritten: number;
  filesDeleted: number;
  errors: string[];
  entries: Entry[];
};

const POLL_INTERVAL = 300;

export const folderSyncJobQuery = gql(/* GraphQL */ `
  query FolderSyncJob($id: ID!) {
    folderSyncJob(id: $id) {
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
    }
  }
`);

export const pickLocalFolderMutation = gql(/* GraphQL */ `
  mutation PickLocalFolder {
    pickLocalFolder {
      id
      name
    }
  }
`);

export const startFolderCompareMutation = gql(/* GraphQL */ `
  mutation StartFolderCompare($sdcardDirectoryId: ID!, $folderId: ID!) {
    startFolderCompare(
      sdcardDirectoryId: $sdcardDirectoryId
      folderId: $folderId
    ) {
      id
    }
  }
`);

export const createBuddyIgnoreMutation = gql(/* GraphQL */ `
  mutation CreateBuddyIgnore($folderId: ID!) {
    createBuddyIgnore(folderId: $folderId)
  }
`);

export const applyFolderChangesMutation = gql(/* GraphQL */ `
  mutation ApplyFolderChanges($compareJobId: ID!, $paths: [String!]!) {
    applyFolderChanges(compareJobId: $compareJobId, paths: $paths) {
      id
    }
  }
`);

export const folderSyncFileContentsQuery = gql(/* GraphQL */ `
  query FolderSyncFileContents($compareJobId: ID!, $path: String!) {
    folderSyncFileContents(compareJobId: $compareJobId, path: $path) {
      sdcardContent
      folderContent
    }
  }
`);

const formatSize = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
};

const useFolderSyncJob = (id: string | null): Job | undefined => {
  const { data, startPolling, stopPolling } = useQuery(folderSyncJobQuery, {
    variables: { id: id ?? "" },
    skip: !id,
    fetchPolicy: "network-only",
    notifyOnNetworkStatusChange: true,
  });

  const job = (data?.folderSyncJob ?? undefined) as Job | undefined;
  const running = !!id && (!job || job.status === "running");

  useEffect(() => {
    if (running) {
      startPolling(POLL_INTERVAL);
    } else {
      stopPolling();
    }
    return () => stopPolling();
  }, [running, startPolling, stopPolling]);

  return job?.id === id ? job : undefined;
};

type EntryListProps = {
  title: string;
  entries: Entry[];
  selected: Set<string>;
  disabled: boolean;
  onToggle: (paths: string[], checked: boolean) => void;
  onViewDiff: (entry: Entry) => void;
};

const EntryList: React.FC<EntryListProps> = ({
  title,
  entries,
  selected,
  disabled,
  onToggle,
  onViewDiff,
}) => {
  const { t } = useTranslation("backup");
  const selectedCount = entries.filter((e) => selected.has(e.path)).length;

  if (entries.length === 0) {
    return null;
  }

  return (
    <div>
      <Checkbox
        checked={selectedCount === entries.length}
        indeterminate={selectedCount > 0 && selectedCount < entries.length}
        disabled={disabled}
        onChange={(e) =>
          onToggle(
            entries.map((entry) => entry.path),
            e.target.checked
          )
        }
      >
        <Typography.Text strong>
          {title} ({selectedCount}/{entries.length})
        </Typography.Text>
      </Checkbox>
      <List
        size="small"
        bordered
        style={{ maxHeight: "300px", overflowY: "auto", marginTop: "8px" }}
        dataSource={entries}
        renderItem={(entry) => (
          <List.Item
            actions={[
              <Typography.Text
                key="size"
                type="secondary"
                style={{ fontSize: "12px" }}
              >
                {formatSize(entry.size)}
              </Typography.Text>,
              <Button
                key="diff"
                size="small"
                type="link"
                icon={<SwapOutlined />}
                onClick={() => onViewDiff(entry)}
              >
                {t(`View`)}
              </Button>,
            ]}
          >
            <Checkbox
              checked={selected.has(entry.path)}
              disabled={disabled}
              onChange={(e) => onToggle([entry.path], e.target.checked)}
            >
              <Typography.Text code style={{ wordBreak: "break-all" }}>
                {entry.path}
              </Typography.Text>{" "}
              {entry.status === "added" && <Tag color="green">{t(`New`)}</Tag>}
              {entry.status === "modified" && (
                <Tag color="blue">{t(`Modified`)}</Tag>
              )}
              {entry.status === "deleted" && (
                <Tag color="red">{t(`Deleted`)}</Tag>
              )}
            </Checkbox>
          </List.Item>
        )}
      />
    </div>
  );
};

type Props = {
  sdcardDirectoryId: string;
};

const FolderCompare: React.FC<Props> = ({ sdcardDirectoryId }) => {
  const { t } = useTranslation("backup");
  const [folder, setFolder] = useState<{ id: string; name: string } | null>(
    null
  );
  const [compareJobId, setCompareJobId] = useState<string | null>(null);
  const [applyJobId, setApplyJobId] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [diffEntry, setDiffEntry] = useState<Entry | null>(null);

  const compareJob = useFolderSyncJob(compareJobId);
  const applyJob = useFolderSyncJob(applyJobId);

  const [pickFolder] = useMutation(pickLocalFolderMutation);

  const [startCompare] = useMutation(startFolderCompareMutation);

  const [applyChanges] = useMutation(applyFolderChangesMutation);

  const [createBuddyIgnore, { loading: creatingIgnoreFile }] = useMutation(
    createBuddyIgnoreMutation
  );

  const handleCreateIgnoreFile = (): void => {
    if (!folder) return;
    void createBuddyIgnore({ variables: { folderId: folder.id } })
      .then(() => {
        void message.success(t(`Created .buddyignore in the folder`));
        runCompare(folder.id);
      })
      .catch((e: Error) => {
        void message.error(`${t(`Error creating .buddyignore`)}: ${e.message}`);
      });
  };

  const [loadContents, { data: contentsData, loading: contentsLoading }] =
    useLazyQuery(folderSyncFileContentsQuery, { fetchPolicy: "network-only" });

  const runCompare = (folderId: string): void => {
    setApplyJobId(null);
    setSelected(new Set());
    void startCompare({
      variables: { sdcardDirectoryId, folderId },
    })
      .then((result) => {
        setCompareJobId(result.data?.startFolderCompare.id ?? null);
      })
      .catch((e: Error) => {
        void message.error(`${t(`Error comparing folder`)}: ${e.message}`);
      });
  };

  // Start over when the SD card changes
  useEffect(() => {
    setCompareJobId(null);
    setApplyJobId(null);
    setSelected(new Set());
  }, [sdcardDirectoryId]);

  const entries = useMemo(
    () => (compareJob?.status === "completed" ? compareJob.entries : []),
    [compareJob]
  );

  // Everything starts checked
  useEffect(() => {
    setSelected(new Set(entries.map((entry) => entry.path)));
  }, [entries]);

  const changedEntries = entries.filter((e) => e.status !== "deleted");
  const deletedEntries = entries.filter((e) => e.status === "deleted");

  const comparing = !!compareJobId && compareJob?.status !== "completed";
  const applying = !!applyJobId && applyJob?.status === "running";
  const busy = (comparing && compareJob?.status !== "failed") || applying;

  // Once applied, report and compare again so the lists reflect the folder
  useEffect(() => {
    if (!applyJob || applyJob.status === "running" || !folder) {
      return;
    }
    if (applyJob.status === "failed") {
      void message.error(
        `${t(`Error applying changes`)}: ${applyJob.error ?? ""}`
      );
    } else if (applyJob.errors.length > 0) {
      Modal.error({
        title: t(`Some changes could not be applied`),
        content: (
          <ul>
            {applyJob.errors.map((error) => (
              <li key={error}>{error}</li>
            ))}
          </ul>
        ),
      });
    } else {
      void message.success(
        t(`Folder updated: {{written}} files written, {{deleted}} deleted`, {
          written: applyJob.filesWritten,
          deleted: applyJob.filesDeleted,
        })
      );
    }
    runCompare(folder.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [applyJob?.status]);

  const handlePickFolder = (): void => {
    void pickFolder().then((result) => {
      const picked = result.data?.pickLocalFolder;
      if (picked) {
        setFolder(picked);
        runCompare(picked.id);
      }
    });
  };

  const handleToggle = (paths: string[], checked: boolean): void => {
    setSelected((previous) => {
      const next = new Set(previous);
      paths.forEach((p) => (checked ? next.add(p) : next.delete(p)));
      return next;
    });
  };

  const handleViewDiff = (entry: Entry): void => {
    if (!compareJobId) return;
    setDiffEntry(entry);
    void loadContents({ variables: { compareJobId, path: entry.path } });
  };

  const selectedChanged = changedEntries.filter((e) => selected.has(e.path));
  const selectedDeleted = deletedEntries.filter((e) => selected.has(e.path));

  const handleApply = (): void => {
    if (!compareJobId || !folder) return;
    Modal.confirm({
      title: t(`Apply changes to folder?`),
      content: (
        <>
          <Typography.Paragraph>
            {t(
              `In "{{folder}}", {{written}} files will be written from the SD card and {{deleted}} files will be deleted.`,
              {
                folder: folder.name,
                written: selectedChanged.length,
                deleted: selectedDeleted.length,
              }
            )}
          </Typography.Paragraph>
          <Typography.Paragraph type="secondary">
            {t(`The SD card is not changed.`)}
          </Typography.Paragraph>
        </>
      ),
      okText: t(`Apply changes`),
      okButtonProps: { danger: selectedDeleted.length > 0 },
      onOk: () =>
        applyChanges({
          variables: {
            compareJobId,
            paths: [...selectedChanged, ...selectedDeleted].map((e) => e.path),
          },
        })
          .then((result) => {
            setApplyJobId(result.data?.applyFolderChanges.id ?? null);
          })
          .catch((e: Error) => {
            void message.error(`${t(`Error applying changes`)}: ${e.message}`);
          }),
    });
  };

  const progressJob = applying ? applyJob : compareJob;
  const progressPercent =
    progressJob && progressJob.total > 0
      ? Math.floor((progressJob.processed / progressJob.total) * 100)
      : 0;

  const contents = contentsData?.folderSyncFileContents;

  return (
    <Space direction="vertical" style={{ width: "100%" }} size="middle">
      <Typography.Paragraph type="secondary" style={{ marginBottom: 0 }}>
        {t(
          `Compares the whole SD card with a folder laid out like the card, such as a git clone, and copies the differences into the folder. Hidden files and folders, such as .git, are ignored, as are paths listed in a .buddyignore file at the top of the folder.`
        )}
      </Typography.Paragraph>

      <Card size="small">
        <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
          {folder ? (
            <CheckCircleOutlined
              style={{ fontSize: "32px", color: "#52c41a" }}
            />
          ) : (
            <FolderOpenTwoTone style={{ fontSize: "32px" }} />
          )}
          <div style={{ flex: 1, minWidth: 0 }}>
            <Typography.Text strong>
              {folder?.name ?? t(`Folder`)}
            </Typography.Text>
            <div>
              <Typography.Text type="secondary" style={{ fontSize: "12px" }}>
                {folder
                  ? t(`Folder to update`)
                  : t(`Select the folder to compare with the SD card`)}
              </Typography.Text>
            </div>
          </div>
          {folder && (
            <Button
              size="small"
              icon={<ReloadOutlined />}
              disabled={busy}
              onClick={() => runCompare(folder.id)}
            >
              {t(`Compare again`)}
            </Button>
          )}
          <Button
            type={folder ? "default" : "primary"}
            size={folder ? "small" : "middle"}
            disabled={busy}
            onClick={handlePickFolder}
          >
            {folder ? t(`Change`) : t(`Select folder`)}
          </Button>
        </div>
      </Card>

      {busy && (
        <div>
          <Typography.Text>
            {applying && t(`Applying changes...`)}
            {!applying &&
              (compareJob?.stage === "comparing"
                ? t(`Comparing files...`)
                : t(`Scanning files...`))}
          </Typography.Text>
          <Progress
            percent={progressPercent}
            status="active"
            format={() =>
              progressJob && progressJob.total > 0
                ? `${progressJob.processed}/${progressJob.total}`
                : ""
            }
          />
        </div>
      )}

      {compareJob?.status === "failed" && (
        <Alert
          type="error"
          showIcon
          message={t(`Comparison failed`)}
          description={compareJob.error}
        />
      )}

      {compareJob?.status === "completed" && !applying && (
        <>
          {compareJob.hasIgnoreFile ? (
            <Typography.Text type="secondary">
              {t(`Skipping paths listed in the folder's .buddyignore file.`)}
            </Typography.Text>
          ) : (
            <Space wrap>
              <Typography.Text type="secondary">
                {t(
                  `No .buddyignore in this folder. Create one to leave README, LICENSE and the radio's flight logs (LOGS folder) alone.`
                )}
              </Typography.Text>
              <Button
                size="small"
                loading={creatingIgnoreFile}
                disabled={busy}
                onClick={handleCreateIgnoreFile}
              >
                {t(`Create .buddyignore`)}
              </Button>
            </Space>
          )}
          {!compareJob.folderLooksLikeBackup && (
            <Alert
              type="warning"
              showIcon
              message={t(`This folder does not look like a copy of an SD card`)}
              description={t(
                `It has no MODELS or RADIO folder. Every file in it that is not on the SD card is listed for deletion: check the lists before applying.`
              )}
            />
          )}

          {entries.length === 0 ? (
            <Alert
              type="success"
              showIcon
              message={t(`The folder matches the SD card`)}
            />
          ) : (
            <>
              <EntryList
                title={t(`Changed files`)}
                entries={changedEntries}
                selected={selected}
                disabled={busy}
                onToggle={handleToggle}
                onViewDiff={handleViewDiff}
              />
              <EntryList
                title={t(`Deleted files`)}
                entries={deletedEntries}
                selected={selected}
                disabled={busy}
                onToggle={handleToggle}
                onViewDiff={handleViewDiff}
              />
              <Button
                type="primary"
                icon={<SyncOutlined />}
                block
                disabled={
                  busy || selectedChanged.length + selectedDeleted.length === 0
                }
                onClick={handleApply}
              >
                {t(`Apply Changes`)} (
                {selectedChanged.length + selectedDeleted.length})
              </Button>
            </>
          )}
        </>
      )}

      {diffEntry && (
        <DiffViewerModal
          visible
          title={t(`Compare file`)}
          modelName={diffEntry.path}
          existingLabel={t(`In folder`)}
          backupLabel={t(`On SD card`)}
          existingContent={
            contentsLoading
              ? "…"
              : contents?.folderContent ??
                (diffEntry.status === "added"
                  ? t(`(not in folder)`)
                  : t(`(binary or large file, not shown)`))
          }
          backupContent={
            contentsLoading
              ? "…"
              : contents?.sdcardContent ??
                (diffEntry.status === "deleted"
                  ? t(`(not on SD card)`)
                  : t(`(binary or large file, not shown)`))
          }
          onClose={() => setDiffEntry(null)}
        />
      )}
    </Space>
  );
};

export default FolderCompare;
