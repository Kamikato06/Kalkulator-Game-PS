// Runs the Vercel function (api/index.rs) as a local server.

import { spawn, spawnSync } from "node:child_process";

/** Starts the API, and returns a function that stops it. */
export function startRustApi({ port, cwd }) {
  let stopping = false;

  const api = spawn("cargo", ["run", "--bin", "index"], {
    cwd,
    env: { APP_ENV: "local", ...process.env, VERCEL_DEV_PORT: String(port) },
    stdio: "inherit"
  });
  api.on("error", (error) => {
    console.error(`[dev] Gagal menjalankan cargo: ${error.message}. Pakai "npm run dev:static" untuk tanpa API.`);
  });
  api.on("exit", (code) => {
    if (!stopping) console.error(`[dev] Rust API berhenti (exit ${code}).`);
  });

  return () => {
    stopping = true;
    if (process.platform === "win32" && api.pid) {
      // Killing cargo alone would leave the server it started running.
      spawnSync("taskkill", ["/pid", String(api.pid), "/T", "/F"], { stdio: "ignore" });
    } else {
      api.kill();
    }
  };
}
