// Local development server: mimics Vercel locally.
//   - builds web/ + data/ into public/ (and rebuilds on change)
//   - serves public/ with clean URLs (/kalkulator -> kalkulator.html)
//   - starts the Rust API (`cargo run`) and proxies /api/* to it
//
// Usage: npm run dev            (static + Rust API)
//        npm run dev -- --static (static only; frontend falls back to /data/*.json)
// Env:   PORT (default 3000), API_PORT (default 3001), plus everything in .env

const fs = require("fs");
const http = require("http");
const path = require("path");
const { spawn, spawnSync } = require("child_process");

const ROOT = path.resolve(__dirname, "..");
const PUBLIC_DIR = path.join(ROOT, "public");
const args = new Set(process.argv.slice(2));

function loadDotEnv(file) {
  if (!fs.existsSync(file)) return false;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (!m || process.env[m[1]] !== undefined) continue;
    let value = m[2];
    if (/^(['"]).*\1$/.test(value)) value = value.slice(1, -1);
    process.env[m[1]] = value;
  }
  return true;
}

const hasEnv = loadDotEnv(path.join(ROOT, ".env"));
// Always build from local web/ while developing so edits show up immediately.
process.env.ASSETS_VERSION = "";

const PORT = Number(process.env.PORT) || 3000;
const API_PORT = Number(process.env.API_PORT) || 3001;
const ADMIN_SLUG = (process.env.ADMIN_PANEL_SLUG || "admin-panel").trim().replace(/^\/+|\.html$/g, "");

// ---------- Build & watch ----------
function build() {
  const r = spawnSync(process.execPath, [path.join(ROOT, "scripts", "build.js")], {
    cwd: ROOT,
    env: process.env,
    stdio: "inherit"
  });
  return r.status === 0;
}

if (!build()) process.exit(1);

let rebuildTimer = null;
for (const dir of ["web", "data"]) {
  try {
    fs.watch(path.join(ROOT, dir), { recursive: true }, () => {
      clearTimeout(rebuildTimer);
      rebuildTimer = setTimeout(build, 150);
    });
  } catch (err) {
    console.warn(`[dev] Tidak bisa memantau ${dir}/: ${err.message}`);
  }
}

// ---------- Rust API ----------
let apiProc = null;
const wantApi = !args.has("--static");
if (wantApi) {
  if (!process.env.DATABASE_URL) {
    console.warn(
      "[dev] DATABASE_URL belum diisi" + (hasEnv ? " di .env" : " (file .env tidak ditemukan)") +
        " — API tetap dijalankan, tapi endpoint database akan error dan frontend memakai data statis."
    );
  }
  console.log(`[dev] Menjalankan Rust API (cargo run) di port ${API_PORT} — kompilasi pertama bisa beberapa menit...`);
  apiProc = spawn("cargo", ["run", "--bin", "index"], {
    cwd: ROOT,
    env: { ...process.env, VERCEL_DEV_PORT: String(API_PORT) },
    stdio: "inherit"
  });
  apiProc.on("error", (err) => {
    console.error(`[dev] Gagal menjalankan cargo: ${err.message}. Jalankan dengan --static untuk tanpa API.`);
    apiProc = null;
  });
  apiProc.on("exit", (code) => {
    if (apiProc) console.error(`[dev] Rust API berhenti (exit ${code}).`);
    apiProc = null;
  });
}

function shutdown() {
  if (apiProc) {
    const p = apiProc;
    apiProc = null;
    if (process.platform === "win32" && p.pid) {
      spawnSync("taskkill", ["/pid", String(p.pid), "/T", "/F"], { stdio: "ignore" });
    } else {
      p.kill();
    }
  }
  process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

// ---------- HTTP server ----------
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".mp4": "video/mp4",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8"
};

// Same as vercel.json, minus HSTS (would pin localhost to HTTPS in the browser).
const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "SAMEORIGIN",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()"
};

function resolveStatic(urlPath) {
  let rel;
  try {
    rel = decodeURIComponent(urlPath);
  } catch {
    return null;
  }
  rel = rel.replace(/\/+$/, "") || "/";
  const candidates = rel === "/" ? ["index.html"] : [rel, `${rel}.html`, `${rel}/index.html`];
  for (const c of candidates) {
    const full = path.join(PUBLIC_DIR, c);
    if (!full.startsWith(PUBLIC_DIR + path.sep)) return null; // path traversal guard
    try {
      if (fs.statSync(full).isFile()) return full;
    } catch {}
  }
  return null;
}

function proxyApi(req, res) {
  const headers = { ...req.headers };
  headers["x-forwarded-for"] = req.socket.remoteAddress || "127.0.0.1";
  headers["connection"] = "close";
  const upstream = http.request(
    { host: "127.0.0.1", port: API_PORT, method: req.method, path: req.url, headers, agent: false },
    (up) => {
      const outHeaders = { ...SECURITY_HEADERS, ...up.headers };
      delete outHeaders["transfer-encoding"];
      res.writeHead(up.statusCode || 502, outHeaders);
      up.pipe(res);
    }
  );
  upstream.on("error", (err) => {
    console.error(`[dev] proxy error ${req.method} ${req.url}: ${err.code || err.message}`);
    if (res.headersSent) return res.end();
    res.writeHead(502, { "Content-Type": "application/json; charset=utf-8", ...SECURITY_HEADERS });
    res.end(
      JSON.stringify({
        error: `Rust API tidak bisa dihubungi (${err.code || err.message}). Pastikan tidak ada error/kompilasi yang sedang berjalan.`
      })
    );
  });
  req.pipe(upstream);
}

const server = http.createServer((req, res) => {
  const urlPath = req.url.split("?")[0];
  const started = Date.now();
  res.on("finish", () => console.log(`${req.method} ${req.url} ${res.statusCode} ${Date.now() - started}ms`));

  if (urlPath === "/api" || urlPath.startsWith("/api/")) {
    if (!wantApi) {
      res.writeHead(503, { "Content-Type": "application/json; charset=utf-8", ...SECURITY_HEADERS });
      return res.end(JSON.stringify({ error: "API dinonaktifkan (--static)." }));
    }
    return proxyApi(req, res);
  }

  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, SECURITY_HEADERS);
    return res.end();
  }

  // cleanUrls: /foo.html -> /foo
  if (/\.html$/.test(urlPath)) {
    const clean = urlPath.replace(/(\/index)?\.html$/, "") || "/";
    const qs = req.url.slice(urlPath.length);
    res.writeHead(308, { Location: clean + qs, ...SECURITY_HEADERS });
    return res.end();
  }

  const file = resolveStatic(urlPath);
  if (!file) {
    const notFound = path.join(PUBLIC_DIR, "404.html");
    const has404 = fs.existsSync(notFound);
    res.writeHead(404, { "Content-Type": has404 ? MIME[".html"] : MIME[".txt"], ...SECURITY_HEADERS });
    return res.end(has404 ? fs.readFileSync(notFound) : "404 Not Found");
  }

  res.writeHead(200, {
    "Content-Type": MIME[path.extname(file).toLowerCase()] || "application/octet-stream",
    "Cache-Control": "no-cache",
    ...SECURITY_HEADERS
  });
  if (req.method === "HEAD") return res.end();
  fs.createReadStream(file).pipe(res);
});

server.listen(PORT, () => {
  console.log("");
  console.log(`[dev] KazuGames lokal:  http://localhost:${PORT}`);
  console.log(`[dev] Kalkulator:       http://localhost:${PORT}/kalkulator`);
  console.log(`[dev] Admin:            http://localhost:${PORT}/${ADMIN_SLUG}`);
  console.log("");
});
