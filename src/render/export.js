/* =========================================================
   画像に書き出す
   画面の紙と同じ計算（render/live.ts の paintPage）で描いて、PNG などにする。
   WebGL2 が使えない PC では、4.2 と同じく紙面を SVG の foreignObject に写して描く
========================================================= */
import { $, Prefs, download } from "../base/dom.js";
import { late } from "../base/late.js";
import { clamp, rng, sleep } from "../base/util.js";
import { Figures } from "../edit/figures.js";
import { Objs } from "../edit/objects.js";
import { Book } from "../layout/book.js";
import { Heads } from "../parts/heads.js";
import { Paper } from "../parts/paper.js";
import { S } from "../parts/themes.js";
import { Live, paintLayers, paintPage } from "./live.ts";

const Export = (() => {
  const X = {};
  const BLANK = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
  const texCache = new Map();

  async function texturesFor(k){
    const R = Book.paperFor(S);
    const geo = Book.recipeNeedsGeo(R) ? Book.geoFor(S) : null;
    const key = Paper.keyOf([R, S.prog && S.prog.kind], S.w, S.h, k, S.seed, "x", geo);
    if(texCache.has(key)) return texCache.get(key);
    const out = { v: [] };
    for(const v of [0, 1, 2]){ out.v[v] = await Paper.dataURLAsync(R, S.w, S.h, k, S.seed, v, geo); }
    out.wear = await Paper.wearURL(S.w, S.h, S.seed, true);
    if(S.prog && S.prog.kind){ out.prog = []; for(const v of [0, 1, 2]) out.prog[v] = await Paper.progURL(S.prog.kind, S.w, S.h, S.seed, v, true); }
    if(texCache.size > 6) texCache.delete(texCache.keys().next().value);
    texCache.set(key, out);
    return out;
  }
  X.clearCache = () => texCache.clear();

  function pageSpan(q){
    const br = Book.el.getBoundingClientRect(), z = Book.z;
    const top = (q.top - br.top) / z, bot = (q.bottom - br.top) / z;
    return [Math.floor(top / Book.pitch), Math.floor(Math.max(top, bot - 1) / Book.pitch)];
  }
  /* 表の列の幅は中身の字の幅から決まるため、画像の中で組むと僅かな差が広がって列の境がずれる。
     画面で組んだ幅をそのまま写して固定する */
  function pinTable(live, copy){
    const z = Book.z || 1;
    const row = live.rows[0];
    if(!row) return;
    const ws = Array.from(row.cells).map(td => td.getBoundingClientRect().width / z);
    if(!ws.length || ws.some(w => !(w > 0))) return;
    const cg = document.createElement("colgroup");
    for(const w of ws){ const col = document.createElement("col"); col.style.width = w.toFixed(3) + "px"; cg.appendChild(col); }
    copy.insertBefore(cg, copy.firstChild);
    copy.style.tableLayout = "fixed";
    // 2段組で段をまたぐ表は、断片ごとに同じ幅なので、最初の断片の幅を使う（全体の外接幅だと二段分になる）
    const q = live.getClientRects()[0] || live.getBoundingClientRect();
    copy.style.width = (q.width / z).toFixed(3) + "px";
  }
  /* 一丁ぶんの SVG を作る */
  async function svgForPage(i, k, onlyLayer){
    Book.layoutNow();
    const W = S.w, H = S.h, pitch = Book.pitch;
    const tex = await texturesFor(Math.min(3, Math.max(1, k)));
    const book = Book.el.cloneNode(false);
    book.removeAttribute("id");
    book.classList.add("printing"); book.classList.remove("guides");
    if(onlyLayer) book.classList.add("ex-" + onlyLayer);          // 層ごとの書き出し：paper／text／objs
    book.style.transform = "none";
    const sh = Book.sheets.children[i];
    if(!sh) throw new Error("その丁はありません");
    const { v } = Book.variantOf(i);
    book.style.setProperty("--paper-0", 'url("' + tex.v[v] + '")');
    book.style.removeProperty("--paper-1"); book.style.removeProperty("--paper-2");
    book.style.setProperty("--wear-url", 'url("' + tex.wear + '")');
    const sheets = document.createElement("div");
    const sc = sh.cloneNode(true); sc.classList.remove("v1", "v2"); sc.classList.add("v0");
    sheets.appendChild(sc);
    // 自由配置の図は、その丁にかかるものだけ
    const layer = src => {
      const l = src.cloneNode(false); l.removeAttribute("id");
      for(const f of src.children){
        const [a, b] = pageSpan(f.getBoundingClientRect());
        if(a <= i && b >= i) l.appendChild(f.cloneNode(true));
      }
      return l;
    };
    const back = layer(Book.freeBack), front = layer(Book.freeFront);
    // 置きもの：その丁に出るものを、書き出しの細かさで描き直して
    const oBack = Objs.exportLayer(i, k, true), oFront = Objs.exportLayer(i, k, false);
    // 本文：その丁より先の塊は描く必要がない。その丁にない画像は同じ大きさの空きに
    const flow = Book.flow.cloneNode(false);
    flow.removeAttribute("id"); flow.removeAttribute("contenteditable"); flow.removeAttribute("spellcheck");
    const fr = Book.flowRect();
    for(const el of Book.flow.children){
      const p = Book.posOf(el, fr);
      if(p.page > i + 1) break;
      const c = el.cloneNode(true);
      const lives = el.tagName === "IMG" ? [el] : Array.from(el.querySelectorAll("img"));
      const clones = c.tagName === "IMG" ? [c] : Array.from(c.querySelectorAll("img"));
      lives.forEach((im, j) => {
        const [a, b] = pageSpan(im.getBoundingClientRect());
        if(a <= i && b >= i) return;
        const w = +im.getAttribute("width") || im.naturalWidth || 1, hh = +im.getAttribute("height") || im.naturalHeight || 1;
        clones[j].src = BLANK; clones[j].style.aspectRatio = w + " / " + hh;
      });
      c.querySelectorAll("[contenteditable]").forEach(n => n.removeAttribute("contenteditable"));
      if(el.tagName === "TABLE") pinTable(el, c);
      flow.appendChild(c);
    }
    for(const pv of [0, 1, 2]) book.style.removeProperty("--prog-" + pv);
    if(tex.prog) book.style.setProperty("--prog-0", 'url("' + tex.prog[v] + '")');
    const over = Book.over.cloneNode(false); over.removeAttribute("id");
    if(Book.over.children[i]){
      const oc = Book.over.children[i].cloneNode(true);
      oc.classList.remove("pv1", "pv2"); oc.classList.add("pv0");
      over.appendChild(oc);
    }
    book.append(sheets, oBack, back, flow, front, oFront, over);
    let xml = new XMLSerializer().serializeToString(book);
    // 念のため：画面用の blob: の参照が紛れていたら外す（書き出しでは読めない）
    if(xml.includes("blob:")) xml = xml.replace(/url\(&quot;blob:[^)]*\)/g, "none").replace(/url\("blob:[^)]*\)/g, "none");
    const css = $("#pagecss").textContent + (onlyLayer === "paper" ? "" : await late.Fonts.embedCSS(xml));
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${W * k}" height="${H * k}" viewBox="0 0 ${W} ${H}">`
      + `<foreignObject x="0" y="0" width="${W}" height="${H}">`
      + `<div xmlns="http://www.w3.org/1999/xhtml" lang="ja" xml:lang="ja" style="width:${W}px;height:${H}px;overflow:hidden;position:relative;margin:0;padding:0">`
      + `<style><![CDATA[${css}]]></style>`
      + `<div style="position:absolute;left:0;top:${-i * pitch}px;width:${W}px">${xml}</div></div></foreignObject></svg>`;
  }
  /* data: で読む（blob: だとファイルで開いたときに画布が汚れて書き出せない） */
  function loadSVG(svg){
    return new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => res(img);
      img.onerror = () => rej(new Error("紙面を画像にできませんでした（大きすぎる画像が含まれているかもしれません）"));
      img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
    });
  }
  function paintBG(g, w, h, bg){
    if(bg === "white"){ g.fillStyle = "#ffffff"; g.fillRect(0, 0, w, h); }
    else if(bg === "black"){ g.fillStyle = "#0b0908"; g.fillRect(0, 0, w, h); }
    else if(bg === "desk"){
      const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, "#3a2a1c"); gr.addColorStop(1, "#1d140c");
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      const rnd = rng(7); g.globalAlpha = .08;
      for(let y = 0; y < h; y += 3){ g.fillStyle = rnd() < .5 ? "#000" : "#6a4a2a"; g.fillRect(0, y, w, 1 + rnd() * 2); }
      g.globalAlpha = 1;
    }
  }
  /* 一丁を画布へ */
  async function renderPage(i, opt){
    opt = opt || {};
    const k = clamp(opt.scale || 2, .1, 8);
    if(Live.state === "on" || Live.state === "waiting"){
      await Live.first;
      if(Live.state === "on" && !opt.layer){
        const pic = await paintPage(i, k, opt.ts == null ? {} : { ts: opt.ts });
        if(!opt.bg || opt.bg === "none") return pic;
        const c = document.createElement("canvas"); c.width = pic.width; c.height = pic.height;
        const g = c.getContext("2d"); paintBG(g, c.width, c.height, opt.bg); g.drawImage(pic, 0, 0); return c;
      }
    }
    const svg = await svgForPage(i, k, opt.layer);
    const img = await loadSVG(svg);
    const W = Math.round(S.w * k), H = Math.round(S.h * k);
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    const g = c.getContext("2d");
    paintBG(g, W, H, opt.layer && opt.layer !== "paper" ? "none" : (opt.bg || "none"));
    g.drawImage(img, 0, 0, W, H);
    return c;
  }
  /* ---------- 書き出しの追加（v4）：縦につなぐ・並べて 1 枚・層ごと・PSD・置き撮り ---------- */
  async function eachPage(pages, opt, fn){
    let stopped = false;
    late.UI.progress(0, pages.length, opt.label || "描いています");
    late.UI.stoppable(() => { stopped = true; });
    try{
      for(let j = 0; j < pages.length; j++){
        if(stopped) return false;
        await fn(pages[j], j);
        late.UI.progress(j + 1, pages.length, opt.label || "描いています");
        await sleep(0);
      }
    } finally { late.UI.progress(null); }
    return true;
  }
  const MAX_TALL = 32000;
  /* 縦につないで書き出す。1 枚に入りきらない長さなら、丁の切れ目でいくつかに分ける */
  X.joined = async (pages, opt) => {
    opt = Object.assign({ scale: 2, bg: "none", type: "image/png" }, opt); if(opt.type === "image/jpeg" && opt.bg === "none") opt.bg = "white";
    Figures.deselect(); Book.layoutNow();
    const H = Math.round(S.h * opt.scale), gap = Math.round(24 * opt.scale), per = Math.max(1, Math.floor((MAX_TALL + gap) / (H + gap))), base = baseName(), out = [], ext = EXT[opt.type] || "png";
    try{
      for(let i = 0; i < pages.length; i += per){
        const c = await joinVertical(pages.slice(i, i + per), opt); if(!c){ late.UI.toast("書き出しをやめました"); return null; }
        out.push({ blob: await toBlob(c, opt.type, .93), name: base + "_縦つなぎ" + (pages.length > per ? String(i / per + 1).padStart(2, "0") : "") + "." + ext, w: c.width, h: c.height });
      }
    }catch(e){ late.UI.progress(null); late.UI.alert("書き出せませんでした", e.message); return null; }
    return hand(out, base);
  };
  /* できた絵を、フォルダへ（裏方が無ければ、ダウンロードとして）渡す */
  async function hand(list, base){
    if(late.Grimoire.handlers.saveImages){ try{ await late.Grimoire.handlers.saveImages(list, { base }); }catch(e){ late.UI.progress(null); late.UI.alert("保存できませんでした", e.message || String(e)); } return list; }
    if(list.length === 1) download(list[0].blob, list[0].name); else download(await Zip.make(list.map(o => ({ name: o.name, blob: o.blob }))), base + "_画像.zip");
    late.UI.toast(list.length === 1 ? "書き出しました（" + list[0].w + "×" + list[0].h + "）" : list.length + " 枚を zip にまとめました"); return list;
  }
  /* 縦につなぐ：全丁（または範囲）を縦に 1 枚へ。つなぎ目のすき間と色 */
  async function joinVertical(pages, opt){
    const k = clamp(opt.scale || 1, .5, 8), gap = Math.round((opt.gap == null ? 24 : opt.gap) * k);
    const W = Math.round(S.w * k), H = Math.round(S.h * k);
    const total = H * pages.length + gap * (pages.length - 1);
    if(total > MAX_TALL) throw new Error("縦に長すぎます（" + total + "px）。倍率を下げるか、範囲を分けてください");
    const c = document.createElement("canvas"); c.width = W; c.height = total;
    const g = c.getContext("2d");
    if(opt.gapColor && opt.gapColor !== "none"){ g.fillStyle = opt.gapColor; g.fillRect(0, 0, W, total); }
    else if(opt.bg && opt.bg !== "none") paintBG(g, W, total, opt.bg);
    const ok = await eachPage(pages, { label: "縦につないでいます" }, async (p, j) => { g.drawImage(await renderPage(p, { scale: k, bg: "none" }), 0, j * (H + gap)); });
    return ok ? c : null;
  }
  /* 並べて 1 枚：2〜4 丁を横に、または田の字に（見開きもここ） */
  async function tile(pages, opt){
    const k = clamp(opt.scale || 1, .5, 4), gap = Math.round((opt.gap == null ? 16 : opt.gap) * k);
    const n = pages.length, grid = opt.grid === "square" && n > 2 ? 2 : n;
    const cols = grid, rows = Math.ceil(n / cols);
    const W = Math.round(S.w * k), H = Math.round(S.h * k);
    const c = document.createElement("canvas"); c.width = cols * W + (cols - 1) * gap + gap * 2; c.height = rows * H + (rows - 1) * gap + gap * 2;
    const g = c.getContext("2d");
    paintBG(g, c.width, c.height, opt.bg || "desk");
    const order = opt.rtl ? pages.slice().reverse() : pages;
    const ok = await eachPage(order, { label: "並べています" }, async (p, j) => {
      const x = gap + (j % cols) * (W + gap), y = gap + Math.floor(j / cols) * (H + gap);
      g.save(); g.shadowColor = "rgba(0,0,0,.45)"; g.shadowBlur = 14 * k; g.shadowOffsetY = 4 * k;
      g.drawImage(await renderPage(p, { scale: k, bg: "none" }), x, y); g.restore();
    });
    return ok ? c : null;
  }
  /* 層ごと：紙だけ・字だけ（透過）・置きものだけ（透過） */
  async function layers(i, opt){
    const k = clamp(opt.scale || 2, .5, 8), out = [];
    if(Live.state === "on"){ const r = []; const ok = await eachPage([0], { label: "層ごとに描いています" }, async () => { r.push(...await paintLayers(i, k)); }); return ok ? r : null; }
    const ok = await eachPage(["paper", "text", "objs"], { label: "層ごとに描いています" }, async layer => { out.push({ layer, canvas: await renderPage(i, { scale: k, layer, bg: opt.bg }) }); });
    return ok ? out : null;
  }
  /* PSD：上の 3 つの層を 1 つのファイルに（8 ビット RGBA・圧縮なし）。層の名は日本語（luni）と英字の両方で持つ */
  function psd(list, W, H){
    const enc = new TextEncoder(), out = [];
    const be = (n, bytes, signed) => { const b = new Uint8Array(bytes), d = new DataView(b.buffer); if(bytes === 2) signed ? d.setInt16(0, n) : d.setUint16(0, n); else d.setUint32(0, n); return b; };
    const len = arr => arr.reduce((a, b) => a + b.length, 0);
    const planes = (cv, order) => {
      const d = cv.getContext("2d").getImageData(0, 0, W, H).data;
      return order.map(ci => { const a = new Uint8Array(W * H); for(let p = 0, q = ci; p < a.length; p++, q += 4) a[p] = d[q]; return a; });
    };
    // 頭（26 バイト）・色の決まり（なし）・画像の資源（なし）
    out.push(enc.encode("8BPS"), be(1, 2), new Uint8Array(6), be(4, 2), be(H, 4), be(W, 4), be(8, 2), be(3, 2), be(0, 4), be(0, 4));
    // 層の情報
    const LI = [be(list.length, 2, true)];
    const chans = list.map(L => planes(L.canvas, [3, 0, 1, 2]));
    list.forEach((L, li) => {
      const ascii = Array.from(enc.encode(L.ascii || ("layer" + (li + 1)))).slice(0, 31);
      const pl = ascii.length + 1, pad = (4 - pl % 4) % 4;
      const name = new Uint8Array([ascii.length, ...ascii, ...new Array(pad).fill(0)]);
      // luni：UTF-16BE の名前
      const u = [];
      for(const ch of L.name){ const c = ch.charCodeAt(0); u.push(c >> 8, c & 255); }
      let body = [...be(L.name.length, 4)].concat(u);
      if(body.length % 2) body.push(0);
      const luni = [enc.encode("8BIMluni"), be(body.length, 4), new Uint8Array(body)];
      const extra = [be(0, 4), be(0, 4), name, ...luni];
      LI.push(be(0, 4), be(0, 4), be(H, 4), be(W, 4), be(4, 2));
      for(const id of [-1, 0, 1, 2]) LI.push(be(id, 2, true), be(2 + W * H, 4));
      LI.push(enc.encode("8BIMnorm"), new Uint8Array([255, 0, 0, 0]), be(len(extra), 4), ...extra);
    });
    for(const ch of chans) for(const c of ch) LI.push(be(0, 2), c);
    if(len(LI) % 2) LI.push(new Uint8Array(1));
    const liLen = len(LI);
    out.push(be(4 + liLen + 4, 4), be(liLen, 4), ...LI, be(0, 4));
    // 重ねた絵（下から順に）
    const comp = document.createElement("canvas"); comp.width = W; comp.height = H;
    const cg = comp.getContext("2d");
    for(const L of list) cg.drawImage(L.canvas, 0, 0);
    out.push(be(0, 2), ...planes(comp, [0, 1, 2, 3]));
    return new Blob(out, { type: "image/vnd.adobe.photoshop" });
  }
  /* 置き撮り：机の上に 1〜3 枚を少し傾けて置いた見せ絵。影と光の向き */
  async function deskShot(pages, opt){
    const k = clamp(opt.scale || 1, .5, 2);
    const W = Math.round(S.w * k), H = Math.round(S.h * k);
    const n = Math.min(3, pages.length);
    const CW = Math.round(W * (1.5 + n * .35)), CH = Math.round(H * 1.35);
    const c = document.createElement("canvas"); c.width = CW; c.height = CH;
    const g = c.getContext("2d");
    paintBG(g, CW, CH, opt.bg && opt.bg !== "none" ? opt.bg : "desk");
    const light = opt.light || "tl";
    const sx = light.includes("l") ? 1 : -1, sy = light.includes("t") ? 1 : -1;
    const sh = await Promise.all(pages.slice(0, n).map(p => renderPage(p, { scale: k, bg: "none" })));
    const rots = [-.07, .045, -.02], offs = [[-.32, .02], [.05, -.03], [.38, .04]];
    const lay = n === 1 ? [[0, 0, -.035]] : n === 2 ? [[-.18, 0, -.06], [.2, .02, .04]] : offs.map((o, i) => [o[0], o[1], rots[i]]);
    lay.forEach(([ox, oy, r], i) => {
      g.save();
      g.translate(CW / 2 + ox * W, CH / 2 + oy * H); g.rotate(r);
      g.shadowColor = "rgba(0,0,0,.55)"; g.shadowBlur = 26 * k; g.shadowOffsetX = 14 * k * sx; g.shadowOffsetY = 18 * k * sy;
      g.drawImage(sh[i], -W / 2, -H / 2);
      g.shadowColor = "transparent";
      const gr = g.createLinearGradient(-W / 2 * sx, -H / 2 * sy, W / 2 * sx, H / 2 * sy);
      gr.addColorStop(0, "rgba(255,248,230,.10)"); gr.addColorStop(1, "rgba(0,0,0,.10)");
      g.fillStyle = gr; g.fillRect(-W / 2, -H / 2, W, H);
      g.restore();
    });
    const vg = g.createRadialGradient(CW / 2, CH / 2, Math.min(CW, CH) * .35, CW / 2, CH / 2, Math.max(CW, CH) * .7);
    vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(0,0,0,.35)");
    g.fillStyle = vg; g.fillRect(0, 0, CW, CH);
    return c;
  }
  /* 書き出す前の点検：知らせるだけで止めない */
  function preflight(){
    const out = [];
    const fr = Book.flow.getBoundingClientRect(), z = Book.z || 1, tw = Book.TW;
    for(const el of Book.flow.querySelectorAll("table, figure:not(.free) img")){
      const r = el.getBoundingClientRect();
      if(r.width / z > tw + 2) out.push("表か挿絵が版面からはみ出しています（" + (el.tagName === "TABLE" ? "表" : "挿絵") + "）");
    }
    void fr;
    for(const stack of new Set([S.jp, S.lt, S.fh].filter(Boolean).map(String))){
      const fam = stack.split(",")[0].replace(/["']/g, "").trim();
      if(!fam || /^(serif|sans-serif|cursive|monospace|fantasy)$/.test(fam)) continue;
      const st = late.Fonts.status({ fam, stack });      // document.fonts.check は、入っていない字体でも「ある」と答えるので使わない
      if(!st.ok) out.push("字体「" + fam + "」が入っていません（代わりに「" + st.used + "」で書き出されます）");
    }
    for(const which of ["head", "foot"]){
      const st = S[which]; if(!st || !st.id) continue;
      const def = (which === "foot" ? Heads.FOOT : Heads.HEAD)[st.id]; if(!def) continue;
      const F = Heads.fieldsAPI(def, st);
      const empty = def.fields.filter(f => (f.kind === "row" || f.kind === "cell" || f.kind === "sign") && F.on(f.name) && !F.v(f.name)).map(f => F.label(f.name).replace(/\s+/g, ""));
      if(empty.length) out.push((which === "head" ? "頭書き" : "脚") + "の欄が空のままです：" + empty.join("・"));
    }
    const txt = Book.flow.textContent + JSON.stringify((S.head || {}).fields || {}) + JSON.stringify((S.foot || {}).fields || {});
    const m = txt.match(/○{2,}/g);
    if(m) out.push("「○○」が " + m.length + " か所残っています");
    return [...new Set(out)];
  }
  X.preflight = preflight;
  /* Ctrl+E で、すぐに書き出すときの値：「書き出す」で最後に使った使い道のもの */
  const quick = () => { const u = Prefs.get("outUse", {})[Prefs.get("outLast", "comic")] || {}; return { scale: u.scale || 2, bg: u.bg || "none", type: u.type || "image/png" }; };
  async function extra(kind, opt){
    opt = Object.assign(quick(), opt || {});
    Figures.deselect(); Book.layoutNow();
    const all = Array.from({ length: Book.n }, (_, i) => i);
    const pages = opt.pages || all;
    const base = baseName();
    let files = [];
    try{
      if(kind === "join"){ const c = await joinVertical(pages, opt); if(c) files.push({ blob: await toBlob(c, opt.type === "image/jpeg" ? "image/jpeg" : "image/png", .92), name: base + "_縦つなぎ." + (opt.type === "image/jpeg" ? "jpg" : "png"), w: c.width, h: c.height }); }
      else if(kind === "tile"){ const c = await tile(pages.slice(0, 4), opt); if(c) files.push({ blob: await toBlob(c, "image/png"), name: base + "_並べて" + Math.min(4, pages.length) + "丁.png", w: c.width, h: c.height }); }
      else if(kind === "layers" || kind === "psd"){
        const L = await layers(opt.page != null ? opt.page : Book.cur, opt);
        if(L){
          const names = { paper: "紙", text: "字", objs: "置きもの" };
          if(kind === "psd"){
            const W = L[0].canvas.width, H = L[0].canvas.height;
            files.push({ blob: psd(L.map(x => ({ name: names[x.layer], ascii: x.layer === "objs" ? "objects" : x.layer, canvas: x.canvas })), W, H), name: base + "_p" + String((opt.page != null ? opt.page : Book.cur) + 1).padStart(3, "0") + ".psd", w: W, h: H });
          } else for(const x of L) files.push({ blob: await toBlob(x.canvas, "image/png"), name: base + "_p" + String((opt.page != null ? opt.page : Book.cur) + 1).padStart(3, "0") + "_" + names[x.layer] + ".png", w: x.canvas.width, h: x.canvas.height });
        }
      }
      else if(kind === "desk"){ const c = await deskShot(opt.pages || [Book.cur].concat(all.filter(p => p !== Book.cur)).slice(0, opt.count || 1), opt); if(c) files.push({ blob: await toBlob(c, "image/jpeg", .92), name: base + "_置き撮り.jpg", w: c.width, h: c.height }); }
    }catch(e){ late.UI.alert("書き出せませんでした", e.message); return null; }
    if(!files.length){ late.UI.toast("書き出しをやめました"); return null; }
    return hand(files, base);
  }
  X.extra = extra;
  X.psd = psd;
  X.renderPage = renderPage;
  X.svgForPage = svgForPage;
  /* 見開き：左右の順は綴じ方による */
  async function renderSpread(a, b, opt){
    const k = clamp(opt.scale || 2, .5, 8);
    const W = Math.round(S.w * k), H = Math.round(S.h * k), gap = Math.round(2 * k);
    const c = document.createElement("canvas"); c.width = W * 2 + gap; c.height = H;
    const g = c.getContext("2d");
    paintBG(g, c.width, c.height, opt.bg || "none");
    const left = S.bind === "right" ? a : b, right = S.bind === "right" ? b : a;
    if(left != null && left < Book.n) g.drawImage(await renderPage(left, Object.assign({}, opt, { bg: "none" })), 0, 0);
    if(right != null && right < Book.n) g.drawImage(await renderPage(right, Object.assign({}, opt, { bg: "none" })), W + gap, 0);
    return c;
  }
  const toBlob = (c, type, q) => new Promise(r => c.toBlob(b => r(b), type, q));
  const EXT = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };

  function baseName(){
    const n = (late.Grimoire.docName && late.Grimoire.docName()) || S.title || Book.docTitle() || "grimoire";
    return n.replace(/[\\/:*?"<>|\s]+/g, "_").slice(0, 40) || "grimoire";
  }
  /* 書き出しの本体。handlers.saveImages があればそちら（ランチャー）へ渡す */
  async function run(opt){
    opt = Object.assign({ scope: "current", spread: false }, quick(), opt || {});
    if(opt.type === "image/jpeg" && opt.bg === "none") opt.bg = "white";
    // 書き出す前の点検：知らせるだけで止めない
    const warn = preflight();
    if(warn.length) late.UI.toast("書き出す前の点検：" + warn.join("／"), 7000);
    Figures.deselect();
    Book.layoutNow();
    let pages;
    if(opt.scope === "all") pages = Array.from({ length: Book.n }, (_, i) => i);
    else if(opt.scope === "range"){ const a = clamp(opt.from - 1, 0, Book.n - 1), b = clamp(opt.to - 1, a, Book.n - 1); pages = Array.from({ length: b - a + 1 }, (_, i) => a + i); }
    else pages = [Book.cur];
    const jobs = [];
    if(opt.spread){
      const set = new Set(pages); const seen = new Set();
      for(const p of pages){
        const a = p === 0 ? null : (p % 2 === 1 ? p : p - 1);
        const pair = p === 0 ? [null, 0] : [a, a + 1];
        const key = pair.join(",");
        if(seen.has(key)) continue; seen.add(key);
        jobs.push({ pair, name: "_見開き" + String((pair[1] == null ? pair[0] : pair[1]) + 1).padStart(3, "0") });
        void set;
      }
    } else pages.forEach(p => jobs.push({ page: p, name: "_p" + String(p + 1).padStart(3, "0") }));
    const ext = EXT[opt.type] || "png";
    const base = baseName();
    const out = [];
    late.UI.progress(0, jobs.length, "書き出しています");
    let stopped = false;
    late.UI.stoppable(() => { stopped = true; });
    try{
      for(let j = 0; j < jobs.length; j++){
        if(stopped) break;
        const job = jobs[j];
        const c = job.pair ? await renderSpread(job.pair[1], job.pair[0], opt) : await renderPage(job.page, opt);
        const blob = await toBlob(c, opt.type, .93);
        out.push({ name: base + job.name + "." + ext, blob, w: c.width, h: c.height });
        late.UI.progress(j + 1, jobs.length, "書き出しています");
        await sleep(0);
      }
    } catch(err){
      late.UI.progress(null);
      late.UI.alert("書き出せませんでした", err.message || String(err));
      return null;
    }
    late.UI.progress(null);
    if(stopped){
      if(!out.length){ late.UI.toast("書き出しをやめました"); return null; }
      late.UI.toast("書き出しをやめました（できた " + out.length + " 枚だけ保存します）");
    }
    return hand(out, base);
  }
  X.run = run;
  X.exportCurrent = () => run({ scope: "current" });
  X.exportAll = () => run({ scope: "all" });
  return X;
})();

/* 小さな zip（無圧縮）。画像はもともと圧縮済みなので十分 */
const Zip = (() => {
  let table = null;
  function crc32(buf){
    if(!table){ table = new Uint32Array(256); for(let n = 0; n < 256; n++){ let c = n; for(let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; table[n] = c >>> 0; } }
    let c = 0xffffffff;
    for(let i = 0; i < buf.length; i++) c = table[(c ^ buf[i]) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }
  async function make(files){
    const enc = new TextEncoder();
    const parts = [], central = [];
    let offset = 0;
    const d = new Date();
    const dosTime = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    const dosDate = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    for(const f of files){
      const data = new Uint8Array(await f.blob.arrayBuffer());
      const name = enc.encode(f.name), crc = crc32(data);
      const lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true);
      lh.setUint16(10, dosTime, true); lh.setUint16(12, dosDate, true); lh.setUint32(14, crc, true);
      lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true); lh.setUint16(26, name.length, true); lh.setUint16(28, 0, true);
      parts.push(new Uint8Array(lh.buffer), name, data);
      const ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true);
      ch.setUint16(12, dosTime, true); ch.setUint16(14, dosDate, true); ch.setUint32(16, crc, true); ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true);
      ch.setUint16(28, name.length, true); ch.setUint16(30, 0, true); ch.setUint16(32, 0, true); ch.setUint16(34, 0, true); ch.setUint16(36, 0, true);
      ch.setUint32(38, 0, true); ch.setUint32(42, offset, true);
      central.push(new Uint8Array(ch.buffer), name);
      offset += 30 + name.length + data.length;
    }
    const csize = central.reduce((a, b) => a + b.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
    end.setUint32(12, csize, true); end.setUint32(16, offset, true);
    return new Blob([...parts, ...central, new Uint8Array(end.buffer)], { type: "application/zip" });
  }
  return { make, crc32 };
})();

export { Export, Zip };
