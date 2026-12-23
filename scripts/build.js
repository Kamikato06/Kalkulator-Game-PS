// Builds the static site: web/ and data/ -> public/.
//
// CSS and JS go to a folder named after their content, so browsers can cache them forever and
// still load every module of a new deployment together.
//
// Env: ADMIN_PANEL_SLUG (default "admin-panel"), the path of the admin panel.

import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const ROOT = path.resolve(import.meta.dirname, "..");
const WEB_DIR = path.join(ROOT, "web");
const DATA_DIR = path.join(ROOT, "data");
export const PUBLIC_DIR = path.join(ROOT, "public");

const ASSET_DIRS = ["css", "js"];

export function build() {
  const assetsPath = `assets/${hashAssets()}`;
  const pages = {
    "index.html": "index.html",
    "calculator.html": "kalkulator.html",
    "admin.html": `${adminSlug()}.html`
  };

  fs.rmSync(PUBLIC_DIR, { recursive: true, force: true, maxRetries: 5 });
  for (const dir of ASSET_DIRS) copy(path.join(WEB_DIR, dir), `${assetsPath}/${dir}`);
  copy(path.join(WEB_DIR, "img"), "img");
  copy(path.join(DATA_DIR, "games.seed.json"), "data/games.json");
  copy(path.join(DATA_DIR, "harddisks.seed.json"), "data/harddisks.json");

  for (const [source, output] of Object.entries(pages)) {
    const html = fs.readFileSync(path.join(WEB_DIR, source), "utf8");
    fs.writeFileSync(path.join(PUBLIC_DIR, output), withAssetsPath(html, assetsPath));
  }
}

export function adminSlug() {
  const slug = (process.env.ADMIN_PANEL_SLUG ?? "").trim().replace(/^\/+|\.html$/g, "");
  return slug || "admin-panel";
}

function hashAssets() {
  const hash = createHash("sha256");
  for (const dir of ASSET_DIRS) {
    const files = fs
      .readdirSync(path.join(WEB_DIR, dir), { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => path.join(entry.parentPath, entry.name))
      .sort();
    for (const file of files) {
      hash.update(path.relative(WEB_DIR, file)).update(fs.readFileSync(file));
    }
  }
  return hash.digest("hex").slice(0, 12);
}

function copy(source, output) {
  fs.cpSync(source, path.join(PUBLIC_DIR, output), { recursive: true });
}

function withAssetsPath(html, assetsPath) {
  return html.replace(/(href|src)="\/(css|js)\//g, `$1="/${assetsPath}/$2/`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  build();
  console.log("Built public/ from web/ and data/.");
}
