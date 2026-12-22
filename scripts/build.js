const fs = require("fs");
const path = require("path");

const SUPABASE_URL = (process.env.SUPABASE_URL || "").trim().replace(/\/+$/, "");
const SUPABASE_BUCKET = (process.env.SUPABASE_BUCKET || "game-images").trim();
const ASSETS_VERSION = (process.env.ASSETS_VERSION || "").trim();
const ADMIN_SLUG = (process.env.ADMIN_PANEL_SLUG || "admin-panel")
  .trim()
  .replace(/^\/+|\.html$/g, "");

const DEFAULT_HARDDISKS = [
  { id: "hdd_500", name: "500GB PKG", capacityGB: 450, note: "" },
  { id: "hdd_1tb", name: "1TB PKG", capacityGB: 910, note: "" },
  { id: "hdd_1797487658796", name: "500 GB PNP", capacityGB: 435, note: "" },
  { id: "hdd_1797487689429", name: "1TB PNP", capacityGB: 880, note: "" }
];

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function resolveOutputRelPath(assetKey) {
  const normalized = assetKey.replace(/\\/g, "/").replace(/^\/+/, "");
  if (normalized === "admin.html" || normalized === "web/admin.html") {
    return `${ADMIN_SLUG}.html`;
  }
  if (
    normalized === "calculator.html" ||
    normalized === "web/calculator.html" ||
    normalized === "kalkulator.html" ||
    normalized === "web/kalkulator.html"
  ) {
    return "kalkulator.html";
  }
  if (normalized === "index.html" || normalized === "web/index.html") {
    return "index.html";
  }
  if (normalized === "style.css" || normalized === "css/styles.css" || normalized === "web/css/styles.css") {
    return "css/styles.css";
  }
  if (normalized === "app.js" || normalized === "js/calculator.js" || normalized === "web/js/calculator.js") {
    return "js/calculator.js";
  }
  if (normalized === "admin.js" || normalized === "js/admin.js" || normalized === "web/js/admin.js") {
    return "js/admin.js";
  }
  return normalized.replace(/^web\//, "");
}

function writePublicText(relPath, content) {
  const dest = path.join("public", relPath);
  ensureDir(path.dirname(dest));
  fs.writeFileSync(dest, content, "utf8");
}

function writePublicBytes(relPath, buf) {
  const dest = path.join("public", relPath);
  ensureDir(path.dirname(dest));
  fs.writeFileSync(dest, buf);
}

async function build() {
  ensureDir(path.join("public", "css"));
  ensureDir(path.join("public", "js"));
  ensureDir(path.join("public", "img"));
  ensureDir(path.join("public", "data"));

  const localWebDir = path.join(process.cwd(), "web");
  const hasLocalWeb = fs.existsSync(path.join(localWebDir, "index.html"));

  if (ASSETS_VERSION && SUPABASE_URL) {
    const base = `${SUPABASE_URL}/storage/v1/object/public/${SUPABASE_BUCKET}`;
    const bundleRes = await fetch(`${base}/public_assets_${ASSETS_VERSION}.json`);
    if (!bundleRes.ok) {
      throw new Error(`Failed to fetch public_assets_${ASSETS_VERSION}.json: HTTP ${bundleRes.status}`);
    }
    const assets = await bundleRes.json();
    for (const [key, content] of Object.entries(assets)) {
      writePublicText(resolveOutputRelPath(key), content);
    }

    const [logoRes, seedRes] = await Promise.all([
      fetch(`${base}/logo.png`),
      fetch(`${base}/seed_games_v36.json`).then((r) => (r.ok ? r : fetch(`${base}/seed_games.json`)))
    ]);
    if (!logoRes.ok) {
      throw new Error(`Failed to fetch logo.png: HTTP ${logoRes.status}`);
    }
    const logoBuf = Buffer.from(await logoRes.arrayBuffer());
    writePublicBytes("img/logo.png", logoBuf);
    writePublicBytes("logo.png", logoBuf);

    if (seedRes.ok) {
      writePublicBytes("data/games.json", Buffer.from(await seedRes.arrayBuffer()));
    }
    writePublicText("data/harddisks.json", JSON.stringify(DEFAULT_HARDDISKS));
    console.log(`Built public/ from remote asset bundle (${ASSETS_VERSION})`);
    return;
  }

  if (!hasLocalWeb) {
    throw new Error(
      "Neither local web/ assets nor remote SUPABASE_URL + ASSETS_VERSION configuration was found."
    );
  }

  const localMappings = [
    ["web/index.html", "index.html"],
    ["web/calculator.html", "kalkulator.html"],
    ["web/admin.html", `${ADMIN_SLUG}.html`],
    ["web/css/styles.css", "css/styles.css"],
    ["web/js/calculator.js", "js/calculator.js"],
    ["web/js/admin.js", "js/admin.js"]
  ];

  for (const [srcRel, outRel] of localMappings) {
    const srcPath = path.join(process.cwd(), srcRel);
    if (fs.existsSync(srcPath)) {
      writePublicText(outRel, fs.readFileSync(srcPath, "utf8"));
    }
  }

  const localLogo = path.join(process.cwd(), "web", "img", "logo.png");
  if (fs.existsSync(localLogo)) {
    const logoBuf = fs.readFileSync(localLogo);
    writePublicBytes("img/logo.png", logoBuf);
    writePublicBytes("logo.png", logoBuf);
  }

  const localGamesSeed = path.join(process.cwd(), "data", "games.seed.json");
  if (fs.existsSync(localGamesSeed)) {
    writePublicBytes("data/games.json", fs.readFileSync(localGamesSeed));
  } else {
    writePublicText("data/games.json", "[]");
  }

  const localHddSeed = path.join(process.cwd(), "data", "harddisks.seed.json");
  if (fs.existsSync(localHddSeed)) {
    writePublicBytes("data/harddisks.json", fs.readFileSync(localHddSeed));
  } else {
    writePublicText("data/harddisks.json", JSON.stringify(DEFAULT_HARDDISKS));
  }

  console.log("Built public/ from local web/ & data/ directories.");
}

build().catch((err) => {
  console.error(err);
  process.exit(1);
});
