/* =========================================================
   本（紙を並べ、ひと続きの本文を流し込む）
========================================================= */
import { $, Bus, Prefs } from "../base/dom.js";
import { late } from "../base/late.js";
import { clamp, debounce, hashStr, hexRgb, isDark, mix, rafOnce, rgba } from "../base/util.js";
import { Heads } from "../parts/heads.js";
import { Orn, folioText, svgURL } from "../parts/ornaments.js";
import { Paper } from "../parts/paper.js";
import { S } from "../parts/themes.js";

const Book = (() => {
  const B = {
    el: null, flow: null, sheets: null, freeBack: null, freeFront: null, objBack: null, objFront: null, over: null, fit: null, desk: null, ui: null,
    n: 1, z: 1, pitch: 921, TH: 741, TW: 492, RGAP: 180, W: 620, H: 877,
    composing: false, cur: 0, info: [], ready: false
  };

  /* ---------- 見た目の変数 ---------- */
  /* 欧字の字体の、大文字の背の割合（頭文字を 3 行分にぴったり合わせるため） */
  const inks = new Map(); let inkCx = null;
  function inkOf(font, ch){
    const k = ch + font; if(!inks.has(k)){ inkCx = inkCx || document.createElement("canvas").getContext("2d"); inkCx.font = "200px serif"; inkCx.font = "200px " + font; const m = inkCx.measureText(ch); inks.set(k, { a: m.actualBoundingBoxAscent / 200, d: Math.max(0, m.actualBoundingBoxDescent / 200), l: m.actualBoundingBoxLeft / 200, r: m.actualBoundingBoxRight / 200, w: m.width / 200 }); }
    return inks.get(k);
  }
  /* 字体が名乗る大文字の背。text-box の刈り込みは、これを字の頭とみなす。ひげ文字などでは、実際の字の背と大きく違う */
  function capOf(font){
    const k = "cap " + font; if(!inks.has(k)){ const d = document.createElement("div"); d.textContent = "H"; d.style.cssText = "position:absolute;visibility:hidden;font-size:200px;line-height:1;width:max-content;text-box:trim-both cap alphabetic"; d.style.fontFamily = font; document.body.append(d); const h = parseFloat(getComputedStyle(d).height) / 200; d.remove(); inks.set(k, h > 0 && h < 2 ? h : .7); }
    return inks.get(k);
  }
  Bus.on("fonts", () => inks.clear());
  /* 欧字の頭文字の大きさ（3 行分の高さを 1 として）と、右の空き・横のずらし・上の空き。Q のように尾の長い字は、尾まで含めて収める */
  const BOXED = new Set(["boxed", "gilded", "ornate", "knot", "floral", "deco", "nouveau", "carved", "seal"]);
  function fitInitial(ch){
    const m = inkOf(S.lt, ch), H = inkOf(S.lt, "H").a, cap = H > .4 && H < 1 ? H : .68, tail = m.d > .12, top = tail || Math.abs(m.a - cap) > .08 ? m.a : cap, all = top + (tail ? m.d : 0), off = top - capOf(S.lt);
    if(!BOXED.has(S.dropcap)) return { ic: 1 / all, ir: Math.max(0, m.r - m.w), ix: 0, iy: off / all };
    const k = Math.min((tail ? .72 : .62) / all, .78 / Math.max(.1, m.l + m.r)); return { ic: k, ir: 0, ix: m.w - m.r + m.l, iy: Math.max(0, (1 - k * all) / 2 + k * off) };
  }
  function quoteCSS(s){ return '"' + String(s == null ? "" : s).replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"'; }
  /* 経年を通した紙（age 1 は装丁のまま） */
  function paperFor(X){ return Paper.aged(X.paper || {}, X.age == null ? 1 : X.age); }
  /* 丁ごとに進む演出の濃さ（i 丁目、全 n 丁） */
  function progAlpha(X, i, n){
    const P = X.prog; if(!P || !P.kind) return 0;
    const from = Math.max(1, P.from || 1) - 1;
    if(i < from) return 0;
    const t = n - 1 <= from ? 1 : (i - from) / ((n - 1) - from);
    return (P.max == null ? .85 : P.max) * (.08 + .92 * Math.pow(clamp(t, 0, 1), 1.25));
  }
  /* 傍点の絵。圏点の CSS は行の間を押し広げるので、字の背中に小さな絵を並べて打つ */
  const boutenURL = c => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 10" preserveAspectRatio="xMidYMid meet"><path d="M8.2 1.6C10.6 3.4 12.4 5.6 12.6 7.4 11.6 8.6 9.6 7.6 8.8 5.6 8.3 4.3 8 2.6 8.2 1.6z" fill="${c}"/></svg>`)}")`;
  function varsFor(X){
    const vert = X.dir === "v";
    const paperC = (X.paper && X.paper.base) || "#e7dab9";
    // 古びるほど墨は紙に沈む
    const age = X.age == null ? 1 : X.age;
    const ink = age > 1.05 ? mix(X.ink, paperC, (age - 1) * .2) : X.ink;
    const inkRGB = hexRgb(ink);
    const aged = paperFor(X);
    const darkPaper = isDark(paperC);
    const M = insetsFor(X);
    return {
      "--W": X.w + "px", "--H": X.h + "px", "--mx": M.mx + "px", "--mt": M.mt + "px", "--mb": M.mb + "px", "--gap": (X.gap || 44) + "px",
      "--head-sp": M.headSp + "px", "--foot-sp": M.footSp + "px",
      "--cols": vert ? 1 : (X.cols || 1), "--colgap": (X.colgap || 1.8) + "em",
      "--colrule": (X.colrule && !vert && X.cols > 1) ? ("1px solid " + rgba(X.frameC, .42)) : "none",
      "--fs": X.fs + "px", "--lh": X.lh, "--ls": X.ls + "em", "--pgap": (X.pgap == null ? .35 : X.pgap) + "em",
      "--fjp": X.jp, "--flt": X.lt, "--fh": X.fh || X.jp,
      "--ink": ink, "--ink-soft": `rgba(${inkRGB[0]},${inkRGB[1]},${inkRGB[2]},.74)`,
      "--ink-halo": X.halo || (darkPaper ? "rgba(0,0,0,.45)" : `rgba(${Math.round(inkRGB[0] * .8 + 40)},${Math.round(inkRGB[1] * .7 + 30)},${Math.round(inkRGB[2] * .6 + 20)},.28)`),
      "--rubric": X.rubric, "--rubric-soft": rgba(X.rubric, .45), "--accent": X.accent, "--frame": X.frameC,
      "--frame-soft": rgba(X.frameC, darkPaper ? .22 : .16), "--paper-c": paperC, "--caret": X.rubric,
      "--bt": boutenURL(ink), "--bt-r": boutenURL(X.rubric), "--bt-g": boutenURL(X.hdfx === "gold" || X.inkfx === "gold" ? mix(X.accent, "#f3d98a", .3) : X.accent),
      "--h2mark": quoteCSS(X.h2mark ? X.h2mark.replace(/\s+$/, "") + " " : ""),
      "--bullet": quoteCSS((X.bullet || "◆") + " "),
      "--gold-c": X.hdfx === "gold" || X.inkfx === "gold" ? mix(X.accent, "#f3d98a", .3) : X.accent,
      // 明るい紙では金を沈めて、字が紙に溶けないように
      "--gold": darkPaper
        ? `linear-gradient(170deg, ${mix(X.accent, "#fff3c4", .6)} 0%, ${mix(X.accent, "#f0cf70", .3)} 38%, ${mix(X.accent, "#3a2808", .35)} 62%, ${mix(X.accent, "#ffe9a8", .45)} 100%)`
        : `linear-gradient(170deg, ${mix(X.accent, "#f3d27a", .3)} 0%, ${mix(X.accent, "#4a3008", .22)} 38%, ${mix(X.accent, "#2a1804", .5)} 62%, ${mix(X.accent, "#d8b050", .25)} 100%)`,
      "--glow": rgba(X.glow || X.accent, .55), "--glow-soft": rgba(X.glow || X.accent, .22),
      "--gutter": X.gutter == null ? .3 : X.gutter, "--wear": aged.wear || 0,
      "--prog-blend": (X.prog && X.prog.kind && Paper.PROG_BLEND[X.prog.kind]) || "multiply"
    };
  }
  /* ---------- 余白の内訳：使う人の値、枠の分、頭書きと脚の分 ----------
     autoInset が切れているとき（v3.2 の原稿）は、保存された余白のまま */
  const FRAME_TOP = { decree: 70, charter: 66, certificate: 16, treaty: 40, treatyFrame: 40, court: 38, medal: 70, bond: 64, heraldic: 22, noticeFrame: 0 };
  const FRAME_BOT = { decree: 14, court: 10, heraldic: 22, bond: 26 };
  function frameMin(X){
    if(!X.frame || X.frame === "none") return { t: 0, b: 0, x: 0 };
    const G = Heads.geo(X.w, X.h, { mx: X.mx, mt: X.mt, mb: X.mb });
    const t = G.f + (FRAME_TOP[X.frame] != null ? FRAME_TOP[X.frame] : 8) * G.sc + 10;
    const b = G.f + (FRAME_BOT[X.frame] != null ? FRAME_BOT[X.frame] : 8) * G.sc + 10;
    return { t: Math.round(t), b: Math.round(b), x: Math.round(G.f + 8 * G.sc + 8) };
  }
  const insetCache = new Map();
  function insetsFor(X){
    const key = JSON.stringify([X.w, X.h, X.mx, X.mt, X.mb, X.frame, X.head, X.foot, X.autoInset, X.dir, X.frameC, X.world, X.seed]);
    const hit = insetCache.get(key); if(hit) return hit;
    const out = { mx: X.mx, mt: X.mt, mb: X.mb, headSp: 0, footSp: 0, frameT: 0, frameB: 0, frameX: 0, headH: 0, footH: 0 };
    const auto = X.autoInset !== false, vert = X.dir === "v";
    if(auto){
      const fm = frameMin(X);
      out.mx = Math.max(X.mx, fm.x); out.mt = Math.max(X.mt, fm.t); out.mb = Math.max(X.mb, fm.b);
      out.frameX = out.mx - X.mx; out.frameT = out.mt - X.mt; out.frameB = out.mb - X.mb;
      const hp = (X.head && X.head.pages) || "first", fp = (X.foot && X.foot.pages) || "last";
      const hd = X.head && X.head.id && hp !== "none" ? Heads.head(X) : null;
      if(hd && hd.bottom != null){
        const need = Math.ceil(hd.bottom + (X.head.gap != null ? X.head.gap : 18));
        if(hp === "all" || vert){ out.headH = Math.max(0, need - out.mt); out.mt = Math.max(out.mt, need); }
        else out.headSp = out.headH = Math.max(0, need - out.mt);
        if(hp === "first" && X.head.cont && !vert){
          const hc = Heads.head(X, true);
          if(hc) out.mt = Math.max(out.mt, Math.ceil(hc.bottom + 14)), out.headSp = Math.max(0, need - out.mt);
        }
      }
      const ft = X.foot && X.foot.id && fp !== "none" ? Heads.foot(X) : null;
      if(ft && ft.top != null){
        const need = Math.ceil(X.h - ft.top + (X.foot.gap != null ? X.foot.gap : 14));
        if(fp === "all" || vert){ out.footH = Math.max(0, need - out.mb); out.mb = Math.max(out.mb, need); }
        else out.footSp = out.footH = Math.max(0, need - out.mb);
      }
    }
    // 置きものの基準点「頭書きの下端」「脚の上端」（出さない設定でも位置だけは持つ）
    try{
      const hd2 = X.head && X.head.id ? Heads.head(X) : null, ft2 = X.foot && X.foot.id ? Heads.foot(X) : null;
      out.hb = hd2 && hd2.bottom != null ? Math.round(hd2.bottom * 100) / 100 : null;
      out.ft = ft2 && ft2.top != null ? Math.round(ft2.top * 100) / 100 : null;
    }catch(e){ out.hb = out.ft = null; }
    insetCache.set(key, out);
    if(insetCache.size > 40) insetCache.delete(insetCache.keys().next().value);
    return out;
  }
  function classesFor(X, extra){
    const c = ["book"];
    const hdp = (X.head && X.head.id && ((X.head.pages) || "first")) || "none", ftp = (X.foot && X.foot.id && ((X.foot.pages) || "last")) || "none";
    c.push("hd-" + hdp, "ft-" + ftp);
    try{ const M = insetsFor(X); if(M.headSp > 0) c.push("hsp"); if(M.footSp > 0) c.push("fsp"); }catch(e){}
    if(hdp === "first" && X.head.cont) c.push("hd-cont");
    if(X.framePages === "first") c.push("fr-first"); else if(X.framePages === "notfirst") c.push("fr-notfirst");
    const vert = X.dir === "v";
    if(vert) c.push("vert");
    if(!vert && X.cols > 1) c.push("cols2");
    if(X.indent === false) c.push("noind");
    if(X.k5) c.push("k5");                 // 5 の組み方：頭文字は 3 行分の箱、最後の行を 1 字だけにしない（新しい原稿から）
    const edge = paperFor(X).edge || "clean";
    c.push(edge === "clean" ? "edge-clean" : "edge-shaped");
    if(isDark((X.paper && X.paper.base) || "#e7dab9")) c.push("dark");
    if(X.inkfx) c.push("ink-" + X.inkfx);
    if(X.hdfx) c.push("hd-" + X.hdfx);
    c.push("dc-" + (X.dropcap || "plain"));
    c.push("h1-" + (X.h1s || "center"));
    if(X.h2s) c.push("h2-" + X.h2s);
    if(X.h3num) c.push("h3n-" + X.h3num);
    if(X.way === "mono") c.push("way-mono");
    const fp = X.folioPos || "bc";
    if(X.folio === "none") c.push("fo-none");
    else if(fp === "bo") c.push("fo-outer");
    else if(fp === "tc") c.push("fo-top");
    else if(fp === "to") c.push("fo-topouter");
    if(extra) c.push(extra);
    return c.join(" ");
  }
  function applyVars(el, X){
    const v = varsFor(X);
    for(const k in v) el.style.setProperty(k, v[k]);
  }

  /* ---------- 紙・枠・飾り罫の画像 ---------- */
  let texToken = 0;
  const liveK = () => clamp((window.devicePixelRatio || 1) * .85, 1, 1.6);
  function geoFor(X){ const M = insetsFor(X); return { mt: M.mt, mb: M.mb, mx: M.mx, lineH: X.fs * X.lh, fs: X.fs, cols: X.dir === "v" ? 1 : X.cols, colgap: X.colgap }; }
  function recipeNeedsGeo(R){ return !!(R && (R.ruled || R.ghost || R.ledger || (R.binder && !R.binderX))); }
  function ornamentVars(X){
    const marg = { mx: X.mx, mt: X.mt, mb: X.mb };
    const fr = Orn.frame(X.frame, X.w, X.h, X.frameC, marg, { paper: (X.paper || {}).base, accent: X.accent, rubric: X.rubric, seed: X.seed });
    const dv = Orn.divider(X.divider, X.accent);
    const dvv = Orn.dividerV(X.divider, X.accent);
    const dc = Orn.hasDropBG(X.dropcap) ? Orn.dropcapBG(X.dropcap, X.rubric, X.accent, (X.paper || {}).base) : "";
    const hd = X.head && X.head.id ? Heads.head(X) : null;
    const hc = X.head && X.head.id && X.head.cont ? Heads.head(X, true) : null;
    const ft = X.foot && X.foot.id ? Heads.foot(X) : null;
    return {
      "--head-url": hd ? 'url("' + svgURL(hd.svg) + '")' : "none",
      "--headc-url": hc ? 'url("' + svgURL(hc.svg) + '")' : "none",
      "--foot-url": ft ? 'url("' + svgURL(ft.svg) + '")' : "none",
      "--frame-url": fr ? 'url("' + svgURL(fr) + '")' : "none",
      "--div-url": dv ? 'url("' + svgURL(dv) + '")' : "none",
      "--div-url-v": dvv ? 'url("' + svgURL(dvv) + '")' : "none",
      "--dc-url": dc ? 'url("' + svgURL(dc) + '")' : "none"
    };
  }
  /* 枠・頭書き・脚・飾り罫・頭文字の絵（軽いので、装いを当て直すたびに） */
  let ornKey = "";
  function applyOrnaments(){
    const k = JSON.stringify([S.frame, S.w, S.h, S.mx, S.mt, S.mb, S.frameC, S.accent, S.rubric, S.ink, (S.paper || {}).base, S.seed, S.head, S.foot, S.divider, S.dropcap, S.world, S.handFont]);
    if(k === ornKey) return;
    ornKey = k;
    const ov = ornamentVars(S);
    for(const key in ov) B.el.style.setProperty(key, ov[key]);
  }
  async function applyTextures(){
    const tok = ++texToken;
    if(B.v5){ applyOrnaments(); return; }      // v5 の描き方では、紙の絵を前もって作らない
    const X = S, R = paperFor(X), k = liveK();
    const geo = recipeNeedsGeo(R) ? geoFor(X) : null;
    applyOrnaments();
    const u0 = await Paper.url(R, X.w, X.h, k, X.seed, 0, geo);
    if(tok !== texToken) return;
    for(const v of [0, 1, 2]) B.el.style.setProperty("--paper-" + v, 'url("' + u0 + '")');
    const wu = await Paper.wearURL(X.w, X.h, X.seed);
    if(tok !== texToken) return;
    B.el.style.setProperty("--wear-url", 'url("' + wu + '")');
    // 丁ごとに進む演出の重ね絵
    if(X.prog && X.prog.kind){
      for(const v of [0, 1, 2]){
        const pu = await Paper.progURL(X.prog.kind, X.w, X.h, X.seed, v);
        if(tok !== texToken) return;
        B.el.style.setProperty("--prog-" + v, 'url("' + pu + '")');
      }
    } else for(const v of [0, 1, 2]) B.el.style.removeProperty("--prog-" + v);
    // 残りの二枚は手が空いたときに
    for(const v of [1, 2]){
      await new Promise(r => (window.requestIdleCallback || setTimeout)(r, { timeout: 600 }));
      if(tok !== texToken) return;
      const u = await Paper.url(R, X.w, X.h, k, X.seed, v, geo);
      if(tok !== texToken) return;
      B.el.style.setProperty("--paper-" + v, 'url("' + u + '")');
    }
  }
  const texLater = debounce(applyTextures, 260);

  /* 装いの全部を当て直す（色・字・紙） */
  function applyStyle(opts){
    opts = opts || {};
    const keepScroll = anchorScroll();
    B.el.className = classesFor(S, viewClasses());
    applyVars(B.el, S);
    applyOrnaments();
    geometry();
    if(opts.textures !== false){ if(opts.soon) texLater(); else applyTextures(); }
    layoutNow();
    fitZoom();
    keepScroll();
  }
  function viewClasses(){
    const a = [];
    if(Prefs.get("guides", false)) a.push("guides");
    if(!Prefs.get("marks", true)) a.push("nomarks");
    if(B.inked) a.push("inked"); if(B.nativeOn) a.push("native");      // 新しい描き方の絵を下に敷いているとき
    return a.join(" ");
  }

  /* ---------- 寸法 ---------- */
  function geometry(){
    const M = B.M = insetsFor(S);
    B.W = S.w; B.H = S.h;
    B.pitch = S.h + (S.gap || 44);
    B.TH = S.h - M.mt - M.mb;
    B.TW = S.w - 2 * M.mx;
    B.RGAP = M.mt + M.mb + (S.gap || 44);
    B.vert = S.dir === "v";
    B.cols = B.vert ? 1 : (S.cols || 1);
  }
  function flowRect(){ return B.flow.getBoundingClientRect(); }
  /* 要素の最初の断片がどの段（丁×段）の、頭からどれだけの位置にあるか */
  function posOf(el, fr){
    fr = fr || flowRect();
    const q = el.getClientRects()[0] || el.getBoundingClientRect();
    const z = B.z || 1;
    const top = (q.top - fr.top) / z;
    const page = Math.max(0, Math.floor((top + .5) / B.pitch));
    if(B.vert){
      const off = (fr.right - q.right) / z;
      return { page, frag: page, col: 0, off, size: B.TW, h: q.width / z };
    }
    const off = top - page * B.pitch;
    let col = 0;
    if(B.cols > 1){
      const colW = (B.TW - (B.cols - 1) * colGapPx()) / B.cols;
      col = clamp(Math.floor(((q.left - fr.left) / z + 1) / (colW + colGapPx())), 0, B.cols - 1);
    }
    return { page, frag: page * B.cols + col, col, off, size: B.TH, h: q.height / z };
  }
  let _cg = null;
  function colGapPx(){ if(_cg == null) _cg = (S.colgap || 1.8) * S.fs; return _cg; }

  /* ---------- 丁の数 ---------- */
  function measure(){
    const f = B.flow;
    let n;
    if(B.vert) n = Math.round((f.scrollHeight + B.RGAP) / B.pitch);
    else n = Math.round((f.offsetHeight + B.RGAP) / B.pitch);
    return Math.max(1, n || 1);
  }

  /* ---------- 紙を並べる ---------- */
  function sideOf(i){
    const rightFirst = S.bind !== "right";          // 左綴じ（横組み）は 1 丁目が右の頁
    return ((i % 2 === 0) === rightFirst) ? "side-r" : "side-l";
  }
  function variantOf(i){
    const x = hashStr("p" + i + ":" + S.seed);
    return { v: x % 3, fx: (x >> 5) & 1 };
  }
  function makeSheet(i){
    const s = document.createElement("div");
    s.innerHTML = '<div class="pg-paper"></div><div class="pg-frame"></div><div class="pg-head"></div><div class="pg-hd"></div><div class="pg-ft"></div><div class="pg-folio"></div>';
    return s;
  }
  function paintSheet(s, i){
    const { v, fx } = variantOf(i);
    const R = paperFor(S), pe = R.edge, shaped = pe && pe !== "clean";
    // 判や帳簿の罫など、向きのある地模様は裏返さない
    // 縁に形のある紙と、向きのある地模様（帳簿の罫など）は裏返さない（判や添え物は置きものになったので外れた）。
    // v3.2 の原稿は、見た目を変えないため v3.2 と同じ決まりのまま
    const legacy = (S.legacy || B.compatFlip) && (R.stamps || R.emboss || R.revenue || R.binder || R.clip || R.staple || R.waxseal);
    const noFlip = shaped || R.ledger || R.palimpsest || R.woodRim || legacy;
    s.className = "sheet v" + v + (fx && !noFlip ? " fx" : "") + " " + sideOf(i) + (i === 0 ? " pg-first" : "") + (i === (B._nn || B.n) - 1 ? " pg-last" : "");
    s.dataset.i = i;
    s.style.top = (i * B.pitch) + "px";
    const fo = s.lastChild; const t = folioText(i);
    if(fo.textContent !== t) fo.textContent = t;
  }
  function syncSheets(n){
    const sh = B.sheets, ov = B.over;
    B._nn = n;
    while(sh.children.length < n){ sh.appendChild(makeSheet(sh.children.length)); }
    while(sh.children.length > n){ sh.lastChild.remove(); }
    while(ov.children.length < n){ const o = document.createElement("div"); o.innerHTML = '<div class="gut"></div><div class="wear"></div><div class="prog"></div>'; ov.appendChild(o); }
    while(ov.children.length > n){ ov.lastChild.remove(); }
    for(let i = 0; i < n; i++){
      paintSheet(sh.children[i], i);
      const o = ov.children[i]; o.className = "ov " + sideOf(i) + " pv" + variantOf(i).v; o.style.top = (i * B.pitch) + "px";
      const a = progAlpha(S, i, n);
      if(a) o.style.setProperty("--pgv", a.toFixed(3)); else o.style.removeProperty("--pgv");
    }
    const total = n * B.pitch - (S.gap || 44);
    B.el.style.height = total + "px";
    if(n !== B.n){ B.n = n; Bus.emit("pages", n); }
    sizeFit();
  }

  /* ---------- 組版の後始末 ---------- */
  const isBrk = el => !!el && el.tagName === "HR" && el.classList.contains("brk");
  function isBlankP(el){
    if(!el || el.tagName !== "P") return false;
    if(el.textContent.replace(/[\s​ ]/g, "")) return false;
    return !el.querySelector("img,figure,table,hr,ruby,.dropcap");
  }
  function caretBlock(){
    const s = getSelection();
    if(!s.rangeCount) return null;
    let n = s.focusNode;
    if(!n || !B.flow.contains(n)) return null;
    while(n && n.parentNode !== B.flow) n = n.parentNode;
    return n;
  }
  function lineHeightOf(el){
    const v = parseFloat(getComputedStyle(el).lineHeight);
    return isFinite(v) && v > 0 ? v : S.fs * S.lh;
  }
  /* 2段組の改丁：段の途中に落ちたら、もう一段送って丁の頭へ */
  function fixBreaks(){
    const brks = B.flow.querySelectorAll(":scope > hr.brk");
    if(!brks.length) return false;
    let changed = false;
    const put = (b, want, bh) => {
      if((b.getAttribute("data-b") || "") === want && (b.getAttribute("data-bh") || "") === bh) return;
      if(want){ b.setAttribute("data-b", want); b.setAttribute("data-bh", bh); }
      else { b.removeAttribute("data-b"); b.removeAttribute("data-bh"); }
      changed = true;
    };
    if(B.cols < 2 || B.vert){ brks.forEach(b => put(b, "", "")); return changed; }
    /* 2段組では「段を送る」だけでは次の丁へ届かないことがある（右の段に落ちた改丁、段抜きの章題の直後の改丁）。
       そこで改丁そのものに、その丁の残りの高さを持たせて埋める。
       改丁の位置は自分の高さでは動かないので、前から順に一度ずつ測れば落ち着く。 */
    const fr = flowRect();
    for(const b of brks){
      const q = posOf(b, fr);
      let want = "", bh = "";
      if(q.col > 0 || q.off > 1.5){
        const rest = Math.max(0, B.TH - q.off);
        want = q.col > 0 ? "2" : "1";
        bh = String(Math.max(0, Math.floor((B.cols - q.col) * rest) - 1));
      } else {
        // 改丁が二つ続いたら白い丁を一枚（1段組と同じ）：前の改丁が丁を埋めて送ってきたときは、この丁をまるごと埋める
        const pv = b.previousElementSibling;
        if(pv && isBrk(pv) && pv.hasAttribute("data-b")){ want = "1"; bh = String(Math.max(0, Math.floor(B.cols * B.TH) - 1)); }
      }
      put(b, want, bh);
    }
    return changed;
  }
  /* 段の頭に押し出された空行は畳み、もう頭でなくなったら戻す */
  function collapseGaps(){
    const kids = B.flow.children;
    const cb = caretBlock();
    let changed = false, fr = flowRect(), dirty = false;
    let prevReal = null;
    for(let i = 0; i < kids.length; i++){
      const el = kids[i];
      const gap = el.hasAttribute("data-gap");
      if(!isBlankP(el) || el === cb){
        if(gap){ el.removeAttribute("data-gap"); changed = dirty = true; }
        if(!(el.hasAttribute("data-gap"))) prevReal = el;
        continue;
      }
      if(!prevReal || isBrk(prevReal)){
        if(gap){ el.removeAttribute("data-gap"); changed = dirty = true; }
        prevReal = el; continue;
      }
      if(dirty){ fr = flowRect(); dirty = false; }
      const p = posOf(el, fr);
      if(!gap){
        if(p.frag > 0 && p.off < 1){ el.setAttribute("data-gap", ""); changed = dirty = true; continue; }
        prevReal = el;
      } else {
        if(p.frag > 0 && p.off < 1) continue;                       // まだ段の頭にいる
        if(p.size - p.off >= lineHeightOf(el) - .5){ el.removeAttribute("data-gap"); changed = dirty = true; prevReal = el; }
      }
    }
    return changed;
  }

  /* ---------- 柱（章名・書名） ---------- */
  function runningHeads(){
    const mode = S.runhead || "none";
    const heads = B.sheets.children;
    if(mode === "none"){ for(const s of heads){ const h = s.children[2]; if(h.textContent) h.textContent = ""; } return; }
    const title = S.title || docTitle();
    let marks = [];
    if(mode === "chapter"){
      const fr = flowRect();
      marks = Array.from(B.flow.querySelectorAll(":scope > h1")).map(h => ({ page: posOf(h, fr).page, text: h.textContent.trim().replace(/\s+/g, " ") }));
    }
    let mi = 0, curText = mode === "title" ? title : "";
    const opening = new Set(marks.map(m => m.page));
    for(let i = 0; i < heads.length; i++){
      if(mode === "chapter"){ while(mi < marks.length && marks[mi].page <= i){ curText = marks[mi].text; mi++; } }
      const t = opening.has(i) || (mode === "title" && i === 0) ? "" : curText;
      const h = heads[i].children[2];
      if(h.textContent !== t) h.textContent = t;
    }
  }
  function docTitle(){
    const h = B.flow.querySelector(":scope > h1");
    return h ? h.textContent.trim().replace(/\s+/g, " ") : "";
  }

  /* 5 の組み方の仕上げ。どちらも画面だけの印で、原稿には残さない
     data-ic・ir・ix・iy：頭文字がラテン文字。大文字の背をちょうど 3 行分に合わせる（和字は字の箱で合わせる）
     data-tk：頭文字のある段落は、ブラウザが最後の行を整えてくれない。最後の行が 1〜2 字なら、字の間をほんの少し変えて避ける */
  const LATIN = /^[A-Za-z0-9&\u00c0-\u024f\u0370-\u03ff\u0400-\u04ff]$/, tuned = new WeakMap();
  const lonely = p => {
    const w = document.createTreeWalker(p, NodeFilter.SHOW_TEXT), L = []; let n; while((n = w.nextNode())) if(n.nodeValue.trim() && !n.parentElement.closest("rt, .dropcap")) L.push(n);
    let left = 3; const at = [], r = document.createRange();
    for(let i = L.length - 1; i >= 0 && left; i--) for(let k = L[i].nodeValue.length - 1; k >= 0 && left; k--){ if(/\s/.test(L[i].nodeValue[k])) continue; r.setStart(L[i], k); r.setEnd(L[i], k + 1); const b = r.getBoundingClientRect(); at.push(b); left--; }
    return at.length === 3 && Math.abs(at[2].bottom - at[0].bottom) > at[0].height * .8;
  };
  /* text-wrap: pretty が効かない段落（頭文字・傍点・黒塗り・ルビを含むもの）。字間をわずかに動かして合わせる */
  const HARD = ":scope > p:has(.dropcap, .bouten, .redact, ruby)";
  const TIDY = ["data-ic", "data-ir", "data-ix", "data-iy", "data-tk"];
  function untidy(box){ box.querySelectorAll("[data-ic], [data-tk]").forEach(e => { for(const a of TIDY) e.removeAttribute(a); }); }
  /* 頭文字の大きさを字に合わせる。最後の行が 1〜2 字だけになるのを防ぐ */
  function tidy(){
    if(!S.k5 || B.vert){ untidy(B.flow); return; }
    for(const d of B.flow.querySelectorAll(":scope > p > .dropcap")){
      const c = d.textContent.trim(), f = S.dropcap !== "none" && LATIN.test(c) ? fitInitial(c) : null;
      for(const a of ["ic", "ir", "ix", "iy"]){ const v = f && f[a] ? f[a].toFixed(3) : null; if(d.getAttribute("data-" + a) !== v) v == null ? d.removeAttribute("data-" + a) : d.setAttribute("data-" + a, v); }
    }
    // 打っている間は触らない（字が動いて気になるので）。手が止まってから、まとめて量る
    if(Date.now() - (B.lastInputAt || 0) < 2500){ if(B.flow.querySelector(HARD)) requestLayout(2600); return; }
    const set = [S.w, S.mx, S.cols, S.fs, S.ls, S.lh, S.jp, S.lt, S.dropcap].join("|"), L = [];
    for(const p of B.flow.querySelectorAll(HARD)){ const key = p.innerHTML + set + p.className + (p.getAttribute("style") || ""); if(tuned.get(p) === key) continue; tuned.set(p, key); L.push(p); }
    B.flow.querySelectorAll(":scope > p[data-tk]").forEach(p => { if(!p.matches(".flow > :has(.dropcap, .bouten, .redact, ruby)")) p.removeAttribute("data-tk"); });
    if(!L.length) return;
    L.forEach(p => p.removeAttribute("data-tk")); let left = L.filter(lonely);
    for(const t of ["1", "2", "3", "4"]){ if(!left.length) break; left.forEach(p => p.setAttribute("data-tk", t)); left = left.filter(lonely); }
    left.forEach(p => p.removeAttribute("data-tk"));
  }

  /* ---------- 組版の一巡 ---------- */
  let layoutT = null;
  function layoutNow(){
    clearTimeout(layoutT); layoutT = null;
    if(!B.ready) return;
    geometry(); _cg = null;
    if(!B.composing){
      tidy();
      fixBreaks();
      const folded = collapseGaps();
      // 打っている最中に空行が畳まれたら、一度だけ理由を知らせる
      if(folded && Date.now() - (B.lastInputAt || 0) < 3000 && !Prefs.get("gapHint", false) && B.flow.querySelector("[data-gap]")){
        Prefs.set("gapHint", true);
        setTimeout(() => late.UI.toast("丁の頭に押し出された空行は畳んで表示します。丁の頭に間を空けたいときは、先に改丁（Ctrl+Enter）を入れてください", 7000), 50);
      }
    }
    const n = measure();
    syncSheets(n);
    runningHeads();
    Bus.emit("layout", n);
  }
  function requestLayout(ms){
    if(layoutT) clearTimeout(layoutT);
    layoutT = setTimeout(layoutNow, ms == null ? 140 : ms);
  }
  /* 打鍵のたびの軽い確認：丁が足りなければすぐ紙を足す */
  function quick(){
    if(!B.ready) return;
    if(B.cols > 1 && !B.vert) fixBreaks();     // 改丁の埋め草は打鍵のたびに合わせる（遅れると一瞬白い丁が出る）
    const n = measure();
    if(n !== B.n) syncSheets(n);
  }

  /* ---------- 表示倍率 ---------- */
  function sizeFit(){
    const z = B.z;
    const total = B.n * B.pitch - (S.gap || 44);
    B.fit.style.width = Math.ceil(S.w * z) + "px";
    B.fit.style.height = Math.ceil(total * z) + "px";
  }
  function fitZoom(){
    const mode = Prefs.get("zoomMode", "page");
    const dw = B.desk.clientWidth - 64, dh = B.desk.clientHeight - 58;
    let z = Prefs.get("zoom", 1);
    if(mode === "width") z = Math.min(1.25, dw / S.w);
    else if(mode === "page") z = Math.min(dw / S.w, dh / S.h);
    z = clamp(z || 1, .25, 4);
    setZoom(z, true);
  }
  function setZoom(z, fromFit){
    z = clamp(z, .25, 4);
    const keep = anchorScroll();
    B.z = z;
    B.el.style.transform = "scale(" + z + ")";
    document.documentElement.style.setProperty("--hz", String(1 / z));
    sizeFit();
    keep();
    if(!fromFit){ Prefs.set("zoomMode", "manual"); Prefs.set("zoom", z); }
    Bus.emit("zoom", z);
  }
  /* 倍率や組み方を変えても、見ていた場所がずれないようにする */
  function anchorScroll(){
    const d = B.desk;
    if(!d || !B.fit) return () => {};
    const z0 = B.z, fr = B.fit.getBoundingClientRect(), dr = d.getBoundingClientRect();
    const cy = (dr.top + dr.height / 2 - fr.top) / z0;
    const page = Math.floor(cy / B.pitch), within = (cy - page * B.pitch) / B.pitch;
    return () => {
      const fr2 = B.fit.getBoundingClientRect(), dr2 = d.getBoundingClientRect();
      const y = (page * B.pitch + within * B.pitch) * B.z;
      d.scrollTop += (fr2.top + y) - (dr2.top + dr2.height / 2);
    };
  }

  /* ---------- いまの丁 ---------- */
  function pageAtClientY(y){
    const fr = B.fit.getBoundingClientRect();
    return clamp(Math.floor((y - fr.top) / (B.pitch * B.z)), 0, B.n - 1);
  }
  function caretPage(){
    const s = getSelection();
    if(!s.rangeCount) return -1;
    const n = s.focusNode;
    if(!n || !(B.flow.contains(n) || inFree(n))) return -1;
    const r = s.getRangeAt(0).cloneRange(); r.collapse(false);
    let q = r.getClientRects()[0];
    if(!q){
      const el = n.nodeType === 1 ? n : n.parentElement;
      q = el && el.getBoundingClientRect();
    }
    if(!q) return -1;
    return pageAtClientY(q.top + 2);
  }
  function viewPage(){
    const d = B.desk.getBoundingClientRect();
    return pageAtClientY(d.top + d.height * .42);
  }
  function currentPage(){
    const c = caretPage();
    if(c >= 0){
      const d = B.desk.getBoundingClientRect(), fr = B.fit.getBoundingClientRect();
      const top = fr.top + c * B.pitch * B.z, bot = top + S.h * B.z;
      if(bot > d.top && top < d.bottom) return c;
    }
    return viewPage();
  }
  function updateCurrent(){
    const c = currentPage();
    if(c !== B.cur){ B.cur = c; Bus.emit("page", c); }
  }
  function scrollToPage(i, smooth){
    i = clamp(i, 0, B.n - 1);
    const fr = B.fit.getBoundingClientRect(), dr = B.desk.getBoundingClientRect();
    const y = B.desk.scrollTop + (fr.top - dr.top) + i * B.pitch * B.z - 18;
    B.desk.scrollTo({ top: y, behavior: smooth ? "smooth" : "auto" });
  }
  /* 入力位置が画面の外なら、見える所まで送る */
  function revealCaret(){
    const s = getSelection(); if(!s.rangeCount) return;
    const r = s.getRangeAt(0);
    if(!B.flow.contains(r.startContainer)) return;
    let q = r.getClientRects()[0];
    if(!q || (!q.width && !q.height)){
      const el = r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentElement;
      q = el && el.getBoundingClientRect();
    }
    if(!q) return;
    const d = B.desk.getBoundingClientRect();
    const m = 60;
    if(q.top < d.top + m || q.bottom > d.bottom - m){
      B.desk.scrollTop += (q.top + q.height / 2) - (d.top + d.height / 2);
    }
    if(q.left < d.left + m || q.right > d.right - m){
      B.desk.scrollLeft += (q.left + q.width / 2) - (d.left + d.width / 2);
    }
  }
  /* 本の座標（px、倍率なし）⇔ 画面座標 */
  function toBook(cx, cy){
    const r = B.el.getBoundingClientRect();
    return { x: (cx - r.left) / B.z, y: (cy - r.top) / B.z };
  }
  function toClient(x, y){
    const r = B.el.getBoundingClientRect();
    return { x: r.left + x * B.z, y: r.top + y * B.z };
  }
  /* 余白をクリックしたら、その丁のいちばん近い文字へ */
  function caretFromPoint(cx, cy){
    if(document.caretPositionFromPoint){
      const p = document.caretPositionFromPoint(cx, cy);
      if(p && p.offsetNode) return { node: p.offsetNode, offset: p.offset };
    }
    if(document.caretRangeFromPoint){
      const r = document.caretRangeFromPoint(cx, cy);
      if(r) return { node: r.startContainer, offset: r.startOffset };
    }
    return null;
  }
  function placeCaretNear(cx, cy){
    const p = toBook(cx, cy);
    const page = clamp(Math.floor(p.y / B.pitch), 0, B.n - 1);
    const M = B.M || S;
    const y0 = page * B.pitch + M.mt, x0 = M.mx;
    const x = clamp(p.x, x0 + 2, x0 + B.TW - 2), y = clamp(p.y, y0 + 2, y0 + B.TH - 2);
    const c = toClient(x, y);
    const hit = caretFromPoint(c.x, c.y);
    if(!hit || !B.flow.contains(hit.node)) return false;
    const r = document.createRange();
    try{ r.setStart(hit.node, hit.offset); }catch(e){ return false; }
    r.collapse(true);
    B.flow.focus({ preventScroll: true });
    const s = getSelection(); s.removeAllRanges(); s.addRange(r);
    return true;
  }

  /* ---------- 丁ごとの見出し（左の一覧用） ---------- */
  function pageDigest(){
    const out = [];
    for(let i = 0; i < B.n; i++) out.push({ text: "", fig: 0, h: "" });
    const fr = flowRect();
    const kids = B.flow.children;
    for(let i = 0; i < kids.length; i++){
      const el = kids[i];
      if(el.hasAttribute("data-gap") || el.tagName === "HR") continue;
      const qs = el.getClientRects();
      if(!qs.length) continue;
      const z = B.z;
      const pages = new Set();
      for(const q of qs){ if(q.height > 0 || q.width > 0) pages.add(clamp(Math.floor(((q.top - fr.top) / z + .5) / B.pitch), 0, B.n - 1)); }
      const txt = el.textContent.replace(/\s+/g, " ").trim();
      for(const pg of pages){
        const o = out[pg]; if(!o) continue;
        if(el.tagName === "FIGURE") o.fig++;
        if(/^H[123]$/.test(el.tagName)){ if(!o.h) o.h = txt; continue; }
        if(!o.text && txt && el.tagName !== "FIGURE") o.text = txt.slice(0, 60);
      }
    }
    for(const f of B.freeFront.children) { const p = +f.dataset.p || 0; if(out[p]) out[p].fig++; }
    for(const f of B.freeBack.children) { const p = +f.dataset.p || 0; if(out[p]) out[p].fig++; }
    B.info = out;
    return out;
  }

  /* 紙の上に置いたもの（自由配置の挿絵と置きもの）の層の中か */
  function inFree(n){ return !!n && [B.freeFront, B.freeBack, B.objFront, B.objBack].some(l => l && l.contains(n)); }
  function init(){
    B.el = $("#book"); B.flow = $("#flow"); B.sheets = $("#sheets"); B.freeBack = $("#freeBack"); B.freeFront = $("#freeFront");
    B.objBack = $("#objBack"); B.objFront = $("#objFront");
    B.over = $("#over"); B.fit = $("#fit"); B.desk = $("#desk"); B.ui = $("#ui");
    B.flow.addEventListener("compositionstart", () => { B.composing = true; });
    B.flow.addEventListener("compositionend", () => { B.composing = false; requestLayout(160); });
    // 変換の終わりが届かないまま次の操作が来たら（ブラウザが変換を取りこぼしたとき）、変換中の印を戻す。
    // 戻さないと、取り消しや組み直しが止まったままになる
    const stale = e => {
      if(!B.composing || e.isComposing || e.keyCode === 229 || /Composition/.test(e.inputType || "")) return;
      B.composing = false; requestLayout(160); Bus.emit("compositionLost");
    };
    document.addEventListener("keydown", stale, true);
    document.addEventListener("beforeinput", stale, true);
    B.flow.addEventListener("focusout", () => { if(B.composing) setTimeout(() => { if(B.composing && document.activeElement !== B.flow){ B.composing = false; Bus.emit("compositionLost"); } }, 0); });
    B.desk.addEventListener("scroll", rafOnce(() => { updateCurrent(); Bus.emit("scroll"); }), { passive: true });
    document.addEventListener("selectionchange", rafOnce(updateCurrent));
    // 机の広さが変わったら（窓・字の大きさ・左右の欄の出し入れ）、合わせ直す
    new ResizeObserver(debounce(() => { if(Prefs.get("zoomMode", "page") !== "manual") fitZoom(); Bus.emit("resize"); }, 120)).observe(B.desk);
    // 余白のクリックで、その丁の文字へ
    B.sheets.addEventListener("mousedown", e => {
      if(e.button !== 0) return;
      if(placeCaretNear(e.clientX, e.clientY)) e.preventDefault();
    });
    B.ready = true;
  }

  Object.assign(B, {
    init, varsFor, classesFor, boutenURL, applyVars, ornamentVars, applyOrnaments, applyStyle, applyTextures, geometry, posOf, measure, syncSheets,
    layoutNow, requestLayout, untidy, quick, fitZoom, setZoom, anchorScroll, currentPage, updateCurrent, scrollToPage, revealCaret,
    toBook, toClient, caretFromPoint, placeCaretNear, pageDigest, isBlankP, isBrk, caretBlock, variantOf, sideOf,
    geoFor, recipeNeedsGeo, paperFor, progAlpha, liveK, docTitle, viewClasses, flowRect, inFree, insetsFor, frameMin
  });
  return B;
})();

Object.assign(late, { Book });

export { Book };
