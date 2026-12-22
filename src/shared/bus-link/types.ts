import type { DocumentNode, ExecutionResult } from "graphql";

export type GraphqlRequest = {
  query: DocumentNode;
  operationName?: string;
  variables?: Record<string, unknown>;
};

// Other messages share the same web worker (see webworker/crossboundary), so
// both ends must ignore anything that isn't one of these.

/** Sent by the page to the backend */
export type BusRequest<A = unknown> =
  | { type: "request"; args: { id: string; request: GraphqlRequest } }
  | { type: "init"; args: A };

export type SerializedError = { name: string; message: string; stack?: string };

/** Sent by the backend to the page */
export type BusResponse =
  | { type: "ready" }
  | {
      type: "response";
      args:
        | { id: string; type: "data"; data: ExecutionResult }
        | { id: string; type: "error"; data: SerializedError }
        | { id: string; type: "complete" };
    };
