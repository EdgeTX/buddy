import { renderHook } from "@testing-library/react";
import useBuildErrorMessage from "renderer/hooks/useBuildErrorMessage";

const buildErrorMessage = (failure: {
  error?: string | null;
  errorType?: string | null;
}): string => renderHook(() => useBuildErrorMessage()).result.current(failure);

describe("useBuildErrorMessage", () => {
  it.each([
    ["too_big", /too big for this radio/],
    ["compile_error", /can't be built for this radio/],
    ["link_error", /can't be built for this radio/],
    ["timeout", /took too long/],
    ["source_missing", /problem on the server/],
    ["download", /problem on the server/],
    ["disk_full", /problem on the server/],
    ["out_of_memory", /problem on the server/],
    ["storage", /problem on the server/],
    ["internal", /problem on the server/],
  ])("should explain %s", (errorType, message) => {
    expect(buildErrorMessage({ error: "From the server", errorType })).toMatch(
      message
    );
  });

  it("should show the text from the server for other reasons", () => {
    const error = "From the server";
    expect(buildErrorMessage({ error, errorType: "other" })).toBe(error);
    expect(buildErrorMessage({ error })).toBe(error);
  });

  it("should not need a reason", () => {
    expect(buildErrorMessage({})).toBe("Build failed");
    expect(buildErrorMessage({ error: null, errorType: null })).toBe(
      "Build failed"
    );
  });
});
