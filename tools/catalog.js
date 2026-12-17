// X に載せる装丁の一覧：npm run catalog
//   棚ごとに 1 枚（2560×1920、多い棚は 2 枚に分ける）と、全種を 1 枚にまとめたもの。
//   数や棚の名前は台帳から取る（文章に直接書かない）。出力：dist/catalog/
"use strict";
const fs = require("fs");
const path = require("path");
const { openApp, close, launch, ROOT, sleep } = require("../test/lib/browser");

const OUT = path.join(ROOT, "dist", "catalog");
const PER = 12;           // 1 枚に並べる数（6 列 × 2 段）

const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const FONT = '"Noto Serif CJK JP",serif';
const BASE_CSS = `html,body{margin:0;overflow:hidden}
  body{font-family:${FONT};background:radial-gradient(ellipse at 50% 35%,#3a2c1e 0%,#1c1611 62%,#120e0a 100%);color:#efe3c4;position:relative}
  body::before{content:"";position:absolute;inset:26px;border:3px double rgba(202,162,74,.28)}
  body::after{content:"";position:absolute;inset:34px;border:1px solid rgba(202,162,74,.45)}
  .gw{position:absolute;left:96px;top:78px;font-size:26px;letter-spacing:.42em;color:#caa24a}
  .ttl{position:absolute;left:92px;top:118px;font-size:96px;letter-spacing:.16em;line-height:1.1;white-space:nowrap}
  .ttl small{font-size:62px;color:#d8b766;letter-spacing:.12em;margin-left:.4em}
  .ttl em{font-style:normal;font-size:38px;color:#b8a27a;letter-spacing:.2em;margin-left:1.2em}
  .sub{position:absolute;left:98px;top:262px;font-size:30px;letter-spacing:.16em;color:#c9b58c}
  .side{position:absolute;right:96px;top:80px;width:900px;text-align:right;font-size:22px;line-height:1.55;letter-spacing:.08em;color:#d8c49a;columns:2;column-gap:40px}
  .side span, .side .tot{display:block;break-inside:avoid}
  .side b{font-weight:400;color:#caa24a}
  .side .on{color:#ffe9b8}
  .foot{position:absolute;left:0;right:0;bottom:62px;text-align:center;font-size:24px;letter-spacing:.3em;color:#8d7b5c}`;

(async () => {
  const t0 = Date.now();
  fs.mkdirSync(OUT, { recursive: true });
  const app = await openApp({ w: 1500, h: 950 });
  const p = app.p;
  const meta = await p.evaluate(() => {
    const { IO, Book, Edit, THEMES } = Grimoire._;
    IO.newDoc(); Book.flow.innerHTML = SEED_TEXT; Edit.normalizeFlow(); Book.layoutNow();
    return { version: APP_VERSION, groups: GROUPS.filter(g => g[0] !== "mine").map(([id, name, note]) => ({ id, name, note, themes: THEMES.filter(t => t.group === id).map(t => ({ id: t.id, name: t.name })) })) };
  });
  // 1 種ずつ描く（文字組みも着せ替えた 1 丁目）
  const img = {};
  let n = 0;
  for(const g of meta.groups) for(const t of g.themes){
    img[t.id] = await p.evaluate(async id => {
      const { Gallery, Book, Export } = Grimoire._;
      Gallery.apply(id, true, "", 1); await new Promise(r => setTimeout(r, 200)); Book.layoutNow(); await new Promise(r => setTimeout(r, 150));
      return (await Export.renderPage(0, { scale: 1 })).toDataURL("image/jpeg", .9);
    }, t.id);
    if(++n % 20 === 0) process.stdout.write(n + " ");
  }
  console.log("");
  await close(app);
  const total = meta.groups.reduce((a, g) => a + g.themes.length, 0);
  const br = await launch();
  const shot = async (html, w, h, file) => {
    const q = await br.newPage(); await q.setViewport({ width: w, height: h });
    await q.setContent(html, { waitUntil: "load" }); await q.evaluate(() => document.fonts.ready); await sleep(300);
    await q.screenshot({ path: path.join(OUT, file), type: "jpeg", quality: 92 }); await q.close();
    console.log("  " + file);
  };
  // 棚ごと
  let idx = 0;
  for(const g of meta.groups){
    const parts = [];
    for(let i = 0; i < g.themes.length; i += PER) parts.push(g.themes.slice(i, i + PER));
    for(let pi = 0; pi < parts.length; pi++){
      idx++;
      const cards = parts[pi].map(t => `<div class="c"><div class="im"><img src="${img[t.id]}"></div><div class="nm">${esc(t.name)}</div></div>`).join("");
      const html = `<!doctype html><html><head><meta charset="utf-8"><style>${BASE_CSS}
        html,body{width:2560px;height:1920px}
        .grid{position:absolute;left:80px;right:80px;top:362px;display:grid;grid-template-columns:repeat(6,1fr);column-gap:34px;row-gap:64px}
        .c .im{height:540px;display:flex;align-items:flex-start;justify-content:center}
        .c img{display:block;max-height:540px;max-width:100%;box-shadow:0 14px 30px rgba(0,0,0,.6),0 0 0 1px rgba(0,0,0,.6)}
        .nm{text-align:center;font-size:32px;letter-spacing:.06em;margin-top:16px;white-space:nowrap}
      </style></head><body>
        <div class="gw">GRIMOIRE WRITER ・ ${esc(meta.version)}</div>
        <div class="ttl">写本工房<small>${esc(g.name)}</small>${parts.length > 1 ? `<em>${pi + 1} / ${parts.length}</em>` : ""}</div>
        <div class="sub">${esc(g.note)}</div>
        <div class="side"><span class="tot">全 <b>${total}</b> 種</span>${meta.groups.map(x => `<span class="${x.id === g.id ? "on" : ""}">${esc(x.name)}　${x.themes.length} 種</span>`).join("")}</div>
        <div class="grid">${cards}</div>
        <div class="foot">文字組みも着せ替えた見本 ・ 一丁目を書き出したまま</div>
      </body></html>`;
      await shot(html, 2560, 1920, `写本工房_装丁一覧_${String(idx).padStart(2, "0")}_${g.name}${parts.length > 1 ? "_" + (pi + 1) : ""}.jpg`);
    }
  }
  // 全種を 1 枚に
  const cols = 14, cw = 260, ch = Math.round(cw * 877 / 620);
  const rows = Math.ceil(total / cols);
  const W = 80 * 2 + cols * cw + (cols - 1) * 18, H = 340 + rows * (ch + 66) + 120;
  const all = meta.groups.flatMap(g => g.themes.map(t => `<div class="c"><img src="${img[t.id]}"><div class="nm">${esc(t.name)}</div></div>`)).join("");
  const htmlAll = `<!doctype html><html><head><meta charset="utf-8"><style>${BASE_CSS}
    html,body{width:${W}px;height:${H}px}
    .grid{position:absolute;left:80px;right:80px;top:340px;display:grid;grid-template-columns:repeat(${cols},${cw}px);column-gap:18px;row-gap:24px}
    .c img{display:block;width:${cw}px;height:${ch}px;object-fit:cover;object-position:top;box-shadow:0 8px 18px rgba(0,0,0,.6),0 0 0 1px rgba(0,0,0,.6)}
    .nm{text-align:center;font-size:20px;margin-top:10px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  </style></head><body>
    <div class="gw">GRIMOIRE WRITER ・ ${esc(meta.version)}</div>
    <div class="ttl">写本工房<small>装丁 ${total} 種</small></div>
    <div class="sub">${meta.groups.map(g => esc(g.name)).join("・")}</div>
    <div class="grid">${all}</div>
    <div class="foot">文字組みも着せ替えた見本 ・ 一丁目を書き出したまま</div>
  </body></html>`;
  await shot(htmlAll, W, H, "写本工房_装丁一覧_全種.jpg");
  await br.close();
  console.log("装丁一覧：" + path.relative(ROOT, OUT) + "（" + Math.round((Date.now() - t0) / 1000) + " 秒）");
})().catch(e => { console.error(e); process.exit(1); });
