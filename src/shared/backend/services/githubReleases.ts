import type { GithubClient } from "shared/api/github";
import config from "shared/backend/config";

// GitHub allows 60 unauthenticated API calls an hour, so remember releases
// rather than asking again for each part of the UI. Kept short because rolling
// releases (e.g. "nightly") replace their files.
const MAX_AGE_MS = 10 * 60 * 1000;

const { organization: owner, repos } = config.github;

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
const requestReleases = async (github: GithubClient, repo: string) =>
  (await github("GET /repos/{owner}/{repo}/releases", { owner, repo })).data;

export type GithubRelease = Awaited<ReturnType<typeof requestReleases>>[number];

type Cached<T> = { value: Promise<T>; expires: number };

type RepoCache = {
  list?: Cached<GithubRelease[]>;
  byTag: Map<string, Cached<GithubRelease | undefined>>;
};

const caches = new WeakMap<GithubClient, Map<string, RepoCache>>();

const cacheFor = (github: GithubClient, repo: string): RepoCache => {
  const clientCache = caches.get(github) ?? new Map<string, RepoCache>();
  caches.set(github, clientCache);

  const repoCache = clientCache.get(repo) ?? { byTag: new Map() };
  clientCache.set(repo, repoCache);
  return repoCache;
};

const isFresh = <T>(cached: Cached<T> | undefined): cached is Cached<T> =>
  !!cached && cached.expires > Date.now();

export const fetchReleases = (
  github: GithubClient,
  repo = repos.firmware
): Promise<GithubRelease[]> => {
  const cache = cacheFor(github, repo);
  if (isFresh(cache.list)) {
    return cache.list.value;
  }

  const list: Cached<GithubRelease[]> = {
    value: requestReleases(github, repo).catch((e: unknown) => {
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
  repo: string,
  tag: string
): Promise<GithubRelease | undefined> =>
  github("GET /repos/{owner}/{repo}/releases/tags/{tag}", {
    owner,
    repo,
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
  tag: string,
  repo = repos.firmware
): Promise<GithubRelease | undefined> => {
  const cache = cacheFor(github, repo);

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
    value: requestRelease(github, repo, tag).catch((e: unknown) => {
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
