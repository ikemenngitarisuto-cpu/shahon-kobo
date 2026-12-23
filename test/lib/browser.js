// 試験と道具の共通部品：Chromium 148（@sparticuz/chromium）を puppeteer-core で動かす
// 組版に Chrome 145 以降の「段の折り返し」を使うため、古い Chromium では丁の並びが崩れる。
"use strict";
const path = require("path");
const fs = require("fs");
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

/* 本体を開く。opt.html で別の HTML（旧版など）、opt.q で ?の後ろ */
async function openApp(opt = {}){
  const br = opt.browser || await launch();
  const p = await br.newPage();
  await p.setViewport({ width: opt.w || 1500, height: opt.h || 950, deviceScaleFactor: opt.dpr || 1 });
  const errs = [];
  p.on("pageerror", e => errs.push("PAGEERR " + e.message + " @ " + (e.stack || "").split("\n").slice(1, 3).join(" | ")));
  p.on("console", m => {
    if(m.type() === "error") errs.push("console.error: " + m.text());
    if(opt.log && m.type() === "log") console.log("  [page] " + m.text());
  });
  const html = opt.html || path.join(ROOT, "dist", "shahon.html");
  if(opt.beforeLoad) await opt.beforeLoad(p);
  await p.goto("file://" + html + (opt.q || ""), { waitUntil: "load" });
  await sleep(opt.wait == null ? 900 : opt.wait);
  // 部品は 1 つの包みの中で動くので、試験からは Grimoire._ を通してのぞく
  await p.evaluate(() => { const I = window.Grimoire && Grimoire._; if(I) for(const k of Object.keys(I)) if(!(k in window)) window[k] = I[k]; });
  // 「前回の続き」などの問いかけは閉じる
  await p.evaluate(() => { const b = document.getElementById("cfNo"); if(b) b.click(); });
  // 最初の画面（白紙／文例／最近）は、試験では閉じておく（出るのを待ってから）
  await p.waitForFunction(() => window.__booted || /[?&]t=/.test(location.search), { timeout: 5000 }).catch(() => {});
  if(!opt.keepStart) await p.evaluate(() => { if(document.querySelector(".start") && window.Grimoire && Grimoire._.UI) Grimoire._.UI.closeSheet(); });
  return { br, p, errs, own: !opt.browser };
}

async function close(app){ if(app.own) await app.br.close(); else await app.p.close(); }

function dataURL(file){
  const b = fs.readFileSync(file);
  const ext = path.extname(file).slice(1).toLowerCase();
  const mime = ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg";
  return "data:" + mime + ";base64," + b.toString("base64");
}

module.exports = { ROOT, sleep, launch, openApp, close, dataURL, executable };
