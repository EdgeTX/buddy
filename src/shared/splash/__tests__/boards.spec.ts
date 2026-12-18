import { describe, it, expect } from "vitest";
import { getSplashBoardInfo, SPLASH_FORMATS } from "shared/splash/boards";

describe("getSplashBoardInfo", () => {
  it.each(["x9d", "x9dp", "x9dp2019", "x9e"])(
    "uses the 212x64 grayscale format for X9D-family target %s",
    (target) => {
      expect(getSplashBoardInfo(target)).toEqual({
        format: "grayscale-212x64",
        width: 212,
        height: 64,
        maxBytes: 3070,
      });
    }
  );

  it.each(["x7", "x7access", "x9lite", "xlites", "t12", "tx12mk2", "zorro"])(
    "uses the 128x64 mono format for B&W target %s",
    (target) => {
      expect(getSplashBoardInfo(target)).toEqual({
        format: "mono-128x64",
        width: 128,
        height: 64,
        maxBytes: 1024,
      });
    }
  );

  // Color-LCD radios load splash.png from the SD card instead
  it.each(["tx16s", "x10", "x12s", "nv14", "t16", "t18"])(
    "returns undefined for color-LCD target %s",
    (target) => {
      expect(getSplashBoardInfo(target)).toBeUndefined();
    }
  );

  it.each(["", "unknown", "X7", "x9d "])(
    "returns undefined for unrecognized target code %j",
    (target) => {
      expect(getSplashBoardInfo(target)).toBeUndefined();
    }
  );

  it("returns a copy that doesn't share state with SPLASH_FORMATS", () => {
    const info = getSplashBoardInfo("x7");
    expect(info).toBeDefined();

    info!.maxBytes = 1;

    expect(SPLASH_FORMATS["mono-128x64"].maxBytes).toBe(1024);
    expect(getSplashBoardInfo("x7")?.maxBytes).toBe(1024);
  });
});
