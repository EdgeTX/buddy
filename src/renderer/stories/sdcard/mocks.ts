import { MockedResponse } from "@apollo/client/testing";
import gql from "graphql-tag";
import { exampleTargetsList } from "test-utils/data";

export const pickSdcardDirectoryMutation = (id?: string): MockedResponse => ({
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
      pickSdcardDirectory: id
        ? {
            __typename: "SdcardDirectory",
            id,
          }
        : null,
    },
  },
});

export const sdcardInfoQuery = (
  directoryId: string,
  details?: { isValid: boolean; version?: string; target?: string }
): MockedResponse => ({
  request: {
    query: gql`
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
    `,
    variables: {
      directoryId,
    },
  },
  result: {
    data: {
      sdcardDirectory: details
        ? {
            __typename: "SdcardDirectory",
            id: directoryId,
            isValid: details.isValid,
            pack: {
              __typename: "SdcardPack",
              target: details.target ?? null,
              version: details.version ?? null,
            },
          }
        : null,
    },
  },
});

export const sdcardAssetInfoQuery = (
  directoryId: string,
  details: {
    pack: { version?: string; target?: string };
    sounds: { ids: string[]; version?: string };
  }
): MockedResponse => ({
  request: {
    query: gql`
      query SdcardAssetInfo($directoryId: ID!) {
        sdcardDirectory(id: $directoryId) {
          id
          name
          pack {
            target
            version
          }
          sounds {
            ids
            version
          }
        }
      }
    `,
    variables: {
      directoryId,
    },
  },
  result: {
    data: {
      sdcardDirectory: {
        __typename: "SdcardDirectory",
        id: directoryId,
        name: "SD Card",
        pack: {
          __typename: "SdcardPack",
          target: details.pack.target ?? null,
          version: details.pack.version ?? null,
        },
        sounds: {
          __typename: "SdcardSounds",
          ids: details.sounds.ids,
          version: details.sounds.version ?? null,
        },
      },
    },
  },
});

export const sdcardPacksQuery: MockedResponse = {
  request: {
    query: gql`
      query SdcardPacks {
        edgeTxSdcardPackReleases {
          id
          name
          isPrerelease
          targets {
            id
            name
          }
        }
      }
    `,
  },
  result: {
    data: {
      edgeTxSdcardPackReleases: [
        {
          id: "v2.5.0",
          name: "v2.5.0",
          isPrerelease: false,
          targets: exampleTargetsList,
        },
      ],
    },
  },
};
