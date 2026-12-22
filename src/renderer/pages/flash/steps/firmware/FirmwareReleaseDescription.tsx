import { useQuery } from "@apollo/client/react";
import { gql } from "renderer/__generated__/gql";
import { InfoCircleOutlined } from "@ant-design/icons";
import { Skeleton, Typography } from "antd";
import React from "react";
import { useTranslation } from "react-i18next";
import Markdown from "renderer/components/Markdown";

type Props = {
  releaseId?: string;
};

const FirmwareReleaseDescription: React.FC<Props> = ({ releaseId }) => {
  const { t } = useTranslation("flashing");
  const { data, loading, error } = useQuery(
    gql(/* GraphQL */ `
      query FirmwareReleaseDescription($releaseId: ID!) {
        edgeTxRelease(id: $releaseId) {
          id
          description
        }
      }
    `),
    {
      variables: {
        releaseId: releaseId ?? "",
      },
      skip: !releaseId,
    }
  );

  if (loading) {
    return <Skeleton />;
  }

  // The notes come from GitHub, which can be rate limited or unreachable
  if (error) {
    return (
      <Typography.Text type="secondary">
        <InfoCircleOutlined />{" "}
        {t(`Release notes couldn't be loaded from GitHub.`)}
      </Typography.Text>
    );
  }

  const description = data?.edgeTxRelease?.description;

  if (!description) {
    return null;
  }

  return <Markdown>{description}</Markdown>;
};

export default FirmwareReleaseDescription;
