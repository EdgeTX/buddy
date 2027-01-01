import { ApolloClient, ApolloLink, InMemoryCache } from "@apollo/client";
import { ApolloProvider } from "@apollo/client/react";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import React from "react";
import { MemoryRouter } from "react-router-dom";
import { of, Subject, throwError } from "rxjs";
import { render } from "test-utils/testing-library";
import JobExecutionModal from "renderer/pages/sdcard/editor/JobExecutionModal";

const job = (completed: boolean, error: string | null = null, id = "a") => ({
  __typename: "SdcardWriteJob",
  id,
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
      completed,
      progress: completed ? 100 : 99.999,
      error,
      writes: [],
    },
  },
});

const streams = () => ({
  status: new Subject<ApolloLink.Result>(),
  updates: new Subject<ApolloLink.Result>(),
});

const renderJob = (rejectFirstCancel = false) => {
  const a = streams();
  const b = streams();
  const onCompleted = vi.fn<(id: string) => void>();
  const onCancelled = vi.fn<(id: string) => void>();
  const cancellations: unknown[] = [];
  const link = new ApolloLink(({ operationName, variables }) => {
    const source = variables.jobId === "a" ? a : b;
    if (operationName === "SdcardJobStatus") {
      return source.status;
    }
    if (operationName === "SdcardJobUpdates") {
      return source.updates;
    }
    cancellations.push(variables.jobId);
    if (rejectFirstCancel && cancellations.length === 1) {
      return throwError(() => new Error("Device busy"));
    }
    return of({ data: { cancelSdcardWriteJob: null } });
  });
  const client = new ApolloClient({ cache: new InMemoryCache(), link });
  const modal = (id: string) => (
    <React.StrictMode>
      <MemoryRouter
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <ApolloProvider client={client}>
          <JobExecutionModal
            jobId={id}
            onCompleted={() => onCompleted(id)}
            onCancelled={() => onCancelled(id)}
          />
        </ApolloProvider>
      </MemoryRouter>
    </React.StrictMode>
  );
  const { rerender, unmount } = render(modal("a"));
  return {
    ...a,
    b,
    onCompleted,
    onCancelled,
    cancellations,
    unmount,
    show: (id: string) => rerender(modal(id)),
  };
};

it("shows a write failure even when progress rounds to 100%", async () => {
  const { status, updates, onCompleted } = renderJob();
  status.next({ data: { sdcardWriteJobStatus: job(false) } });
  status.complete();
  await screen.findByText("Writing");
  expect(screen.getByRole("img", { name: "loading" })).toBeVisible();

  act(() => {
    updates.next({ data: { sdcardWriteJobUpdates: job(false, "Disk full") } });
    updates.complete();
  });
  expect(await screen.findByText("Disk full")).toBeVisible();
  expect(
    screen.queryByRole("img", { name: "loading" })
  ).not.toBeInTheDocument();
  expect(screen.queryByText("Writing")).not.toBeInTheDocument();
  expect(onCompleted).not.toHaveBeenCalled();
});

it("keeps completion when an older status arrives in the same render", async () => {
  const { status, updates, onCompleted } = renderJob();
  act(() => {
    updates.next({ data: { sdcardWriteJobUpdates: job(true) } });
    updates.complete();
    status.next({ data: { sdcardWriteJobStatus: job(false) } });
    status.complete();
  });

  await waitFor(() => expect(onCompleted).toHaveBeenCalledOnce());
  expect(screen.queryByText("Writing")).not.toBeInTheDocument();
});

it("notifies once despite new callbacks, and never cancels a finished job on unmount", async () => {
  const { updates, show, unmount, onCompleted, cancellations } = renderJob();
  act(() => updates.next({ data: { sdcardWriteJobUpdates: job(true) } }));
  show("a");
  act(() => updates.next({ data: { sdcardWriteJobUpdates: job(true) } }));
  unmount();
  await waitFor(() => expect(updates.observed).toBe(false));
  expect(onCompleted.mock.calls).toEqual([["a"]]);
  expect(cancellations).toEqual([]);
});

it("cancels the previous ID on switch and ignores its late events", async () => {
  const { show, status, updates, b, cancellations, onCompleted } = renderJob();
  show("b");
  act(() => {
    updates.next({ data: { sdcardWriteJobUpdates: job(true) } });
    status.next({ data: { sdcardWriteJobStatus: job(true) } });
    b.status.next({ data: { sdcardWriteJobStatus: job(false, null, "b") } });
  });
  await screen.findByText("Writing");
  await waitFor(() => expect(updates.observed).toBe(false));
  expect(cancellations).toEqual(["a"]);
  expect(onCompleted).not.toHaveBeenCalled();
  act(() =>
    b.updates.next({ data: { sdcardWriteJobUpdates: job(true, null, "b") } })
  );
  expect(onCompleted.mock.calls).toEqual([["b"]]);
});

it("keeps consecutive completions separate and ignores mismatched IDs", async () => {
  const { show, updates, b, onCompleted } = renderJob();
  act(() => updates.next({ data: { sdcardWriteJobUpdates: job(true) } }));
  show("b");
  act(() => {
    b.status.next({ data: { sdcardWriteJobStatus: job(false, null, "b") } });
    b.updates.next({ data: { sdcardWriteJobUpdates: job(true) } });
  });
  await screen.findByText("Writing");
  expect(onCompleted.mock.calls).toEqual([["a"]]);
  act(() =>
    b.updates.next({ data: { sdcardWriteJobUpdates: job(true, null, "b") } })
  );
  expect(onCompleted.mock.calls).toEqual([["a"], ["b"]]);
});

it("does not lose an error from the status query behind a progress update", async () => {
  const { status, updates, onCompleted } = renderJob();
  act(() => {
    updates.next({ data: { sdcardWriteJobUpdates: job(false) } });
    status.next({
      data: { sdcardWriteJobStatus: job(false, "Write protected") },
    });
    status.complete();
  });
  expect(await screen.findByText("Write protected")).toBeVisible();
  expect(onCompleted).not.toHaveBeenCalled();
});

it("keeps a failed update visible across stale progress and dismisses it without success", async () => {
  const { updates, onCompleted, onCancelled } = renderJob();
  act(() => {
    updates.next({
      data: { sdcardWriteJobUpdates: job(false, "Close failed") },
    });
    updates.next({ data: { sdcardWriteJobUpdates: job(false) } });
    updates.complete();
  });
  expect(await screen.findByText("Close failed")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(onCancelled).toHaveBeenCalledOnce();
  expect(onCompleted).not.toHaveBeenCalled();
});

it("does not treat a cancelled write as successful or cancel it twice", async () => {
  const { updates, onCompleted, onCancelled, unmount, cancellations } =
    renderJob();
  act(() =>
    updates.next({
      data: { sdcardWriteJobUpdates: { ...job(true), cancelled: true } },
    })
  );
  unmount();
  await waitFor(() => expect(updates.observed).toBe(false));
  expect(onCancelled).toHaveBeenCalledOnce();
  expect(onCompleted).not.toHaveBeenCalled();
  expect(cancellations).toEqual([]);
});

it("does not hide a stage error behind a completion flag", async () => {
  const { updates, onCompleted } = renderJob();
  act(() =>
    updates.next({ data: { sdcardWriteJobUpdates: job(true, "Flush failed") } })
  );
  expect(await screen.findByText("Flush failed")).toBeVisible();
  expect(onCompleted).not.toHaveBeenCalled();
});

it("leaves a running job once and ignores completion after unmount", async () => {
  const { updates, unmount, onCompleted, cancellations } = renderJob();
  unmount();
  act(() => updates.next({ data: { sdcardWriteJobUpdates: job(true) } }));
  await waitFor(() => expect(updates.observed).toBe(false));
  expect(cancellations).toEqual(["a"]);
  expect(onCompleted).not.toHaveBeenCalled();
});

it("accepts a completed query even when the subscription has only sent progress", async () => {
  const { status, updates, onCompleted } = renderJob();
  act(() => {
    updates.next({ data: { sdcardWriteJobUpdates: job(false) } });
    status.next({ data: { sdcardWriteJobStatus: job(true) } });
    status.complete();
  });
  await waitFor(() => expect(onCompleted).toHaveBeenCalledOnce());
  expect(screen.queryByText("Writing")).not.toBeInTheDocument();
});

it("shows a disconnected subscription without reporting success", async () => {
  const { status, updates, onCompleted } = renderJob();
  status.next({ data: { sdcardWriteJobStatus: job(false) } });
  status.complete();
  await screen.findByText("Writing");
  act(() => updates.error(new Error("Connection lost")));
  expect(await screen.findByText(/Connection lost/)).toBeVisible();
  expect(
    screen.queryByRole("img", { name: "loading" })
  ).not.toBeInTheDocument();
  expect(onCompleted).not.toHaveBeenCalled();
});

it("cancels the active job only once when its acknowledgement triggers unmount", async () => {
  const { status, updates, cancellations, unmount, onCancelled, onCompleted } =
    renderJob();
  status.next({ data: { sdcardWriteJobStatus: job(false) } });
  status.complete();
  fireEvent.click(await screen.findByRole("button", { name: "Cancel" }));
  act(() =>
    updates.next({
      data: { sdcardWriteJobUpdates: { ...job(false), cancelled: true } },
    })
  );
  unmount();
  await waitFor(() => expect(updates.observed).toBe(false));
  expect(cancellations).toEqual(["a"]);
  expect(onCancelled).toHaveBeenCalledOnce();
  expect(onCompleted).not.toHaveBeenCalled();
});

it("keeps a genuine error visible if cancellation races with a failed close", async () => {
  const { updates, onCompleted, onCancelled } = renderJob();
  act(() =>
    updates.next({
      data: {
        sdcardWriteJobUpdates: {
          ...job(false, "Close failed"),
          cancelled: true,
        },
      },
    })
  );
  expect(await screen.findByText("Close failed")).toBeVisible();
  expect(onCancelled).not.toHaveBeenCalled();
  expect(onCompleted).not.toHaveBeenCalled();
});

it("reports a rejected cancellation and allows a retry", async () => {
  const { updates, cancellations, onCompleted, onCancelled } = renderJob(true);
  act(() => updates.next({ data: { sdcardWriteJobUpdates: job(false) } }));
  const cancel = await screen.findByRole("button", { name: "Cancel" });
  fireEvent.click(cancel);
  expect(await screen.findByText(/Device busy/)).toBeVisible();
  fireEvent.click(cancel);
  await waitFor(() => expect(cancellations).toEqual(["a", "a"]));
  expect(onCompleted).not.toHaveBeenCalled();
  expect(onCancelled).not.toHaveBeenCalled();
});

it("does not revive a completed query with a stale progress snapshot", async () => {
  const { status, updates, onCompleted } = renderJob();
  status.next({ data: { sdcardWriteJobStatus: job(true) } });
  status.complete();
  await waitFor(() => expect(onCompleted).toHaveBeenCalledOnce());
  act(() => updates.next({ data: { sdcardWriteJobUpdates: job(false) } }));
  expect(screen.queryByText("Writing")).not.toBeInTheDocument();
  expect(onCompleted).toHaveBeenCalledOnce();
});
