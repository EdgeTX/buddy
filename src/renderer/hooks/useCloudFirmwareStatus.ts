import { useApolloClient } from "@apollo/client/react";
import { gql } from "renderer/__generated__/gql";
import { useCallback } from "react";

const createQuery = gql(/* GraphQL */ `
  query CloudFirmwareStatus($params: CloudFirmwareParams!) {
    cloudFirmware(params: $params) {
      status
      downloadUrl
      error
      errorType
    }
  }
`);

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
export default () => {
  const client = useApolloClient();

  return useCallback(
    (params: {
      release: string;
      target: string;
      flags: { name: string; value: string }[];
    }) => {
      const queryResult = client
        .query({
          query: createQuery,
          variables: { params },
          fetchPolicy: "network-only",
        })
        .then((result) => {
          if (result.data) {
            return result.data.cloudFirmware;
          }
          throw new Error(result.error?.message ?? "");
        });
      return queryResult;
    },
    [client]
  );
};
