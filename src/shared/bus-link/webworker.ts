import type { RegisterBus } from "./backend";
import { BusLink, createBusLink } from "./link";
import type { BusRequest, BusResponse } from "./types";

type WorkerScope = {
  addEventListener: (
    type: "message",
    listener: (event: MessageEvent) => void
  ) => void;
  postMessage: (message: unknown) => void;
};

/** Used by the web worker, to receive requests from the page */
export const webWorkerBus =
  <A>(scope: WorkerScope): RegisterBus<A> =>
  (onRequest) => {
    scope.addEventListener("message", (event) => {
      void onRequest(event.data as BusRequest<A>, (response) => {
        scope.postMessage(response);
      });
    });
  };

/** Used by the page, to send requests to the web worker */
export const createWebWorkerBusLink = <A>(worker: WorkerScope): BusLink<A> =>
  createBusLink<A>({
    send: (message) => {
      worker.postMessage(message);
    },
    onResponse: (handler) => {
      worker.addEventListener("message", (event) => {
        handler(event.data as BusResponse);
      });
    },
  });
