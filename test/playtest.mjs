import { execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { mkdtempSync, readFileSync, mkdirSync, statSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const zipPath = path.join(root, "dist", "merge-monsters-run.zip");
const shotDir = path.join(root, "screenshots");
const chrome = "/usr/local/bin/google-chrome";

function installSdk(initial) {
  var mem = initial || "";
  var audio = true;
  var audioCbs = [];
  var pauseCbs = [];
  var resumeCbs = [];
  var log = [];
  function note(name, extra) {
    log.push({ name: name, extra: extra === undefined ? null : extra });
  }
  window.__mmMock = {
    log: log,
    setAudio: function (v) {
      audio = !!v;
      audioCbs.slice().forEach(function (cb) { cb(audio); });
    },
    pause: function () { pauseCbs.slice().forEach(function (cb) { cb(); }); },
    resume: function () { resumeCbs.slice().forEach(function (cb) { cb(); }); },
    getSave: function () { return mem; },
    setSave: function (s) { mem = String(s); }
  };
  window.ytgame = {
    IN_PLAYABLES_ENV: false,
    SDK_VERSION: "test-mock",
    engagement: {
      sendScore: function (score) {
        note("sendScore", score);
        return Promise.resolve();
      }
    },
    game: {
      firstFrameReady: function () { note("firstFrameReady"); },
      gameReady: function () { note("gameReady"); },
      loadData: function () {
        note("loadData");
        return Promise.resolve(mem);
      },
      saveData: function (data) {
        mem = String(data);
        note("saveData", mem);
        return Promise.resolve();
      }
    },
    system: {
      isAudioEnabled: function () { return audio; },
      onAudioEnabledChange: function (cb) {
        audioCbs.push(cb);
        return function () {};
      },
      onPause: function (cb) {
        pauseCbs.push(cb);
        return function () {};
      },
      onResume: function (cb) {
        resumeCbs.push(cb);
        return function () {};
      },
      getLanguage: function () { return Promise.resolve("en"); }
    },
    health: { logError: function () {}, logWarning: function () {} }
  };
}

function contentType(file) {
  if (file.endsWith(".html")) return "text/html; charset=utf-8";
  if (file.endsWith(".js")) return "text/javascript; charset=utf-8";
  if (file.endsWith(".svg")) return "image/svg+xml";
  return "application/octet-stream";
}

function serve(dir) {
  const server = createServer((req, res) => {
    const url = new URL(req.url, "http://127.0.0.1");
    let name = decodeURIComponent(url.pathname);
    if (name === "/") name = "/index.html";
    const file = path.join(dir, name);
    if (!file.startsWith(dir)) {
      res.writeHead(403);
      res.end();
      return;
    }
    try {
      const data = readFileSync(file);
      res.writeHead(200, { "Content-Type": contentType(file), "Cache-Control": "no-store" });
      res.end(data);
    } catch (err) {
      res.writeHead(404);
      res.end();
    }
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve(server));
  });
}

function assert(cond, message) {
  if (!cond) throw new Error(message);
}

async function openPage(browser, origin, viewport, initial) {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (err) => errors.push("pageerror: " + err.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push("console: " + msg.text());
  });
  await page.setViewport({ width: viewport.w, height: viewport.h, deviceScaleFactor: 1 });
  if (initial !== undefined) await page.evaluateOnNewDocument(installSdk, initial);
  await page.setRequestInterception(true);
  page.on("request", (req) => {
    if (req.url().indexOf("youtube.com/game_api") !== -1) {
      req.respond({ status: 200, contentType: "text/javascript", body: "void 0;" });
    } else {
      req.continue();
    }
  });
  await page.goto(origin + "/", { waitUntil: "networkidle0", timeout: 15000 });
  await page.waitForFunction(() => {
    return window.__mm && window.__mm.phase() === "menu" && window.__mm.ready() && window.__mmMock &&
      window.__mmMock.log.filter((e) => e.name === "gameReady").length === 1;
  }, { timeout: 8000 });
  return { page, errors };
}

async function clickButton(page, id) {
  await page.waitForFunction((buttonId) => {
    return window.__mm.buttons().some((b) => b.id === buttonId);
  }, { timeout: 4000 }, id);
  const button = await page.evaluate((buttonId) => {
    const list = window.__mm.buttons();
    return list.find((b) => b.id === buttonId) || null;
  }, id);
  assert(button, "Missing button " + id);
  await page.mouse.click(button.x + button.w / 2, button.y + button.h / 2);
}

const unpack = mkdtempSync(path.join(tmpdir(), "mmr-"));
execFileSync("unzip", ["-q", zipPath, "-d", unpack]);
assert(existsSync(path.join(unpack, "index.html")), "Unpacked zip has no index.html");
const server = await serve(unpack);
const origin = "http://127.0.0.1:" + server.address().port;
const browser = await puppeteer.launch({
  executablePath: chrome,
  headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio"]
});

try {
  const boot = await openPage(browser, origin, { w: 1280, h: 720 }, undefined);
  const order = await boot.page.evaluate(() => window.__mmMock.log.map((e) => e.name));
  const firsts = order.filter((n) => n === "firstFrameReady");
  const readies = order.filter((n) => n === "gameReady");
  assert(firsts.length === 1, "firstFrameReady count " + firsts.length);
  assert(readies.length === 1, "gameReady count " + readies.length);
  assert(order.indexOf("firstFrameReady") < order.indexOf("gameReady"), "firstFrameReady must precede gameReady");
  assert(order.indexOf("loadData") !== -1, "loadData was not called");
  assert(order.indexOf("saveData") === -1, "Save happened before play: " + order.join(","));

  await clickButton(boot.page, "play");
  await boot.page.waitForFunction(() => window.__mm.phase() === "run", { timeout: 4000 });
  const before = await boot.page.evaluate(() => ({ x: window.__mm.x(), save: window.__mmMock.getSave() }));
  const save = JSON.parse(before.save);
  const afterOrder = await boot.page.evaluate(() => window.__mmMock.log.map((e) => e.name));
  assert(afterOrder.indexOf("loadData") < afterOrder.indexOf("saveData"), "loadData must resolve before saveData");
  assert(save.runs === 1, "Run start did not save runs");
  assert(save.v === 1, "Save version missing");
  assert(save.bestScore === 0, "Fresh best score changed");
  await boot.page.mouse.move(640, 420);
  await boot.page.mouse.down();
  await boot.page.mouse.move(80, 420, { steps: 8 });
  await boot.page.mouse.up();
  const afterX = await boot.page.evaluate(() => window.__mm.x());
  assert(afterX < before.x - 20, "Pointer drag did not steer, " + before.x + " -> " + afterX);

  const y1 = await boot.page.evaluate(() => window.__mm.y());
  await boot.page.evaluate(() => window.__mmMock.pause());
  await boot.page.waitForFunction(() => window.__mm.paused() === true);
  await new Promise((r) => setTimeout(r, 280));
  const y2 = await boot.page.evaluate(() => window.__mm.y());
  assert(Math.abs(y2 - y1) < 1, "Game kept moving while paused");
  await boot.page.evaluate(() => window.__mmMock.resume());
  await boot.page.waitForFunction(() => window.__mm.paused() === false);
  await new Promise((r) => setTimeout(r, 350));
  const y3 = await boot.page.evaluate(() => window.__mm.y());
  assert(y3 > y2 + 20, "Game did not resume movement");

  await boot.page.evaluate(() => window.__mmMock.setAudio(false));
  await boot.page.waitForFunction(() => window.__mm.audio() === false);
  await boot.page.evaluate(() => window.__mmMock.setAudio(true));
  await boot.page.waitForFunction(() => window.__mm.audio() === true);
  assert(boot.errors.length === 0, "Console errors on fresh boot:\n" + boot.errors.join("\n"));
  await boot.page.close();

  const legacy = await openPage(browser, origin, { w: 390, h: 844 }, JSON.stringify({ bestScore: 77, coins: "40" }));
  const legacySave = await legacy.page.evaluate(() => window.__mm.save());
  const legacyLog = await legacy.page.evaluate(() => window.__mmMock.log);
  assert(legacySave.bestScore === 77, "Legacy best score not loaded");
  assert(legacySave.coins === 40, "Legacy coins not loaded");
  assert(legacySave.level === 1, "Legacy level default failed");
  assert(legacySave.skins.indexOf("mint") >= 0, "Default skin missing");
  assert(legacySave.equippedSkin === "mint", "Equipped skin default failed");
  const sent = legacyLog.filter((e) => e.name === "sendScore");
  assert(sent.length === 1 && sent[0].extra && sent[0].extra.value === 77, "sendScore did not match saved best");
  assert(legacy.errors.length === 0, "Console errors on legacy save:\n" + legacy.errors.join("\n"));
  await legacy.page.close();

  const richInitial = JSON.stringify({
    v: 1,
    bestScore: 500,
    coins: 250,
    level: 4,
    startBonus: 2,
    skins: ["mint", "ocean"],
    equippedSkin: "ocean",
    runs: 9,
    futureField: { keep: true }
  });
  const rich = await openPage(browser, origin, { w: 1280, h: 720 }, richInitial);
  let richSave = await rich.page.evaluate(() => window.__mm.save());
  assert(richSave.coins === 250 && richSave.level === 4 && richSave.equippedSkin === "ocean", "Rich save did not load");
  assert(richSave.startBonus === 2, "Start bonus not loaded");
  await clickButton(rich.page, "shop");
  await rich.page.waitForFunction(() => window.__mm.phase() === "shop");
  await clickButton(rich.page, "skin:ember");
  richSave = await rich.page.evaluate(() => JSON.parse(window.__mmMock.getSave()));
  assert(richSave.coins === 190, "Skin purchase did not spend coins: " + richSave.coins);
  assert(richSave.skins.indexOf("ember") >= 0, "Skin was not unlocked");
  assert(richSave.equippedSkin === "ember", "Skin was not equipped");
  assert(richSave.bestScore === 500 && richSave.level === 4, "Purchase changed unrelated progress");
  const roundTrip = await rich.page.evaluate(() => window.__mmMock.getSave());
  await rich.page.close();

  const again = await openPage(browser, origin, { w: 800, h: 500 }, roundTrip);
  const againSave = await again.page.evaluate(() => window.__mm.save());
  assert(againSave.equippedSkin === "ember" && againSave.coins === 190, "Saved purchase did not load");
  assert(again.errors.length === 0, "Console errors on reload:\n" + again.errors.join("\n"));
  await again.page.close();

  const junk = await openPage(browser, origin, { w: 600, h: 600 }, "not-json{{{");
  const junkSave = await junk.page.evaluate(() => window.__mm.save());
  assert(junkSave.coins === 0 && junkSave.level === 1 && junkSave.bestScore === 0, "Garbage save was not tolerated");
  assert(junk.errors.length === 0, "Console errors on garbage save:\n" + junk.errors.join("\n"));
  await junk.page.close();

  mkdirSync(shotDir, { recursive: true });
  const shots = [
    { name: "portrait-390x844.png", w: 390, h: 844 },
    { name: "landscape-1280x720.png", w: 1280, h: 720 },
    { name: "ultrawide-2560x1080.png", w: 2560, h: 1080 }
  ];
  for (const shot of shots) {
    const view = await openPage(browser, origin, shot, undefined);
    await clickButton(view.page, "play");
    await view.page.waitForFunction(() => window.__mm.phase() === "run" && window.__mm.form() === "sprout", { timeout: 8000 });
    await new Promise((r) => setTimeout(r, 180));
    const file = path.join(shotDir, shot.name);
    await view.page.screenshot({ path: file });
    const size = statSync(file).size;
    assert(size > 20000, shot.name + " looks empty (" + size + " bytes)");
    assert(view.errors.length === 0, "Console errors during " + shot.name + ":\n" + view.errors.join("\n"));
    const info = await view.page.evaluate(() => ({ phase: window.__mm.phase(), size: window.__mm.size(), form: window.__mm.form() }));
    console.log("SHOT " + shot.name + " " + info.form + " size " + info.size);
    await view.page.close();
  }
  console.log("PLAYTEST OK");
} finally {
  await browser.close();
  server.close();
}
