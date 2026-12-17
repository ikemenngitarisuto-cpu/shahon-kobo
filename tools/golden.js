// 絵の比較（golden）：旧版（v3.2）と新版で同じ場面を描き、1 画素ずつ比べる。
//   node tools/golden.js capture <html> <outdir> [filter]   場面を描いて PNG で保存
//   node tools/golden.js compare <dirA> <dirB> [report.html] 二つの絵を比べて、違いの表を作る
//   node tools/golden.js run [filter]                         旧版を描き（なければ）、新版を描いて比べる
"use strict";
const fs = require("fs");
const path = require("path");
const { openApp, close, launch, ROOT, sleep } = require("../test/lib/browser");

const V3 = path.join(ROOT, "legacy", "grimoire_writer_v3.html");
const V4 = path.join(ROOT, "dist", "grimoire_writer.html");
const GOLD = path.join(ROOT, "test", "golden");
const FIX = path.join(ROOT, "test", "fixtures");

/* 場面の一覧（どちらの版でも同じ手順で描ける） */
async function scenes(p){
  const info = await p.evaluate(() => {
    const T = Grimoire._.THEMES;
    return T.map(t => ({ id: t.id, ways: (typeof waysOf === "function" ? waysOf(t) : [["", ""]]).map(w => w[0]).filter(Boolean) }));
  });
  const out = [];
  for(const t of info) out.push({ key: "theme/" + t.id, kind: "theme", id: t.id, way: "", scale: .5, page: 0 });
  for(const t of info) for(const w of t.ways) out.push({ key: "way/" + t.id + "-" + w, kind: "theme", id: t.id, way: w, scale: .3, page: 0 });
  for(const id of ["parchment", "forbidden", "privy", "sutra"]) for(const age of [0, 1.8])
    out.push({ key: "age/" + id + "-" + age, kind: "theme", id, way: "", age, scale: .4, page: 0 });
  for(const kind of ["ink", "water", "burn", "frost"]) for(const page of [0, 2])
    out.push({ key: "prog/" + kind + "-" + page, kind: "prog", id: "parchment", prog: kind, scale: .35, page });
  for(const f of fs.readdirSync(FIX).filter(f => f.endsWith(".json")).sort())
    for(const page of [0, 1]) out.push({ key: "doc/" + f.replace(/\.json$/, "") + "-" + page, kind: "doc", file: f, scale: .5, page });
  return out;
}

async function renderScene(p, sc){
  if(sc.kind === "doc"){
    const doc = JSON.parse(fs.readFileSync(path.join(FIX, sc.file), "utf8"));
    return p.evaluate(async (doc, sc) => {
      const { Book, IO, Export } = Grimoire._;
      await IO.load(doc, { name: "fixture" }); await new Promise(r => setTimeout(r, 450)); Book.layoutNow();
      if(sc.page >= Book.n) return null;
      const c = await Export.renderPage(sc.page, { scale: sc.scale });
      const ks = c.width / Grimoire._.S.w;          // 書き出しは 0.5 倍より小さくしないので、実際の倍率で
      const mask = Grimoire._.Objs ? Grimoire._.Objs.maskRects().map(r => [r.x, r.y, r.w, r.h].map(v => v * ks)) : null;
      return { url: c.toDataURL("image/png"), n: Book.n, mask };
    }, doc, sc);
  }
  return p.evaluate(async (sc, seedText) => {
    const { Book, Edit, IO, Gallery, Export, S } = Grimoire._;
    const wait = ms => new Promise(r => setTimeout(r, ms));
    if(!window.__goldenReady){ IO.newDoc(); Book.flow.innerHTML = seedText + (sc.kind === "prog" ? seedText + seedText : ""); Edit.normalizeFlow(); window.__goldenReady = sc.kind; }
    if(window.__goldenReady !== sc.kind && sc.kind === "prog"){ Book.flow.innerHTML = seedText + seedText + seedText; Edit.normalizeFlow(); window.__goldenReady = sc.kind; }
    Gallery.apply(sc.id, true, sc.way || "", sc.age == null ? 1 : sc.age);
    if(sc.kind === "prog"){ S.prog = { kind: sc.prog, from: 1, max: .85 }; Book.applyStyle(); }
    await wait(250); Book.layoutNow(); await wait(250);
    if(sc.page >= Book.n) return null;
    const c = await Export.renderPage(sc.page, { scale: sc.scale });
    const ks = c.width / Grimoire._.S.w;          // 書き出しは 0.5 倍より小さくしないので、実際の倍率で
    const mask = Grimoire._.Objs ? Grimoire._.Objs.maskRects().map(r => [r.x, r.y, r.w, r.h].map(v => v * ks)) : null;
    return { url: c.toDataURL("image/png"), n: Book.n, mask };
  }, sc, await p.evaluate(() => SEED_TEXT));
}

async function capture(html, outdir, filter){
  fs.mkdirSync(outdir, { recursive: true });
  const app = await openApp({ html });
  // v4 は判を置きものにしたので、判のある紙も裏返すようになった（仕様 5.1）。比べるときだけ v3.2 の決まりに戻す
  await app.p.evaluate(() => { if(Grimoire._.Objs) Grimoire._.Book.compatFlip = true; });
  const fl = filter ? filter.split(",").map(x => x.trim()).filter(Boolean) : null;
  const list = (await scenes(app.p)).filter(s => !fl || fl.some(f => s.key.includes(f)));
  const t0 = Date.now(); let n = 0;
  const resume = process.env.GOLDEN_RESUME === "1";
  for(const sc of list){
    const file0 = path.join(outdir, sc.key.replace(/\//g, "__") + ".png");
    if(resume && fs.existsSync(file0)) continue;
    const r = await renderScene(app.p, sc).catch(e => ({ err: String(e) }));
    if(!r){ continue; }
    if(r.err){ console.log("ERR", sc.key, r.err); continue; }
    const file = path.join(outdir, sc.key.replace(/\//g, "__") + ".png");
    fs.writeFileSync(file, Buffer.from(r.url.split(",")[1], "base64"));
    if(r.mask && r.mask.length) fs.writeFileSync(file.replace(/\.png$/, ".mask.json"), JSON.stringify(r.mask));
    n++;
    if(n % 25 === 0) process.stdout.write(n + "/" + list.length + " (" + Math.round((Date.now() - t0) / 1000) + "s) ");
  }
  console.log("\ncaptured", n, "scenes in", Math.round((Date.now() - t0) / 1000) + "s");
  if(app.errs.length) console.log(app.errs.filter(e => !/ERR_FILE_NOT_FOUND/.test(e)).slice(0, 20).join("\n"));
  await close(app);
}

/* 二つのフォルダの同名の PNG を、ブラウザの中で 1 画素ずつ比べる */
/* 紙は Worker（OffscreenCanvas）で描くようになったため、画面側の画布と 1〜20 段ほどの差が出る（仕様 11.4 による意図した差）。
   GOLDEN_TOL で許す差を決める（既定 2。紙の差を見逃したくないときは 2、形の比較だけなら 24） */
const TOL = +(process.env.GOLDEN_TOL || 2);
// 紙の縁（耳付き・焦げ）の外周の画素は、Worker の描き方で 1 画素ぶんにじみが違う。GOLDEN_EDGE で外周を何画素外すか（既定 0）
const EDGE = +(process.env.GOLDEN_EDGE || 0);
async function compare(dirA, dirB, report){
  const files = fs.readdirSync(dirA).filter(f => f.endsWith(".png")).sort();
  const br = await launch(); const p = await br.newPage();
  await p.setContent("<body></body>");
  const rows = [];
  for(const f of files){
    const b = path.join(dirB, f);
    if(!fs.existsSync(b)){ rows.push({ f, missing: true }); continue; }
    const A = "data:image/png;base64," + fs.readFileSync(path.join(dirA, f)).toString("base64");
    const B = "data:image/png;base64," + fs.readFileSync(b).toString("base64");
    const mf = b.replace(/\.png$/, ".mask.json");
    const mask = fs.existsSync(mf) ? JSON.parse(fs.readFileSync(mf, "utf8")) : [];
    const r = await p.evaluate(async (A, B, mask, TOL, EDGE) => {
      const load = u => new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = u; });
      const [a, b] = await Promise.all([load(A), load(B)]);
      if(a.width !== b.width || a.height !== b.height) return { size: [a.width, a.height, b.width, b.height] };
      const w = a.width, h = a.height;
      const ca = new OffscreenCanvas(w, h).getContext("2d"); ca.drawImage(a, 0, 0);
      const cb = new OffscreenCanvas(w, h).getContext("2d"); cb.drawImage(b, 0, 0);
      const da = ca.getImageData(0, 0, w, h).data, db = cb.getImageData(0, 0, w, h).data;
      const dc = new OffscreenCanvas(w, h), dg = dc.getContext("2d"), out = dg.createImageData(w, h);
      // 置きもの（判・封蝋など）の所は外す：紙・枠・字が一致すること、を比べる
      const skip = new Uint8Array(w * h);
      if(EDGE) for(let y = 0; y < h; y++) for(let x = 0; x < w; x++) if(x < EDGE || y < EDGE || x >= w - EDGE || y >= h - EDGE) skip[y * w + x] = 1;
      for(const [mx, my, mw, mh] of mask){
        const pad = 4;
        for(let y = Math.max(0, Math.floor(my - pad)); y < Math.min(h, Math.ceil(my + mh + pad)); y++)
          for(let x = Math.max(0, Math.floor(mx - pad)); x < Math.min(w, Math.ceil(mx + mw + pad)); x++) skip[y * w + x] = 1;
      }
      let diff = 0, big = 0, max = 0, masked = 0;
      for(let i = 0; i < da.length; i += 4){
        if(skip[i >> 2]){ masked++; out.data[i] = 60; out.data[i + 1] = 90; out.data[i + 2] = 200; out.data[i + 3] = 255; continue; }
        const d = Math.max(Math.abs(da[i] - db[i]), Math.abs(da[i + 1] - db[i + 1]), Math.abs(da[i + 2] - db[i + 2]), Math.abs(da[i + 3] - db[i + 3]));
        if(d > TOL) diff++;
        if(d > 40) big++;
        if(d > max) max = d;
        const g = (da[i] + da[i + 1] + da[i + 2]) / 3 * .35 + 160;
        out.data[i] = d > TOL ? 255 : g; out.data[i + 1] = d > TOL ? 30 : g; out.data[i + 2] = d > TOL ? 30 : g; out.data[i + 3] = 255;
      }
      dg.putImageData(out, 0, 0);
      const blob = await dc.convertToBlob({ type: "image/png" });
      const url = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(blob); });
      return { diff, big, max, total: w * h - masked, masked, url: diff ? url : null };
    }, A, B, mask, TOL, EDGE);
    rows.push(Object.assign({ f }, r));
  }
  await br.close();
  const bad = rows.filter(r => r.missing || r.size || r.diff > r.total * .002);
  const near = rows.filter(r => !r.missing && !r.size && r.diff > 0 && r.diff <= r.total * .002);
  console.log("compared", rows.length, "| identical", rows.filter(r => r.diff === 0).length, "| near (<0.2%)", near.length, "| different", bad.length);
  for(const r of bad.slice(0, 60)) console.log("  ", r.f, r.missing ? "MISSING" : r.size ? "SIZE " + r.size.join("x") : (100 * r.diff / r.total).toFixed(2) + "% max " + r.max + " big " + r.big);
  if(report){
    const enc = f => "data:image/png;base64," + fs.readFileSync(f).toString("base64");
    const html = "<!doctype html><meta charset=utf-8><title>golden</title><body style='font:12px sans-serif;background:#222;color:#ddd'>"
      + `<h3>違い ${bad.length} ／ 近い ${near.length} ／ 全 ${rows.length}</h3>`
      + bad.concat(near).map(r => `<div style="display:inline-block;margin:6px;vertical-align:top"><div>${r.f} ${r.diff != null ? (100 * r.diff / r.total).toFixed(2) + "%" : ""}</div>`
        + `<img src="${enc(path.join(dirA, r.f))}" style="width:260px"> ${fs.existsSync(path.join(dirB, r.f)) ? `<img src="${enc(path.join(dirB, r.f))}" style="width:260px">` : ""} ${r.url ? `<img src="${r.url}" style="width:260px">` : ""}</div>`).join("")
      + "</body>";
    fs.writeFileSync(report, html);
    console.log("report:", report);
  }
  return { rows, bad, near };
}

(async () => {
  const [cmd, a, b, c] = process.argv.slice(2);
  if(cmd === "capture") await capture(path.resolve(a), path.resolve(b), c);
  else if(cmd === "compare") await compare(path.resolve(a), path.resolve(b), c && path.resolve(c));
  else if(cmd === "run"){
    const ref = path.join(GOLD, "v3"), act = path.join(GOLD, "actual");
    if(!fs.existsSync(ref) || !fs.readdirSync(ref).length) await capture(V3, ref, a);
    fs.rmSync(act, { recursive: true, force: true });
    await capture(V4, act, a);
    const r = await compare(ref, act, path.join(GOLD, "report.html"));   // GOLDEN_TOL=40 GOLDEN_EDGE=4 で、紙の Worker の細かな差を外して比べる
    process.exitCode = r.bad.length ? 1 : 0;
  } else {
    console.log("node tools/golden.js capture|compare|run …");
  }
})();
