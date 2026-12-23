import { DownloadOutlined } from "@ant-design/icons";
import { useApolloClient } from "@apollo/client/react";
import { gql } from "renderer/__generated__/gql";
import { Button, message } from "antd";
import React, { useState } from "react";
import { decodePrVersion, isPrVersion } from "shared/tools";
import * as base64ArrayBuffer from "base64-arraybuffer";
import type { ButtonProps } from "antd";
import { useTranslation } from "react-i18next";
import { isUF2Payload } from "shared/uf2";
import saveFirmwareFile from "renderer/components/firmware/saveFirmwareFile";

type Props = {
  target?: string;
  version?: string;
  children: string;
  type?: ButtonProps["type"];
  size?: ButtonProps["size"];
};

const DownloadFirmwareButton: React.FC<Props> = ({
  target,
  version,
  children,
  type,
  size,
}) => {
  const { t } = useTranslation("flashing");
  const [downloading, setDownloading] = useState(false);
  const isPr = isPrVersion(version ?? "");
  const isLocal = version === "local";
  const { prId, commitId } = decodePrVersion(version ?? "");
  const validPrVersion = isPr && prId && commitId && target;

  const client = useApolloClient();

  const promptAndDownload = async (
    name: string,
    data: ArrayBuffer
  ): Promise<void> => saveFirmwareFile(name, data, t(`Firmware data`));

  const download = async (): Promise<void> => {
    if (validPrVersion) {
      const response = await client.query({
        query: gql(/* GraphQL */ `
          query PrBuildFirmwareData($prId: ID!, $commitId: ID!, $target: ID!) {
            edgeTxPr(id: $prId) {
              id
              commit(id: $commitId) {
                id
                firmwareBundle {
                  id
                  target(code: $target) {
                    id
                    base64Data
                  }
                }
              }
            }
          }
        `),
        variables: {
          prId,
          commitId,
          target,
        },
      });

      const fileData =
        response.data?.edgeTxPr?.commit?.firmwareBundle?.target?.base64Data;

      if (fileData) {
        const decodedData = base64ArrayBuffer.decode(fileData);
        const ext = isUF2Payload(decodedData) ? "uf2" : "bin";
        await promptAndDownload(
          `${target}-${commitId.slice(0, 7)}.${ext}`,
          decodedData
        );
      }
    } else if (!isLocal && target && version) {
      const response = await client.query({
        query: gql(/* GraphQL */ `
          query ReleaseFirmwareData($version: ID!, $target: ID!) {
            edgeTxRelease(id: $version) {
              id
              firmwareBundle {
                id
                target(code: $target) {
                  id
                  base64Data
                }
              }
            }
          }
        `),
        variables: {
          target,
          version,
        },
      });

      const fileData =
        response.data?.edgeTxRelease?.firmwareBundle.target?.base64Data;

      if (fileData) {
        const decodedData = base64ArrayBuffer.decode(fileData);
        const ext = isUF2Payload(decodedData) ? "uf2" : "bin";
        await promptAndDownload(`${target}-${version}.${ext}`, decodedData);
      }
    }
  };

  return (
    <Button
      type={type}
      icon={<DownloadOutlined />}
      loading={downloading}
      disabled={!target || !version || isLocal}
      size={size}
      onClick={async () => {
        setDownloading(true);
        await download()
          .then(() => {
            void message.success(t(`Firmware file saved`));
          })
          .catch((e: Error) => {
            // ignore "Cancel"
            if (e.name === "AbortError") return;

            void message.error(
              t(`Could not download firmware: {{message}}`, {
                message: e.message,
              })
            );
          });
        setDownloading(false);
      }}
    >
      {children}
    </Button>
  );
};

export default DownloadFirmwareButton;
