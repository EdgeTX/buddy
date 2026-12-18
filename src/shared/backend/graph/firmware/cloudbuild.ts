import { GraphQLError } from "graphql";
import semver from "semver";
import config from "shared/backend/config";
import type { Release as CloudRelease } from "shared/backend/services/cloudbuild";
import { createBuilder } from "shared/backend/utils/builder";

const builder = createBuilder();

// Without GitHub's prerelease flag, treat rolling builds (e.g. "nightly") and
// semver prereleases (e.g. "v3.0.0-rc1") as prereleases.
const isPrereleaseTag = (tag: string): boolean =>
  !semver.valid(tag) || semver.prerelease(tag) !== null;

const cloudReleaseFields = (
  cloudRelease: CloudRelease
): {
  sha: string;
  excludeTargets: string[];
  excludeFlags: { name: string; values: string[] }[];
} => ({
  sha: cloudRelease.sha,
  excludeTargets: cloudRelease.exclude_targets ?? [],
  excludeFlags: Object.entries(cloudRelease.exclude_flags ?? {}).map(
    ([name, values]) => ({ name, values })
  ),
});

// Targets data

const Flag = builder.simpleObject("Flag", {
  fields: (t) => ({
    id: t.string(),
    values: t.stringList(),
  }),
});

// Flag values a release doesn't support. A separate type keyed by `name`
// rather than `id`: Apollo normalizes objects with an `id`, so reusing `Flag`
// would merge these into the actual flags (e.g. Flag:language).
const ExcludedFlag = builder.simpleObject("ExcludedFlag", {
  fields: (t) => ({
    name: t.string(),
    values: t.stringList(),
  }),
});

const Release = builder.simpleObject("Release", {
  fields: (t) => ({
    id: t.string(),
    name: t.string(),
    description: t.string({ nullable: true }),
    timestamp: t.string({ nullable: true }),
    excludeTargets: t.stringList(),
    excludeFlags: t.field({ type: [ExcludedFlag] }),
    sha: t.string(),
    isPrerelease: t.boolean(),
  }),
});

const Target = builder.simpleObject("Target", {
  fields: (t) => ({
    id: t.string(),
    name: t.string(),
    tags: t.stringList(),
  }),
});

const TagFlag = builder.simpleObject("TagFlag", {
  fields: (t) => ({
    id: t.string(),
    values: t.stringList(),
  }),
});

const Tag = builder.simpleObject("Tag", {
  fields: (t) => ({
    id: t.string(),
    tagFlags: t.field({ type: [TagFlag] }),
  }),
});

const CloudTargets = builder.simpleObject("CloudTargets", {
  fields: (t) => ({
    releases: t.field({ type: [Release] }),
    targets: t.field({ type: [Target] }),
    flags: t.field({ type: [Flag] }),
    tags: t.field({ type: [Tag] }),
  }),
});

// Job status

const CloudFirmware = builder.simpleObject("CloudFirmwareStatus", {
  fields: (t) => ({
    status: t.string(),
    downloadUrl: t.string({ nullable: true }),
  }),
});

const SelectedFlags = builder.inputType("SelectedFlag", {
  fields: (t__) => ({
    name: t__.string({ required: true }),
    value: t__.string({ required: true }),
  }),
});

const CloudFirmwareParams = builder.inputType("CloudFirmwareParams", {
  fields: (t) => ({
    release: t.string({ required: true }),
    target: t.string({ required: true }),
    flags: t.field({ type: [SelectedFlags] }),
  }),
});

builder.queryType({
  fields: (t) => ({
    cloudTargets: t.field({
      type: CloudTargets,
      resolve: async (_, __, { cloudbuild, github }) => {
        // GitHub only adds release metadata and can be rate limited, so on
        // failure fall back to cloudbuild's releases instead of failing.
        const [cloudTargets, githubReleases] = await Promise.all([
          cloudbuild.fetchTargets(),
          github("GET /repos/{owner}/{repo}/releases", {
            owner: config.github.organization,
            repo: config.github.repos.firmware,
          }).then(
            (response) => response.data,
            () => undefined
          ),
        ]);

        const releases = githubReleases
          ? // product of github releases and firmwares releases
            githubReleases.flatMap((release) => {
              const cloudRelease = cloudTargets.releases[release.tag_name];
              if (!cloudRelease) return [];
              return [
                {
                  id: release.tag_name,
                  name: release.name ?? release.tag_name,
                  description: release.body_text,
                  isPrerelease: release.prerelease,
                  timestamp: release.published_at ?? release.created_at,
                  ...cloudReleaseFields(cloudRelease),
                },
              ];
            })
          : Object.entries(cloudTargets.releases).map(([id, cloudRelease]) => ({
              id,
              name: id,
              description: null,
              isPrerelease: isPrereleaseTag(id),
              timestamp: null,
              ...cloudReleaseFields(cloudRelease),
            }));

        const targets = Object.entries(cloudTargets.targets).map(
          ([id, target]) => ({
            id,
            name: target.description,
            tags: target.tags ?? [],
          })
        );

        const flags = Object.entries(cloudTargets.flags).map(([id, flag]) => ({
          id,
          values: flag.values,
        }));

        const tags = Object.entries(cloudTargets.tags).map(([id, tag]) => {
          const tagFlags = Object.entries(tag.flags).map(
            ([flagId, tagFlag]) => ({ id: flagId, values: tagFlag.values })
          );
          return { id, tagFlags };
        });

        return {
          releases,
          targets,
          flags,
          tags,
        };
      },
    }),
    cloudFirmware: t.field({
      type: CloudFirmware,
      args: {
        params: t.arg({ type: CloudFirmwareParams, required: true }),
      },
      resolve: async (_, { params }, { cloudbuild }) => {
        const { release, target, flags } = params;
        const jobStatus = await cloudbuild.queryJobStatus({
          release,
          target,
          flags: flags ?? [],
        });
        const { status, artifacts } = jobStatus;
        const downloadUrl = artifacts ? artifacts[0].download_url : undefined;
        return { status, downloadUrl };
      },
    }),
  }),
});

builder.mutationType({
  fields: (t) => ({
    createCloudFirmware: t.field({
      type: CloudFirmware,
      args: {
        params: t.arg({
          type: CloudFirmwareParams,
          required: true,
        }),
      },
      resolve: async (_, { params }, { cloudbuild }) => {
        const { release, target, flags } = params;
        const jobStatus = await cloudbuild.createJob({
          release,
          target,
          flags: flags ?? [],
        });
        const { status, artifacts } = jobStatus;
        const downloadUrl = artifacts ? artifacts[0].download_url : undefined;
        return { status, downloadUrl };
      },
    }),
  }),
});

builder.objectFields(CloudFirmware, (t) => ({
  base64Data: t.string({
    resolve: async (jobStatus, _, { cloudbuild }) => {
      if (!jobStatus.downloadUrl)
        throw new GraphQLError("No download url found");
      const data = await cloudbuild.downloadBinary(jobStatus.downloadUrl);
      return data.toString("base64");
    },
  }),
}));

export default {
  schema: builder.toSchema({}),
};
