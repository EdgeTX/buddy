import React from "react";
import { gql } from "@apollo/client";
import { MockedResponse } from "@apollo/client/testing";
import { MockedProvider } from "@apollo/client/testing/react";
import { screen } from "@testing-library/react";
import { render } from "test-utils/testing-library";
import FirmwareReleaseDescription from "renderer/pages/flash/steps/firmware/FirmwareReleaseDescription";

const query = gql`
  query FirmwareReleaseDescription($releaseId: ID!) {
    edgeTxRelease(id: $releaseId) {
      id
      description
    }
  }
`;

const releaseMock = (description: string | null): MockedResponse => ({
  request: { query, variables: { releaseId: "v2.12.5" } },
  result: {
    data: {
      edgeTxRelease: {
        __typename: "EdgeTxRelease",
        id: "v2.12.5",
        description,
      },
    },
  },
});

const errorMock: MockedResponse = {
  request: { query, variables: { releaseId: "v2.12.5" } },
  error: new Error("API rate limit exceeded"),
};

describe("<FirmwareReleaseDescription />", () => {
  it("should render the release notes", async () => {
    render(
      <MockedProvider mocks={[releaseMock("Bug fixes and new radios")]}>
        <FirmwareReleaseDescription releaseId="v2.12.5" />
      </MockedProvider>
    );

    expect(
      await screen.findByText("Bug fixes and new radios")
    ).toBeInTheDocument();
  });

  it("should show a notice when the notes can't be loaded", async () => {
    render(
      <MockedProvider mocks={[errorMock]}>
        <FirmwareReleaseDescription releaseId="v2.12.5" />
      </MockedProvider>
    );

    expect(
      await screen.findByText("Release notes couldn't be loaded from GitHub.")
    ).toBeInTheDocument();
  });

  it("should render nothing for a release without notes", async () => {
    render(
      <MockedProvider mocks={[releaseMock(null)]}>
        <FirmwareReleaseDescription releaseId="v2.12.5" />
      </MockedProvider>
    );

    // The loading skeleton renders as a list; wait for it to go away
    expect(screen.getByRole("list")).toBeInTheDocument();
    await vi.waitFor(() =>
      expect(screen.queryByRole("list")).not.toBeInTheDocument()
    );
    expect(
      screen.queryByText("Release notes couldn't be loaded from GitHub.")
    ).not.toBeInTheDocument();
  });
});
