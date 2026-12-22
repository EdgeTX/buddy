import type { GithubClient } from "shared/api/github";
import config from "shared/backend/config";

// GitHub allows 60 unauthenticated API calls an hour, so remember releases
// rather than asking again for each part of the UI. Kept short because rolling
// releases (e.g. "nightly") replace their files.
const MAX_AGE_MS = 10 * 60 * 1000;

const repo = {
  owner: config.github.organization,
  repo: config.github.repos.firmware,
};

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
const requestReleases = async (github: GithubClient) =>
  (await github("GET /repos/{owner}/{repo}/releases", repo)).data;

export type GithubRelease = Awaited<ReturnType<typeof requestReleases>>[number];

type Cached<T> = { value: Promise<T>; expires: number };

type ClientCache = {
  list?: Cached<GithubRelease[]>;
  byTag: Map<string, Cached<GithubRelease | undefined>>;
};

const caches = new WeakMap<GithubClient, ClientCache>();

const cacheFor = (github: GithubClient): ClientCache => {
  const existing = caches.get(github);
  if (existing) {
    return existing;
  }
  const created: ClientCache = { byTag: new Map() };
  caches.set(github, created);
  return created;
};

const isFresh = <T>(cached: Cached<T> | undefined): cached is Cached<T> =>
  !!cached && cached.expires > Date.now();

export const fetchReleases = (
  github: GithubClient
): Promise<GithubRelease[]> => {
  const cache = cacheFor(github);
  if (isFresh(cache.list)) {
    return cache.list.value;
  }

  const list: Cached<GithubRelease[]> = {
    value: requestReleases(github).catch((e: unknown) => {
      // Let the next caller try again
      if (cache.list === list) {
        cache.list = undefined;
      }
      throw e;
    }),
    expires: Date.now() + MAX_AGE_MS,
  };
  cache.list = list;
  return list.value;
};

const requestRelease = (
  github: GithubClient,
  tag: string
): Promise<GithubRelease | undefined> =>
  github("GET /repos/{owner}/{repo}/releases/tags/{tag}", {
    ...repo,
    tag,
  }).then(
    (response) => response.data,
    (e: { status?: number } | Error) => {
      if ("status" in e && e.status === 404) {
        return undefined;
      }
      throw e as Error;
    }
  );

/**
 * Finds a release by its tag, or undefined if there isn't one. Uses the list
 * of releases if it has been fetched (or is on its way), and only asks GitHub
 * for the single release if the list doesn't have it.
 */
export const fetchRelease = async (
  github: GithubClient,
  tag: string
): Promise<GithubRelease | undefined> => {
  const cache = cacheFor(github);

  if (isFresh(cache.list)) {
    const releases = await cache.list.value.catch(() => []);
    const listed = releases.find((release) => release.tag_name === tag);
    if (listed) {
      return listed;
    }
  }

  const cached = cache.byTag.get(tag);
  if (isFresh(cached)) {
    return cached.value;
  }

  const single: Cached<GithubRelease | undefined> = {
    value: requestRelease(github, tag).catch((e: unknown) => {
      if (cache.byTag.get(tag) === single) {
        cache.byTag.delete(tag);
      }
      throw e;
    }),
    expires: Date.now() + MAX_AGE_MS,
  };
  cache.byTag.set(tag, single);
  return single.value;
};
