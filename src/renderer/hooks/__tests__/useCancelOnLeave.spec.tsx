import React, { StrictMode } from "react";
import { renderHook } from "@testing-library/react";
import useCancelOnLeave from "renderer/hooks/useCancelOnLeave";

const renderCancelOnLeave = (
  initialJobId: string | undefined,
  wrapper?: React.JSXElementConstructor<{ children: React.ReactNode }>
) => {
  const cancelJob = vitest.fn(() => Promise.resolve());
  const view = renderHook(
    ({ jobId }: { jobId: string | undefined }) =>
      useCancelOnLeave(jobId, cancelJob),
    { initialProps: { jobId: initialJobId }, wrapper }
  );
  return { cancelJob, ...view };
};

describe("useCancelOnLeave", () => {
  beforeEach(() => {
    vitest.useFakeTimers();
  });

  afterEach(() => {
    vitest.useRealTimers();
  });

  it("should cancel the job once when the page is left", () => {
    const { cancelJob, unmount } = renderCancelOnLeave("job-1");
    vitest.runAllTimers();
    expect(cancelJob).not.toHaveBeenCalled();

    unmount();
    vitest.runAllTimers();
    expect(cancelJob).toHaveBeenCalledTimes(1);
  });

  it("should not cancel the job when StrictMode remounts the page", () => {
    const { cancelJob, unmount } = renderCancelOnLeave("job-1", StrictMode);
    vitest.runAllTimers();
    expect(cancelJob).not.toHaveBeenCalled();

    unmount();
    vitest.runAllTimers();
    expect(cancelJob).toHaveBeenCalledTimes(1);
  });

  it("should cancel when the page moves on from the job", () => {
    const { cancelJob, rerender } = renderCancelOnLeave("job-1");

    rerender({ jobId: undefined });
    vitest.runAllTimers();
    expect(cancelJob).toHaveBeenCalledTimes(1);
  });

  it("should do nothing without a job", () => {
    const { cancelJob, unmount } = renderCancelOnLeave(undefined);

    unmount();
    vitest.runAllTimers();
    expect(cancelJob).not.toHaveBeenCalled();
  });
});
