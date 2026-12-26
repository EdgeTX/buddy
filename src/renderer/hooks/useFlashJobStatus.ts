import { useQuery } from "@apollo/client/react";
import { gql } from "renderer/__generated__/gql";
import type { FlashJobStatusQuery } from "renderer/__generated__/gql/graphql";
import { useEffect } from "react";

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
export default (jobId?: string) => {
  const { data, subscribeToMore, error, loading } = useQuery(
    gql(/* GraphQL */ `
      query FlashJobStatus($jobId: ID!) {
        flashJobStatus(jobId: $jobId) {
          id
          cancelled
          meta {
            firmware {
              target
              version
            }
            deviceId
          }
          stages {
            connect {
              ...FlashJobStageData
            }
            build {
              ...FlashJobStageData
            }
            download {
              ...FlashJobStageData
            }
            eraseBL {
              ...FlashJobStageData
            }
            flashBL {
              ...FlashJobStageData
            }
            reboot {
              ...FlashJobStageData
            }
            erase {
              ...FlashJobStageData
            }
            flash {
              ...FlashJobStageData
            }
          }
        }
      }

      fragment FlashJobStageData on FlashStage {
        started
        completed
        progress
        error
        errorType
        status {
          jobStatus
          startedAt
        }
      }
    `),
    {
      variables: {
        jobId: jobId ?? "",
      },
      skip: !jobId,
      fetchPolicy: "cache-and-network",
    }
  );

  useEffect(() => {
    if (jobId) {
      const unsub = subscribeToMore({
        document: gql(/* GraphQL */ `
          subscription FlashJobUpdates($jobId: ID!) {
            flashJobStatusUpdates(jobId: $jobId) {
              id
              cancelled
              stages {
                connect {
                  ...FlashJobStageData
                }
                build {
                  ...FlashJobStageData
                }
                download {
                  ...FlashJobStageData
                }
                eraseBL {
                  ...FlashJobStageData
                }
                flashBL {
                  ...FlashJobStageData
                }
                reboot {
                  ...FlashJobStageData
                }
                erase {
                  ...FlashJobStageData
                }
                flash {
                  ...FlashJobStageData
                }
              }
            }
          }

          fragment FlashJobStageData on FlashStage {
            started
            completed
            progress
            error
            errorType
            status {
              jobStatus
              startedAt
            }
          }
        `),
        variables: {
          jobId,
        },
        onError: () => {},
        updateQuery: (existing, { subscriptionData }) => ({
          flashJobStatus: {
            // An update can arrive before the query's own result, which then
            // fills in the rest (`meta`). Don't drop it, as it could be the last.
            // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
            ...(existing as FlashJobStatusQuery).flashJobStatus!,
            ...subscriptionData.data.flashJobStatusUpdates,
          },
        }),
      });

      return unsub;
    }

    return undefined;
  }, [jobId, subscribeToMore]);

  const jobCancelled = !!data?.flashJobStatus?.cancelled;
  const jobExists = !!data?.flashJobStatus;
  const jobCompleted = !!data?.flashJobStatus?.stages.flash.completed;
  const jobError = (
    Object.values(data?.flashJobStatus?.stages ?? {}).find(
      (stage) => stage && typeof stage !== "string" && stage.error
    ) as { error: string } | undefined
  )?.error;

  return {
    data,
    error,
    loading,
    jobCancelled,
    jobExists,
    jobCompleted,
    jobError,
  };
};
