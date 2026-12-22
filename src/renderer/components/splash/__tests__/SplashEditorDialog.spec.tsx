import React from "react";
import { MockedResponse } from "@apollo/client/testing";
import { MockedProvider } from "@apollo/client/testing/react";
import { gql } from "@apollo/client";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { message } from "antd";
import { firmwareSplashInfoQuery } from "test-utils/mocks";
import { render } from "test-utils/testing-library";
import saveFirmwareFile from "renderer/components/firmware/saveFirmwareFile";
import SplashEditorDialog from "renderer/components/splash/SplashEditorDialog";

vi.mock("renderer/components/firmware/saveFirmwareFile", () => ({
  default: vi.fn(),
}));

// jsdom can't decode images or draw to a canvas
vi.mock("renderer/components/splash/SplashUploadArea", () => ({
  default: ({
    onImageSelected,
  }: {
    onImageSelected: (image: unknown, name: string) => void;
  }) => (
    <button type="button" onClick={() => onImageSelected({}, "splash.png")}>
      Select image
    </button>
  ),
}));
vi.mock("renderer/components/splash/SplashPreviewCanvas", () => ({
  default: () => null,
}));
vi.mock("renderer/components/splash/imageProcessing", () => ({
  processSplashImage: () => ({
    dithered: { width: 128, height: 64, data: new Uint8Array(128 * 64) },
    packed: new Uint8Array([1, 2, 3]),
  }),
}));

const patchedBytes = Buffer.from([9, 8, 7]);

const patchFirmwareSplash: MockedResponse = {
  request: {
    query: gql`
      mutation PatchFirmwareSplash(
        $firmwareId: ID!
        $packedSplashBase64: String!
      ) {
        patchFirmwareSplash(
          firmwareId: $firmwareId
          packedSplashBase64: $packedSplashBase64
        ) {
          id
          name
          base64Data
        }
      }
    `,
    variables: {
      firmwareId: "firmware-id",
      packedSplashBase64: Buffer.from([1, 2, 3]).toString("base64"),
    },
  },
  result: {
    data: {
      patchFirmwareSplash: {
        __typename: "LocalFirmware",
        id: "patched-id",
        name: "x7-v2.11.0-splash.bin",
        base64Data: patchedBytes.toString("base64"),
      },
    },
  },
};

const mockSave = vi.mocked(saveFirmwareFile);
const onClose = vi.fn();
const onApplied = vi.fn();

const clickInEditor = async (isLocalFile: boolean, button: RegExp) => {
  render(
    <MockedProvider
      mocks={[
        firmwareSplashInfoQuery("firmware-id", {
          format: "mono-128x64",
          width: 128,
          height: 64,
          maxBytes: 1024,
          currentSplashBase64: null,
        }),
        patchFirmwareSplash,
      ]}
    >
      <SplashEditorDialog
        target="firmware-id"
        isLocalFile={isLocalFile}
        onClose={onClose}
        onApplied={onApplied}
      />
    </MockedProvider>
  );
  fireEvent.click(await screen.findByRole("button", { name: "Select image" }));
  fireEvent.click(screen.getByRole("button", { name: button }));
};

describe("<SplashEditorDialog />", () => {
  beforeEach(() => {
    mockSave.mockResolvedValue(undefined);
  });

  afterEach(() => {
    message.destroy();
  });

  describe("with CloudBuild or GitHub firmware", () => {
    it("should save the patched firmware before continuing with it", async () => {
      let savedFirst = false;
      onApplied.mockImplementation(() => {
        savedFirst = mockSave.mock.calls.length === 1;
      });
      await clickInEditor(false, /Save and continue/);

      await waitFor(() => expect(onApplied).toHaveBeenCalledWith("patched-id"));
      expect(savedFirst).toBe(true);
      const [name, data] = mockSave.mock.calls[0]!;
      expect(name).toBe("x7-v2.11.0-splash.bin");
      expect(Buffer.from(data)).toEqual(patchedBytes);
    });

    it("should stay in the editor when the save dialog is cancelled", async () => {
      mockSave.mockRejectedValue(
        new DOMException("The user aborted a request.", "AbortError")
      );
      await clickInEditor(false, /Save and continue/);

      await waitFor(() => expect(mockSave).toHaveBeenCalled());
      await waitFor(() =>
        expect(
          screen.getByRole("button", { name: /Save and continue/ })
        ).toBeEnabled()
      );
      expect(onApplied).not.toHaveBeenCalled();
      expect(onClose).not.toHaveBeenCalled();
      expect(screen.queryByText(/aborted/)).not.toBeInTheDocument();
    });

    it("should show the error and not continue when saving fails", async () => {
      mockSave.mockRejectedValue(new Error("Disk full"));
      await clickInEditor(false, /Save and continue/);

      expect(await screen.findByText("Disk full")).toBeInTheDocument();
      expect(onApplied).not.toHaveBeenCalled();
    });

    it("should say where to flash the file from after only saving it", async () => {
      await clickInEditor(false, /Save patched firmware/);

      expect(
        await screen.findByText(/To flash it, open it in the Local file tab/)
      ).toBeInTheDocument();
      expect(onClose).toHaveBeenCalled();
      expect(onApplied).not.toHaveBeenCalled();
    });
  });

  describe("with a local file", () => {
    it("should continue without saving", async () => {
      await clickInEditor(true, /Apply and continue/);

      await waitFor(() => expect(onApplied).toHaveBeenCalledWith("patched-id"));
      expect(mockSave).not.toHaveBeenCalled();
    });

    it("should only confirm the save after saving", async () => {
      await clickInEditor(true, /Save patched firmware/);

      expect(
        await screen.findByText("Firmware file saved")
      ).toBeInTheDocument();
      expect(onClose).toHaveBeenCalled();
    });
  });
});
