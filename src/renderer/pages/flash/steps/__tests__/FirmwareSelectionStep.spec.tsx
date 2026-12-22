import React from "react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { MockedProvider } from "@apollo/client/testing";
import { gql } from "@apollo/client";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import {
  cloudbuildTargets,
  firmwareReleaseDescriptionQuery,
  firmwaresQuery,
  targetsQuery,
} from "test-utils/mocks";
import { exampleReleasesList, exampleTargetsList } from "test-utils/data";
import { render } from "test-utils/testing-library";
import FirmwareSelectionStep from "renderer/pages/flash/steps/FirmwareSelectionStep";

// Stands in for the splash editor, which reports the patched firmware after
// it's been saved, outside of any React event handler
vi.mock("renderer/components/splash/EditSplashButton", () => ({
  default: ({ onApplied }: { onApplied: (id: string) => void }) => (
    <button
      type="button"
      onClick={() => {
        setTimeout(() => onApplied("patched-id"));
      }}
    >
      Finish splash edit
    </button>
  ),
}));

const patchedFirmwareQuery = {
  request: {
    query: gql`
      query LocalFirmwareInfo($fileId: ID!) {
        localFirmware(byId: $fileId) {
          id
          name
        }
      }
    `,
    variables: { fileId: "patched-id" },
  },
  result: {
    data: {
      localFirmware: {
        __typename: "LocalFirmware",
        id: "patched-id",
        name: "patched-splash.bin",
      },
    },
  },
};

const CurrentParams: React.FC = () => (
  <div data-testid="params">{useLocation().search}</div>
);

describe("<FirmwareSelectionStep />", () => {
  it.each(["releases", "cloudbuild"])(
    "should load the patched firmware into the Local file tab after a splash edit from the %s tab",
    async (source) => {
      const release = exampleReleasesList.find((r) => !r.isPrerelease)!;
      render(
        <MockedProvider
          mocks={[
            firmwaresQuery(0),
            targetsQuery(0),
            cloudbuildTargets(0),
            firmwareReleaseDescriptionQuery(0),
            patchedFirmwareQuery,
          ]}
        >
          <MemoryRouter
            initialEntries={[
              `/?source=${source}&version=${release.id}&target=${
                exampleTargetsList[0]!.code
              }`,
            ]}
          >
            <FirmwareSelectionStep />
            <CurrentParams />
          </MemoryRouter>
        </MockedProvider>
      );
      // The release list has to be loaded for the tab to check the version
      await waitFor(() =>
        expect(screen.getByLabelText("Firmware version")).toBeEnabled()
      );

      fireEvent.click(screen.getByText("Finish splash edit"));

      expect(await screen.findByText("patched-splash.bin")).toBeVisible();
      expect(screen.getByRole("tab", { selected: true })).toHaveTextContent(
        "Local file"
      );
      const params = new URLSearchParams(
        screen.getByTestId("params").textContent ?? ""
      );
      expect(params.get("source")).toBe("file");
      expect(params.get("version")).toBe("local");
      expect(params.get("target")).toBe("patched-id");
    }
  );
});
