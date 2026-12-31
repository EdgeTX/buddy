import { useMutation, useQuery, useSubscription } from "@apollo/client/react";
import { gql } from "renderer/__generated__/gql";
import type { SdcardJobUpdatesSubscription } from "renderer/__generated__/gql/graphql";
import { Alert, message, Modal, Typography } from "antd";
import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useNavigate } from "react-router-dom";
import useCancelOnLeave from "renderer/hooks/useCancelOnLeave";
import useSorted from "renderer/hooks/useSorted";
import JobStatusModal from "./JobStatusModal";

type Props = {
  jobId: string;
  onCompleted?: () => void;
  onCancelled?: () => void;
};

type Job = SdcardJobUpdatesSubscription["sdcardWriteJobUpdates"];

const steps = ["download", "erase", "write"] as const;
const failedStep = (job: Job): (typeof steps)[number] | undefined =>
  steps.find((step) => job.stages[step]?.error != null);

// The query and subscription deliver full snapshots independently. Keep a
// terminal result over progress, and never let success mask an error or cancel.
const selectJob = (
  previous: Job | undefined,
  next: Job | undefined
): Job | undefined => {
  if (!previous || !next) return next ?? previous;
  if (failedStep(next)) return next;
  if (failedStep(previous)) return previous;
  if (next.cancelled) return next;
  if (previous.cancelled || previous.stages.write.completed) return previous;
  return next;
};

const JobExecution: React.FC<Props> = ({ jobId, onCompleted, onCancelled }) => {
  const logBoxRef = useRef<HTMLDivElement | null>(null);
  const navigate = useNavigate();
  const {
    data: initial,
    error,
    loading,
  } = useQuery(
    gql(/* GraphQL */ `
      query SdcardJobStatus($jobId: ID!) {
        sdcardWriteJobStatus(jobId: $jobId) {
          id
          cancelled
          stages {
            download {
              ...SdcardWriteJobStageData
            }
            erase {
              ...SdcardWriteJobStageData
            }
            write {
              started
              completed
              progress
              error
              writes {
                startTime
                completedTime
                name
              }
            }
          }
        }
      }

      fragment SdcardWriteJobStageData on SdcardWriteJobStage {
        started
        completed
        progress
        error
      }
    `),
    {
      variables: {
        jobId,
      },
      fetchPolicy: "no-cache",
    }
  );

  const [update, setUpdate] = useState<Job>();
  const [subscriptionError, setSubscriptionError] = useState<string>();
  useSubscription(
    gql(/* GraphQL */ `
      subscription SdcardJobUpdates($jobId: ID!) {
        sdcardWriteJobUpdates(jobId: $jobId) {
          id
          cancelled
          stages {
            download {
              ...SdcardWriteJobStageData
            }
            erase {
              ...SdcardWriteJobStageData
            }
            write {
              started
              completed
              progress
              error
              writes {
                startTime
                completedTime
                name
              }
            }
          }
        }
      }

      fragment SdcardWriteJobStageData on SdcardWriteJobStage {
        started
        completed
        progress
        error
      }
    `),
    {
      variables: { jobId },
      skip: !jobId,
      fetchPolicy: "no-cache",
      ignoreResults: true,
      onData: ({ data }) => {
        const next = data.data?.sdcardWriteJobUpdates;
        if (next?.id === jobId) {
          setUpdate((previous) => selectJob(previous, next));
        }
      },
      onError: (e) => setSubscriptionError(e.message),
    }
  );

  const status = initial?.sdcardWriteJobStatus;
  const jobExists = selectJob(
    status?.id === jobId ? status : undefined,
    update
  );
  const failure = jobExists && failedStep(jobExists);
  const cancelled = !failure && jobExists?.cancelled;
  const completed = !failure && !cancelled && jobExists?.stages.write.completed;
  const statusError =
    subscriptionError ?? (!jobExists ? error?.message : undefined);
  const missing = !jobId || (!loading && !jobExists && statusError == null);

  const [requestCancel] = useMutation(
    gql(/* GraphQL */ `
      mutation CancelSdcardJob($jobId: ID!) {
        cancelSdcardWriteJob(jobId: $jobId)
      }
    `),
    { variables: { jobId } }
  );

  // The parent passes new callbacks on each render. Notify it once and
  // let the leave hook cancel only a job that is still running.
  const settled = useRef(false);
  const cancelling = useRef(false);
  const cancelRunningJob = useCallback(async () => {
    if (settled.current || cancelling.current) return;
    cancelling.current = true;
    try {
      await requestCancel();
    } catch (e) {
      cancelling.current = false;
      void message.error(
        `Could not cancel SD card update: ${
          e instanceof Error ? e.message : String(e)
        }`
      );
    }
  }, [requestCancel]);

  useCancelOnLeave(jobId, cancelRunningJob);

  useEffect(() => {
    if (settled.current || !(missing || failure || cancelled || completed))
      return;
    settled.current = true;
    if (missing) {
      navigate("/sdcard", { replace: true });
    } else if (cancelled) {
      onCancelled?.();
    } else if (completed) {
      onCompleted?.();
    }
  }, [
    missing,
    failure,
    cancelled,
    completed,
    navigate,
    onCompleted,
    onCancelled,
  ]);

  const dismiss = (): void => {
    if (onCancelled) onCancelled();
    else navigate("/sdcard", { replace: true });
  };
  const cancelJob = failure ? dismiss : cancelRunningJob;
  const writes = useSorted(
    jobExists?.stages.write.writes.filter((write) => write.startTime),
    (w1, w2) => Number(w1.startTime) - Number(w2.startTime)
  );
  const logs = writes.map((write) => ({
    id: write.name,
    line: `${write.name} - ${!write.completedTime ? "WRITING..." : "DONE"}`,
  }));

  useLayoutEffect(() => {
    if (logBoxRef.current) {
      logBoxRef.current.scrollTop = logBoxRef.current.scrollHeight;
    }
  }, [logs]);

  if (cancelled || completed || missing) return null;

  if (statusError != null && !failure) {
    return (
      <Modal
        title="SD card status unavailable"
        open
        footer={null}
        onCancel={dismiss}
      >
        <Alert type="error" showIcon title={statusError} />
      </Modal>
    );
  }

  if (!jobExists) return null;
  const { stages } = jobExists;
  const activeStep =
    failure ??
    steps.find((step) => {
      const stage = stages[step];
      return stage && !stage.completed;
    });

  if (!activeStep) {
    return null;
  }

  return (
    <JobStatusModal
      activeStep={activeStep}
      // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
      stepProgress={stages[activeStep]!.progress}
      // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
      stepError={stages[activeStep]!.error}
      stepDetails={
        activeStep === "write" && (
          <div
            ref={logBoxRef}
            style={{
              height: "300px",
              width: "100%",
              backgroundColor: "#e0e0e0",
              overflowY: "scroll",
              padding: "8px",
              fontSize: "12px",
            }}
          >
            {logs.map((log) => (
              <Typography key={log.id}>{log.line}</Typography>
            ))}
          </div>
        )
      }
      onCancel={() => {
        void cancelJob();
      }}
    />
  );
};

// Give each ID its own Apollo operations, callbacks and leave cleanup.
const JobExecutionModal: React.FC<Props> = ({
  jobId,
  onCompleted,
  onCancelled,
}) => (
  <JobExecution
    key={jobId}
    jobId={jobId}
    onCompleted={onCompleted}
    onCancelled={onCancelled}
  />
);

export default JobExecutionModal;
