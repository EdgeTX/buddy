import {
  execute,
  getOperationAST,
  GraphQLSchema,
  OperationTypeNode,
  subscribe,
} from "graphql";
import type { ExecutionResult } from "graphql";
import type {
  BusRequest,
  BusResponse,
  GraphqlRequest,
  SerializedError,
} from "./types";

export type Executor = (
  request: GraphqlRequest
) => Promise<ExecutionResult | AsyncIterable<ExecutionResult>>;

/** Connects the backend to a message transport, e.g. a web worker */
export type RegisterBus<A> = (
  onRequest: (
    message: BusRequest<A>,
    respond: (response: BusResponse) => void
  ) => Promise<void>
) => void;

type BusBackendOptions<A> = {
  registerBus: RegisterBus<A>;
} & (
  | { executor: Executor }
  | { createExecutor: (args: A) => Promise<Executor> | Executor }
);

export const createSchemaExecutor =
  ({
    schema,
    context,
  }: {
    schema: GraphQLSchema;
    context: () => unknown;
  }): Executor =>
  async ({ query, variables, operationName }) => {
    const args = {
      schema,
      contextValue: context(),
      variableValues: variables,
      operationName,
      document: query,
    };

    return getOperationAST(query, operationName)?.operation ===
      OperationTypeNode.SUBSCRIPTION
      ? subscribe(args)
      : execute(args);
  };

const isAsyncIterable = <T extends object>(
  value: T | AsyncIterable<T>
): value is AsyncIterable<T> => Symbol.asyncIterator in value;

// Not every transport keeps an Error's details, so send them as plain data
const serializeError = (error: unknown): SerializedError =>
  error instanceof Error
    ? { name: error.name, message: error.message, stack: error.stack }
    : { name: "Error", message: String(error) };

export const createBusBackend = <A = unknown>(
  options: BusBackendOptions<A>
): { initialise: (args: A) => Promise<void>; listen: () => void } => {
  let executor = "executor" in options ? options.executor : undefined;

  const initialise = async (args: A): Promise<void> => {
    if ("createExecutor" in options) {
      executor = await options.createExecutor(args);
    }
  };

  return {
    initialise,
    listen: () => {
      options.registerBus(async (message, respond) => {
        if (message.type === "init") {
          await initialise(message.args);
          respond({ type: "ready" });
          return;
        }

        // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
        if (message.type !== "request") {
          return;
        }

        const { id, request } = message.args;
        try {
          if (!executor) {
            throw new Error("Backend has not been initialised");
          }

          const result = await executor(request);
          if (isAsyncIterable(result)) {
            // Subscriptions keep going until their source ends
            // eslint-disable-next-line no-restricted-syntax
            for await (const data of result) {
              respond({ type: "response", args: { id, type: "data", data } });
            }
          } else {
            respond({
              type: "response",
              args: { id, type: "data", data: result },
            });
          }
          respond({ type: "response", args: { id, type: "complete" } });
        } catch (error) {
          respond({
            type: "response",
            args: { id, type: "error", data: serializeError(error) },
          });
        }
      });
    },
  };
};
