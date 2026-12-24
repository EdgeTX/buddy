import { gql, InMemoryCache } from "@apollo/client";
import { MockedProvider } from "@apollo/client/testing/react";
import { GraphQLError } from "graphql";
import React from "react";
import {
  firmwareReleaseInfoQuery,
  firmwarePrBuildInfoQuery,
  localFirmwareInfoQuery,
} from "test-utils/mocks";
import { render } from "test-utils/testing-library";
import FirmwareSummary from "renderer/components/firmware/FirmwareSummary";
import {
  examplePrs,
  exampleReleasesList,
  exampleTargetsList,
} from "test-utils/data";
import { screen } from "@testing-library/react";
import { encodePrVersion } from "shared/tools";
import snapshotDiff from "snapshot-diff";

const release = exampleReleasesList[1]!;
const releaseTarget = exampleTargetsList[3]!;

const pr = examplePrs[0]!;
const prTarget = exampleTargetsList[0]!;

describe("<FirmwareSummary />", () => {
  describe("Release firmware", () => {
    it("should render the version and target name of the firmware", async () => {
      render(
        <MockedProvider mocks={[firmwareReleaseInfoQuery(0)]}>
          <FirmwareSummary target="nv-14" version="v2.5.0" />
        </MockedProvider>
      );

      await screen.findByText(release.name);
      expect(screen.getByText(release.name)).toBeVisible();
      expect(screen.getByText(releaseTarget.name)).toBeVisible();
    });

    it("should not render the logo when hideIcon is set", async () => {
      render(
        <MockedProvider mocks={[firmwareReleaseInfoQuery(0)]}>
          <FirmwareSummary hideIcon target="nv-14" version="v2.5.0" />
        </MockedProvider>
      );
      await screen.findByText(release.name);
      expect(screen.queryByAltText("EdgeTX logo")).toBeFalsy();
    });

    describe("when the lookup fails", () => {
      it("should render the names picked from CloudBuild", async () => {
        const cache = new InMemoryCache();
        cache.writeQuery({
          query: gql`
            query {
              cloudTargets {
                releases {
                  id
                  name
                }
                targets {
                  id
                  name
                }
              }
            }
          `,
          data: {
            cloudTargets: {
              __typename: "CloudTargets",
              releases: [
                {
                  __typename: "Release",
                  id: "v3.0.0-rc1",
                  name: 'EdgeTX "Milky Way" v3.0.0-rc1',
                },
              ],
              targets: [
                { __typename: "Target", id: "t20", name: "Jumper T20" },
              ],
            },
          },
        });

        render(
          <MockedProvider mocks={[]} cache={cache}>
            <FirmwareSummary target="t20" version="v3.0.0-rc1" />
          </MockedProvider>
        );

        expect(
          await screen.findByText('EdgeTX "Milky Way" v3.0.0-rc1')
        ).toBeVisible();
        expect(screen.getByText("Jumper T20")).toBeVisible();
        expect(screen.queryByText("Unknown firmware")).not.toBeInTheDocument();
      });

      it("should render the picked version and target without any names", async () => {
        render(
          <MockedProvider mocks={[]}>
            <FirmwareSummary target="t20" version="v3.0.0-rc1" />
          </MockedProvider>
        );

        expect(await screen.findByText("v3.0.0-rc1")).toBeVisible();
        expect(screen.getByText("t20")).toBeVisible();
      });

      it("should keep the release name if only the target name fails", async () => {
        const { request, result } = firmwareReleaseInfoQuery(0);
        const { edgeTxRelease } = (
          result as { data: { edgeTxRelease: Record<string, unknown> } }
        ).data;

        render(
          <MockedProvider
            mocks={[
              {
                request,
                result: {
                  data: {
                    edgeTxRelease: {
                      ...edgeTxRelease,
                      firmwareBundle: { id: "", target: null },
                    },
                  },
                  errors: [new GraphQLError("Failed to fetch")],
                },
              },
            ]}
          >
            <FirmwareSummary target="nv-14" version="v2.5.0" />
          </MockedProvider>
        );

        expect(await screen.findByText(release.name)).toBeVisible();
        expect(screen.getByText("nv-14")).toBeVisible();
      });
    });

    it("should render unknown firmware if the release doesn't exist", async () => {
      render(
        <MockedProvider
          mocks={[
            {
              request: firmwareReleaseInfoQuery(0).request,
              result: { data: { edgeTxRelease: null } },
            },
          ]}
        >
          <FirmwareSummary target="nv-14" version="v2.5.0" />
        </MockedProvider>
      );

      expect(await screen.findByText("Unknown firmware")).toBeVisible();
    });
  });

  describe("PR Builds", () => {
    it("should render pr name, commit id, and target name", async () => {
      render(
        <MockedProvider mocks={[firmwarePrBuildInfoQuery(0)]}>
          <FirmwareSummary
            target="nv-14"
            version={
              encodePrVersion({
                prId: pr.id,
                commitId: pr.headCommitId,
              })!
            }
          />
        </MockedProvider>
      );

      await screen.findByText(pr.name);
      expect(screen.getByText(pr.name)).toBeVisible();
      expect(screen.getByText(pr.headCommitId.slice(0, 7))).toBeVisible();
      expect(screen.getByText(prTarget.name)).toBeVisible();
    });
  });

  describe("Local file", () => {
    it("should render the file name", async () => {
      render(
        <MockedProvider mocks={[localFirmwareInfoQuery(0)]}>
          <FirmwareSummary target="file-id-abcd" version="local" />
        </MockedProvider>
      );

      await screen.findByText("xlite-28cdb40.bin");
      expect(screen.getByText("xlite-28cdb40.bin")).toBeVisible();
    });
  });

  it("should render unknown firmware if details fail to load", async () => {
    render(
      <MockedProvider mocks={[]}>
        <FirmwareSummary target="file-id-abcd" version="local" />
      </MockedProvider>
    );

    await screen.findByText("Unknown firmware");
    expect(screen.getByText("Unknown firmware")).toBeVisible();
  });

  it("should render a skeleton whilst firmware info loads", async () => {
    const { asFragment } = render(
      <MockedProvider mocks={[firmwareReleaseInfoQuery(100)]}>
        <FirmwareSummary target="nv-14" version="v2.5.0" />
      </MockedProvider>
    );

    const before = asFragment();
    await screen.findByText(release.name);
    const after = asFragment();

    expect(snapshotDiff(before, after)).toMatchInlineSnapshot(`
      "Snapshot Diff:
      - First value
      + Second value

        <DocumentFragment>
      -   <div>
          <div
      -       class="sc-bdnzsD hHxpFr"
      -       style="margin-bottom: 32px;"
      +     class="ant-space ant-space-vertical ant-space-gap-row-large ant-space-gap-col-large css-var-root"
      +     style="width: 100%;"
          >
            <div
      -         class="ant-skeleton ant-skeleton-element ant-skeleton-active css-var-root"
      +       class="ant-space-item"
            >
      -         <span
      -           class="ant-skeleton-avatar ant-skeleton-avatar-lg ant-skeleton-avatar-square"
      -           style="height: 64px; width: 64px;"
      +       <div
      +         class="sc-bdnzsD hHxpFr"
      +       >
      +         <img
      +           alt="EdgeTX logo"
      +           src="/src/renderer/assets/logo.webp"
      +           style="height: 64px;"
                />
              </div>
            </div>
            <div
      -       class="ant-skeleton ant-skeleton-active css-var-root"
      +       class="ant-space-item"
            >
              <div
      -         class="ant-skeleton-section"
      +         class="sc-bdnzsD hHxpFr"
              >
      -         <ul
      -           class="ant-skeleton-paragraph"
      +         <h5
      +           class="ant-typography css-var-root"
      +           style="text-align: center;"
      +         >
      +           EdgeTX "Dauntless" 2.5.0
      +         </h5>
      +         <span
      +           class="ant-typography ant-typography-secondary css-var-root"
      +           style="text-align: center;"
                >
      -           <li />
      -           <li
      -             style="width: 150px;"
      -           />
      -         </ul>
      +           Frsky Horus X12s
      +         </span>
              </div>
            </div>
          </div>
        </DocumentFragment>"
    `);
  });
});
