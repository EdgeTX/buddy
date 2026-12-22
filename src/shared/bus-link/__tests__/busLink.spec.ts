import { ApolloClient, gql, InMemoryCache } from "@apollo/client";
import { makeExecutableSchema } from "@graphql-tools/schema";
import { EventEmitter } from "events";
import type { IpcMain, IpcRenderer } from "electron";
import {
  createBusBackend,
  createSchemaExecutor,
} from "shared/bus-link/backend";
import { createElectronBusLink, electronBus } from "shared/bus-link/electron";
import { createBusLink } from "shared/bus-link/link";
import type { BusRequest, BusResponse } from "shared/bus-link/types";

const schema = makeExecutableSchema({
  typeDefs: /* GraphQL */ `
    type Query {
      hello(name: String!): String
      broken: String
    }
    type Subscription {
      count: Int
    }
  `,
  resolvers: {
    Query: {
      hello: (_, { name }: { name: string }, { greeting }) =>
        `${greeting as string} ${name}`,
      broken: () => {
        throw new Error("resolver failed");
      },
    },
    Subscription: {
      count: {
        // eslint-disable-next-line @typescript-eslint/require-await
        async *subscribe() {
          yield { count: 1 };
          yield { count: 2 };
        },
      },
    },
  },
});

const HELLO = gql`
  query Hello {
    hello(name: "radio")
  }
`;

const createClient = (link: ApolloClient.Options["link"]): ApolloClient =>
  new ApolloClient({ cache: new InMemoryCache(), link });

const setup = (
  createExecutor: (greeting: string) => ReturnType<typeof createSchemaExecutor>
) => {
  // Copy messages, as real transports do
  const copy = <T>(message: T): T => JSON.parse(JSON.stringify(message)) as T;
  let request: (message: BusRequest<string>) => void;
  let respond: (message: BusResponse) => void;
  const link = createBusLink<string>({
    send: (message) => {
      request(copy(message));
    },
    onResponse: (handler) => {
      respond = handler;
    },
  });
  createBusBackend<string>({
    registerBus: (onRequest) => {
      request = (message) =>
        void onRequest(message, (response) => {
          respond(copy(response));
        });
    },
    createExecutor,
  }).listen();

  return {
    link,
    client: createClient(link),
    request: (message: unknown) => {
      request(message as BusRequest<string>);
    },
    respond: (message: unknown) => {
      respond(message as BusResponse);
    },
  };
};

const schemaExecutor = (
  greeting: string
): ReturnType<typeof createSchemaExecutor> =>
  createSchemaExecutor({ schema, context: () => ({ greeting }) });

describe("bus link", () => {
  it("should use the args the backend was last initialised with", async () => {
    const { client, link } = setup(schemaExecutor);

    await link.initialiseBackend("Hi");
    expect((await client.query({ query: HELLO })).data).toEqual({
      hello: "Hi radio",
    });

    await link.initialiseBackend("Hello");
    expect(
      (await client.query({ query: HELLO, fetchPolicy: "network-only" })).data
    ).toEqual({ hello: "Hello radio" });
  });

  it("should pass on every subscription result, then complete", async () => {
    const { client, link } = setup(schemaExecutor);
    await link.initialiseBackend("Hi");

    const results: unknown[] = [];
    await new Promise<void>((resolve) => {
      client
        .subscribe({
          query: gql`
            subscription Count {
              count
            }
          `,
        })
        .subscribe({
          next: ({ data }) => results.push(data),
          complete: resolve,
        });
    });

    expect(results).toEqual([{ count: 1 }, { count: 2 }]);
  });

  it("should pass on errors from a resolver", async () => {
    const { client, link } = setup(schemaExecutor);
    await link.initialiseBackend("Hi");

    await expect(
      client.query({
        query: gql`
          query Broken {
            broken
          }
        `,
      })
    ).rejects.toThrow("resolver failed");
  });

  it("should pass on errors thrown before a query could run", async () => {
    const { client } = setup(schemaExecutor);

    await expect(client.query({ query: HELLO })).rejects.toThrow(
      "Backend has not been initialised"
    );
  });

  it("should ignore other messages on the same transport", async () => {
    const { client, link, request, respond } = setup(schemaExecutor);
    await link.initialiseBackend("Hi");

    const other = { type: "showDirectoryPicker", args: { id: 1, args: [] } };
    request(other);
    respond(other);

    expect((await client.query({ query: HELLO })).data).toEqual({
      hello: "Hi radio",
    });
  });

  it("should work over electron ipc, until the window is closed", async () => {
    const main = new EventEmitter();
    const renderer = new EventEmitter();
    const isDestroyed = vitest.fn(() => false);
    const send = vitest.fn((channel: string, message: unknown) =>
      renderer.emit(channel, {}, message)
    );

    createBusBackend({
      registerBus: electronBus(main as unknown as IpcMain),
      executor: schemaExecutor("Hi"),
    }).listen();
    const client = createClient(
      createElectronBusLink({
        on: renderer.on.bind(renderer),
        send: (channel: string, message: unknown) =>
          main.emit(channel, { sender: { isDestroyed, send } }, message),
      } as unknown as IpcRenderer)
    );

    expect((await client.query({ query: HELLO })).data).toEqual({
      hello: "Hi radio",
    });

    send.mockClear();
    isDestroyed.mockReturnValue(true);
    void client.query({ query: HELLO, fetchPolicy: "network-only" });
    await new Promise((resolve) => {
      setTimeout(resolve, 20);
    });
    expect(isDestroyed).toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });
});
