import { ExclamationCircleOutlined } from "@ant-design/icons";
import { useQuery } from "@apollo/client/react";
import { gql } from "renderer/__generated__/gql";
import { Modal, Tabs } from "antd";
import React, { useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import useMedia from "use-media";

import AssetsTab from "./editor/AssetsTab";

const SdcardEditor: React.FC = () => {
  const { directoryId, tab } = useParams();
  const navigate = useNavigate();
  const isWide = useMedia({ minWidth: "1200px" });

  const { data, loading, error } = useQuery(
    gql(/* GraphQL */ `
      query SdcardInfo($directoryId: ID!) {
        sdcardDirectory(id: $directoryId) {
          id
          isValid
          pack {
            target
            version
          }
        }
      }
    `),
    {
      variables: {
        directoryId: directoryId ?? "",
      },
      skip: !directoryId,
      fetchPolicy: "cache-and-network",
    }
  );

  const directory = data?.sdcardDirectory;
  const baseAssetsUnknown =
    !loading &&
    !error &&
    (!data?.sdcardDirectory?.pack.target || !data.sdcardDirectory.pack.version);

  useEffect(() => {
    if (!directoryId || (!loading && (!directory || error))) {
      navigate("/sdcard", { replace: true });
    } else if (directoryId && !tab) {
      navigate(`/sdcard/${directoryId}/assets`, { replace: true });
    }
  }, [directoryId, navigate, directory, error, loading, tab]);

  useEffect(() => {
    if (directory && !loading && !directory.isValid) {
      const confirmDialog = Modal.confirm({
        title: "Are you sure this is the SD Card?",
        icon: <ExclamationCircleOutlined />,
        content:
          "The selected directory might not be the SD card. If your SD Card is empty, please continue, otherwise go back and make sure you select the root of the SD Card",
        okText: "Continue",
        cancelText: "Go back",
        okType: "danger",
        onCancel: () => {
          navigate("/sdcard");
        },
      });

      return () => {
        confirmDialog.destroy();
      };
    }
    return undefined;
  }, [directory, loading, navigate]);

  if (!directoryId) {
    return null;
  }

  return (
    <Tabs
      activeKey={tab}
      size="large"
      type="card"
      tabPlacement={isWide ? "start" : "top"}
      onTabClick={(newTab) => {
        if (newTab !== tab) {
          navigate(`/sdcard/${directoryId}/${newTab}`);
        }
      }}
      destroyOnHidden
      tabBarStyle={
        isWide
          ? {
              width: "100px",
            }
          : undefined
      }
      items={[
        {
          key: "assets",
          label: (
            <span style={{ width: "60px" }}>
              {baseAssetsUnknown && (
                <ExclamationCircleOutlined
                  style={{
                    color: "var(--ant-color-error)",
                    marginRight: "12px",
                  }}
                />
              )}
              Assets
            </span>
          ),
          children: <AssetsTab directoryId={directoryId} />,
        },
        {
          key: "themes",
          label: "Themes",
          disabled: baseAssetsUnknown || true,
          children: <div>Theme tabs</div>,
        },
      ]}
    />
  );
};

export default SdcardEditor;
