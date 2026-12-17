// 説明書（PDF）を作り直す：npm run manual
//   文章は manual/manual.md（本体の「使い方」と同じ）。数は台帳から差し込み、付録の一覧は台帳から作る。
//   画面の写真と装丁の見本も、このときに本体を開いて撮り直す。
//   出力：dist/写本工房_取扱説明書.pdf（と、見直し用の dist/manual.html）
"use strict";
const fs = require("fs");
const path = require("path");
const { openApp, close, ROOT, sleep } = require("../../test/lib/browser");

const OUT_PDF = path.join(ROOT, "dist", "写本工房_取扱説明書.pdf");
const OUT_HTML = path.join(ROOT, "dist", "manual.html");
const CSS = fs.readFileSync(path.join(__dirname, "print.css"), "utf8");
const MD = fs.readFileSync(path.join(ROOT, "manual", "manual.md"), "utf8");

/* 画面の写真：名前 → 本体をその状態にして、写す範囲を返す */
const SHOTS = {
  async start(p){
    await p.evaluate(async () => { await Start.show(); });
    await sleep(1500);
    return p.evaluate(() => rectOf(".sheet, #sheet, .start"));
  },
  async main(p){
    await p.evaluate(async () => {
      const { UI, Gallery, IO, Book, Edit } = Grimoire._;
      UI.closeSheet(); IO.newDoc(); Gallery.apply("privy", true, "", 1);
      Book.flow.innerHTML = SEED_TEXT + SEED_TEXT; Edit.normalizeFlow(); Book.layoutNow(); Book.scrollToPage(0);
    });
    await sleep(1500);
    return null;
  },
  async gallery(p){
    await p.evaluate(() => Grimoire._.Gallery.open());
    await sleep(2500);
    return p.evaluate(() => rectOf(".gallery"));
  },
  async head(p){
    await p.evaluate(async () => {
      const { UI, Gallery, IO, Book, Edit } = Grimoire._;
      UI.closeSheet(); IO.newDoc(); Gallery.apply("warorder", true, "", 1);
      Book.flow.innerHTML = SEED_TEXT; Edit.normalizeFlow(); Book.layoutNow(); Book.scrollToPage(0);
    });
    await sleep(800);
    const pt = await p.evaluate(() => { const s = HeadEdit.slotsOn(0).find(x => x.kind === "row" || x.name === "r1"); return s ? Grimoire._.Book.toClient(s.x + 20, s.y + s.h / 2) : null; });
    if(pt){ await p.mouse.click(pt.x, pt.y); await sleep(200); await p.keyboard.type("北方の砦へ増援を送る件"); await sleep(300); }
    return p.evaluate(() => { const b = document.querySelector(".sheet").getBoundingClientRect(); return { x: b.x - 10, y: b.y - 10, width: b.width + 20, height: Math.min(380, b.height) }; });
  },
  async objects(p){
    await p.keyboard.press("Enter");
    await p.evaluate(async () => {
      const { UI, Gallery, IO, Book, Edit } = Grimoire._;
      UI.closeSheet(); IO.newDoc(); Gallery.apply("proclaim", true, "", 1);
      Book.flow.innerHTML = SEED_TEXT; Edit.normalizeFlow(); Book.layoutNow();
    });
    await sleep(800);
    await p.evaluate(() => { Book.scrollToPage(Grimoire._.Book.n - 1); });
    await sleep(500);
    const el = await p.$("#objFront .obj");
    if(el){ const b = await el.boundingBox(); await p.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await sleep(500); }
    return p.evaluate(() => {
      const o = document.querySelector("#objFront .obj.sel, #objFront .obj"); if(!o) return null;
      const b = o.getBoundingClientRect();
      return { x: Math.max(0, b.x - 420), y: Math.max(0, b.y - 260), width: 720, height: 420 };
    });
  },
  async fonts(p){
    await p.evaluate(() => { Grimoire._.Figures.deselect(); Fonts.open(); });
    await sleep(800);
    return p.evaluate(() => rectOf(".fontsheet"));
  },
  async export(p){
    await p.evaluate(() => { Grimoire._.UI.closeSheet(); document.querySelector('[data-tab="export"]').click(); });
    await sleep(300);
    await p.evaluate(() => document.querySelector('[data-cmd="exLayers"]').click());
    await sleep(500);
    return p.evaluate(() => { const r = document.querySelector("#ribbon, .ribbon").getBoundingClientRect(), s = document.querySelector(".objedit").getBoundingClientRect(); return { x: 0, y: 0, width: 1500, height: Math.max(r.bottom, s.bottom) + 16 }; });
  }
};

async function shoot(p){
  await p.evaluate(() => {
    window.rectOf = sel => { const el = document.querySelector(sel); if(!el) return null; const b = el.getBoundingClientRect(); return { x: Math.max(0, b.x - 6), y: Math.max(0, b.y - 6), width: b.width + 12, height: b.height + 12 }; };
  });
  const out = {};
  for(const [name, fn] of Object.entries(SHOTS)){
    try{
      const clip = await fn(p);
      const buf = await p.screenshot(clip ? { clip, type: "jpeg", quality: 88 } : { type: "jpeg", quality: 88 });
      out[name] = "data:image/jpeg;base64," + Buffer.from(buf).toString("base64");
      process.stdout.write(name + " ");
    }catch(e){ console.log("\n  写真を撮れませんでした：" + name + " " + e.message); }
  }
  await p.evaluate(() => Grimoire._.UI.closeSheet());
  console.log("");
  return out;
}

/* 装丁の見本（1 丁目）と、表紙の置き撮り。1 種ずつ頼む（まとめて頼むと時間切れになる） */
async function thumbs(p){
  const ids = await p.evaluate(() => { const { IO, Book, Edit, THEMES } = Grimoire._; IO.newDoc(); Book.flow.innerHTML = SEED_TEXT; Edit.normalizeFlow(); return THEMES.map(t => t.id); });
  const out = {};
  for(const id of ids){
    out[id] = await p.evaluate(async id => {
      const { Gallery, Book, Export } = Grimoire._;
      Gallery.apply(id, true, "", 1); await new Promise(r => setTimeout(r, 120)); Book.layoutNow();
      return (await Export.renderPage(0, { scale: .5 })).toDataURL("image/jpeg", .82);
    }, id);
  }
  // 表紙：王の布告を 3 丁、机に置いて
  out.__cover = await p.evaluate(async () => {
    const { Gallery, Book, Edit, Export } = Grimoire._;
    Gallery.apply("proclaim", true, "", 1); Book.flow.innerHTML = SEED_TEXT + SEED_TEXT + SEED_TEXT; Edit.normalizeFlow();
    await new Promise(r => setTimeout(r, 400)); Book.layoutNow();
    let cover = null;
    const keep = Grimoire.handlers.saveImages;
    Grimoire.handlers.saveImages = async files => { cover = files[0]; };
    await Export.extra("desk", { pages: [0, 1, 2].filter(i => i < Book.n), count: 3, scale: 1, light: "tl", bg: "desk" });
    Grimoire.handlers.saveImages = keep;
    if(!cover) return null;
    const b = new Uint8Array(await cover.blob.arrayBuffer()); let s = ""; for(let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768));
    return "data:image/jpeg;base64," + btoa(s);
  });
  return out;
}

(async () => {
  const t0 = Date.now();
  const app = await openApp({ w: 1500, h: 950, dpr: 1.5 });
  app.p.setDefaultTimeout(600000);
  const p = app.p;
  process.stdout.write("画面の写真：");
  const shots = await shoot(p);
  console.log("装丁の見本を描いています…");
  const th = await thumbs(p);
  const { body, toc, counts } = await p.evaluate((md, shots, th) => {
    const esc2 = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
    const card = (img, name, note) => '<div class="card"><img src="' + img + '"><div class="nm">' + esc2(name) + "</div>" + (note ? '<div class="nt">' + esc2(note) + "</div>" : "") + "</div>";
    const catalog = kind => {
      if(kind === "themes"){
        return GROUPS.filter(g => g[0] !== "mine").map(([gid, name, note]) => {
          const ts = THEMES.filter(t => t.group === gid);
          return '<div class="shelf">' + esc2(name) + "<small>" + ts.length + " 種　" + esc2(note || "") + '</small></div><div class="cards">' + ts.map(t => card(th[t.id], t.name, t.note)).join("") + "</div>";
        }).join("");
      }
      if(kind === "bunrei") return '<div class="cards c4">' + BUNREI.map(b => card(th[b.theme] || "", b.label, b.note)).join("") + "</div>";
      if(kind === "heads"){
        const tile = (d, foot) => {
          const X = Object.assign({}, Grimoire._.S, { w: 300, h: 420, mx: 32, mt: 32, mb: 36 }, foot ? { foot: { id: d.id } } : { head: { id: d.id } });
          const r = foot ? Heads.foot(X) : Heads.head(X);
          const img = r ? "data:image/svg+xml;charset=utf-8," + encodeURIComponent(r.svg) : "";
          const labels = (d.fields || []).filter(f => f.kind !== "text").map(f => f.label.replace(/\s+/g, "")).filter(Boolean).slice(0, 6).join("・");
          return '<div class="htile"><div class="him ' + (foot ? "foot" : "") + '"><img src="' + img + '"></div><div class="nm">' + esc2(d.label || d.id) + '</div><div class="nt">' + esc2(labels) + "</div></div>";
        };
        return "<h4>頭書き</h4><div class=\"htiles\">" + Heads.list("head").map(d => tile(d, false)).join("") + "</div><h4>脚</h4><div class=\"htiles\">" + Heads.list("foot").map(d => tile(d, true)).join("") + "</div>";
      }
      if(kind === "stamps") return '<div class="stiles">' + Objs.templates().map(t => '<div class="stile"><img src="' + Objs.tplThumb(t) + '"><div class="nm">' + esc2(t.label) + "</div></div>").join("") + "</div>";
      if(kind === "paper"){
        const li = (x) => "<li>" + esc2(x.label) + "</li>";
        return "<h4>地模様</h4><ul class=\"cols\">" + Object.values(PaperParts.PATTERN).map(li).join("") + "</ul><h4>傷み</h4><ul class=\"cols\">" + Object.values(PaperParts.DAMAGE).map(li).join("") + "</ul>";
      }
      return "";
    };
    const r = Help.md(md, { shots, catalog });
    return { body: r.html, toc: r.toc, counts: Help.counts() };
  }, MD, shots, th);
  const date = new Date();
  const ymd = date.getFullYear() + " 年 " + (date.getMonth() + 1) + " 月";
  const tocHTML = toc.map(c => '<div><b>' + (c.n || "") + "</b>" + c.title.replace(/[&<>]/g, s => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[s])) + "</div>").join("");
  const html = `<!doctype html><html lang="ja"><head><meta charset="utf-8"><title>写本工房 取扱説明書</title><style>${CSS}</style></head><body>
<section class="cover"><div class="gw">GRIMOIRE WRITER</div><div class="ttl">写本工房</div><div class="sub">取扱説明書 ― ファンタジー古書の文書工房</div>
${th.__cover ? `<img class="pic" src="${th.__cover}">` : ""}<div class="ver">${counts.version} ・ ${ymd}</div></section>
<section class="toc"><h2 class="hl-ch">目次</h2><div class="tocl">${tocHTML}</div></section>
${body}
</body></html>`;
  fs.mkdirSync(path.dirname(OUT_PDF), { recursive: true });
  fs.writeFileSync(OUT_HTML, html);
  const pg = await app.br.newPage();
  await pg.setViewport({ width: 794, height: 1123 });
  await pg.goto("file://" + OUT_HTML, { waitUntil: "load" });
  await pg.evaluate(async () => { await document.fonts.ready; await Promise.all([...document.images].map(i => i.decode().catch(() => {}))); });
  await sleep(300);
  await pg.pdf({ path: OUT_PDF, printBackground: true, preferCSSPageSize: true });
  if(app.errs.length) console.log(app.errs.slice(0, 10).join("\n"));
  await close(app);
  console.log("説明書：" + path.relative(ROOT, OUT_PDF) + "（" + Math.round(fs.statSync(OUT_PDF).size / 1024) + " KB, " + Math.round((Date.now() - t0) / 1000) + " 秒）");
})().catch(e => { console.error(e); process.exit(1); });
