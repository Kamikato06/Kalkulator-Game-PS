// Serves public/ the way Vercel does: clean URLs, the headers in vercel.json, and /api/* handed to
// the Rust API.

import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { PUBLIC_DIR } from "../build.js";

const CONTENT_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png"
};

const SECURITY_HEADERS = readSecurityHeaders();

/** `apiPort` is null when the API is turned off. */
export function createStaticServer({ apiPort }) {
  return http.createServer((req, res) => {
    const started = Date.now();
    res.on("finish", () => console.log(`${req.method} ${req.url} ${res.statusCode} ${Date.now() - started}ms`));

    const { pathname, search } = new URL(req.url, "http://localhost");
    if (pathname.startsWith("/api/")) {
      if (apiPort) proxy(req, res, apiPort);
      else sendJsonError(res, 503, "API dinonaktifkan (--static).");
    } else if (pathname.endsWith(".html")) {
      const cleanPath = pathname.replace(/(\/index)?\.html$/, "") || "/";
      send(res, 308, { Location: cleanPath + search });
    } else {
      sendFile(req, res, pathname);
    }
  });
}

function sendFile(req, res, pathname) {
  if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405);

  const file = findFile(pathname);
  if (!file) return send(res, 404, { "Content-Type": "text/plain; charset=utf-8" }, "404 Not Found");

  const content = fs.readFileSync(file);
  const headers = {
    "Content-Type": CONTENT_TYPES[path.extname(file)] ?? "application/octet-stream",
    "Content-Length": content.length,
    "Cache-Control": "no-cache"
  };
  send(res, 200, headers, req.method === "HEAD" ? undefined : content);
}

function findFile(pathname) {
  let relative;
  try {
    relative = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  const candidates = relative === "/" ? ["index.html"] : [relative, `${relative}.html`];
  return candidates
    .map((candidate) => path.join(PUBLIC_DIR, candidate))
    .filter((file) => file.startsWith(PUBLIC_DIR + path.sep))
    .find((file) => fs.statSync(file, { throwIfNoEntry: false })?.isFile());
}

function proxy(req, res, port) {
  const upstream = http.request(
    { host: "127.0.0.1", port, method: req.method, path: req.url, headers: req.headers, agent: false },
    (response) => {
      res.writeHead(response.statusCode, { ...SECURITY_HEADERS, ...response.headers });
      response.pipe(res);
    }
  );
  upstream.on("error", (error) => {
    if (res.headersSent) return res.destroy();
    sendJsonError(res, 502, `Rust API tidak bisa dihubungi (${error.code}). Mungkin masih dikompilasi, atau gagal; lihat terminal.`);
  });
  req.pipe(upstream);
}

function sendJsonError(res, status, message) {
  send(res, status, { "Content-Type": CONTENT_TYPES[".json"] }, JSON.stringify({ error: message }));
}

function send(res, status, headers = {}, body) {
  res.writeHead(status, { ...SECURITY_HEADERS, ...headers }).end(body);
}

function readSecurityHeaders() {
  const config = JSON.parse(fs.readFileSync(new URL("../../vercel.json", import.meta.url), "utf8"));
  const { headers } = config.headers.find(({ source }) => source === "/(.*)");
  // HSTS would make the browser insist on HTTPS for localhost.
  const local = headers.filter(({ key }) => key !== "Strict-Transport-Security");
  return Object.fromEntries(local.map(({ key, value }) => [key, value]));
}
