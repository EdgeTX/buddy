import type { GithubClient } from "shared/api/github";
import {
  fetchRelease,
  fetchReleases,
} from "shared/backend/services/githubReleases";

const LIST = "GET /repos/{owner}/{repo}/releases";
const BY_TAG = "GET /repos/{owner}/{repo}/releases/tags/{tag}";

const createGithub = () => {
  const request = vitest.fn((route: string, params: { tag?: string }) =>
    Promise.resolve({
      data:
        route === LIST
          ? [{ tag_name: "v2.12.6" }, { tag_name: "v2.12.5" }]
          : { tag_name: params.tag },
    })
  );
  return {
    request,
    github: request as unknown as GithubClient,
    routes: () => request.mock.calls.map(([route]) => route),
  };
};

describe("githubReleases", () => {
  afterEach(() => {
    vitest.useRealTimers();
  });

  it("should fetch the list once and answer single releases from it", async () => {
    const { github, routes } = createGithub();

    // Not awaited first: the list may still be on its way
    const [releases, release] = await Promise.all([
      fetchReleases(github),
      fetchRelease(github, "v2.12.5"),
    ]);
    await fetchReleases(github);

    expect(releases).toHaveLength(2);
    expect(release).toEqual({ tag_name: "v2.12.5" });
    expect(routes()).toEqual([LIST]);
  });

  it("should ask once for a release that isn't in the list", async () => {
    const { github, routes } = createGithub();

    await fetchReleases(github);
    await fetchRelease(github, "v2.4.0");
    const release = await fetchRelease(github, "v2.4.0");

    expect(release).toEqual({ tag_name: "v2.4.0" });
    expect(routes()).toEqual([LIST, BY_TAG]);
  });

  it("should not fetch the whole list for a single release", async () => {
    const { github, routes } = createGithub();

    await fetchRelease(github, "v2.12.6");

    expect(routes()).toEqual([BY_TAG]);
  });

  it("should return undefined for a release that doesn't exist", async () => {
    const { github, request } = createGithub();
    request.mockRejectedValueOnce(
      Object.assign(new Error("Not Found"), { status: 404 })
    );

    expect(await fetchRelease(github, "v0.0.0")).toBeUndefined();
  });

  it("should keep each repo's releases apart", async () => {
    const { github, request } = createGithub();

    await fetchReleases(github);
    await fetchReleases(github, "edgetx-sdcard");
    await fetchRelease(github, "v2.12.6", "edgetx-sdcard");

    expect(request.mock.calls).toEqual([
      [LIST, { owner: "EdgeTX", repo: "edgetx" }],
      [LIST, { owner: "EdgeTX", repo: "edgetx-sdcard" }],
    ]);
  });

  it("should not remember failures", async () => {
    const { github, request } = createGithub();
    const limited = Object.assign(new Error("rate limited"), { status: 403 });

    request.mockRejectedValueOnce(limited);
    await expect(fetchReleases(github)).rejects.toBe(limited);
    await expect(fetchReleases(github)).resolves.toHaveLength(2);

    request.mockRejectedValueOnce(limited);
    await expect(fetchRelease(github, "v2.4.0")).rejects.toBe(limited);
    await expect(fetchRelease(github, "v2.4.0")).resolves.toEqual({
      tag_name: "v2.4.0",
    });
  });

  it("should ask again after ten minutes", async () => {
    vitest.useFakeTimers();
    const { github, routes } = createGithub();

    await fetchReleases(github);
    vitest.advanceTimersByTime(10 * 60 * 1000 - 1);
    await fetchReleases(github);
    expect(routes()).toHaveLength(1);

    vitest.advanceTimersByTime(1);
    await fetchReleases(github);
    expect(routes()).toHaveLength(2);
  });
});
