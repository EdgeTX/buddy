import { useCallback } from "react";
import { useTranslation } from "react-i18next";

export type BuildFailure = {
  error?: string | null;
  errorType?: string | null;
};

/**
 * Explains why CloudBuild could not build a firmware. Reasons which are not
 * known here come with an English text from CloudBuild.
 */
const useBuildErrorMessage = (): ((failure: BuildFailure) => string) => {
  const { t } = useTranslation("flashing");

  return useCallback(
    ({ error, errorType }) => {
      switch (errorType) {
        case "too_big":
          return t(
            `The firmware is too big for this radio. Try fewer options or another language.`
          );
        case "compile_error":
        case "link_error":
          return t(
            `This release can't be built for this radio with these options. Try other options or another release.`
          );
        case "timeout":
          return t(`The build took too long. Try again later.`);
        case "source_missing":
        case "download":
        case "disk_full":
        case "out_of_memory":
        case "storage":
        case "internal":
          return t(
            `The build failed because of a problem on the server. Try again later.`
          );
        default:
          return error ?? t(`Build failed`);
      }
    },
    [t]
  );
};

export default useBuildErrorMessage;
