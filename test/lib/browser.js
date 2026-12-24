// 試験と道具の共通部品：Chromium 148（@sparticuz/chromium）を puppeteer-core で動かす
// 組版に Chrome 145 以降の「段の折り返し」を使うため、古い Chromium では丁の並びが崩れる。
"use strict";
const path = require("path");
const fs = require("fs");
const { spawn } = require("child_process");
const puppeteer = require("puppeteer-core");

const ROOT = path.resolve(__dirname, "../..");
const sleep = ms => new Promise(r => setTimeout(r, ms));

let exePromise = null;
async function executable(){
  if(process.env.CHROME) return process.env.CHROME;
  if(!exePromise){
    exePromise = (async () => {
      const chromium = require("@sparticuz/chromium");
      return await chromium.executablePath();
    })();
  }
  return exePromise;
}

const ARGS = ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage", "--allow-file-access-from-files", "--no-zygote",
  "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--font-render-hinting=none"];

async function launch(){
  return puppeteer.launch({ headless: "shell", executablePath: await executable(), protocolTimeout: 600000, args: ARGS });
}

/* 裏方（server/shahon_server.py）を一時フォルダで立てる。dir を渡すと、前に使ったフォルダのまま立て直す */
async function serve(dir, port){
  const p = spawn("python3", [path.join(ROOT, "test", "server", "serve.py"), ...(dir ? [dir] : []), ...(port ? [String(port)] : [])], { stdio: ["pipe", "pipe", "inherit"] });
  let buf = ""; const wait = [];
  p.stdout.on("data", d => { buf += d; let k; while((k = buf.indexOf("\n")) >= 0){ const l = buf.slice(0, k); buf = buf.slice(k + 1); const w = wait.shift(); if(w) w(JSON.parse(l)); } });
  const next = () => new Promise(r => wait.push(r)), info = await next();
  const s = { ...info, p, docs: path.join(info.dir, "原稿"), ask: o => { const r = next(); p.stdin.write(JSON.stringify(o) + "\n"); return r; },
    /* いきなり落とす（電源が切れたのと同じ） */
    kill: () => new Promise(r => { p.once("exit", r); p.kill("SIGKILL"); }), clean(){ try{ p.kill("SIGKILL"); }catch(e){} fs.rmSync(info.dir, { recursive: true, force: true }); } };
  return s;
}

/* 本体を開く。
   opt.html … 別の HTML（旧版など）／opt.server … serve() の返り（つながった状態で開く）／opt.kami … 新しい描き方も使う（遅いので、いつもは切る）
   opt.keepStart … 開く画面を閉じない */
async function openApp(opt = {}){
  const br = opt.browser || await launch();
  const p = await br.newPage();
  await p.setViewport({ width: opt.w || 1500, height: opt.h || 950, deviceScaleFactor: opt.dpr || 1 });
  const errs = [], dialogs = [];
  p.on("pageerror", e => errs.push("PAGEERR " + e.message + " @ " + (e.stack || "").split("\n").slice(1, 3).join(" | ")));
  p.on("console", m => { if(m.type() === "error") errs.push("console.error: " + m.text()); if(opt.log && m.type() === "log") console.log("  [page] " + m.text()); });
  p.on("dialog", d => { dialogs.push(d.type()); d.accept().catch(() => {}); });
  if(!opt.kami) await p.evaluateOnNewDocument(() => { window.__noKami = true; });
  if(opt.beforeLoad) await opt.beforeLoad(p);
  await p.goto(opt.server ? opt.server.url + (opt.hash || "") : "file://" + (opt.html || path.join(ROOT, "dist", "shahon.html")) + (opt.q || ""), { waitUntil: "load" });
  if(opt.html) await sleep(opt.wait == null ? 900 : opt.wait);
  // 部品は 1 つの包みの中で動くので、試験からは Grimoire._ を通してのぞく
  const expose = () => p.evaluate(() => { const I = window.Grimoire && Grimoire._; if(I) for(const k of Object.keys(I)) if(!(k in window)) window[k] = I[k]; });
  await expose();
  if(opt.html) await p.evaluate(() => { const b = document.getElementById("cfNo"); if(b) b.click(); });
  await p.waitForFunction(() => window.__booted, { timeout: 15000 }).catch(() => {});
  if(!opt.keepStart) await p.evaluate(() => { if(document.querySelector(".start") && window.Grimoire && Grimoire._.UI) Grimoire._.UI.closeSheet(); });
  return { br, p, errs, dialogs, own: !opt.browser, expose };
}

async function close(app){ if(app.own) await app.br.close(); else await app.p.close(); }

function dataURL(file){
  const b = fs.readFileSync(file);
  const ext = path.extname(file).slice(1).toLowerCase();
  const mime = ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg";
  return "data:" + mime + ";base64," + b.toString("base64");
}

module.exports = { ROOT, sleep, launch, serve, openApp, close, dataURL, executable };
