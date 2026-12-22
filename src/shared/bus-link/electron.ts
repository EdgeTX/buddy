import type { IpcMain, IpcRenderer } from "electron";
import type { RegisterBus } from "./backend";
import { BusLink, createBusLink } from "./link";
import type { BusRequest, BusResponse } from "./types";

const CHANNEL = "graphql";

/** Used by the main process, to receive requests from the page */
export const electronBus =
  <A>(ipc: IpcMain): RegisterBus<A> =>
  (onRequest) => {
    ipc.on(CHANNEL, (event, message: BusRequest<A>) => {
      void onRequest(message, (response) => {
        if (!event.sender.isDestroyed()) {
          event.sender.send(CHANNEL, response);
        }
      });
    });
  };

/** Used by the page, to send requests to the main process */
export const createElectronBusLink = <A>(
  ipc: Pick<IpcRenderer, "on" | "send">
): BusLink<A> =>
  createBusLink<A>({
    send: (message) => {
      ipc.send(CHANNEL, message);
    },
    onResponse: (handler) => {
      ipc.on(CHANNEL, (_, response: BusResponse) => {
        handler(response);
      });
    },
  });
