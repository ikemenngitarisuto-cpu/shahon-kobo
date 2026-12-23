/* =========================================================
   置きもの（判・封蝋・浮き出し印・収入印紙・留め具・印）
   記録は S.objs に持つ（取り消しの履歴にそのまま乗る）。
   丁ごとの姿は figure.fig.free.obj として #objBack／#objFront に作り、
   つかむ・大きさ・回すは自由配置の挿絵と同じ仕組み（Figures）で扱う。

   記録：{ id, kind, part, pages, page, anchor, dx, dy, size, rot, layer, params, from, touched, seed, src }
     kind   stamp（文字の判）／draw（紙から移した絵：封蝋・浮き出し印・収入印紙・留め具）／svg（挿入タブの印）
     pages  this（この丁だけ）／first（最初の丁）／last（最後の丁）／all（すべての丁）
     anchor 紙の 9 か所（tl tc tr ml mc mr bl bc br）と、頭書きの下端（hl hc hr）・脚の上端（fl fc fr）。中心＝基準点＋(dx, dy)
     size   幅（紙の上の px）。rot は度
     from   theme（装丁が置いた）／user（自分で置いた）。touched は置いた後に手を入れたか
========================================================= */
import { Bus, h } from "../base/dom.js";
import { late } from "../base/late.js";
import { hashStr, mix, r2, rafOnce, rng, uid } from "../base/util.js";
import { Hist } from "../doc/history.js";
import { World } from "../doc/world.js";
import { Figures } from "./figures.js";
import { Book } from "../layout/book.js";
import { Orn, svgURL } from "../parts/ornaments.js";
import { Paper } from "../parts/paper.js";
import { DEF, S } from "../parts/themes.js";

const Objs = (() => {
  const O = { inst: new Map(), cache: new Map(), templates: null };
  const TAU = Math.PI * 2;
  // 置きものの絵は画素を読み書きするので CPU の画布で描く（GPU の読み戻しで画面が待たされないように）
  const CPU = { willReadFrequently: true };

  /* ---------- 種類ごとの決まり ---------- */
  // 判（v3.2 の「押された判」の種類）をどの丁に出すか：受付・決裁・区分の判は最初、署名に添える印は最後、旅券や朱印帳はすべて
  const STAMP_LAST = new Set(["decree", "royal", "minister", "royalpass"]);
  const STAMP_ALL = new Set(["visa", "goshuin"]);
  // 紙から移した絵
  const DRAW = {
    waxseal: { label: "封蝋", keys: ["waxseal", "waxSize", "waxAt", "waxY", "ribbon"], pages: "last", layer: "front" },
    emboss: { label: "浮き出し印", keys: ["emboss", "embossSize", "embossAt", "embossY", "embossText", "embossMid"], pages: "last", layer: "back" },
    revenue: { label: "収入印紙", keys: ["revenue", "revenueC", "revenueVal"], pages: "first", layer: "front" },
    clip: { label: "クリップ", keys: ["clip"], pages: "first", layer: "front" },
    staple: { label: "ホチキス", keys: ["staple"], pages: "first", layer: "front" },
    binder: { label: "綴じ穴", keys: ["binder", "binderX", "binderCord"], pages: "all", layer: "front" },
    pins: { label: "鋲", keys: ["pins"], pages: "all", layer: "front" },
    tape: { label: "テープ", keys: ["tape", "tapeC"], pages: "all", layer: "front" }
  };
  const SVG_LABEL = { wax: "封蝋", waxStar: "封蝋（星）", waxRose: "封蝋（薔薇）", waxCrown: "封蝋（王冠）", seal: "朱印", magic: "魔法陣", compass: "羅針図", crest: "紋章", fleuron: "花形飾り" };
  const PAGES_LABEL = [["this", "この丁だけ"], ["first", "最初の丁"], ["last", "最後の丁"], ["all", "すべての丁"]];

  const list = () => (Array.isArray(S.objs) ? S.objs : (S.objs = []));
  const byId = id => list().find(o => o.id === id) || null;
  const newId = () => uid("o");

  /* ---------- 場所：基準点＋ずれ ---------- */
  function anchorPt(a, W, H, X){
    a = a || "mc";
    const x = a[1] === "l" ? 0 : a[1] === "r" ? W : W / 2;
    if(a[0] === "h" || a[0] === "f"){
      // 頭書きの下端・脚の上端（頭書きの欄が増えて背が伸びれば、一緒に下がる）
      let M = null; try{ M = Book.insetsFor(X || S); }catch(e){}
      if(a[0] === "h") return [x, M && M.hb != null ? M.hb : (M ? M.mt : 0)];
      return [x, M && M.ft != null ? M.ft : H - (M ? M.mb : 0)];
    }
    return [x, a[0] === "t" ? 0 : a[0] === "b" ? H : H / 2];
  }
  function nearestAnchor(cx, cy, W, H){
    return (cy < H / 3 ? "t" : cy > H * 2 / 3 ? "b" : "m") + (cx < W / 3 ? "l" : cx > W * 2 / 3 ? "r" : "c");
  }
  function place(o, cx, cy, W, H){
    W = W || S.w; H = H || S.h;
    const a = nearestAnchor(cx, cy, W, H), [ax, ay] = anchorPt(a, W, H);
    o.anchor = a; o.dx = r2(cx - ax); o.dy = r2(cy - ay);
  }
  function centerOf(o, W, H, X){
    const [ax, ay] = anchorPt(o.anchor, W || S.w, H || S.h, X);
    return [ax + (o.dx || 0), ay + (o.dy || 0)];
  }
  /* 回したときの外枠 */
  function boxOf(o, X){
    X = X || S;
    const [cx, cy] = centerOf(o, X.w, X.h, X), w = o.size || 10, hh = w * aspectOf(o), a = (o.rot || 0) * Math.PI / 180;
    const bw = Math.abs(w * Math.cos(a)) + Math.abs(hh * Math.sin(a)), bh = Math.abs(w * Math.sin(a)) + Math.abs(hh * Math.cos(a));
    return { x: cx - bw / 2, y: cy - bh / 2, w: bw, h: bh, cx, cy };
  }
  const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  // 紙の縁を留めるもの（クリップ・ホチキス・綴じ穴・鋲・テープ）は、もともと縁や角に掛かるので避けない
  const FASTENER = new Set(["clip", "staple", "binder", "pins", "tape"]);
  /* 装丁が置くものを、頭書き・脚・自分で置いたものと重ならない所へずらす（仕様 7.3）。
     一緒に並べてある判どうし（消印と印紙など）は、もとの取り合わせのまま */
  function avoid(fresh, keep, X){
    X = X || S;
    let M = null; try{ M = Book.insetsFor(X); }catch(e){ return; }
    const W = X.w, H = X.h, pad = 8;
    const left = M.mx, right = W - M.mx;
    const col = cx => cx < W / 3 ? "l" : cx > W * 2 / 3 ? "r" : "c";
    const reanchor = (o, row, cx, cy) => { const a = row + col(cx), [ax, ay] = anchorPt(a, W, H, X); o.anchor = a; o.dx = r2(cx - ax); o.dy = r2(cy - ay); };
    for(const o of fresh){
      if(o.from !== "theme" || o.touched || (o.kind === "draw" && FASTENER.has(o.part))) continue;
      let b = boxOf(o, X);
      const inText = b.x < right && b.x + b.w > left;
      if(M.hb != null && inText && b.y < M.hb){
        const cy = M.hb + pad + b.h / 2;
        if(cy + b.h / 2 < H - M.mb) { reanchor(o, "h", b.cx, cy); b = boxOf(o, X); }
      }
      if(M.ft != null && inText && b.y + b.h > M.ft){
        const cy = M.ft - pad - b.h / 2;
        if(cy - b.h / 2 > (M.hb || M.mt)) { reanchor(o, "f", b.cx, cy); b = boxOf(o, X); }
      }
      // 自分で置いたものとは重ねない：上下に少しずつずらして空いた所を探す
      const others = (keep || []).map(k => boxOf(k, X));
      if(others.some(k => hit(k, b))){
        const step = Math.max(12, b.h * .5);
        for(let i = 1; i <= 16; i++){
          const dy = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * step;
          const nb = Object.assign({}, b, { y: b.y + dy });
          if(nb.y < (M.hb != null ? M.hb : 0) || nb.y + nb.h > (M.ft != null ? M.ft : H)) continue;
          if(!others.some(k => hit(k, nb))){ o.dy = r2((o.dy || 0) + dy); break; }
        }
      }
    }
  }
  function pagesOf(o, n){
    const p = o.pages || "this";
    if(p === "all") return Array.from({ length: n }, (_, i) => i);
    if(p === "first") return [0];
    if(p === "last") return [Math.max(0, n - 1)];
    return [Math.max(0, o.page || 0)];
  }
  /* 縦横比（高さ÷幅） */
  function aspectOf(o){
    const p = o.params || {};
    if(o.kind === "stamp" || o.kind === "note") return (p.ch || 1) / (p.cw || 1);
    if(o.kind === "draw") return p.box ? p.box.h / p.box.w : 1;
    if(o.kind === "svg") return p.ar || 1;
    return 1;
  }
  const blendOf = o => o.kind === "stamp" || o.kind === "note" || (o.kind === "svg" && /^(seal|magic|compass|fleuron)$/.test(o.part));
  /* ---------- 書き込み（手書きの一言）：朱のペン・鉛筆・墨 ---------- */
  const PENS = { red: { label: "朱のペン", c: "#b8322a", a: .92 }, pencil: { label: "鉛筆", c: "#55524c", a: .78 }, ink: { label: "墨", c: "#1c1814", a: .9 } };
  const HANDS = [["brush", "筆の字", '"HGS行書体","HG行書体","HGP行書体","Yuji Syuku","Yuji Boku",serif'], ["pen", "ペンの字", '"Klee One","UD デジタル 教科書体 NK-R","UD Digi Kyokasho NK-R","Zen Kurenaido",cursive'],
    ["plain", "ふつうの字", '"Yu Mincho","游明朝","Noto Serif CJK JP",serif']];
  const handFont = id => (HANDS.find(x => x[0] === id) || HANDS[1])[2];
  O.handFont = handFont;
  function noteMeasure(p){
    const c = Paper.cv(4, 4).getContext("2d", CPU);
    c.font = (p.fs || 20) + "px " + handFont(p.font);
    const lines = String(p.text || "").split("\n");
    const w = Math.max(20, ...lines.map(l => c.measureText(l).width));
    return { cw: Math.ceil(w + (p.fs || 20) * .6), ch: Math.ceil(lines.length * (p.fs || 20) * 1.32 + (p.fs || 20) * .4) };
  }
  function drawNote(o, k){
    const p = o.params, pen = PENS[p.pen] || PENS.red, fs = p.fs || 20;
    const sc = (o.size || p.cw) / p.cw * k;
    const c = Paper.cv(p.cw * sc, p.ch * sc), g = c.getContext("2d", CPU);
    g.scale(sc, sc);
    g.font = fs + "px " + handFont(p.font);
    g.textBaseline = "top"; g.fillStyle = pen.c; g.globalAlpha = pen.a;
    const rand = rng(o.seed >>> 0);
    String(p.text || "").split("\n").forEach((l, i) => {
      // 手で書いたように、行ごとに少しだけ傾きと位置を揺らす
      g.save(); g.translate(fs * .3 + (rand() - .5) * 2, fs * .2 + i * fs * 1.32); g.rotate((rand() - .5) * .02);
      g.fillText(l, 0, 0); g.restore();
    });
    if(p.pen === "pencil"){
      g.globalCompositeOperation = "destination-out";
      for(let i = 0; i < p.cw * p.ch / 18; i++){ g.fillStyle = "rgba(0,0,0," + (.15 + rand() * .45) + ")"; g.fillRect(rand() * p.cw, rand() * p.ch, .7, .7); }
    }
    return c;
  }
  function addNote(at){
    const p = { text: "要確認", pen: "red", font: "pen", fs: 22 };
    Object.assign(p, noteMeasure(p));
    const o = { kind: "note", part: "note", pages: "this", page: Book.cur || 0, layer: "front", size: p.cw, rot: -4, params: p };
    const pt = at || { x: S.w * .7, y: S.h * .2 };
    place(o, pt.x, pt.y);
    const r = add(o);
    setTimeout(() => editNote(r), 50);
    return r;
  }
  function editNote(o){
    const p = o.params;
    const ta = h("textarea", { rows: 3, style: { width: "100%", fontSize: "16px" } }); ta.value = p.text || "";
    const pen = h("select", {}, ...Object.keys(PENS).map(k2 => h("option", { value: k2, text: PENS[k2].label, selected: p.pen === k2 })));
    const font = h("select", {}, ...HANDS.map(([k2, l]) => h("option", { value: k2, text: l, selected: p.font === k2 })));
    const fs = h("input", { type: "number", min: 10, max: 72, value: p.fs || 22, style: { width: "70px" } });
    const ok = () => {
      late.UI.closeSheet();
      change(o, x => { const ratio = (x.size || x.params.cw) / x.params.cw; Object.assign(x.params, { text: ta.value || "　", pen: pen.value, font: font.value, fs: +fs.value || 22 }); Object.assign(x.params, noteMeasure(x.params)); x.size = r2(x.params.cw * ratio); });
    };
    late.UI.sheet(h("div", { class: "objedit" }, h("h4", { text: "書き込み" }), ta,
      h("label", { class: "objrow" }, h("span", { text: "筆記具" }), pen), h("label", { class: "objrow" }, h("span", { text: "字体" }), font), h("label", { class: "objrow" }, h("span", { text: "大きさ" }), fs),
      h("p", { class: "phint", text: "改行もそのまま書けます。傾きは紙の上の丸い取っ手で。" }),
      h("div", { class: "foot" }, h("button", { class: "mbtn", text: "やめる", onclick: () => late.UI.closeSheet() }), h("button", { class: "mbtn primary", text: "決める", onclick: ok }))), { width: "440px" });
    setTimeout(() => ta.focus(), 30);
  }

  /* ---------- 絵を作る ---------- */
  function monoize(c, m){
    if(!m || !c.width || !c.height) return c;
    const g = c.getContext("2d", CPU), d = g.getImageData(0, 0, c.width, c.height), a = d.data;
    for(let i = 0; i < a.length; i += 4){
      const L = .3 * a[i] + .59 * a[i + 1] + .11 * a[i + 2];
      a[i] += (L - a[i]) * m; a[i + 1] += (L - a[i + 1]) * m; a[i + 2] += (L - a[i + 2]) * m;
    }
    g.putImageData(d, 0, 0);
    return c;
  }
  function drawStamp(o, k, vr){
    const p = o.params, q = p.spec || {};
    const sc = (o.size || p.cw) / p.cw * k;
    const t = Paper.cv(p.cw * sc, p.ch * sc), g = t.getContext("2d", CPU);
    g.translate(t.width / 2, t.height / 2); g.scale(sc, sc);
    drawShape(g, q);
    // かすれ（v3.2 の判と同じ数・同じ大きさの点を抜く）
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = "destination-out";
    const rand = rng(((o.seed >>> 0) ^ Math.imul((vr || 0) + 1, 0x9e3779b1)) >>> 0);
    const n = p.cw * p.ch / 26 * (p.kasure == null ? 1 : p.kasure);
    for(let i = 0; i < n; i++){
      g.fillStyle = "rgba(0,0,0," + (.2 + rand() * .8) + ")";
      g.beginPath(); g.arc(rand() * t.width, rand() * t.height, (.4 + rand() * 1.4) * sc, 0, TAU); g.fill();
    }
    const out = Paper.cv(t.width, t.height), og = out.getContext("2d", CPU);
    og.globalAlpha = p.alpha == null ? .8 : p.alpha;
    og.drawImage(t, 0, 0);
    return out;
  }
  /* 判の形を描く。文字を書き換えた判（fit）は、字が枠に収まるよう横を詰める */
  function slotWidth(q, x, y){
    switch(q.shape){
      case "ring": case "crowned": { const r = 31 - 4, yy = Math.abs(y) + 6; return Math.max(8, 2 * Math.sqrt(Math.max(0, r * r - yy * yy * .55))); }
      case "rect": return (q.w || 60) - 18;
      case "lines": return (q.w || 60) - 12;
      case "grid": return Math.abs(x) > 0 ? 30 : 30;
      default: return 1e9;
    }
  }
  /* 世界設定の差し込み（{国} など）を埋めた形 */
  function resolved(q){ return q && q.tpl ? Object.assign({}, q, { t: q.tpl.map(x => World.fill(x)) }) : q; }
  function drawShape(g, q){
    q = resolved(q);
    if(q.fit && (q.shape === "square" || q.shape === "sq4") && Array.from((q.t || []).join("")).length !== 4) return drawSquareN(g, q);
    if(q.fit && q.shape === "oval") return drawOvalN(g, q);
    const mk = Paper.STAMP_SHAPES[q.shape];
    if(!mk) return;
    if(q.fit){
      const raw = g.fillText.bind(g);
      g.fillText = (txt, x, y) => {
        const w = g.measureText(txt).width, max = slotWidth(q, x, y);
        if(w > max){ g.save(); g.translate(x, y); g.scale(max / w, 1); raw(txt, 0, 0); g.restore(); }
        else raw(txt, x, y);
      };
      try{ mk(q)(g); } finally { delete g.fillText; }
      return;
    }
    mk(q)(g);
  }
  /* 角印の字数が 4 字でないとき：右の列から縦に並べる（1〜9 字） */
  function drawSquareN(g, q){
    const chars = Array.from((q.t || []).join("")).slice(0, 9);
    const S0 = q.S || 88, c = q.c || "#b02a22";
    g.strokeStyle = c; g.fillStyle = c;
    g.lineWidth = S0 * .07; g.strokeRect(-S0 / 2 + 2, -S0 / 2 + 2, S0 - 4, S0 - 4);
    const n = Math.max(1, chars.length), cols = n <= 1 ? 1 : n <= 4 ? 2 : 3, rows = Math.ceil(n / cols);
    const inner = S0 * .78, cw = inner / cols, rh = inner / rows, fs = Math.min(cw, rh) * .92;
    g.textAlign = "center"; g.textBaseline = "middle"; g.font = "800 " + fs + "px " + Paper.STAMP_FONT;
    chars.forEach((ch, i) => {
      const col = Math.floor(i / rows), row = i % rows;
      const x = inner / 2 - cw * (col + .5), y = -inner / 2 + rh * (row + .5);
      g.save(); g.translate(x, y); if(rh < cw * .8) g.scale(1, rh / (cw * .8)); g.fillText(ch, 0, 1); g.restore();
    });
  }
  function drawOvalN(g, q){
    const chars = Array.from((q.t || []).join("")).slice(0, 6), c = q.c || "#b02a22";
    g.strokeStyle = c; g.fillStyle = c; g.lineWidth = 3;
    g.beginPath(); g.ellipse(0, 0, 18, 34, 0, 0, TAU); g.stroke();
    const n = Math.max(1, chars.length), fs = Math.min(15, 54 / n);
    g.textAlign = "center"; g.textBaseline = "middle"; g.font = "700 " + fs + "px " + Paper.STAMP_FONT;
    chars.forEach((ch, i) => g.fillText(ch, 0, -fs * (n - 1) / 2 + i * fs));
  }
  function paperColors(){
    const P0 = S.paper || {}, base = P0.base || "#e7dab9";
    return { base, tint: P0.tint || mix(base, "#7a5a2a", .35) };
  }
  function drawLegacy(o, k){
    const p = o.params, b = p.box;
    const sc = (o.size || b.w) / b.w * k;
    const c = Paper.cv(b.w * sc, b.h * sc), g = c.getContext("2d", CPU);
    g.translate(-b.x * sc, -b.y * sc);
    const { base, tint } = paperColors();
    const R = Object.assign({ base, tint }, p.R || {});
    const X = { W: p.W * sc, H: p.H * sc, k: sc, rand: rng(o.seed >>> 0), R, base, tint, geo: p.geo || null, objInPaper: true };
    Paper.runExtra(o.part, g, X, R[o.part]);
    return c;
  }
  function svgOf(o){ return Orn.stamp(o.part, (o.params && o.params.opt) || {}) || ""; }
  /* 絵の URL（同じ設定なら作り直さない） */
  function srcOf(o, k, vr){
    if(o.kind === "svg") return svgURL(svgOf(o));
    const mono = (S.paper && S.paper.mono) || 0;
    const wv = o.kind === "stamp" && o.params.spec && o.params.spec.tpl ? JSON.stringify(World.vars()) : "";
    const key = [o.id, k, vr, o.size, o.seed, mono, JSON.stringify(o.params), o.kind === "draw" ? paperColors().base : "", wv].join("|");
    const hit = O.cache.get(key);
    if(hit){ O.cache.delete(key); O.cache.set(key, hit); return hit; }
    let c = null;
    try{ c = o.kind === "stamp" ? drawStamp(o, k, vr) : o.kind === "note" ? drawNote(o, k) : drawLegacy(o, k); }
    catch(e){ console.warn("置きもの", o.part, e); }
    const url = c ? monoize(c, mono).toDataURL("image/png") : "";
    O.cache.set(key, url);
    while(O.cache.size > 160) O.cache.delete(O.cache.keys().next().value);
    return url;
  }
  /* 画面用：絵を描いたら、PNG にする所は手を離して（toBlob）、できたら貼る。
     描き直しのあいだは前の絵を見せておく。書き出しは srcOf（data:）を使う */
  const blobCache = new Map(), blobWait = new Map();
  function keyOf(o, k, vr){
    const mono = (S.paper && S.paper.mono) || 0;
    const wv = o.kind === "stamp" && o.params.spec && o.params.spec.tpl ? JSON.stringify(World.vars()) : "";
    return [o.id, k, vr, o.size, o.seed, mono, JSON.stringify(o.params), o.kind === "draw" ? paperColors().base : "", wv].join("|");
  }
  function srcLive(o, k, vr, apply){
    if(o.kind === "svg"){ apply(svgURL(svgOf(o))); return; }
    const key = keyOf(o, k, vr);
    const hit = blobCache.get(key) || O.cache.get(key);
    if(hit){ apply(hit); return; }
    const w = blobWait.get(key);
    if(w){ w.push(apply); return; }
    const mono = (S.paper && S.paper.mono) || 0;
    let c = null;
    try{ c = o.kind === "stamp" ? drawStamp(o, k, vr) : o.kind === "note" ? drawNote(o, k) : drawLegacy(o, k); }
    catch(e){ console.warn("置きもの", o.part, e); }
    if(!c){ apply(""); return; }
    c = monoize(c, mono);
    const waiters = [apply];
    blobWait.set(key, waiters);
    const done = u => {
      blobWait.delete(key);
      blobCache.set(key, u);
      while(blobCache.size > 160){ const [k0, u0] = blobCache.entries().next().value; blobCache.delete(k0); if(u0.startsWith("blob:")) setTimeout(() => URL.revokeObjectURL(u0), 15000); }
      waiters.forEach(fn => fn(u));
    };
    if(c.toBlob) c.toBlob(b => done(b ? URL.createObjectURL(b) : c.toDataURL("image/png")), "image/png");
    else if(c.convertToBlob) c.convertToBlob({ type: "image/png" }).then(b => done(URL.createObjectURL(b)), () => done(""));
    else done(c.toDataURL("image/png"));
  }
  /* 画面の細かさ（拡大していると細かく） */
  function liveK(){ return Math.min(4, Math.max(1, Math.round((window.devicePixelRatio || 1) * Math.max(1, Book.z || 1) * 2) / 2)); }

  /* 「すべての丁」の判は、丁ごとに傾きとかすれを少しだけ変える */
  function variation(o, pg){
    if(o.kind !== "stamp" || o.pages !== "all" || (o.params && o.params.vary === false)) return { vr: 0, dr: 0 };
    const x = hashStr(o.id + ":" + pg);
    return { vr: pg % 4, dr: r2(((x % 1000) / 1000 - .5) * 2.4) };
  }

  /* ---------- 丁ごとの姿 ---------- */
  function makeEl(){
    const f = document.createElement("figure");
    f.className = "fig free obj";
    f.contentEditable = "false";
    const im = document.createElement("img");
    im.alt = ""; im.draggable = false;
    f.appendChild(im);
    return f;
  }
  function paintInst(f, o, pg){
    // つかんで動かしている最中の姿は、手を離すまで触らない
    if(f.isConnected && (f.classList.contains("is-dragging") || (document.body.classList.contains("dragging") && Figures.selected() === f))) return;
    const { vr, dr } = variation(o, pg);
    const im = f.firstChild;
    const k = liveK();
    const sk = String(hashStr(keyOf(o, k, vr)));
    f.dataset.sk = sk;
    srcLive(o, k, vr, src => { if(f.dataset.sk === sk && im.getAttribute("src") !== src) im.setAttribute("src", src); });
    const w = o.size || 100, hh = w * aspectOf(o);
    im.width = Math.max(1, Math.round(w)); im.height = Math.max(1, Math.round(hh));
    const [cx, cy] = centerOf(o);
    f.dataset.oid = o.id; f.dataset.p = pg; f.dataset.rv = dr;
    f.dataset.fx = r2((cx - w / 2) / S.w * 100);
    f.dataset.fy = r2((cy - hh / 2) / S.h * 100);
    f.dataset.fw = r2(w / S.w * 100);
    f.dataset.frot = r2((o.rot || 0) + dr);
    f.className = "fig free obj obj-" + o.kind + (blendOf(o) ? " blend" : "") + (o.layer === "back" ? " behind" : "");
    Figures.applyFree(f);
  }
  function sync(){
    if(!Book.objFront) return;
    const n = Book.n || 1;
    const want = new Map();
    for(const o of list()) for(const pg of pagesOf(o, n)) want.set(o.id + ":" + pg, [o, pg]);
    for(const [key, el] of O.inst) if(!want.has(key)){ el.remove(); O.inst.delete(key); }
    for(const [key, [o, pg]] of want){
      let el = O.inst.get(key);
      if(!el){ el = makeEl(); O.inst.set(key, el); }
      const layer = o.layer === "back" ? Book.objBack : Book.objFront;
      if(el.parentNode !== layer) layer.appendChild(el);
      paintInst(el, o, pg);
    }
    Figures.syncBox();
  }
  const syncSoon = rafOnce(sync);
  /* 一番後ろの丁（この丁だけの置きものが、本文より後ろの丁にあるとき） */
  function maxPage(){
    let m = -1;
    for(const o of list()) if((o.pages || "this") === "this") m = Math.max(m, o.page || 0);
    return m;
  }

  /* ---------- 画面の操作のあと：姿から記録へ ---------- */
  function fromInstance(f){
    const o = byId(f && f.dataset.oid); if(!o) return;
    const fw = +f.dataset.fw || 10, fx = +f.dataset.fx || 0, fy = +f.dataset.fy || 0, pg = +f.dataset.p || 0;
    const size = fw / 100 * S.w, hh = size * aspectOf(o);
    place(o, fx / 100 * S.w + size / 2, fy / 100 * S.h + hh / 2);
    o.size = r2(size);
    o.rot = r2((+f.dataset.frot || 0) - (+f.dataset.rv || 0));
    if((o.pages || "this") === "this") o.page = pg;
    o.touched = true;
    sync();
  }
  /* 記録を変える（1 回の操作が「元に戻す」の 1 手） */
  function change(o, fn, opt){
    if(!o) return;
    Hist.commit();
    fn(o);
    if(!(opt && opt.keepTouch)) o.touched = true;
    sync();
    Hist.note();
    Bus.emit("objs");
    Bus.emit("dirty");
  }
  /* つまみを動かしている間の書き換え（履歴の区切りは呼ぶ側が持つ） */
  function tweak(o, fn){ if(!o) return; fn(o); o.touched = true; syncSoon(); }
  function remove(id){
    const i = list().findIndex(o => o.id === id); if(i < 0) return;
    Hist.commit();
    Figures.deselect();
    list().splice(i, 1);
    sync();
    Hist.note(); Hist.commit();
    Bus.emit("objs"); Bus.emit("dirty");
  }
  function add(o, opt){
    opt = opt || {};
    Hist.commit();
    o.id = o.id || newId();
    o.from = o.from || "user";
    o.seed = o.seed == null ? (Math.random() * 2 ** 31) >>> 0 : o.seed;
    list().push(o);
    sync();
    Hist.note(); Hist.commit();
    Bus.emit("objs"); Bus.emit("dirty");
    if(opt.select !== false){
      const el = O.inst.get(o.id + ":" + pagesOf(o, Book.n)[0]);
      if(el) Figures.select(el, { keepCaret: true });
    }
    return o;
  }
  function duplicate(id){
    const o = byId(id); if(!o) return null;
    const c = JSON.parse(JSON.stringify(o));
    c.id = newId(); c.from = "user"; c.touched = true;
    c.dx = r2((c.dx || 0) + 14); c.dy = r2((c.dy || 0) + 14);
    if(c.pages !== "this"){ c.page = Book.cur || 0; }
    return add(c);
  }
  /* 押し直す：傾きとかすれだけを引き直す */
  function restamp(id){
    const o = byId(id); if(!o) return;
    change(o, x => {
      x.seed = (Math.random() * 2 ** 31) >>> 0;
      if(x.kind === "stamp") x.rot = r2((x.rot || 0) * .4 + (Math.random() - .5) * 12);
      else if(x.kind === "draw") x.params.box = boxFor(x) || x.params.box;
    });
  }
  /* 紙から移した絵の範囲を、新しい乱数で測り直す（形が少し変わる封蝋など） */
  function boxFor(o){
    const p = o.params; if(!p || !p.box) return null;
    const boxes = extraBoxes(o.part, Object.assign({}, paperColors(), p.R), p.W, p.H, p.geo, o.seed);
    if(!boxes.length) return null;
    const cx = p.box.x + p.box.w / 2, cy = p.box.y + p.box.h / 2;
    boxes.sort((a, b) => Math.hypot(a.x + a.w / 2 - cx, a.y + a.h / 2 - cy) - Math.hypot(b.x + b.w / 2 - cx, b.y + b.h / 2 - cy));
    return boxes[0];
  }

  /* ---------- 装丁から置きものを作る ---------- */
  /* 紙に一項目だけを描き、描かれた所のまとまりごとに範囲を返す（紙の座標、px） */
  function extraBoxes(key, R, W, H, geo, seed){
    const M = 80, cw = Math.ceil(W + 2 * M), ch = Math.ceil(H + 2 * M);
    const c = Paper.cv(cw, ch), g = c.getContext("2d", { willReadFrequently: true });
    g.translate(M, M);
    const base = R.base || "#e7dab9", tint = R.tint || mix(base, "#7a5a2a", .35);
    const X = { W, H, k: 1, rand: rng(seed >>> 0), R, base, tint, geo, objInPaper: true };
    Paper.runExtra(key, g, X, R[key]);
    const d = g.getImageData(0, 0, cw, ch).data;
    const cell = 4, gw = Math.ceil(cw / cell), gh = Math.ceil(ch / cell), grid = new Uint8Array(gw * gh);
    for(let y = 0; y < ch; y++){
      const row = y * cw, gy = (y / cell | 0) * gw;
      for(let x = 0; x < cw; x++) if(d[(row + x) * 4 + 3] > 6) grid[gy + (x / cell | 0)] = 1;
    }
    const seen = new Uint8Array(gw * gh), out = [], R2 = 3;
    for(let i = 0; i < grid.length; i++){
      if(!grid[i] || seen[i]) continue;
      let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
      const st = [i]; seen[i] = 1;
      while(st.length){
        const j = st.pop(), jx = j % gw, jy = (j / gw) | 0;
        if(jx < x0) x0 = jx; if(jx > x1) x1 = jx; if(jy < y0) y0 = jy; if(jy > y1) y1 = jy;
        for(let yy = Math.max(0, jy - R2); yy <= Math.min(gh - 1, jy + R2); yy++)
          for(let xx = Math.max(0, jx - R2); xx <= Math.min(gw - 1, jx + R2); xx++){
            const q = yy * gw + xx;
            if(grid[q] && !seen[q]){ seen[q] = 1; st.push(q); }
          }
      }
      const pad = 3;
      out.push({ x: x0 * cell - M - pad, y: y0 * cell - M - pad, w: (x1 - x0 + 1) * cell + pad * 2, h: (y1 - y0 + 1) * cell + pad * 2 });
    }
    return out.filter(b => b.w > 6 && b.h > 6);
  }
  /* 判の文字を差し込みの形にして持つ（世界設定を変えると一緒に変わる） */
  function withTpl(spec){
    const q = JSON.parse(JSON.stringify(spec));
    const tpl = (q.t || []).map(x => World.templatize(x));
    if(tpl.some(x => World.hasVars(x))) q.tpl = tpl;
    return q;
  }
  /* 装丁の判どうしが重なっていた 2 組を離す：諜報部の「検閲済」と日付、王の布告の「王令」と「公布」。
     徴税令書の消印と収入印紙は、わざと重ねるものなので動かさない */
  const APART = { censor: [[0, -20], [0, 3]], decree: [[0, 0], [-26, 0]] };
  function stampPages(kind){ return STAMP_ALL.has(kind) ? "all" : STAMP_LAST.has(kind) ? "last" : "first"; }
  /* 紙の設定（R）に書かれた判・封蝋・添え物を、置きものの記録にする。
     legacy：v3.2 の原稿から移すとき（すべての丁・本文の後ろに置き、見た目を変えない） */
  function fromRecipe(R, X, opt){
    opt = opt || {};
    const legacy = !!opt.legacy, out = [];
    R = R || {};
    const W = X.w, H = X.h, seed = X.seed >>> 0;
    const geo = Book.recipeNeedsGeo(R) ? Book.geoFor(X) : null;
    let si = 0; const nth = {};
    if(R.stamps){
      for(const s of Paper.probeStamps(R, W, H, seed, 0, geo)){
        if(!s.spec) continue;
        const o = {
          id: newId(), kind: "stamp", part: "stamp", src: "stamps:" + s.kind, from: "theme", touched: false,
          pages: legacy ? "all" : stampPages(s.kind), page: 0, layer: legacy ? "back" : "front",
          size: s.w, rot: r2(s.rot * 180 / Math.PI),
          params: { spec: withTpl(s.spec), cw: s.w, ch: s.h, alpha: s.alpha, kasure: 1 },
          seed: hashStr("stamp:" + seed + ":" + (si++))
        };
        const j = nth[s.kind] = (nth[s.kind] == null ? -1 : nth[s.kind]) + 1, off = (!legacy && APART[s.kind] && APART[s.kind][j]) || [0, 0];
        place(o, s.x + off[0], s.y + off[1], W, H);
        out.push(o);
      }
    }
    // 1 丁目の紙で、その絵を描き始めたときの乱数の状態（v3.2 と同じ隅・同じ形に）
    let states = [];
    if(!opt.fast && Object.keys(DRAW).some(k2 => R[k2])){ try{ states = Paper.probeExtras(R, W, H, seed, hashStr("p0:" + seed) % 3, geo); }catch(e){ states = []; } }
    for(const key of Object.keys(DRAW)){
      if(!R[key]) continue;
      const def = DRAW[key], Rp = {};
      for(const k2 of def.keys) if(R[k2] != null) Rp[k2] = R[k2];
      const st = states.find(x => x.key === key);
      const oseed = st ? st.state >>> 0 : hashStr(key + ":" + seed) >>> 0;
      const boxes = extraBoxes(key, Object.assign({ base: R.base, tint: R.tint }, Rp), W, H, geo, oseed);
      boxes.forEach((b, i) => {
        const o = {
          id: newId(), kind: "draw", part: key, src: key + ":" + i, from: "theme", touched: false,
          pages: legacy ? "all" : def.pages, page: 0, layer: legacy ? "back" : def.layer,
          size: r2(b.w), rot: 0,
          params: { R: Rp, box: b, W, H, geo },
          seed: oseed
        };
        place(o, b.x + b.w / 2, b.y + b.h / 2, W, H);
        out.push(o);
      });
    }
    return out;
  }
  /* 装丁を当てたとき：装丁が置いたもので手を入れていないものは入れ替え、自分で置いたものは残す */
  function retheme(){
    const keep = list().filter(o => o.from !== "theme" || o.touched);
    let fresh = [];
    try{ fresh = fromRecipe(S.paper || {}, S); avoid(fresh, keep, S); }catch(e){ console.warn("置きもの（装丁）", e); }
    S.objs = keep.concat(fresh);
    sync();
    Bus.emit("objs");
  }
  /* 「新しい組み方に直す」：v3.2 から移した置きものを、種類ごとの既定の丁と重なりに */
  function modernize(){
    for(const o of list()){
      if(o.from !== "theme" || o.touched) continue;
      if(o.kind === "stamp") o.pages = stampPages(String(o.src || "").replace("stamps:", ""));
      else if(o.kind === "draw" && DRAW[o.part]) o.pages = DRAW[o.part].pages;
      o.layer = o.kind === "draw" && DRAW[o.part] ? DRAW[o.part].layer : "front";
    }
    avoid(list().filter(o => o.from === "theme" && !o.touched), list().filter(o => o.from !== "theme" || o.touched), S);
  }
  /* v3.2 の原稿：紙に刷り込まれていたものを、すべての丁の置きものに */
  function migrateLegacy(X){
    try{ return fromRecipe(X.paper || {}, X, { legacy: true }); }
    catch(e){ console.warn("置きもの（移し替え）", e); return []; }
  }

  /* ---------- 判の型（v3.2 の判の種類から作る見本） ---------- */
  function templates(){
    if(O.templates) return O.templates;
    const kinds = ["secret", "received", "guild", "decree", "royal", "minister", "taxpaid", "urgent", "copy", "court", "land", "censor",
      "internal", "archive", "audit", "lab", "inspected", "draft", "received2", "royalpass", "confirmed", "lords", "circulate", "goshuin"];
    const out = [];
    for(const kind of kinds){
      let probes = [];
      try{ probes = Paper.probeStamps({ stamps: kind }, DEF.w, DEF.h, 1, 0, null); }catch(e){ probes = []; }
      probes.forEach((s, i) => { if(s.spec) out.push({ id: kind + (i ? "-" + i : ""), kind, spec: s.spec, cw: s.w, ch: s.h, alpha: s.alpha, label: (s.spec.t || []).filter(Boolean).join(" ").replace(/\s+/g, " ").slice(0, 16) }); });
    }
    // 重なり（同じ形・同じ文字）を除く
    const seen = new Set();
    O.templates = out.filter(t => { const k2 = JSON.stringify(t.spec); if(seen.has(k2)) return false; seen.add(k2); return true; });
    return O.templates;
  }
  function addStampFrom(tpl, at){
    const pg = Book.cur || 0;
    const o = {
      kind: "stamp", part: "stamp", pages: "this", page: pg, layer: "front", size: tpl.cw, rot: r2((Math.random() - .5) * 10),
      params: { spec: withTpl(tpl.spec), cw: tpl.cw, ch: tpl.ch, alpha: tpl.alpha || .8, kasure: 1 }, src: "tpl:" + tpl.id
    };
    const p = at || { x: S.w * .7, y: S.h * .78 };
    place(o, p.x, p.y);
    return add(o);
  }
  function addSvg(kind, opt, at){
    const svg = Orn.stamp(kind, opt || {}); if(!svg) return null;
    const m = svg.match(/width="(\d+)" height="(\d+)"/);
    const w = m ? +m[1] : 400, h = m ? +m[2] : 400;
    const pg = Book.cur || 0;
    const size = r2(S.w * (kind === "fleuron" ? .3 : .22));
    const o = { kind: "svg", part: kind, pages: "this", page: pg, layer: "front", size, rot: kind.startsWith("wax") ? -8 : 0, params: { opt: opt || {}, ar: h / w } };
    // 同じ場所に重ならないよう、既にあれば少しずらす
    let p = at || { x: S.w * .72, y: S.h * .8 };
    for(let i = 0; i < 8 && list().some(x => x.page === pg && Math.hypot(centerOf(x)[0] - p.x, centerOf(x)[1] - p.y) < 12); i++) p = { x: p.x - S.w * .06, y: p.y - S.h * .05 };
    place(o, p.x, p.y);
    return add(o);
  }
  const DRAW_DEF = { waxseal: { waxseal: "red", ribbon: "#7a1a14" }, emboss: { emboss: 1 }, revenue: { revenue: "tr" }, clip: { clip: "tl" }, staple: { staple: "corner" }, binder: { binder: "holes", binderCord: "#6a4a2a" }, pins: { pins: "top" }, tape: { tape: .3 } };
  /* 添え物の見本（棚の小さな絵） */
  const drawThumbs = new Map();
  function drawThumb(key){
    if(drawThumbs.has(key)) return drawThumbs.get(key);
    const R = Object.assign({ base: "#ece2c8" }, DRAW_DEF[key] || { [key]: 1 });
    let url = "";
    try{
      const b = extraBoxes(key, R, DEF.w, DEF.h, null, 7)[0];
      if(b) url = srcOf({ id: "thumb:" + key, kind: "draw", part: key, size: Math.min(b.w, 96), seed: 7, params: { R, box: b, W: DEF.w, H: DEF.h, geo: null } }, 1.5, 0);
    }catch(e){ url = ""; }
    drawThumbs.set(key, url);
    return url;
  }
  function addDraw(key, at){
    const def = DRAW[key]; if(!def) return null;
    const defaults = DRAW_DEF[key] || { [key]: 1 };
    const seed = (Math.random() * 2 ** 31) >>> 0;
    const geo = Book.recipeNeedsGeo(defaults) ? Book.geoFor(S) : null;
    const boxes = extraBoxes(key, Object.assign({}, paperColors(), defaults), S.w, S.h, geo, seed);
    if(!boxes.length) return null;
    const b = boxes[0];
    const o = { kind: "draw", part: key, pages: "this", page: Book.cur || 0, layer: def.layer, size: r2(b.w), rot: 0, params: { R: defaults, box: b, W: S.w, H: S.h, geo }, seed };
    if(at) place(o, at.x, at.y); else place(o, b.x + b.w / 2, b.y + b.h / 2);
    return add(o);
  }

  /* ---------- 名前と、手元バーの中身 ---------- */
  function labelOf(o){
    if(!o) return "";
    if(o.kind === "stamp"){ const t = (resolved(o.params.spec || {}).t || []).filter(Boolean).join(" "); return "判「" + t.replace(/\s+/g, " ").slice(0, 14) + "」"; }
    if(o.kind === "draw") return (DRAW[o.part] || {}).label || o.part;
    if(o.kind === "svg") return SVG_LABEL[o.part] || "印";
    if(o.kind === "note") return "書き込み「" + String(o.params.text || "").replace(/\s+/g, " ").slice(0, 12) + "」";
    return "置きもの";
  }
  function paintBar(f, bar, btn){
    const o = byId(f.dataset.oid); if(!o) return false;
    const sel = h("select", { class: "objpages", title: "どの丁に出すか", onchange: e => change(o, x => { x.pages = e.target.value; if(x.pages === "this") x.page = +f.dataset.p || 0; }) },
      ...PAGES_LABEL.map(([v, l]) => h("option", { value: v, text: l, selected: (o.pages || "this") === v })));
    const items = [h("span", { class: "objname", text: labelOf(o) }), sel];
    if(o.kind === "stamp") items.push(btn("edit", "判の文字を書き換える", () => editText(o)));
    if(o.kind === "note") items.push(btn("edit", "書き込みを直す", () => editNote(o)));
    if(o.kind === "stamp") items.push(btn("brush", "判の色", () => editColor(o)));
    // 判のかすれ（仕様 4.3）
    if(o.kind === "stamp"){
      const kv = o.params.kasure == null ? 1 : o.params.kasure;
      items.push(h("select", { class: "objpages", title: "かすれ", onchange: e => change(o, x => { x.params.kasure = +e.target.value; }) },
        ...KASURE.map(([v, l]) => h("option", { value: v, text: "かすれ：" + l, selected: Math.abs(v - kv) < .05 }))));
    }
    // 封蝋・収入印紙・テープの色（仕様 4.3）
    const ck = o.kind === "draw" ? DRAW_COLOR[o.part] : null;
    if(ck){
      const cur = (o.params.R || {})[ck.key] || ck.def;
      items.push(h("select", { class: "objpages", title: "色", onchange: e => change(o, x => { x.params.R = Object.assign({}, x.params.R, { [ck.key]: e.target.value }); }) },
        ...ck.list.map(([v, l]) => h("option", { value: v, text: "色：" + l, selected: v === cur }))));
    }
    if(o.kind === "stamp" || o.kind === "draw") items.push(btn("reseed", "押し直す（傾きとかすれを引き直す）", () => restamp(o.id)));
    items.push(
      btn(o.layer === "back" ? "front" : "back", o.layer === "back" ? "文字より前へ" : "文字の後ろへ", () => change(o, x => { x.layer = x.layer === "back" ? "front" : "back"; })),
      btn("copy", "複製", () => duplicate(o.id)),
      btn("trash", "削除（Delete）", () => remove(o.id), false, "danger")
    );
    bar.append(...items);
    return true;
  }
  /* 判の文字：段ごとに打てる小窓（Enter で決める。「やめる」か外側のクリックで閉じる） */
  function editText(o){
    const q = resolved(o.params.spec || {}), t = (q.t || []).slice();
    const sq = q.shape === "square" || q.shape === "sq4";
    const vals = sq ? [t.join("")] : t;
    const inputs = vals.map(v => h("input", { type: "text", value: v }));
    const ok = () => {
      const nt = inputs.map(x => x.value);
      late.UI.closeSheet();
      change(o, x => { x.params.spec.t = sq ? Array.from(nt[0]).slice(0, 9) : nt; x.params.spec.fit = true; delete x.params.spec.tpl; });
    };
    const box = h("div", { class: "objedit" },
      h("h4", { text: "判の文字" }),
      ...inputs.map((inp, i) => h("label", { class: "objrow" }, h("span", { text: sq ? "文字（1〜9 字）" : vals.length > 1 ? (i + 1) + " 段目" : "文字" }), inp)),
      h("p", { class: "phint", text: "字が多いときは、枠に収まるように詰めます。" }),
      h("div", { class: "foot" }, h("button", { class: "mbtn", text: "やめる", onclick: () => late.UI.closeSheet() }), h("button", { class: "mbtn primary", text: "決める", onclick: ok })));
    inputs.forEach(inp => inp.addEventListener("keydown", e => { if(e.key === "Enter" && !e.isComposing){ e.preventDefault(); ok(); } }));
    late.UI.sheet(box, { width: "420px" });
  }
  const KASURE = [[.3, "ほとんどなし"], [.7, "少し"], [1, "ふつう"], [1.6, "強い"]];
  const DRAW_COLOR = {
    waxseal: { key: "waxseal", def: "red", list: [["red", "赤"], ["green", "緑"], ["black", "黒"], ["blue", "青"], ["purple", "紫"], ["gold", "金"], ["brown", "茶"]] },
    revenue: { key: "revenueC", def: "#5a3a7a", list: [["#5a3a7a", "紫"], ["#7a2a22", "赤"], ["#2a4a6a", "藍"], ["#3a5a2e", "緑"], ["#6a4a1a", "茶"]] },
    tape: { key: "tapeC", def: "#efe0a6", list: [["#efe0a6", "生成り"], ["#e8d27a", "黄"], ["#d8e4ec", "水色"], ["#e8c8c8", "桃"], ["#cfd8c0", "若草"]] }
  };
  const INKS = [["#b02a22", "朱"], ["#c0392b", "紅"], ["#2a4a8a", "藍"], ["#24345a", "紺"], ["#2a6a4a", "緑"], ["#4a2a7a", "紫"], ["#8a5a1a", "茶"], ["#1a1a1a", "墨"]];
  function editColor(o){
    const box = h("div", { class: "objedit" }, h("h4", { text: "判の色" }),
      h("div", { class: "objsw" }, ...INKS.map(([c, l]) => h("button", { class: "sw", title: l, text: l, style: { background: c }, onclick: () => { late.UI.closeSheet(); change(o, x => { x.params.spec.c = c; }); } }))),
      h("div", { class: "foot" }, h("button", { class: "mbtn", text: "やめる", onclick: () => late.UI.closeSheet() })));
    late.UI.sheet(box, { width: "380px" });
  }
  /* 置きものの見本（棚や一覧の小さな絵） */
  function thumbOf(o, w){
    if(o.kind === "svg") return svgURL(svgOf(o));
    const t = Object.assign({}, o, { id: "thumb:" + o.id, size: w || 64 });
    return srcOf(t, 1, 0);
  }
  function tplThumb(tpl){
    const o = { id: "tpl:" + tpl.id, kind: "stamp", size: 72, seed: 7, params: { spec: tpl.spec, cw: tpl.cw, ch: tpl.ch, alpha: .9, kasure: .6 } };
    return srcOf(o, 1.5, 0);
  }
  const STAMP_GROUP = { decree: "署名と王", royal: "署名と王", minister: "署名と王", royalpass: "署名と王",
    taxpaid: "役所", court: "役所", land: "役所", archive: "役所", audit: "役所", lab: "役所", inspected: "役所", guild: "役所", circulate: "回覧と決裁", goshuin: "巡礼" };
  const stampGroup = t => STAMP_GROUP[t.kind] || "受付と区分";
  /* 判の型を選ぶ棚 */
  function pickStamp(at){
    if(!at) return late.Shelf.stamp();
    const grid = h("div", { class: "objshelf" }, ...templates().map(tpl => h("button", { class: "objcard", title: tpl.label, onclick: () => { late.UI.closeSheet(); addStampFrom(tpl, at); } },
      h("img", { src: tplThumb(tpl), alt: "" }), h("span", { text: tpl.label }))));
    late.UI.sheet(h("div", { class: "objedit" }, h("h4", { text: "判を選ぶ" }), grid,
      h("div", { class: "foot" }, h("button", { class: "mbtn", text: "やめる", onclick: () => late.UI.closeSheet() }))), { width: "720px" });
  }

  /* ---------- 書き出しのとき：その丁の置きものを細かく描き直した写し ---------- */
  function exportLayer(i, k, back){
    const l = document.createElement("div");
    l.className = "pg-free pg-obj " + (back ? "back" : "front");
    const n = Book.n || 1;
    for(const o of list()){
      if((o.layer === "back") !== !!back) continue;
      if(!pagesOf(o, n).includes(i)) continue;
      const f = makeEl(), { vr } = variation(o, i);
      paintInst(f, o, i);
      if(o.kind !== "svg") f.firstChild.setAttribute("src", srcOf(o, Math.min(8, Math.max(1, k)), vr));
      l.appendChild(f);
    }
    return l;
  }
  /* 見本棚のカード：装丁が置くものを小さく並べた層（back：文字の後ろの層） */
  const recipeCache = new Map();
  function themeObjects(X){
    const R = X.paper || {}, sub = {};
    for(const k of Object.keys(R)) if(Paper.OBJ_KEYS.has(k) || Object.values(DRAW).some(d => d.keys.includes(k))) sub[k] = R[k];
    if(!Object.keys(sub).length) return [];
    const key = JSON.stringify([sub, X.w, X.h, X.seed >>> 0, X.mx, X.mt, X.mb, X.fs, X.lh, X.head, X.foot, X.frame, X.autoInset]);
    if(recipeCache.has(key)) return recipeCache.get(key);
    let L = [];
    // 見本の小さな絵では、乱数を合わせるための下描きを省く（見本棚を開くのが重くならないように）
    try{ L = fromRecipe(Object.assign({ base: R.base, tint: R.tint }, sub), X, { fast: true }); avoid(L, [], X); }catch(e){ L = []; }
    L.forEach(o => { o.id = "mini:" + hashStr(key + o.src); });
    recipeCache.set(key, L);
    if(recipeCache.size > 60) recipeCache.delete(recipeCache.keys().next().value);
    return L;
  }
  function miniLayer(X, back, k){
    const l = document.createElement("div");
    l.className = "pg-free pg-obj " + (back ? "back" : "front");
    for(const o of themeObjects(X)){
      if((o.layer === "back") !== !!back) continue;
      const [cx, cy] = centerOf(o, X.w, X.h, X), w = o.size || 50, hh = w * aspectOf(o);
      const f = makeEl();
      f.className = "fig free obj" + (blendOf(o) ? " blend" : "");
      f.style.left = (cx - w / 2) + "px"; f.style.top = (cy - hh / 2) + "px"; f.style.width = w + "px";
      if(o.rot) f.style.transform = "rotate(" + o.rot + "deg)";
      const im = f.firstChild;
      srcLive(o, k, 0, u => { im.src = u; });
      l.appendChild(f);
    }
    return l;
  }
  /* 絵の比較（golden）で、置きものの所を外すための範囲（その丁に関わりうるもの全部） */
  function maskRects(){
    return list().map(o => { const b = boxOf(o); return { x: b.x, y: b.y, w: b.w, h: b.h, kind: o.kind, part: o.part }; });
  }

  function init(){
    Bus.on("pages", syncSoon);
    Bus.on("style", syncSoon);
    Bus.on("restored", sync);
    Bus.on("loaded", sync);
    Bus.on("zoom", syncSoon);
    Bus.on("world", sync);
    sync();
  }
  return { addNote, editNote, modernize, resolved, init, sync, list, byId, add, remove, tweak, duplicate, restamp, change, fromInstance, fromRecipe, retheme, migrateLegacy, templates, addStampFrom, addSvg, addDraw,
    avoid, boxOf, labelOf, paintBar, editText, editColor, pickStamp, thumbOf, drawThumb, tplThumb, stampGroup, exportLayer, miniLayer, themeObjects, maskRects, maxPage, centerOf, pagesOf, place, extraBoxes, variation, drawShape, svgOf, aspectOf, PENS, HANDS, KASURE, INKS, DRAW_COLOR, noteMeasure, boxFor, newId, anchorPt, PAGES_LABEL, DRAW, SVG_LABEL, O };
})();

Object.assign(late, { Objs });

export { Objs };
