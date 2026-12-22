import { ApolloLink } from "@apollo/client";
import { Observable, Subscriber } from "rxjs";
import type { BusRequest, BusResponse, SerializedError } from "./types";

const deserializeError = ({ name, message, stack }: SerializedError): Error =>
  Object.assign(new Error(message), { name, stack });

export type BusLink<A> = ApolloLink & {
  /** (Re)creates the backend with the given args. Resolves once it's ready. */
  initialiseBackend: (args: A) => Promise<void>;
};

/** An Apollo link which sends operations to a backend over a message bus */
export const createBusLink = <A = unknown>({
  send,
  onResponse,
}: {
  send: (message: BusRequest<A>) => void;
  onResponse: (handler: (response: BusResponse) => void) => void;
}): BusLink<A> => {
  let counter = 0;
  let onReady: (() => void) | undefined;
  const subscribers = new Map<string, Subscriber<ApolloLink.Result>>();

  onResponse((message) => {
    if (message.type === "ready") {
      onReady?.();
      return;
    }

    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
    if (message.type !== "response") {
      return;
    }

    const { args } = message;
    const subscriber = subscribers.get(args.id);
    if (args.type === "data") {
      subscriber?.next(args.data);
    } else if (args.type === "error") {
      subscriber?.error(deserializeError(args.data));
    } else {
      subscriber?.complete();
    }
  });

  const link = new ApolloLink(
    ({ operationName, variables, query }) =>
      new Observable((subscriber) => {
        counter += 1;
        const id = counter.toString();
        subscribers.set(id, subscriber);
        send({
          type: "request",
          args: { id, request: { operationName, variables, query } },
        });

        return () => {
          subscribers.delete(id);
        };
      })
  );

  return Object.assign(link, {
    initialiseBackend: async (args: A) =>
      new Promise<void>((resolve) => {
        onReady = resolve;
        send({ type: "init", args });
      }),
  });
};
