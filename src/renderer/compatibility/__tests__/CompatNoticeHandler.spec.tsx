import React from "react";
import { render } from "test-utils/testing-library";
import CompatNoticeHandler from "renderer/compatibility/CompatNoticeHandler";
import checks from "renderer/compatibility/checks";
import { fireEvent, screen, waitFor } from "@testing-library/react";

const setHasFsApi = (value: boolean) => {
  // @ts-expect-error don't care about this
  checks.hasFilesystemApi = value;
};

const setHasUsbApi = (value: boolean) => {
  // @ts-expect-error don't care about this
  checks.hasUsbApi = value;
};

// The dialog fades in just after it renders
const expectNoticeVisible = () =>
  waitFor(() =>
    expect(
      screen.getByText("Your browser doesn't support EdgeTX Buddy")
    ).toBeVisible()
  );

beforeEach(() => {
  setHasFsApi(false);
  setHasUsbApi(false);

  window.localStorage.clear();
});

describe("<CompatNoticeHandler />", () => {
  it("should display a modal when browser is not compatible", async () => {
    render(<CompatNoticeHandler />);

    await waitFor(() =>
      expect(
        screen.getByText("Your browser doesn't support EdgeTX Buddy")
      ).toBeVisible()
    );
  });

  it("should not display a modal when browser is compatible", () => {
    setHasFsApi(true);
    setHasUsbApi(true);

    render(<CompatNoticeHandler />);

    expect(
      screen.queryByText("Your browser doesn't support EdgeTX Buddy")
    ).toBeFalsy();
  });

  it("should display again if dismissed and app is reopened", async () => {
    const { unmount } = render(<CompatNoticeHandler />);

    await expectNoticeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() =>
      expect(
        screen.getByText("Your browser doesn't support EdgeTX Buddy")
      ).not.toBeVisible()
    );

    unmount();
    render(<CompatNoticeHandler />);
    await expectNoticeVisible();
  });

  it("should not display again if 'dont show again' is clicked", () => {
    const { unmount } = render(<CompatNoticeHandler />);

    fireEvent.click(screen.getByLabelText("Don't show again"));
    unmount();

    render(<CompatNoticeHandler />);
    expect(
      screen.queryByText("Your browser doesn't support EdgeTX Buddy")
    ).toBeFalsy();
  });

  it("should display when the file system api is missing", async () => {
    setHasUsbApi(true);
    render(<CompatNoticeHandler />);
    await expectNoticeVisible();

    expect(screen.getByText(/Missing File System Access API -/)).toBeVisible();
    expect(screen.getByText(/We have WebUSB API access/)).toBeVisible();
  });

  it("should display when the usb api is missing", async () => {
    setHasFsApi(true);
    render(<CompatNoticeHandler />);
    await expectNoticeVisible();

    expect(screen.getByText(/Missing WebUSB API -/)).toBeVisible();
    expect(
      screen.getByText(/We have File System Access API access/)
    ).toBeVisible();
  });
});
