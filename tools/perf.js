// 速さの実測：node tools/perf.js [html] [--out perf/xxx.json]
// 仕様 11.5 の項目を、同じ条件（この試験用の Chromium・画面 1500×950）で測る。
// 数字は試験の環境の値で、使う人の PC とは違う。v3.2 と v4 を同じ道具で測って比べるためのもの。
"use strict";
const fs = require("fs");
const path = require("path");
const { launch, ROOT, sleep } = require("../test/lib/browser");

const median = a => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; };
const r1 = v => v == null ? null : Math.round(v * 10) / 10;

async function open(br, html){
  const p = await br.newPage();
  await p.setViewport({ width: 1500, height: 950 });
  const errs = [];
  p.on("pageerror", e => errs.push(e.message));
  await p.goto("file://" + html, { waitUntil: "load" });
  return { p, errs };
}

async function startup(br, html){
  const runs = [];
  for(let i = 0; i < 3; i++){
    const p = await br.newPage();
    await p.setViewport({ width: 1500, height: 950 });
    await p.goto("file://" + html, { waitUntil: "load" });
    const t = await p.evaluate(async () => {
      const t0 = performance.now();
      while(!(window.Grimoire && Grimoire._ && Grimoire._.Book && Grimoire._.Book.ready && document.querySelector("#sheets .sheet"))) await new Promise(r => setTimeout(r, 5));
      await new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
      return performance.now();
    });
    runs.push(t);
    await p.close();
  }
  return median(runs);
}

async function themeChange(p){
  return p.evaluate(async () => {
    const { Gallery, Book } = Grimoire._;
    const ids = ["forbidden", "privy", "parchment", "warrant", "scripture", "telegram"];
    const sync = [], full = [];
    for(const id of ids){
      const before = Book.el.style.getPropertyValue("--paper-0");
      const t0 = performance.now();
      Gallery.apply(id, false, "", 1);
      const t1 = performance.now();
      while(Book.el.style.getPropertyValue("--paper-0") === before && performance.now() - t0 < 8000) await new Promise(r => setTimeout(r, 5));
      await new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
      sync.push(t1 - t0); full.push(performance.now() - t0);
      await new Promise(r => setTimeout(r, 300));
    }
    const m = a => a.slice().sort((x, y) => x - y)[a.length >> 1];
    return { sync: m(sync), full: m(full) };
  });
}

async function typing(p, pages){
  await p.evaluate(async pages => {
    const { IO, Book, Edit, Gallery } = Grimoire._;
    Gallery.apply("parchment", true, "", 1);
    IO.newDoc();
    const para = "<p>灯台守の娘が最初に気づいた。海鳥が一羽も鳴かない朝だった。彼女は父の記録簿の余白に、震える字でこう書き残している。水平線が、少しだけ手前にある。</p>";
    let html = "";
    while(true){
      html += "<h2>節</h2>" + para.repeat(6);
      Book.flow.innerHTML = html; Edit.normalizeFlow(); Book.layoutNow();
      if(Book.n >= pages) break;
      if(html.length > 4e6) break;
    }
    // 真ん中あたりの段落の終わりに入力位置
    const ps = Book.flow.querySelectorAll(":scope > p");
    const p0 = ps[Math.floor(ps.length / 2)];
    Book.flow.focus();
    Edit.caretAt ? Edit.caretAt(p0, p0.textContent.length, false) : getSelection().collapse(p0, p0.childNodes.length);
    window.__lat = [];
    let t0 = 0;
    document.addEventListener("keydown", () => { t0 = performance.now(); }, true);
    Book.flow.addEventListener("input", () => { const s = t0; requestAnimationFrame(() => setTimeout(() => window.__lat.push(performance.now() - s), 0)); });
  }, pages);
  const n = await p.evaluate(() => Grimoire._.Book.n);
  for(let i = 0; i < 24; i++){ await p.keyboard.type("x"); await sleep(70); }
  await sleep(400);
  const res = await p.evaluate(() => {
    const { Book } = Grimoire._;
    const t0 = performance.now(); Book.layoutNow(); const lay = performance.now() - t0;
    const a = window.__lat.slice().sort((x, y) => x - y);
    return { key: a[a.length >> 1], keyMax: a[a.length - 1], layout: lay };
  });
  res.pages = n;
  return res;
}

async function drag(p){
  // v3.2：自由配置の印、v4：置きもの。どちらも挿入タブの「印」で置いて、つかんで動かす
  await p.evaluate(async () => {
    const { IO, Figures } = Grimoire._;
    IO.newDoc();
    Figures.insertStamp ? Figures.insertStamp("seal") : null;
    await new Promise(r => setTimeout(r, 600));
  });
  const box = await p.evaluate(() => {
    const f = document.querySelector("#objFront figure, #freeFront figure");
    if(!f) return null;
    const r = f.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  if(!box) return null;
  await p.evaluate(() => {
    window.__frames = []; let last = performance.now(), on = true;
    const tick = () => { const t = performance.now(); window.__frames.push(t - last); last = t; if(on) requestAnimationFrame(tick); };
    requestAnimationFrame(tick); window.__stopFrames = () => { on = false; };
  });
  await p.mouse.move(box.x, box.y); await p.mouse.down();
  for(let i = 1; i <= 40; i++){ await p.mouse.move(box.x - i * 4, box.y - i * 3); await sleep(16); }
  await p.mouse.up();
  return p.evaluate(() => { window.__stopFrames(); const a = window.__frames.slice(3).sort((x, y) => x - y); return { median: a[a.length >> 1], p95: a[Math.floor(a.length * .95)] }; });
}

async function shelf(p){
  return p.evaluate(async () => {
    const open = async () => {
      const t0 = performance.now();
      Grimoire._.Gallery.open();
      while(document.querySelectorAll(".gcard .mini").length < 6 && performance.now() - t0 < 10000) await new Promise(r => setTimeout(r, 5));
      await new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
      const t = performance.now() - t0;
      Grimoire.ui.closeSheet();
      await new Promise(r => setTimeout(r, 400));
      return t;
    };
    const first = await open();
    const second = await open();
    return { first, second };
  });
}

async function exporting(p){
  return p.evaluate(async () => {
    const { IO, Book, Edit, Export, Gallery } = Grimoire._;
    Gallery.apply("parchment", true, "", 1);
    IO.newDoc(); Book.flow.innerHTML = SEED_TEXT; Edit.normalizeFlow(); Book.layoutNow();
    Export.clearCache && Export.clearCache();
    const out = {};
    for(const k of [2, 8]){
      // 書き出し中の操作の止まり：50ms ごとの見張りがどれだけ遅れたか
      let worst = 0, last = performance.now(), on = true;
      const watch = () => { const t = performance.now(); worst = Math.max(worst, t - last - 50); last = t; if(on) setTimeout(watch, 50); };
      setTimeout(watch, 50);
      const t0 = performance.now();
      await Export.renderPage(0, { scale: k });
      out["x" + k] = performance.now() - t0;
      out["block" + k] = worst;
      on = false;
      Export.clearCache && Export.clearCache();
      await new Promise(r => setTimeout(r, 200));
    }
    return out;
  });
}

(async () => {
  const args = process.argv.slice(2);
  const oi = args.indexOf("--out");
  const outFile = oi >= 0 ? args[oi + 1] : null;
  const html = path.resolve(args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--out") || path.join(ROOT, "dist", "grimoire_writer.html"));
  const br = await launch();
  const res = { html: path.relative(ROOT, html), at: new Date().toISOString() };
  res.startup = r1(await startup(br, html));
  const { p, errs } = await open(br, html);
  await sleep(800);
  await p.evaluate(() => { const b = document.getElementById("cfNo"); if(b) b.click(); });
  // v4 の最初の画面は閉じてから測る（v3.2 にはない）
  await p.waitForFunction(() => window.__booted || !window.Start, { timeout: 5000 }).catch(() => {});
  await p.evaluate(() => { if(document.querySelector(".start")) Grimoire.ui.closeSheet(); });
  await sleep(500);
  const th = await themeChange(p); res.themeSync = r1(th.sync); res.themeFull = r1(th.full);
  const t50 = await typing(p, 50); res.key50 = r1(t50.key); res.key50max = r1(t50.keyMax); res.layout50 = r1(t50.layout); res.pages50 = t50.pages;
  const t300 = await typing(p, 300); res.key300 = r1(t300.key); res.key300max = r1(t300.keyMax); res.layout300 = r1(t300.layout); res.pages300 = t300.pages;
  const dr = await drag(p); res.dragFrame = dr && r1(dr.median); res.dragFrameP95 = dr && r1(dr.p95);
  const sh = await shelf(p); res.shelf1 = r1(sh.first); res.shelf2 = r1(sh.second);
  const ex = await exporting(p); res.export2 = r1(ex.x2); res.export8 = r1(ex.x8); res.exportBlock8 = r1(ex.block8);
  res.errors = errs.slice(0, 5);
  await br.close();
  const lines = [
    ["起動から打てるまで", res.startup + " ms"],
    ["装丁の切り替え（止まる時間／紙が描き上がるまで）", res.themeSync + " ／ " + res.themeFull + " ms"],
    ["打鍵から表示まで（" + res.pages50 + " 丁）", res.key50 + " ms（最大 " + res.key50max + "、組み直し " + res.layout50 + "）"],
    ["打鍵から表示まで（" + res.pages300 + " 丁）", res.key300 + " ms（最大 " + res.key300max + "、組み直し " + res.layout300 + "）"],
    ["置きもののドラッグ（1 コマ）", res.dragFrame + " ms（95% " + res.dragFrameP95 + "）"],
    ["棚を開く（1 回目／2 回目）", res.shelf1 + " ／ " + res.shelf2 + " ms"],
    ["書き出し 2 倍・1 丁", res.export2 + " ms"],
    ["書き出し 8 倍・1 丁（操作が止まった最長）", res.export8 + " ms（" + res.exportBlock8 + "）"]
  ];
  for(const [a, b] of lines) console.log(a.padEnd(28, "　") + "  " + b);
  if(outFile){ fs.mkdirSync(path.dirname(path.resolve(outFile)), { recursive: true }); fs.writeFileSync(outFile, JSON.stringify(res, null, 2)); console.log("→ " + outFile); }
})();
