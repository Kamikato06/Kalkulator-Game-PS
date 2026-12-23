// Local development server that mimics Vercel: builds the site (again on every change), serves it,
// and runs the Rust API behind /api/*.
//
// Usage: npm run dev         (site + Rust API)
//        npm run dev:static  (site only; the catalog falls back to /data/*.json)
// Env:   PORT (default 3000), API_PORT (default 3001), plus everything in .env

import fs from "node:fs";
import path from "node:path";
import { parseEnv } from "node:util";
import { adminSlug, build } from "./build.js";
import { startRustApi } from "./dev/rust-api.js";
import { createStaticServer } from "./dev/static-server.js";

const ROOT = path.resolve(import.meta.dirname, "..");
const REBUILD_DELAY_MS = 150;

const envFile = path.join(ROOT, ".env");
// .env wins over the terminal: VS Code fills terminals with a copy that goes stale once .env changes.
if (fs.existsSync(envFile)) Object.assign(process.env, parseEnv(fs.readFileSync(envFile, "utf8")));

const port = Number(process.env.PORT) || 3000;
const apiPort = Number(process.env.API_PORT) || 3001;
const withApi = !process.argv.includes("--static");

build();
watchSources();
if (withApi) startApi();

createStaticServer({ apiPort: withApi ? apiPort : null }).listen(port, () => {
  const origin = `http://localhost:${port}`;
  console.log(`\n[dev] KazuGames lokal:  ${origin}`);
  console.log(`[dev] Kalkulator:       ${origin}/kalkulator`);
  console.log(`[dev] Admin:            ${origin}/${adminSlug()}\n`);
});

function watchSources() {
  let timer;
  const rebuild = () => {
    try {
      build();
      console.log("[dev] public/ dibuat ulang.");
    } catch (error) {
      console.error(`[dev] Build gagal: ${error.message}`);
    }
  };
  for (const dir of ["web", "data"]) {
    fs.watch(path.join(ROOT, dir), { recursive: true }, () => {
      clearTimeout(timer);
      timer = setTimeout(rebuild, REBUILD_DELAY_MS);
    });
  }
}

function startApi() {
  if (!process.env.DATABASE_URL) {
    console.warn("[dev] DATABASE_URL belum diisi di .env. Endpoint database akan error dan katalog memakai data statis.");
  }
  console.log(`[dev] Menjalankan Rust API di port ${apiPort}. Kompilasi pertama bisa beberapa menit...`);

  const stopApi = startRustApi({ port: apiPort, cwd: ROOT });
  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.on(signal, () => {
      stopApi();
      process.exit();
    });
  }
}
