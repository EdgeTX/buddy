import { useEffect, useRef } from "react";

/**
 * Cancels a running job when the user leaves the page showing it.
 *
 * In development, React's StrictMode unmounts and remounts every component as
 * it first appears. Cancelling straight from the effect's clean-up would then
 * cancel the job as soon as its page opened, so wait a tick and call it off if
 * the same job is still being shown.
 */
const useCancelOnLeave = (
  jobId: string | undefined,
  cancelJob: () => Promise<unknown>
): void => {
  const pendingRef = useRef<{
    jobId: string;
    timeout: ReturnType<typeof setTimeout>;
  }>();

  useEffect(() => {
    if (!jobId) {
      return undefined;
    }

    if (pendingRef.current?.jobId === jobId) {
      clearTimeout(pendingRef.current.timeout);
      pendingRef.current = undefined;
    }

    return () => {
      pendingRef.current = {
        jobId,
        timeout: setTimeout(() => {
          cancelJob().catch(() => {});
        }, 0),
      };
    };
  }, [jobId, cancelJob]);
};

export default useCancelOnLeave;
