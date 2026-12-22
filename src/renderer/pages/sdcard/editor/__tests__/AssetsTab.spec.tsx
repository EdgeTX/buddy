import React from "react";
import { gql } from "@apollo/client";
import { MockedResponse } from "@apollo/client/testing";
import { MockedProvider } from "@apollo/client/testing/react";
import { screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import AssetsTab from "renderer/pages/sdcard/editor/AssetsTab";
import { render } from "test-utils/testing-library";

const directoryId = "some-directory";

const assetInfoMock: MockedResponse = {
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
    variables: { directoryId },
  },
  result: {
    data: {
      sdcardDirectory: {
        __typename: "SdcardDirectory",
        id: directoryId,
        name: "SD Card",
        pack: {
          __typename: "SdcardPackInfo",
          target: "c480x272",
          version: "v2.12.0",
        },
        sounds: {
          __typename: "SdcardSoundsInfo",
          ids: ["en"],
          version: "v2.12.0",
        },
      },
    },
  },
};

const packsRequest = {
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
};

const packsMock: MockedResponse = {
  request: packsRequest,
  result: {
    data: {
      edgeTxSdcardPackReleases: [
        {
          __typename: "EdgeTxSdcardPackRelease",
          id: "v2.12.0",
          name: "SD card pack 2.12.0",
          isPrerelease: false,
          targets: [
            {
              __typename: "EdgeTxSdcardPackTarget",
              id: "c480x272",
              name: "Colour 480x272",
            },
          ],
        },
      ],
    },
  },
};

const renderTab = (mocks: MockedResponse[]) =>
  render(
    <MockedProvider mocks={mocks}>
      <MemoryRouter>
        <AssetsTab directoryId={directoryId} />
      </MemoryRouter>
    </MockedProvider>
  );

describe("<AssetsTab />", () => {
  it("should say when the versions can't be loaded", async () => {
    renderTab([
      assetInfoMock,
      { request: packsRequest, error: new Error("API rate limit exceeded") },
    ]);

    expect(
      await screen.findByText("Could not load releases")
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Firmware version")).toBeDisabled();
  });

  it("should say when only the sounds can't be loaded", async () => {
    // No mock for the sounds query, so it fails
    renderTab([assetInfoMock, packsMock]);

    expect(
      await screen.findByText("Could not load sounds")
    ).toBeInTheDocument();
    expect(screen.getByText("SD card pack 2.12.0")).toBeInTheDocument();
    expect(
      screen.queryByText("Could not load releases")
    ).not.toBeInTheDocument();
  });
});
