/* eslint-disable functional/no-this-expressions */
/* eslint-disable functional/no-classes */
import ky from "ky";
import { Reader } from "unzipit";
import config from "shared/backend/config";
import environment from "shared/environment";

const fakeUserAgent =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/96.0.4664.45 Safari/537.36";

// The proxy's replies only allow the site that asked, but don't say so to the
// browser's cache. One saved for another Buddy address (e.g. a PR preview)
// would be blocked, so always ask again.
const cache = "no-store";

export default class ZipHTTPRangeReader implements Reader {
  private url: string;

  private length?: number;

  constructor(url: string) {
    this.url = url;
  }

  async getLength(): Promise<number> {
    if (this.length === undefined) {
      const req = await ky(this.url, {
        method: "HEAD",
        cache,
        prefixUrl: !environment.isMain ? config.proxyUrl : undefined,
        headers: {
          "user-agent": fakeUserAgent,
          Referer: "https://github.com/",
        },
      });
      if (!req.ok) {
        throw new Error(
          `failed http request ${this.url}, status: ${req.status}: ${req.statusText}`
        );
      }
      // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
      this.length = parseInt(req.headers.get("content-length")!, 10);
      if (Number.isNaN(this.length)) {
        throw Error("could not get length");
      }
    }
    return this.length;
  }

  async read(offset: number, size: number): Promise<Uint8Array> {
    if (size === 0) {
      return new Uint8Array(0);
    }
    const req = await ky(this.url, {
      cache,
      prefixUrl: !environment.isMain ? config.proxyUrl : undefined,
      headers: {
        "user-agent": fakeUserAgent,
        Range: `bytes=${offset}-${offset + size - 1}`,
        Referer: "https://github.com/",
      },
    });
    if (!req.ok) {
      throw new Error(
        `failed http request ${this.url}, status: ${req.status} offset: ${offset} size: ${size}: ${req.statusText}`
      );
    }
    const buffer = await req.arrayBuffer();
    return new Uint8Array(buffer);
  }
}
