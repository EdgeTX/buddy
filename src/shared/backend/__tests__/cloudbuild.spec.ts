import { gql } from "@apollo/client";
import { createExecutor } from "test-utils/backend";
import nock from "nock";
import md5 from "md5";

const backend = createExecutor();

describe("Cloudbuild Query", () => {
  describe("cloudbuildTargets", () => {
    it("should return the mixed targets with releases from cloudbuild and github", async () => {
      const { nockDone } = await nock.back(
        "cloudbuild-targets-github-releases.json"
      );
      const { data, errors } = await backend.query({
        query: gql`
          query {
            cloudTargets {
              releases {
                id
                name
                isPrerelease
                timestamp
                excludeTargets
                excludeFlags {
                  name
                  values
                }
              }
              targets {
                id
                name
                tags
              }
              flags {
                id
                values
              }
              tags {
                id
                tagFlags {
                  id
                  values
                }
              }
            }
          }
        `,
      });
      expect(errors).toBeFalsy();
      expect(data?.cloudTargets).toMatchInlineSnapshot(`
        {
          "flags": [
            {
              "id": "language",
              "values": [
                "EN",
                "CZ",
                "DA",
                "DE",
                "EN",
                "ES",
                "FI",
                "FR",
                "IT",
                "PT",
                "SK",
                "SE",
                "PL",
                "HU",
                "NL",
              ],
            },
          ],
          "releases": [
            {
              "excludeFlags": [],
              "excludeTargets": [],
              "id": "nightly",
              "isPrerelease": true,
              "name": "nightly",
              "timestamp": "2023-09-01T02:28:49Z",
            },
            {
              "excludeFlags": [],
              "excludeTargets": [
                "tlitef4",
              ],
              "id": "v2.8.4",
              "isPrerelease": false,
              "name": "EdgeTX "Flying Dutchman" v2.8.4",
              "timestamp": "2023-05-16T10:02:42Z",
            },
          ],
          "tags": [
            {
              "id": "colorlcd",
              "tagFlags": [
                {
                  "id": "language",
                  "values": [
                    "CN",
                    "JP",
                    "TW",
                  ],
                },
              ],
            },
          ],
          "targets": [
            {
              "id": "boxer",
              "name": "RadioMaster Boxer",
              "tags": [],
            },
            {
              "id": "commando8",
              "name": "iFlight Commando 8",
              "tags": [],
            },
            {
              "id": "el18",
              "name": "Flysky EL18",
              "tags": [
                "colorlcd",
              ],
            },
            {
              "id": "lr3pro",
              "name": "BETAFPV LiteRadio 3 Pro",
              "tags": [],
            },
            {
              "id": "nv14",
              "name": "Flysky NV14",
              "tags": [
                "colorlcd",
              ],
            },
            {
              "id": "t12",
              "name": "Jumper T12",
              "tags": [],
            },
            {
              "id": "t16",
              "name": "Jumper T16",
              "tags": [
                "colorlcd",
              ],
            },
            {
              "id": "t18",
              "name": "Jumper T18",
              "tags": [
                "colorlcd",
              ],
            },
            {
              "id": "t8",
              "name": "Radiomaster T8",
              "tags": [],
            },
            {
              "id": "tlite",
              "name": "Jumper T-Lite",
              "tags": [],
            },
            {
              "id": "tlitef4",
              "name": "Jumper T-Lite (F4 MCU)",
              "tags": [],
            },
            {
              "id": "tpro",
              "name": "Jumper T-Pro",
              "tags": [],
            },
            {
              "id": "tx12",
              "name": "Radiomaster TX12MK2",
              "tags": [],
            },
            {
              "id": "tx16s",
              "name": "RadioMaster TX16S",
              "tags": [
                "colorlcd",
              ],
            },
            {
              "id": "x10",
              "name": "FrSky Horus X10",
              "tags": [
                "colorlcd",
              ],
            },
            {
              "id": "x10-access",
              "name": "FrSky Horus X10 Access",
              "tags": [
                "colorlcd",
              ],
            },
            {
              "id": "x12s",
              "name": "FrSky Horus X12S",
              "tags": [
                "colorlcd",
              ],
            },
            {
              "id": "x7",
              "name": "FrSky QX7",
              "tags": [],
            },
            {
              "id": "x7-access",
              "name": "FrSky QX7 Access",
              "tags": [],
            },
            {
              "id": "x9d",
              "name": "FrSky X9D",
              "tags": [],
            },
            {
              "id": "x9dp",
              "name": "FrSky X9D Plus",
              "tags": [],
            },
            {
              "id": "x9dp2019",
              "name": "FrSky X9D Plus 2019",
              "tags": [],
            },
            {
              "id": "x9e",
              "name": "FrSky X9E",
              "tags": [],
            },
            {
              "id": "x9lite",
              "name": "FrSky X9 Lite",
              "tags": [],
            },
            {
              "id": "x9lites",
              "name": "FrSky X9 Lite S",
              "tags": [],
            },
            {
              "id": "xlite",
              "name": "FrSky X-Lite",
              "tags": [],
            },
            {
              "id": "xlites",
              "name": "FrSky X-Lite S",
              "tags": [],
            },
            {
              "id": "zorro",
              "name": "RadioMaster Zorro",
              "tags": [],
            },
          ],
        }
      `);
      nockDone();
    });

    it("should return the flag values excluded by each release", async () => {
      nock("https://cloudbuild.edgetx.org")
        .get("/api/targets")
        .reply(200, {
          releases: {
            nightly: { sha: "000" },
            "v2.12.5": {
              sha: "211",
              exclude_flags: { language: ["AR", "FR"] },
            },
          },
          flags: { language: { values: ["EN", "FR"] } },
          tags: {},
          targets: {},
        });
      nock("https://api.github.com")
        .get("/repos/EdgeTX/edgetx/releases")
        .query(true)
        .reply(200, [
          {
            tag_name: "nightly",
            name: "nightly",
            prerelease: true,
            created_at: "2026-11-01T00:00:00Z",
          },
          {
            tag_name: "v2.12.5",
            name: "v2.12.5",
            prerelease: false,
            created_at: "2026-10-01T00:00:00Z",
          },
        ]);

      const { data, errors } = await backend.query({
        query: gql`
          query {
            cloudTargets {
              releases {
                id
                excludeFlags {
                  name
                  values
                }
              }
            }
          }
        `,
      });
      expect(errors).toBeFalsy();
      expect(data).toEqual({
        cloudTargets: {
          releases: [
            { id: "nightly", excludeFlags: [] },
            {
              id: "v2.12.5",
              excludeFlags: [{ name: "language", values: ["AR", "FR"] }],
            },
          ],
        },
      });
    });

    it("should fall back to cloudbuild releases when github is unavailable", async () => {
      nock("https://cloudbuild.edgetx.org")
        .get("/api/targets")
        .reply(200, {
          releases: {
            nightly: { sha: "000" },
            "v3.0.0-rc1": { sha: "300" },
            "v2.12.5": {
              sha: "211",
              exclude_targets: ["x7access"],
              exclude_flags: { language: ["AR"] },
            },
          },
          flags: {},
          tags: {},
          targets: {},
        });
      nock("https://api.github.com")
        .get("/repos/EdgeTX/edgetx/releases")
        .query(true)
        .reply(403, { message: "API rate limit exceeded" });

      const { data, errors } = await backend.query({
        query: gql`
          query {
            cloudTargets {
              releases {
                id
                name
                description
                isPrerelease
                timestamp
                excludeTargets
                excludeFlags {
                  name
                  values
                }
              }
            }
          }
        `,
      });
      expect(errors).toBeFalsy();
      expect(data).toEqual({
        cloudTargets: {
          releases: [
            {
              id: "nightly",
              name: "nightly",
              description: null,
              isPrerelease: true,
              timestamp: null,
              excludeTargets: [],
              excludeFlags: [],
            },
            {
              id: "v3.0.0-rc1",
              name: "v3.0.0-rc1",
              description: null,
              isPrerelease: true,
              timestamp: null,
              excludeTargets: [],
              excludeFlags: [],
            },
            {
              id: "v2.12.5",
              name: "v2.12.5",
              description: null,
              isPrerelease: false,
              timestamp: null,
              excludeTargets: ["x7access"],
              excludeFlags: [{ name: "language", values: ["AR"] }],
            },
          ],
        },
      });
    });
  });

  describe("cloudbuildFirmwareStatus", () => {
    it("should return a status with build success and download url", async () => {
      const { nockDone } = await nock.back("cloudbuild-job-status.json");

      const { data, errors } = await backend.query({
        query: gql`
          query CloudFirmware($params: CloudFirmwareParams!) {
            cloudFirmware(params: $params) {
              status
              downloadUrl
              base64Data
            }
          }
        `,
        variables: {
          params: {
            release: "v2.8.4",
            target: "boxer",
            flags: [{ name: "language", value: "FR" }],
          },
        },
      });

      expect(errors).toBeFalsy();
      const cloudFirmware = data?.cloudFirmware as any;
      expect(cloudFirmware.status).toEqual("BUILD_SUCCESS");
      expect(cloudFirmware.downloadUrl).toMatchInlineSnapshot(
        `"https://test-cloudbuild.edgetx.org/da28e356449e54c57f0e5e356bd5ec5709128ff7-fe4a260cd3251164f544654df3504a9c5d7f1e0b0d8a565941415ed4e9b8e042.bin"`
      );
      expect(md5(cloudFirmware.base64Data as string)).toMatchInlineSnapshot(
        '"ad9d2d0efef4247c9065a8a175c540a9"'
      );

      nockDone();
    });
  });

  describe("cloudbuildFirmwareCreate", () => {
    it("should return a status with build success and download url", async () => {
      const { nockDone } = await nock.back("cloudbuild-job-create.json");

      const { data, errors } = await backend.mutate({
        mutation: gql`
          mutation CreateCloudFirmware($params: CloudFirmwareParams!) {
            createCloudFirmware(params: $params) {
              status
              downloadUrl
            }
          }
        `,
        variables: {
          params: {
            release: "v2.11.0",
            target: "boxer",
            flags: [{ name: "language", value: "FR" }],
          },
        },
      });

      expect(errors).toBeFalsy();
      const cloudFirmware = data?.createCloudFirmware as any;
      expect(cloudFirmware.status).toEqual("BUILD_SUCCESS");
      expect(cloudFirmware.downloadUrl).toMatchInlineSnapshot(
        `"https://test-cloudbuild.edgetx.org/8369a2e23a7253a9ea4c9a8cb7c80e5fcf23d235-fe4a260cd3251164f544654df3504a9c5d7f1e0b0d8a565941415ed4e9b8e042.bin"`
      );

      nockDone();
    });
  });

  describe("failed builds", () => {
    const failedJob = {
      status: "BUILD_ERROR",
      error_type: "too_big",
      error: "The firmware is too big",
      artifacts: [],
    };
    const params = { release: "v2.11.6", target: "tx12mk2", flags: [] };

    it("should return the reason", async () => {
      nock("https://cloudbuild.edgetx.org")
        .post("/api/jobs")
        .reply(201, failedJob)
        .post("/api/status")
        .reply(200, failedJob);

      const created = await backend.mutate({
        mutation: gql`
          mutation CreateCloudFirmware($params: CloudFirmwareParams!) {
            createCloudFirmware(params: $params) {
              status
              downloadUrl
              error
              errorType
            }
          }
        `,
        variables: { params },
      });
      const queried = await backend.query({
        query: gql`
          query CloudFirmware($params: CloudFirmwareParams!) {
            cloudFirmware(params: $params) {
              status
              downloadUrl
              error
              errorType
            }
          }
        `,
        variables: { params },
      });

      const expected = {
        status: "BUILD_ERROR",
        downloadUrl: null,
        error: "The firmware is too big",
        errorType: "too_big",
      };
      expect(created.errors).toBeFalsy();
      expect(created.data?.createCloudFirmware).toEqual(expected);
      expect(queried.errors).toBeFalsy();
      expect(queried.data?.cloudFirmware).toEqual(expected);
    });

    it("should pass the reason on when waiting for the build", async () => {
      nock("https://cloudbuild.edgetx.org")
        .post("/api/status")
        .reply(200, failedJob);

      await expect(
        backend.context.cloudbuild.waitForJobSuccess(params, () => {})
      ).rejects.toMatchObject({
        message: "The firmware is too big",
        errorType: "too_big",
      });
    });

    it("should not need a reason", async () => {
      nock("https://cloudbuild.edgetx.org")
        .post("/api/status")
        .reply(200, { status: "BUILD_ERROR" });

      await expect(
        backend.context.cloudbuild.waitForJobSuccess(params, () => {})
      ).rejects.toMatchObject({ message: "Build failed" });
    });
  });

  it("should tell Cloudbuild that the desktop app is asking", async () => {
    nock("https://cloudbuild.edgetx.org", {
      reqheaders: {
        "user-agent": /^EdgeTX-Buddy\/\S+ \((Windows|macOS|Linux)\)$/,
      },
    })
      .get("/api/targets")
      .reply(200, {})
      .post("/api/jobs")
      .reply(200, { status: "WAITING_FOR_BUILD" })
      .post("/api/status")
      .reply(200, { status: "BUILD_IN_PROGRESS" });

    const { cloudbuild } = backend.context;
    const params = { release: "v2.12.6", target: "tx16s", flags: [] };
    await cloudbuild.fetchTargets();
    await cloudbuild.createJob(params);
    await cloudbuild.queryJobStatus(params);
    expect(nock.isDone()).toBe(true);
  });
});
