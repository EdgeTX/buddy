import { useQuery } from "@apollo/client/react";
import { gql } from "renderer/__generated__/gql";
import { Skeleton } from "antd";
import React from "react";
import { Centered } from "renderer/shared/layouts";
import { decodePrVersion, isPrVersion } from "shared/tools";
import FirmwareFileSummary from "./summary-variants/FirmwareFileSummary";
import FirmwarePrBuildSummary from "./summary-variants/FirmwarePrBuildSummary";
import FirmwareReleaseSummary from "./summary-variants/FirmwareReleaseSummary";
import FirmwareUnknownSummary from "./summary-variants/FirmwareUnknownSummary";

const FirmwareSummary: React.FC<{
  target: string;
  version: string;
  loading?: boolean;
  hideIcon?: boolean;
}> = ({ target, version, hideIcon, loading }) => {
  const isFile = version === "local";
  const isPr = isPrVersion(version);

  const releaseInfoQuery = useQuery(
    gql(/* GraphQL */ `
      query ReleaseInfo($version: ID!, $target: ID!) {
        edgeTxRelease(id: $version) {
          id
          name
          firmwareBundle {
            id
            target(code: $target) {
              id
              name
            }
          }
        }
      }
    `),
    {
      fetchPolicy: "cache-first",
      // The release name comes from GitHub and the target name from the
      // firmware bundle, so keep one if only the other fails
      errorPolicy: "all",
      variables: {
        target,
        version,
      },
      skip: isFile || isPr || loading,
    }
  );

  // The names the user picked from, if they came from CloudBuild. Only read
  // from the cache, to fall back on if the release lookup fails.
  const { data: cloudNames } = useQuery(
    gql(/* GraphQL */ `
      query CloudFirmwareNames {
        cloudTargets {
          releases {
            id
            name
          }
          targets {
            id
            name
          }
        }
      }
    `),
    {
      fetchPolicy: "cache-only",
      skip: isFile || isPr || loading,
    }
  );

  const firmwareFileQuery = useQuery(
    gql(/* GraphQL */ `
      query LocalFirmwareInfo($fileId: ID!) {
        localFirmware(byId: $fileId) {
          id
          name
        }
      }
    `),
    {
      variables: {
        fileId: target,
      },
      skip: !isFile || loading,
    }
  );

  const prVersion = decodePrVersion(version);

  const prFirmwareQuery = useQuery(
    gql(/* GraphQL */ `
      query PrFirmwareInfo($prId: ID!, $commitId: ID!, $target: ID!) {
        edgeTxPr(id: $prId) {
          id
          name
          commit(id: $commitId) {
            id
            firmwareBundle {
              id
              target(code: $target) {
                id
                name
              }
            }
          }
        }
      }
    `),
    {
      skip: !isPr || loading,
      variables: {
        prId: prVersion.prId ?? "",
        commitId: prVersion.commitId ?? "",
        target,
      },
    }
  );

  if (
    firmwareFileQuery.loading ||
    releaseInfoQuery.loading ||
    prFirmwareQuery.loading ||
    loading
  ) {
    return (
      <div>
        {!hideIcon && (
          <Centered style={{ marginBottom: "32px" }}>
            <Skeleton.Avatar
              active
              size="large"
              style={{ height: "64px", width: "64px" }}
              shape="square"
            />
          </Centered>
        )}
        <Skeleton
          title={false}
          paragraph={{ rows: 2, width: "150px" }}
          active
        />
      </div>
    );
  }

  if (isPr && prFirmwareQuery.data) {
    return (
      <FirmwarePrBuildSummary
        hideIcon={hideIcon}
        branchName={prFirmwareQuery.data.edgeTxPr?.name ?? "Unknown"}
        commitId={prFirmwareQuery.data.edgeTxPr?.commit?.id ?? "Unknown"}
        targetName={
          prFirmwareQuery.data.edgeTxPr?.commit?.firmwareBundle?.target?.name ??
          "Unknown"
        }
      />
    );
  }

  if (!isFile && !isPr && version && target) {
    const release = releaseInfoQuery.data?.edgeTxRelease;
    const cloudRelease = cloudNames?.cloudTargets.releases.find(
      ({ id }) => id === version
    );
    const cloudTarget = cloudNames?.cloudTargets.targets.find(
      ({ id }) => id === target
    );

    // A failed lookup doesn't change what the user picked, so show that. It's
    // only unknown if GitHub says there's no such release.
    if (release || cloudRelease || releaseInfoQuery.error) {
      return (
        <FirmwareReleaseSummary
          hideIcon={hideIcon}
          releaseName={release?.name ?? cloudRelease?.name ?? version}
          targetName={
            release?.firmwareBundle.target?.name ?? cloudTarget?.name ?? target
          }
        />
      );
    }
  }

  if (isFile && firmwareFileQuery.data) {
    return (
      <FirmwareFileSummary
        hideIcon={hideIcon}
        name={firmwareFileQuery.data.localFirmware?.name ?? "Unknown"}
      />
    );
  }

  return <FirmwareUnknownSummary hideIcon={hideIcon} />;
};

export default FirmwareSummary;
