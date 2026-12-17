// 見本原稿（test/fixtures）を v3.2 で作る。形式 2・3・4 の原稿を、旧版の本体で組み立てて保存する。
// 使い方：node tools/make-fixtures.js
"use strict";
const fs = require("fs");
const path = require("path");
const { openApp, close, ROOT } = require("../test/lib/browser");

const OUT = path.join(ROOT, "test", "fixtures");
const V3 = path.join(ROOT, "legacy", "grimoire_writer_v3.html");

/* 決まった絵（挿絵の代わり）：グラデーションと円 */
const PIC = (w, h, a, b) => `(() => { const c = document.createElement("canvas"); c.width = ${w}; c.height = ${h}; const g = c.getContext("2d");
  const gr = g.createLinearGradient(0, 0, ${w}, ${h}); gr.addColorStop(0, "${a}"); gr.addColorStop(1, "${b}"); g.fillStyle = gr; g.fillRect(0, 0, ${w}, ${h});
  g.fillStyle = "rgba(255,255,255,.55)"; g.beginPath(); g.arc(${w} * .62, ${h} * .38, ${Math.min(w, h)} * .22, 0, 7); g.fill();
  g.strokeStyle = "#20140a"; g.lineWidth = 6; g.strokeRect(3, 3, ${w} - 6, ${h} - 6); return c.toDataURL("image/png"); })()`;

const LONG = `<h2>港の封鎖</h2>
<p>私が船を降りたのはその三日後で、桟橋にはもう誰もいなかった。石畳には白い粉が薄く積もり、踏むたびに乾いた音を立てた。<span class="redact">塩ではなかった</span>。舐めると、遠い火の味がした。</p>
<p>宿の主人は戸を半分だけ開けて、私の顔を長いこと見ていた。それから黙って鍵を渡した。部屋の窓からは灯台が見えたが、灯はともっていなかった。</p>
<h2>灯台守の記録簿</h2>
<p>記録簿は革の表紙が反り返り、頁の端が<ruby>焦<rt>こ</rt></ruby>げていた。最後の頁には、娘の字で同じ文が何度も書かれていた。</p>
<ul><li>港への立ち入りを当分のあいだ禁ずる</li><li>井戸の水は必ず煮立ててから飲むこと</li><li>鳥が鳴いたら鐘を三つ打て</li></ul>
<h2>王都への報告</h2>
<p>以上を宰相府に報告し、諸卿の判断を仰ぐ。霧の正体が知れるまで、港の封鎖を解かぬよう願い上げる。</p>
<p>付記。灯台守の記録簿は、写しを取ったうえで公文書館に納めた。原本は娘に返した。娘は受け取ると、何も言わずに海の方を見た。</p>`;

async function build(p, spec){
  return p.evaluate(async (spec) => {
    const { Book, Edit, IO, Gallery, Figures, Tables, S } = Grimoire._;
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    IO.newDoc(); await sleep(100);
    Gallery.apply(spec.theme, true, spec.way || "", spec.age == null ? 1 : spec.age);
    await sleep(200);
    if(spec.S) Object.assign(S, spec.S);
    Book.flow.innerHTML = spec.html;
    Edit.normalizeFlow(); Book.applyStyle(); Book.layoutNow();
    await sleep(150);
    // 本文の中の挿絵
    for(const f of spec.figs || []){
      const src = eval(f.src);
      const blocks = Book.flow.children;
      const at = blocks[Math.min(f.after, blocks.length - 1)];
      const fig = Figures.makeFig([{ src, w: f.w, h: f.h }], { place: f.place || "", w: f.pct || 50, look: f.look == null ? "fx-blend" : f.look, caption: false });
      if(f.caption){ const cap = document.createElement("figcaption"); cap.textContent = f.caption; fig.appendChild(cap); }
      at.after(fig);
      Figures.normalizeFig(fig);
    }
    Edit.normalizeFlow(); Figures.renumber && Figures.renumber(); Book.layoutNow();
    await sleep(150);
    // 自由配置の挿絵
    for(const f of spec.free || []){
      const src = eval(f.src);
      const fig = Figures.makeFig([{ src, w: f.w, h: f.h }], { place: "", w: 30, look: f.look == null ? "fx-blend" : f.look, caption: false });
      fig.classList.add("free");
      Object.assign(fig.dataset, { p: f.p, fx: f.fx, fy: f.fy, fw: f.fw, frot: f.rot || 0 });
      if(f.back){ fig.dataset.z = "back"; Book.freeBack.appendChild(fig); } else Book.freeFront.appendChild(fig);
      Figures.normalizeFig(fig); Figures.applyFree(fig);
    }
    // 印（自由配置の図として置かれる）
    for(const s of spec.stamps || []){
      Book.cur = s.p || 0;
      Figures.insertStamp(s.kind, s.opt || {});
      await sleep(250);
    }
    if(spec.table){
      const ps = Book.flow.querySelectorAll(":scope > p");
      const at = ps[Math.min(spec.table.after, ps.length - 1)];
      const sel = getSelection(), r = document.createRange(); r.selectNodeContents(at); r.collapse(false); sel.removeAllRanges(); sel.addRange(r);
      Tables.insert(spec.table.rows, spec.table.cols, true);
      const t = Book.flow.querySelector("table");
      if(t){ let k = 0; for(const c of t.querySelectorAll("th,td")) c.textContent = ["品目", "数", "納め先", "塩", "三樽", "王都", "灯油", "十瓶", "灯台", "記録簿", "一冊", "公文書館"][k++] || "－"; }
    }
    Book.layoutNow(); await sleep(200);
    Grimoire.setDocName(spec.name);
    return { doc: Grimoire.serialize(), pages: Book.n };
  }, spec);
}

const SPECS = [
  { file: "v4-privy.json", name: "枢密院の議事録（判と用箋）", theme: "privy",
    html: `<h1>議事録　第四十二号</h1><p>霧の件について、枢密院は以下のとおり協議した。</p>` + LONG,
    figs: [{ after: 3, src: PIC(480, 640, "#6a4a2a", "#d8c09a"), w: 480, h: 640, place: "wrap-e", pct: 38, caption: "灯台の図" }],
    stamps: [{ kind: "seal", opt: { text: "宰相" }, p: 0 }] },
  { file: "v4-parchment.json", name: "灰の書（挿絵と表）", theme: "parchment",
    html: null, seed: true,
    figs: [{ after: 2, src: PIC(800, 520, "#2a3a5a", "#c8b48a"), w: 800, h: 520, place: "", pct: 72, caption: "塩の港" },
      { after: 6, src: PIC(400, 600, "#5a2a2a", "#e0c8a0"), w: 400, h: 600, place: "wrap-s", pct: 36 }],
    free: [{ p: 1, fx: 58, fy: 8, fw: 30, rot: -6, src: PIC(400, 400, "#3a5a3a", "#d8d0a0"), w: 400, h: 400, look: "fig--shadow" },
      { p: 0, fx: 10, fy: 70, fw: 26, rot: 0, back: true, src: PIC(400, 300, "#7a6a4a", "#efe2c0"), w: 400, h: 300 }],
    stamps: [{ kind: "wax", opt: { text: "G" }, p: 0 }, { kind: "magic", p: 1 }],
    table: { rows: 4, cols: 3, after: 3 } },
  { file: "v4-scripture-2col.json", name: "聖典（2段組と改丁）", theme: "scripture",
    html: `<h1>第一の書</h1>` + LONG + `<hr class="brk">` + `<h1>第二の書</h1>` + LONG,
    figs: [{ after: 4, src: PIC(600, 400, "#4a3a2a", "#e8d8b0"), w: 600, h: 400, place: "", pct: 100 }] },
  { file: "v4-proclaim.json", name: "王の布告（頭書きと判）", theme: "proclaim",
    html: `<h1>布告</h1><h2>港の封鎖について</h2><p>王国は、塩の港に降りた霧の件につき、次のとおり定める。</p><h2>立ち入り</h2><p>港への立ち入りを禁ずる。</p><h2>水</h2><p>井戸の水は煮立ててから飲むこと。</p>` + LONG },
  { file: "v4-intel.json", name: "諜報部の報告書（クリップと検閲）", theme: "intel",
    html: `<h1>灰の霧に関する報告</h1>` + LONG + LONG },
  { file: "v4-binder.json", name: "公文書館の保存記録（綴じ紐）", theme: "archive", html: `<h1>保存記録</h1>` + LONG },
  { file: "v4-patent.json", name: "叙爵の勅許状（封蝋とリボン）", theme: "patent", html: `<h1>勅許状</h1><p>右の者を男爵に叙す。</p>` + LONG },
  { file: "v4-sutra-vert.json", name: "経巻（縦書き）", theme: "sutra", html: null, seed: true }
];

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const app = await openApp({ html: V3 });
  const seed = await app.p.evaluate(() => SEED_TEXT);
  const themes = await app.p.evaluate(() => Grimoire._.THEMES.map(t => t.id));
  for(const sp of SPECS){
    if(!themes.includes(sp.theme)){ console.log("skip (no theme)", sp.theme); continue; }
    if(sp.seed) sp.html = seed;
    const r = await build(app.p, sp);
    fs.writeFileSync(path.join(OUT, sp.file), JSON.stringify(r.doc, null, 0));
    console.log(sp.file, "pages", r.pages, Math.round(JSON.stringify(r.doc).length / 1024) + "KB");
  }
  // 形式 2（丁ごとの本文・古い設定）と 形式 3（丁ごとに図を持つ）
  const v2 = { v: 2, S: { w: 620, h: 877, pad: 60, fs: 17, lh: 2.0, ls: .04, ink: "#3a2c1c", rubric: "#7a2b22", frame: "double", frameC: "#8a6b3a",
      theme: "parchment", paper: "#e7dab9", burn: .5, fox: .4, mark: "\"\\2766\"", bleed: "ink-bleed", folio: "roman", seed: 777 },
    pages: [
      "<h1>古い原稿</h1><p class=\"noindent\">これは丁ごとに分かれた形で保存された、二版の原稿です。丁の境目で段落が割れていても、",
      "<p>読み込むとつなぎ直されます。</p><h2>二の丁</h2><p>灯台守の娘が最初に気づいた。海鳥が一羽も鳴かない朝だった。</p>"
    ] };
  fs.writeFileSync(path.join(OUT, "v2-old.json"), JSON.stringify(v2));
  const pic = await app.p.evaluate(eval("(() => " + PIC(300, 300, "#335", "#cbb") + ")"));
  const v3 = { v: 3, S: { w: 620, h: 877, pad: 64, fs: 16, lh: 2.05, ls: .04, ink: "#33291c", rubric: "#9c2b1f", frame: "gilded", frameC: "#b08a35",
      theme: "illuminated", folio: "roman", seed: 4242 },
    pages: [
      { b: "<h1>三版の原稿</h1><p>図を丁ごとに持つ形です。</p>", f: `<figure class="fig" data-p="0" data-fx="60" data-fy="55" data-fw="28" data-frot="4"><img src="${pic}" width="300" height="300"></figure>` },
      { b: "<p>二丁目の本文。</p>", f: `<figure class="fig behind" data-fx="12" data-fy="20" data-fw="30"><img src="${pic}" width="300" height="300"></figure>` }
    ] };
  fs.writeFileSync(path.join(OUT, "v3-old.json"), JSON.stringify(v3));
  console.log(app.errs.join("\n") || "no errors");
  await close(app);
})();
