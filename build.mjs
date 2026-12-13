import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, copyFileSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const srcDir = path.join(root, "src");
const distDir = path.join(root, "dist");
const wwwDir = path.join(distDir, "www");
const zipPath = path.join(distDir, "merge-monsters-run.zip");
const files = ["index.html", "mock-sdk.js", "audio.js", "levelgen.js", "game.js", "favicon.svg"];
const limit = 15 * 1024 * 1024;
const allowedUrl = "https://www.youtube.com/game_api/v1";
const nameOk = /^[A-Za-z0-9._-]+$/;

const forbidden = [
  { name: "localStorage", re: /localStorage/ },
  { name: "sessionStorage", re: /sessionStorage/ },
  { name: "indexedDB", re: /indexedDB/i },
  { name: "document.cookie", re: /document\.cookie/ },
  { name: "eval", re: /\beval\s*\(/ },
  { name: "Function constructor", re: /\bnew\s+Function\b/ },
  { name: "Worker", re: /\bWorker\b/ },
  { name: "WebAssembly", re: /WebAssembly/ },
  { name: "visibilitychange", re: /visibilitychange/ },
  { name: "document.hidden", re: /document\.hidden/ }
];

const required = [
  "firstFrameReady",
  "gameReady",
  "loadData",
  "saveData",
  "isAudioEnabled",
  "onAudioEnabledChange",
  "onPause",
  "onResume",
  "sendScore"
];

function fail(message) {
  console.error("BUILD FAILED: " + message);
  process.exit(1);
}

rmSync(distDir, { recursive: true, force: true });
mkdirSync(wwwDir, { recursive: true });

for (const file of files) {
  if (!nameOk.test(file)) fail("Bad filename in build list: " + file);
  copyFileSync(path.join(srcDir, file), path.join(wwwDir, file));
}

const entries = readdirSync(wwwDir);
for (const name of entries) {
  if (!nameOk.test(name)) fail("Filename has characters outside letters, digits, underscore, hyphen, and dot: " + name);
  const full = path.join(wwwDir, name);
  if (!statSync(full).isFile()) fail("Unexpected directory in the upload folder: " + name);
  const text = readFileSync(full, "utf8");
  for (const rule of forbidden) {
    if (rule.re.test(text)) fail(name + " contains forbidden API " + rule.name);
  }
  const urls = text.match(/https?:\/\/[^\s"'`)<>]+/g) || [];
  for (const url of urls) {
    const clean = url.replace(/[.,;]+$/, "");
    if (clean !== allowedUrl) fail(name + " contains a network URL other than the Playables SDK: " + clean);
  }
}

const html = readFileSync(path.join(wwwDir, "index.html"), "utf8");
const sdkAt = html.indexOf(allowedUrl);
const gameAt = html.indexOf("game.js");
if (sdkAt < 0) fail("index.html does not load the Playables SDK");
if (gameAt < 0 || sdkAt > gameAt) fail("The Playables SDK script must appear before game code");
if (!html.includes('src="mock-sdk.js"') || html.indexOf("mock-sdk.js") < sdkAt) {
  fail("The mock SDK must load after the Playables SDK script");
}

const game = readFileSync(path.join(wwwDir, "game.js"), "utf8");
for (const token of required) {
  if (!game.includes(token)) fail("game.js is missing SDK call " + token);
}

execFileSync("zip", ["-r", "-X", "-q", zipPath, "."], { cwd: wwwDir });
const listing = execFileSync("unzip", ["-Z1", zipPath], { encoding: "utf8" }).trim().split(/\n/);
if (!listing.includes("index.html")) fail("ZIP is missing index.html at the archive root");
for (const name of listing) {
  if (name.endsWith("/")) fail("ZIP contains a directory entry: " + name);
  if (name.includes("/") || name.includes("\\")) fail("ZIP entry is not at the archive root: " + name);
  if (!nameOk.test(name)) fail("ZIP entry has a disallowed filename: " + name);
}

const bytes = statSync(zipPath).size;
const mib = bytes / (1024 * 1024);
if (bytes > limit) fail("ZIP is " + mib.toFixed(2) + " MiB, over the 15 MiB limit");

console.log("ZIP " + zipPath);
console.log("ZIP bytes " + bytes);
console.log("ZIP MiB " + mib.toFixed(3));
console.log("ZIP entries " + listing.join(", "));
