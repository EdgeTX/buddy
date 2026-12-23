import React, { useState } from "react";
import {
  ApolloClient,
  ApolloLink,
  InMemoryCache,
  Observable,
} from "@apollo/client";
import { ApolloProvider } from "@apollo/client/react";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { Modal } from "antd";
import { strToU8, zipSync } from "fflate";
import { render } from "test-utils/testing-library";
import { beforeEach, describe, expect, it, vi } from "vitest";
import BackupUploader from "renderer/pages/backup/file/BackupUploader";

const backupOf = (...models: string[]) =>
  zipSync(
    Object.fromEntries(
      models.map((name) => [
        `MODELS/${name}.yml`,
        strToU8(`header:\n  name: "${name}"\n`),
      ])
    )
  );

// jsdom's File has no arrayBuffer()
const file = (name: string, content: Uint8Array) =>
  Object.assign(new File([content as BlobPart], name), {
    arrayBuffer: async () => Promise.resolve(new Uint8Array(content).buffer),
  });

const toBase64 = (content: Uint8Array) =>
  Buffer.from(content).toString("base64");

type StoredBackup = { id: string; name: string; base64Data: string };

/**
 * The page with a backend that, like the real one, stores backups by their
 * content: a known backup comes back under the name it was first given.
 */
const renderUploader = ({ stored = [] as StoredBackup[], open = "" } = {}) => {
  const backups = [...stored];
  const answered = vi.fn();
  const link = new ApolloLink(
    ({ operationName, variables }) =>
      new Observable((observer) => {
        let data;
        if (operationName === "RegisterLocalBackupWithName") {
          const { name, data: base64Data } = variables as Record<
            string,
            string
          >;
          backups.push({
            id: base64Data!,
            name: name!,
            base64Data: base64Data!,
          });
          data = {
            registerLocalBackup: {
              __typename: "LocalEdgeTxBackup",
              id: base64Data,
              name,
            },
          };
        } else {
          const found = backups.find(({ id }) => id === variables.fileId);
          data = {
            localBackup: found
              ? { __typename: "LocalEdgeTxBackup", ...found }
              : null,
          };
          answered(found?.id);
        }
        setTimeout(() => {
          observer.next({ data });
          observer.complete();
        });
      })
  );
  const client = new ApolloClient({ cache: new InMemoryCache(), link });

  const Page: React.FC = () => {
    const [selected, setSelected] = useState<string | undefined>(open);
    return (
      <BackupUploader
        selectedFile={selected}
        onFileUploaded={setSelected}
        onRestoreModels={vi.fn()}
        directorySelected
      />
    );
  };

  const { container } = render(
    <ApolloProvider client={client}>
      <Page />
    </ApolloProvider>
  );

  return {
    pick: (...files: File[]) => {
      // eslint-disable-next-line testing-library/no-container, testing-library/no-node-access
      fireEvent.change(container.querySelector("input[type=file]")!, {
        target: { files },
      });
    },
    /** Waits until the page has been handed this backup back */
    handedBack: async (content: Uint8Array) => {
      await waitFor(() =>
        expect(answered).toHaveBeenLastCalledWith(toBase64(content))
      );
      // Leave time for the page to deal with it
      await act(async () => {
        await new Promise((resolve) => {
          setTimeout(resolve, 100);
        });
      });
    },
  };
};

const listedModels = () =>
  // eslint-disable-next-line testing-library/no-node-access
  [...document.querySelectorAll(".ant-list-item .ant-checkbox-wrapper")].map(
    ({ textContent }) => textContent
  );

describe("<BackupUploadArea />", () => {
  const warning = vi.spyOn(Modal, "warning");

  beforeEach(() => {
    warning.mockReturnValue({
      destroy: vi.fn(),
      update: vi.fn(),
    });
  });

  it("should add a renamed copy of a known backup without a warning", async () => {
    const content = backupOf("Wing", "Quad");
    const id = toBase64(content);
    const { pick, handedBack } = renderUploader({
      stored: [{ id, name: "backup.etx", base64Data: id }],
    });

    pick(file("renamed.etx", content));
    await handedBack(content);

    expect(listedModels()).toEqual(["Wing", "Quad"]);
    expect(screen.getByText("Restore models (2)")).toBeEnabled();
    expect(warning).not.toHaveBeenCalled();
  });

  it("should add a second, different backup without a warning", async () => {
    const first = backupOf("Wing");
    const second = backupOf("Quad", "Heli");
    const { pick, handedBack } = renderUploader();

    pick(file("first.etx", first));
    await handedBack(first);
    pick(file("second.etx", second));
    await handedBack(second);

    expect(listedModels()).toEqual(["Wing", "Quad", "Heli"]);
    expect(screen.getByText("Restore models (3)")).toBeEnabled();
    expect(warning).not.toHaveBeenCalled();
  });

  it("should add two backups picked together without a warning", async () => {
    const first = backupOf("Wing");
    const second = backupOf("Quad");
    const { pick, handedBack } = renderUploader();

    pick(file("first.etx", first), file("second.etx", second));
    await handedBack(second);

    expect(listedModels()).toEqual(["Wing", "Quad"]);
    expect(warning).not.toHaveBeenCalled();
  });

  it("should warn once about models that really are in the list", async () => {
    const first = backupOf("Wing", "Quad");
    const second = backupOf("Quad", "Heli");
    const { pick, handedBack } = renderUploader();

    pick(file("first.etx", first));
    await handedBack(first);
    pick(file("second.etx", second));
    await handedBack(second);

    expect(listedModels()).toEqual(["Wing", "Quad", "Heli"]);
    expect(warning).toHaveBeenCalledTimes(1);
    expect(warning).toHaveBeenCalledWith(
      expect.objectContaining({
        content:
          "The following models were skipped because they already exist: Quad",
      })
    );
  });

  it("should load the open backup when coming back to the page", async () => {
    const content = backupOf("Wing", "Quad");
    const id = toBase64(content);
    const { handedBack } = renderUploader({
      stored: [{ id, name: "backup.etx", base64Data: id }],
      open: id,
    });

    await handedBack(content);

    expect(listedModels()).toEqual(["Wing", "Quad"]);
    expect(screen.getByText("Restore models (2)")).toBeEnabled();
    expect(warning).not.toHaveBeenCalled();
  });

  it("should stay empty after clearing, and take the same backup again", async () => {
    const content = backupOf("Wing");
    const { pick, handedBack } = renderUploader();

    pick(file("backup.etx", content));
    await handedBack(content);
    fireEvent.click(screen.getByText("Clear all"));
    await screen.findByText(/Click here to select files/);
    expect(listedModels()).toEqual([]);

    pick(file("backup.etx", content));
    await waitFor(() => expect(listedModels()).toEqual(["Wing"]));
    expect(warning).not.toHaveBeenCalled();
  });
});
