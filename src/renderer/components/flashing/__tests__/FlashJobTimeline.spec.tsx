import React from "react";
import { render } from "test-utils/testing-library";
import { fireEvent, screen } from "@testing-library/react";
import FlashJobTimeline from "renderer/components/flashing/FlashJobTimeline";

const waiting = { started: false, progress: 0, completed: false };
const active = { started: true, progress: 0, completed: false };
const done = { started: true, progress: 100, completed: true };

describe("<FlashJobTimeline />", () => {
  it("should only show the stages which are part of the job", () => {
    render(
      <FlashJobTimeline
        state={{
          connect: active,
          download: waiting,
          erase: waiting,
          flash: waiting,
        }}
      />
    );

    expect(screen.getByText("Connecting")).toBeVisible();
    expect(screen.getByText("Download")).toBeVisible();
    expect(screen.getByText("Erase firmware")).toBeVisible();
    expect(screen.getByText("Flash firmware")).toBeVisible();
    expect(screen.getByText("Flashing done")).toBeVisible();

    expect(screen.queryByText("Build")).toBeFalsy();
    expect(screen.queryByText("Erase bootloader")).toBeFalsy();
    expect(screen.queryByText("Flash bootloader")).toBeFalsy();
    expect(screen.queryByText("Reboot")).toBeFalsy();
  });

  it("should show the progress of the active stage, rounded", () => {
    render(
      <FlashJobTimeline
        state={{
          connect: done,
          download: done,
          erase: { ...active, progress: 70.256 },
          flash: waiting,
        }}
      />
    );

    expect(screen.getByText("Connected")).toBeVisible();
    expect(
      screen.getByText("Firmware downloaded, ready to flash")
    ).toBeVisible();
    expect(screen.getByText("Erasing firmware")).toBeVisible();
    expect(
      screen.getByText("Removing existing firmware from radio")
    ).toBeVisible();
    expect(screen.getByText("70.26%")).toBeVisible();
    expect(screen.getByText("Write new firmware")).toBeVisible();
  });

  it("should show what went wrong when a stage fails", () => {
    render(
      <FlashJobTimeline
        state={{
          connect: done,
          download: { ...active, error: "Some error" },
          erase: waiting,
          flash: waiting,
        }}
      />
    );

    expect(screen.getByText("Could not download firmware")).toBeVisible();
    expect(screen.getByRole("alert")).toHaveTextContent("Some error");
  });

  it("should explain why a build failed", () => {
    render(
      <FlashJobTimeline
        state={{
          connect: done,
          build: { ...active, error: "Failed", errorType: "source_missing" },
          download: waiting,
          erase: waiting,
          flash: waiting,
        }}
      />
    );

    expect(screen.getByText("Could not build firmware")).toBeVisible();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "The build failed because of a problem on the server. Try again later."
    );
  });

  describe("when the radio is write protected", () => {
    const state = {
      connect: done,
      erase: { ...active, error: "WRITE_PROTECTED" },
      flash: waiting,
    };

    it("should offer to unlock it", () => {
      const onUnlock = vitest.fn();
      render(
        <FlashJobTimeline
          state={state}
          onSpecialErrorActionClicked={onUnlock}
        />
      );

      expect(screen.getByRole("alert")).toHaveTextContent(
        "Device firmware may be read protected, preventing updates"
      );
      expect(screen.queryByText("WRITE_PROTECTED")).toBeFalsy();

      fireEvent.click(
        screen.getByRole("button", { name: /Enable firmware updating/ })
      );
      expect(onUnlock).toHaveBeenCalledTimes(1);
    });

    it("should not offer to unlock it if special options are hidden", () => {
      render(<FlashJobTimeline state={state} hideSpecialOptions />);

      expect(screen.getByRole("alert")).toBeVisible();
      expect(
        screen.queryByRole("button", { name: /Enable firmware updating/ })
      ).toBeFalsy();
    });
  });

  it("should only show the titles once flashing is done", () => {
    render(
      <FlashJobTimeline
        state={{ connect: done, download: done, erase: done, flash: done }}
      />
    );

    expect(screen.getByText("Connected")).toBeVisible();
    expect(screen.getByText("Firmware flashed")).toBeVisible();
    expect(screen.getByText("Flashing done")).toBeVisible();
    expect(screen.queryByText("New firmware flashed")).toBeFalsy();
    expect(screen.queryByRole("progressbar")).toBeFalsy();
  });
});
