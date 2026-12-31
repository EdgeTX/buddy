import { LoadingOutlined } from "@ant-design/icons";
import { Alert, Modal, Typography, Progress, Space, Collapse } from "antd";
import React from "react";

type Props = {
  activeStep: "download" | "erase" | "write";
  stepProgress: number;
  stepError?: string | null;
  stepDetails?: React.ReactNode;
  onCancel?: () => void;
};

const stepContents = {
  download: {
    title: "Downloading",
    text: "Fetching required contents",
  },
  erase: {
    title: "Erasing",
    text: "Removing existing data",
  },
  write: {
    title: "Writing",
    text: "Unpacking assets onto the SD card",
  },
};

const JobStatusModal: React.FC<Props> = ({
  onCancel,
  activeStep,
  stepError,
  stepProgress,
  stepDetails,
}) => (
  <Modal
    mask={{ closable: false }}
    closable={false}
    title={
      <Space>
        {stepError == null && (
          <LoadingOutlined style={{ color: "var(--ant-color-primary)" }} />
        )}
        <Typography.Text>
          {stepContents[activeStep].title}
          {stepError != null && " failed"}
        </Typography.Text>
      </Space>
    }
    open
    okButtonProps={{ style: { display: "none" } }}
    onCancel={onCancel}
  >
    <Space orientation="vertical" style={{ width: "100%" }}>
      {stepError != null ? (
        <Alert
          type="error"
          showIcon
          title={stepError || "SD card update failed"}
        />
      ) : (
        <Typography.Text>{stepContents[activeStep].text}</Typography.Text>
      )}
      <Progress
        key={activeStep}
        // Round to 2dp

        percent={Math.round(stepProgress * 100) / 100}
        status={stepError != null ? "exception" : "active"}
      />
      {stepDetails && (
        <Collapse
          ghost
          items={[{ key: "1", label: "Details", children: stepDetails }]}
        />
      )}
    </Space>
  </Modal>
);

export default JobStatusModal;
