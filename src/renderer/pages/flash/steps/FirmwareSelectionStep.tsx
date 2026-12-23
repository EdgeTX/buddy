import React, { useEffect, useState } from "react";
import { Tabs, Divider, Typography } from "antd";
import { RocketOutlined, UploadOutlined } from "@ant-design/icons";
import useQueryParams from "renderer/hooks/useQueryParams";
import styled from "styled-components";

import { StepComponent } from "renderer/pages/flash/types";
import {
  StepContentContainer,
  StepControlsContainer,
} from "renderer/pages/flash/shared";
import { Centered, FullHeight } from "renderer/shared/layouts";
import useVersionFilters from "renderer/hooks/useVersionFilters";
import useIsMobile from "renderer/hooks/useIsMobile";
import DownloadFirmwareButton from "renderer/components/firmware/DownloadFirmwareButton";
import DownloadCloudbuildButton from "renderer/components/firmware/DownloadCloudbuildButton";
import CopyUrlButton from "renderer/components/firmware/CopyUrlButton";
import FlashButton from "renderer/components/flashing/FlashButton";
import EditSplashButton from "renderer/components/splash/EditSplashButton";
import { useTranslation } from "react-i18next";
import useFlags from "renderer/hooks/useFlags";
import FirmwareReleasesPicker from "./firmware/FirmwareReleasesPicker";
import FirmwareReleaseDescription from "./firmware/FirmwareReleaseDescription";
import FirmwareUploader from "./firmware/FirmwareUploader";
import CloudFirmwareReleasesPicker from "./firmware/CloudFirmwareReleasesPicker";

const Container = styled.div`
  display: flex;
  flex-direction: row;
  height: 100%;

  > * {
    flex: 1;
    height: 100%;
  }

  > :first-child {
    max-width: 340px;
  }

  > .divider {
    flex: 0;
    margin-left: 16px;
  }

  @media screen and (max-width: 800px) {
    > * {
      display: none;
    }

    > :first-child {
      display: unset;
    }

    flex-direction: column;
  }
`;

const DescriptionContainer = styled.div`
  overflow-y: auto;
  padding-left: 32px;
  padding-top: 32px;
  height: 100%;
`;

const FirmwareStep: StepComponent = ({ onNext }) => {
  const isMobile = useIsMobile();
  const { t } = useTranslation("flashing");
  const { parseParam, updateParams } = useQueryParams<
    "source" | "version" | "target" | "filters" | "selectedFlags"
  >();

  const source = parseParam("source");
  const version = parseParam("version");
  const target = parseParam("target");
  const { selectedFlags, encodeFlags } = useFlags(parseParam("selectedFlags"));
  const { filters, encodeFilters } = useVersionFilters(parseParam("filters"));

  const isBuildValid =
    !!version &&
    !!target &&
    (selectedFlags?.every((flag) => flag.name && flag.value) ?? true);

  const [activeTab, setActiveTab] = useState<string>(source ?? "cloudbuild");

  useEffect(() => {
    if (version === "local" && activeTab !== "file") {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setActiveTab("file");
    }
  }, [setActiveTab, version, activeTab]);

  const firmwareUploadArea = (
    <FirmwareUploader
      selectedFile={version === "local" ? target : undefined}
      onFileUploaded={(fileId) => {
        if (fileId) {
          updateParams({
            target: fileId,
            version: "local",
          });
        } else {
          updateParams({
            target: undefined,
            version: undefined,
          });
        }
      }}
    />
  );

  return (
    <FullHeight>
      <StepContentContainer>
        <Container style={{ justifyContent: "space-around" }}>
          <Tabs
            activeKey={activeTab}
            destroyOnHidden
            onChange={(key) => {
              updateParams({
                source: key,
                version: undefined,
                target: undefined,
              });
              setActiveTab(key);
            }}
            items={[
              {
                key: "cloudbuild",
                icon: <RocketOutlined />,
                label: "CloudBuild",
                style: { overflowY: "auto" },
                children: (
                  <CloudFirmwareReleasesPicker
                    filters={filters}
                    version={version}
                    target={target}
                    selectedFlags={selectedFlags}
                    onChanged={(params) => {
                      if (activeTab === "cloudbuild") {
                        updateParams({
                          source: "cloudbuild",
                          version: params.version,
                          target: params.target,
                          selectedFlags: encodeFlags(params.selectedFlags),
                          filters: encodeFilters(params.filters),
                        });
                      }
                    }}
                  />
                ),
              },
              {
                key: "file",
                icon: <UploadOutlined />,
                label: t(`Local file`),
                children: (
                  <div style={{ marginTop: "16px" }}>
                    {!target && !isMobile ? (
                      <>
                        <div>
                          <Typography.Text type="secondary">
                            •{" "}
                            {t(`Local firmware file should be a binary (.bin)`)}
                          </Typography.Text>
                        </div>
                        <div>
                          <Typography.Text type="secondary">
                            •{" "}
                            {t(
                              `These can be built locally or downloaded from the EdgeTX releases`
                            )}
                          </Typography.Text>
                        </div>
                      </>
                    ) : (
                      isMobile && firmwareUploadArea
                    )}
                  </div>
                ),
              },
              {
                key: "releases",
                icon: <RocketOutlined />,
                label: "GitHub",
                children: (
                  <>
                    {" "}
                    <FirmwareReleasesPicker
                      version={version}
                      target={target}
                      filters={filters}
                      onChanged={(params) => {
                        if (activeTab === "releases") {
                          updateParams({
                            ...params,
                            source: activeTab,
                            filters: encodeFilters(params.filters),
                          });
                        }
                      }}
                    />
                    <Divider />
                    <CopyUrlButton target={target} version={version} />
                  </>
                ),
              },
            ]}
          />
          <Divider className="divider" orientation="vertical" />

          {(activeTab === "releases" || activeTab === "cloudbuild") && (
            <DescriptionContainer>
              <FirmwareReleaseDescription releaseId={version} />
            </DescriptionContainer>
          )}
          {activeTab === "file" && (
            <Centered>
              <FullHeight
                style={{
                  width: "100%",
                  padding: 32,
                  maxWidth: "1200px",
                  maxHeight: "600px",
                }}
              >
                {firmwareUploadArea}
              </FullHeight>
            </Centered>
          )}
        </Container>
      </StepContentContainer>
      <StepControlsContainer>
        <EditSplashButton
          activeTab={activeTab}
          version={version}
          target={target}
          selectedFlags={selectedFlags}
          onApplied={(patchedFirmwareId) => {
            // Switch tab first: while the CloudBuild or GitHub tab is still
            // showing, it doesn't recognise the "local" version and would
            // clear the selection.
            setActiveTab("file");
            updateParams({
              source: "file",
              target: patchedFirmwareId,
              version: "local",
            });
          }}
        />
        {activeTab === "cloudbuild" && (
          <DownloadCloudbuildButton
            target={target}
            version={version}
            selectedFlags={selectedFlags}
          >
            {t(`Download file`)}
          </DownloadCloudbuildButton>
        )}
        {activeTab !== "cloudbuild" && (
          <DownloadFirmwareButton target={target} version={version}>
            {t(`Download file`)}
          </DownloadFirmwareButton>
        )}
        <FlashButton
          disabled={!isBuildValid}
          onClick={() => {
            onNext?.();
          }}
        />
      </StepControlsContainer>
    </FullHeight>
  );
};

export default FirmwareStep;
