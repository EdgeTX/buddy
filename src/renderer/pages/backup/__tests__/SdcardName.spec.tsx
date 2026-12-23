import React from "react";
import {
  ApolloClient,
  ApolloLink,
  InMemoryCache,
  Observable,
} from "@apollo/client";
import { ApolloProvider } from "@apollo/client/react";
import { fireEvent, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { render } from "test-utils/testing-library";
import { describe, expect, it, vi } from "vitest";
import BackupCreateFlow from "renderer/pages/backup/BackupCreateFlow";
import BackupRestoreFlow from "renderer/pages/backup/BackupRestoreFlow";

vi.mock("shared/environment", () => ({ default: { isElectron: true } }));

/** Picks an SD card whose folder has this name */
const pickSdcard = async (page: React.ReactElement, name: string) => {
  const directory = {
    __typename: "SdcardDirectory",
    id: "sdcard-id",
    name,
    isValid: true,
    pack: null,
    models: ["model1"],
    hasLabels: false,
  };
  const link = new ApolloLink(
    () =>
      new Observable((observer) => {
        observer.next({
          data: {
            pickSdcardDirectory: directory,
            sdcardModelsDirectory: directory,
            sdcardModelsWithNames: [],
          },
        });
        observer.complete();
      })
  );
  const client = new ApolloClient({ cache: new InMemoryCache(), link });

  render(
    <MemoryRouter>
      <ApolloProvider client={client}>{page}</ApolloProvider>
    </MemoryRouter>
  );
  fireEvent.click(screen.getByText("Select SD Card"));
  await screen.findByText("Change");
};

describe.each([
  ["Create backup", <BackupCreateFlow key="create" />],
  ["Restore backup", <BackupRestoreFlow key="restore" />],
])("The SD card's name on the %s page", (_, page) => {
  it.each(["\\", "/", ""])(
    "should be 'SD Card' when the browser calls it '%s'",
    async (name) => {
      await pickSdcard(page, name);

      expect(screen.getByText("SD Card")).toBeVisible();
    }
  );

  it.each(["RADIO CARD", "D:\\"])("should be shown for '%s'", async (name) => {
    await pickSdcard(page, name);

    expect(screen.getByText(name)).toBeVisible();
  });
});
