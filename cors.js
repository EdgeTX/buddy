// Minimal local CORS proxy for development (`yarn start:cors`).
//
// The web build talks to GitHub and the cloudbuild servers through a CORS
// proxy (PROXY_URL). ky's `prefixUrl` turns a request for
// https://example.com/file into http://localhost:12000/https://example.com/file,
// so the target URL is the request path without its leading slash.
//
// Point a web build at it with PROXY_URL=http://localhost:12000/
//
// This is a dev tool and is never shipped. It is an open proxy: keep it bound
// to a trusted interface (HOST) when running it on a shared network.

const http = require("http");
const { Readable } = require("stream");

// Listen on a specific host via the HOST environment variable
const host = process.env.HOST || "0.0.0.0";
// Listen on a specific port via the PORT environment variable
const port = Number(process.env.PORT || 12000);

// Request headers passed on to the upstream server
const FORWARDED_REQUEST_HEADERS = [
  "accept",
  "authorization",
  "if-modified-since",
  "if-none-match",
  "range",
  "referer",
  "user-agent",
];

// Response headers passed back to the browser
const FORWARDED_RESPONSE_HEADERS = [
  "accept-ranges",
  "cache-control",
  "content-disposition",
  "content-length",
  "content-range",
  "content-type",
  "etag",
  "last-modified",
];

const corsHeaders = {
  "access-control-allow-origin": "*",
  "access-control-expose-headers": FORWARDED_RESPONSE_HEADERS.join(", "),
};

const targetFromPath = (path) => {
  // Browsers and proxies may collapse "https://" in a path to "https:/"
  const raw = path.slice(1).replace(/^(https?):\/(?!\/)/i, "$1://");
  try {
    const url = new URL(raw);
    return url.protocol === "http:" || url.protocol === "https:"
      ? url
      : undefined;
  } catch {
    return undefined;
  }
};

const sendError = (res, status, message) => {
  res.writeHead(status, { ...corsHeaders, "content-type": "text/plain" });
  res.end(`${message}\n`);
};

const server = http.createServer(async (req, res) => {
  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      ...corsHeaders,
      "access-control-allow-methods": "GET, HEAD, OPTIONS",
      "access-control-allow-headers":
        req.headers["access-control-request-headers"] ?? "*",
      "access-control-max-age": "86400",
    });
    res.end();
    return;
  }

  if (req.method !== "GET" && req.method !== "HEAD") {
    res.setHeader("allow", "GET, HEAD, OPTIONS");
    sendError(res, 405, "Method not allowed");
    return;
  }

  const target = targetFromPath(req.url ?? "/");
  if (!target) {
    sendError(
      res,
      400,
      "Usage: http://<proxy>/<absolute http(s) URL>, e.g. /https://github.com/"
    );
    return;
  }

  const headers = {};
  FORWARDED_REQUEST_HEADERS.forEach((name) => {
    const value = req.headers[name];
    if (value !== undefined) {
      headers[name] = value;
    }
  });
  // Ask for an unencoded body so Content-Length matches what we send on
  headers["accept-encoding"] = "identity";

  const abort = new AbortController();
  res.on("close", () => abort.abort());

  let upstream;
  try {
    // fetch follows redirects (release assets redirect to blob storage) and
    // drops Authorization when a redirect leaves the original origin
    upstream = await fetch(target, {
      method: req.method,
      headers,
      redirect: "follow",
      signal: abort.signal,
    });
  } catch (e) {
    if (!abort.signal.aborted) {
      sendError(res, 502, `Upstream request failed: ${e.message}`);
    }
    return;
  }

  const responseHeaders = { ...corsHeaders };
  FORWARDED_RESPONSE_HEADERS.forEach((name) => {
    const value = upstream.headers.get(name);
    if (value !== null) {
      responseHeaders[name] = value;
    }
  });
  // fetch decodes any body the server encoded anyway, so its length no longer
  // matches the upstream Content-Length
  if (upstream.headers.get("content-encoding")) {
    delete responseHeaders["content-length"];
  }

  res.writeHead(upstream.status, responseHeaders);
  if (req.method === "HEAD" || !upstream.body) {
    res.end();
    return;
  }
  Readable.fromWeb(upstream.body)
    .on("error", () => res.destroy())
    .pipe(res);
});

server.listen(port, host, () => {
  // eslint-disable-next-line no-console
  console.log(`CORS proxy listening on ${host}:${port}`);
});
