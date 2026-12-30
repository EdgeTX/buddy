import React from "react";
import { ApolloClient, ApolloLink, InMemoryCache } from "@apollo/client";
import { ApolloProvider } from "@apollo/client/react";
import { fireEvent, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { of, Subject } from "rxjs";
import { render } from "test-utils/testing-library";
import JobExecutionModal from "renderer/pages/sdcard/editor/JobExecutionModal";

it("updates the log as files close and lets the user dismiss a failed job", async () => {
  const updates = new Subject<ApolloLink.Result>();
  const onCancelled = vi.fn();
  const onCompleted = vi.fn();
  const job = (progress: number, error: string | null = null) => ({
    __typename: "SdcardWriteJob",
    id: "job",
    cancelled: false,
    stages: {
      __typename: "SdcardWriteJobStages",
      download: {
        __typename: "SdcardWriteJobStage",
        started: true,
        completed: true,
        progress: 100,
        error: null,
      },
      erase: null,
      write: {
        __typename: "SdcardWriteJobWriteStage",
        started: true,
        completed: false,
        progress,
        error,
        writes: ["a", "b"].map((name) => ({
          __typename: "SdcardWriteFileStatus",
          name,
          startTime: "1",
          completedTime: progress && name === "a" ? "2" : null,
        })),
      },
    },
  });
  const link = new ApolloLink(({ operationName }) => {
    if (operationName === "SdcardJobUpdates") {
      return updates;
    }
    if (operationName === "SdcardJobStatus") {
      return of({ data: { sdcardWriteJobStatus: job(0) } });
    }
    return of({ data: { cancelSdcardWriteJob: null } });
  });
  const client = new ApolloClient({ cache: new InMemoryCache(), link });
  render(
    <MemoryRouter>
      <ApolloProvider client={client}>
        <JobExecutionModal
          jobId="job"
          onCancelled={onCancelled}
          onCompleted={onCompleted}
        />
      </ApolloProvider>
    </MemoryRouter>
  );
  fireEvent.click(await screen.findByText("Details"));
  await screen.findByText("a - WRITING...");
  updates.next({ data: { sdcardWriteJobUpdates: job(25) } });
  await screen.findByText("a - DONE");
  expect(screen.getByText("25%")).toBeVisible();
  expect(screen.getByText("b - WRITING...")).toBeVisible();
  updates.next({ data: { sdcardWriteJobUpdates: job(25, "Disk full") } });
  updates.complete();
  await screen.findByText("b - INCOMPLETE");
  expect(screen.getByText("a - DONE")).toBeVisible();
  fireEvent.click(screen.getByText("Cancel"));
  expect(onCancelled).toHaveBeenCalledOnce();
  expect(onCompleted).not.toHaveBeenCalled();
});
