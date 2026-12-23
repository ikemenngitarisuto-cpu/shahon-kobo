/* =========================================================
   挿絵
   本文の中の図：figure.fig（本文の塊として並ぶ／回り込む）
   自由配置の図：.pg-free の中の figure.fig.free（紙の上の好きな位置）
========================================================= */
import { icon } from "../app/icons.js";
import { $, Bus, Prefs, h, readAsDataURL } from "../base/dom.js";
import { late } from "../base/late.js";
import { clamp, r2, rafOnce } from "../base/util.js";
import { Hist, Sel } from "../doc/history.js";
import { Edit, Fmt, MERGEABLE, mkP } from "./editing.js";
import { Book } from "../layout/book.js";
import { S } from "../parts/themes.js";

const Figures = (() => {
  const G = { sel: null, armed: false, cellIdx: 0, clip: null, drag: null };
  const WIDTHS = [15, 20, 25, 30, 33, 36, 40, 45, 50, 56, 62, 70, 80, 90, 100];
  const PLACES = ["wrap-s", "wrap-e", "al-l", "al-r"];
  const LOOKS = [["", "そのまま"], ["fx-blend", "紙になじませる"], ["fig--plate", "古びた版画"], ["fig--etch", "銅版画"], ["fig--ink", "墨一色"],
    ["fig--framed", "額装"], ["fig--vignette", "縁をぼかす（楕円）"], ["fig--soft", "縁をぼかす（四角）"], ["fig--arch", "アーチ窓"], ["fig--round", "丸窓"], ["fig--shadow", "影を落とす"]];
  G.LOOKS = LOOKS;
  const LOOK_CLS = LOOKS.map(x => x[0]).filter(Boolean);
  const isFree = f => !!f && f.classList.contains("free");
  G.isFree = isFree;
  const cells = f => f ? Array.from(f.querySelectorAll(".fcell")) : [];
  G.cells = cells;

  /* ---------- 画像を読む（大きすぎれば縮める） ---------- */
  function loadImg(src){
    return new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error("画像を読めませんでした")); im.src = src; });
  }
  function hasAlpha(ctx, w, h){
    const step = Math.max(1, Math.floor(Math.sqrt(w * h / 40000)));
    const d = ctx.getImageData(0, 0, w, h).data;
    for(let y = 0; y < h; y += step) for(let x = 0; x < w; x += step){ if(d[(y * w + x) * 4 + 3] < 250) return true; }
    return false;
  }
  async function processSrc(src, type, bytes){
    const im = await loadImg(src);
    let w = im.naturalWidth, h = im.naturalHeight;
    if(!w || !h) throw new Error("画像の大きさが分かりません");
    const maxE = Prefs.get("imgMax", 2000);
    const big = Math.max(w, h) > maxE;
    const heavy = (bytes || src.length * .75) > 1.6e6;
    if(!big && !heavy) return { src, w, h };
    if(/svg/.test(type || "") || src.startsWith("data:image/svg")) return { src, w, h };
    const sc = big ? maxE / Math.max(w, h) : 1;
    const W = Math.max(1, Math.round(w * sc)), H = Math.max(1, Math.round(h * sc));
    // 半分ずつ縮めると細部が荒れにくい
    let cur = im, cw = w, ch = h;
    while(cw / 2 > W * 1.05){
      const c = document.createElement("canvas"); c.width = Math.round(cw / 2); c.height = Math.round(ch / 2);
      const g = c.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(cur, 0, 0, c.width, c.height);
      cur = c; cw = c.width; ch = c.height;
    }
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    const g = c.getContext("2d", { willReadFrequently: true }); g.imageSmoothingQuality = "high"; g.drawImage(cur, 0, 0, W, H);
    const alpha = /png|webp|gif/.test(type || src.slice(0, 30)) && hasAlpha(g, W, H);
    let out = alpha ? c.toDataURL("image/webp", .92) : c.toDataURL("image/jpeg", .9);
    if(alpha && !out.startsWith("data:image/webp")) out = c.toDataURL("image/png");
    return { src: out, w: W, h: H };
  }
  async function processFile(file){
    const src = await readAsDataURL(file);
    return processSrc(src, file.type, file.size);
  }
  G.processFile = processFile; G.processSrc = processSrc;

  /* ---------- 図を組み立てる ---------- */
  const oriOf = (w, h) => (w / h > 1.15 ? "l" : w / h < .87 ? "p" : "s");
  const DEFAULTS = { p: { place: "wrap-s", w: 40 }, l: { place: "", w: 72 }, s: { place: "", w: 54 } };
  function defaultsFor(ori){ const d = Prefs.get("figDefaults", {}); return Object.assign({}, DEFAULTS[ori], d[ori] || {}); }
  function rememberDefaults(f){
    if(!f || isFree(f) || cells(f).length > 1) return;
    const ori = f.dataset.ori || "s";
    const d = Prefs.get("figDefaults", {});
    d[ori] = { place: placeOf(f), w: widthOf(f) };
    Prefs.set("figDefaults", d);
  }
  function makeCell(src, w, h){
    const c = h_("div", "fcell");
    const img = document.createElement("img");
    img.src = src; img.alt = ""; img.draggable = false;
    if(w && h){ img.setAttribute("width", w); img.setAttribute("height", h); c.style.setProperty("--ar", r2(w / h)); }
    c.appendChild(img);
    const lab = h_("span", "flab"); c.appendChild(lab);
    return c;
  }
  function h_(tag, cls){ const e = document.createElement(tag); if(cls) e.className = cls; return e; }
  function makeFig(list, opt){
    opt = opt || {};
    const f = document.createElement("figure");
    f.className = "fig";
    f.setAttribute("contenteditable", "false");
    const set = h_("div", "figset");
    f.appendChild(set);
    list.forEach(x => set.appendChild(makeCell(x.src, x.w, x.h)));
    const first = list[0] || { w: 1, h: 1 };
    const ori = oriOf(first.w || 1, first.h || 1);
    f.dataset.ori = ori;
    const d = defaultsFor(ori);
    const n = list.length;
    let place = opt.place != null ? opt.place : (n > 1 ? "" : d.place);
    if(place && place.startsWith("wrap") && opt.side) place = opt.side === "e" ? "wrap-e" : "wrap-s";
    if(place) f.classList.add(place);
    f.style.width = (opt.w || (n > 1 ? Math.min(100, 44 * n) : d.w)) + "%";
    const look = opt.look != null ? opt.look : Prefs.get("figLook", "fx-blend");
    if(look) f.classList.add(look);
    if(opt.caption !== false && Prefs.get("figCaption", false)) addCaption(f, "");
    return f;
  }
  G.makeFig = makeFig;
  /* 貼り付けで入ってきた図（自分の写し）を整える */
  function adopt(f){
    f.setAttribute("contenteditable", "false");
    f.querySelectorAll("img").forEach(i => { i.draggable = false; });
    const cap = f.querySelector("figcaption"); if(cap) cap.setAttribute("contenteditable", "true");
    const no = f.querySelector(".fno"); if(no) no.setAttribute("contenteditable", "false");
    normalizeFig(f);
    return f;
  }
  G.adopt = adopt;
  /* 古い形の図（figure 直下に img）も今の形へ */
  function normalizeFig(f){
    let set = f.querySelector(":scope > .figset");
    if(!set){
      set = h_("div", "figset");
      const cap = f.querySelector(":scope > figcaption");
      if(cap) f.insertBefore(set, cap); else f.appendChild(set);
    }
    Array.from(f.querySelectorAll(":scope > img")).forEach(im => { const c = h_("div", "fcell"); c.appendChild(im); set.appendChild(c); });
    set.querySelectorAll(":scope > .fcell").forEach(c => {
      const im = c.querySelector("img");
      if(im){
        im.draggable = false;
        const w = +im.getAttribute("width"), hh = +im.getAttribute("height");
        if(w && hh) c.style.setProperty("--ar", r2(w / hh));
        else if(im.naturalWidth) { im.setAttribute("width", im.naturalWidth); im.setAttribute("height", im.naturalHeight); c.style.setProperty("--ar", r2(im.naturalWidth / im.naturalHeight)); }
      }
      if(!c.querySelector(".flab")) c.appendChild(h_("span", "flab"));
    });
    f.setAttribute("contenteditable", "false");
    const cap = f.querySelector("figcaption");
    if(cap){
      cap.setAttribute("contenteditable", "true");
      let no = cap.querySelector(".fno");
      if(!no){ no = h_("span", "fno"); cap.insertBefore(no, cap.firstChild); }
      no.setAttribute("contenteditable", "false");
    }
    if(!f.dataset.ori){ const im = f.querySelector("img"); const w = im && +im.getAttribute("width"), hh = im && +im.getAttribute("height"); f.dataset.ori = (w && hh) ? oriOf(w, hh) : "s"; }
    labelFig(f);
    return f;
  }
  G.normalizeFig = normalizeFig;
  function labelFig(f){
    const on = f.classList.contains("fs-lab");
    const abc = "abcdefghij";
    cells(f).forEach((c, i) => { const l = c.querySelector(".flab"); if(l) l.textContent = on ? "(" + (abc[i] || "?") + ")" : ""; });
  }
  G.labelFig = labelFig;
  function addCaption(f, text){
    let cap = f.querySelector("figcaption");
    if(cap) return cap;
    cap = document.createElement("figcaption");
    cap.setAttribute("contenteditable", "true");
    const no = h_("span", "fno"); no.setAttribute("contenteditable", "false"); cap.appendChild(no);
    cap.appendChild(document.createTextNode(text || ""));
    f.appendChild(cap);
    return cap;
  }
  /* 図番号（本文の図も自由配置の図も、丁と位置の順に） */
  function renumber(){
    const figs = [];
    const fr = Book.flowRect();
    for(const f of Book.flow.querySelectorAll(":scope > figure.fig")){ const p = Book.posOf(f, fr); figs.push([p.page, p.off, f]); }
    for(const f of [...Book.freeBack.children, ...Book.freeFront.children]) figs.push([+f.dataset.p || 0, (+f.dataset.fy || 0) / 100 * S.h - (Book.M || S).mt, f]);
    figs.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    let n = 0;
    const pre = S.figPrefix == null ? "図" : S.figPrefix;
    for(const [, , f] of figs){
      let no = f.querySelector("figcaption .fno");
      if(!no){
        const cap = f.querySelector("figcaption");
        if(!cap) continue;
        Hist.suspend(() => { no = h_("span", "fno"); no.setAttribute("contenteditable", "false"); cap.insertBefore(no, cap.firstChild); });
      }
      const t = f.dataset.no === "off" ? "" : pre + (++n);
      if(no.textContent !== t) Hist.suspend(() => { no.textContent = t; });
    }
  }
  G.renumber = renumber;

  /* ---------- 置き方 ---------- */
  function placeOf(f){ for(const p of PLACES) if(f.classList.contains(p)) return p; return isFree(f) ? "free" : ""; }
  function widthOf(f){
    if(isFree(f)) return +f.dataset.fw || 30;
    return parseFloat(f.style.width) || 56;
  }
  G.placeOf = placeOf; G.widthOf = widthOf;
  function setPlace(f, place){
    if(!f) return;
    Hist.commit();
    if(place === "free"){ toFree(f); after(f); return; }
    if(isFree(f)){ toFlow(f, place); after(f); return; }
    PLACES.forEach(p => f.classList.remove(p));
    if(place) f.classList.add(place);
    rememberDefaults(f);
    after(f);
  }
  function setWidth(f, w){
    if(!f) return;
    w = clamp(Math.round(w), 8, 100);
    if(isFree(f)){ f.dataset.fw = r2(w); applyFree(f); }
    else { f.style.width = w + "%"; rememberDefaults(f); }
    after(f);
  }
  function stepWidth(f, dir){
    const w = widthOf(f);
    let i = WIDTHS.findIndex(x => x >= w - .5);
    if(i < 0) i = WIDTHS.length - 1;
    i = dir > 0 ? (WIDTHS[i] > w + .5 ? i : i + 1) : i - 1;
    Hist.commit();
    setWidth(f, WIDTHS[clamp(i, 0, WIDTHS.length - 1)]);
    setTimeout(() => checkPushed(f), 80);
  }
  function setLook(f, cls){
    if(!f) return;
    Hist.commit();
    LOOK_CLS.forEach(c => f.classList.remove(c));
    if(cls) f.classList.add(cls);
    Prefs.set("figLook", cls);
    after(f);
  }
  function lookOf(f){ return LOOK_CLS.find(c => f.classList.contains(c)) || ""; }
  G.lookOf = lookOf;
  function toggleCaption(f, focus){
    if(!f) return;
    Hist.commit();
    const cap = f.querySelector("figcaption");
    if(cap){ cap.remove(); Prefs.set("figCaption", false); }
    else { const c = addCaption(f, ""); Prefs.set("figCaption", true); if(focus !== false) focusCaption(c); }
    renumber();
    after(f);
  }
  function focusCaption(cap){
    cap.focus({ preventScroll: true });
    const r = document.createRange(); r.selectNodeContents(cap); r.collapse(false);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r);
  }
  G.focusCaption = focusCaption;
  function toggleNumber(f){
    if(!f) return;
    Hist.commit();
    if(!f.querySelector("figcaption")) addCaption(f, "");
    if(f.dataset.no === "off") delete f.dataset.no; else f.dataset.no = "off";
    renumber();
    after(f);
  }

  /* ---------- 自由配置 ---------- */
  function applyFree(f){
    const p = +f.dataset.p || 0, fx = +f.dataset.fx || 0, fy = +f.dataset.fy || 0, fw = +f.dataset.fw || 30, rot = +f.dataset.frot || 0;
    f.style.left = r2(fx / 100 * S.w) + "px";
    f.style.top = r2(p * Book.pitch + fy / 100 * S.h) + "px";
    f.style.width = r2(fw / 100 * S.w) + "px";
    f.style.transform = rot ? "rotate(" + r2(rot) + "deg)" : "";
    if(document.body.classList.contains("dragging")) Bus.emit("objmove", f);
  }
  G.applyFree = applyFree;
  function relayoutFree(){
    Book.geometry();
    for(const f of [...Book.freeBack.children, ...Book.freeFront.children]) applyFree(f);
    syncBox();
  }
  G.relayoutFree = relayoutFree;
  function maxPage(){
    let m = -1;
    for(const f of [...Book.freeBack.children, ...Book.freeFront.children]) m = Math.max(m, +f.dataset.p || 0);
    return m;
  }
  G.maxPage = maxPage;
  function toFree(f, at){
    const z = Book.z, br = Book.el.getBoundingClientRect(), fr = f.getBoundingClientRect();
    let x = (fr.left - br.left) / z, y = (fr.top - br.top) / z;
    const w = fr.width / z;
    if(at){ x = at.x - w / 2; y = at.y - (fr.height / z) / 2; }
    const page = clamp(Math.floor((y + (fr.height / z) / 2) / Book.pitch), 0, Book.n - 1);
    const py = y - page * Book.pitch;
    PLACES.forEach(p => f.classList.remove(p));
    f.classList.add("free");
    f.dataset.p = page;
    f.dataset.fx = r2(clamp(x / S.w * 100, -20, 110));
    f.dataset.fy = r2(clamp(py / S.h * 100, -20, 110));
    f.dataset.fw = r2(clamp(w / S.w * 100, 5, 100));
    if(f.dataset.frot == null) f.dataset.frot = "0";
    f.style.width = "";
    const wasFlow = f.parentNode === Book.flow;
    const nx = f.nextElementSibling;
    Book.freeFront.appendChild(f);
    applyFree(f);
    if(wasFlow && nx && Book.isBlankP(nx) && nx.dataset.auto) nx.remove();
    Edit.normalizeFlow();
  }
  function toFlow(f, place){
    const page = +f.dataset.p || 0;
    const w = Math.round((+f.dataset.fw || 30) * S.w / Math.max(1, Book.TW));
    f.classList.remove("free");
    ["p", "fx", "fy", "fw", "frot", "z"].forEach(k => delete f.dataset[k]);
    f.style.left = ""; f.style.top = ""; f.style.transform = "";
    f.style.width = clamp(w, 15, 100) + "%";
    PLACES.forEach(p => f.classList.remove(p));
    if(place && place !== "free") f.classList.add(place);
    // その丁の頭あたりへ
    const ref = firstBlockOnPage(page);
    if(ref) ref.before(f); else Book.flow.appendChild(f);
    Edit.normalizeFlow();
  }
  function firstBlockOnPage(page){
    const fr = Book.flowRect();
    for(const el of Book.flow.children){
      if(el.hasAttribute("data-gap")) continue;
      const p = Book.posOf(el, fr);
      if(p.page >= page) return el;
    }
    return null;
  }
  function setLayer(f, back){
    if(!isFree(f)) return;
    Hist.commit();
    (back ? Book.freeBack : Book.freeFront).appendChild(f);
    if(back) f.dataset.z = "back"; else delete f.dataset.z;
    after(f);
    if(back) late.UI.toast("背面へ送りました（Alt＋クリックで選べます）");
  }
  function setRot(f, deg){
    if(!isFree(f)) return;
    f.dataset.frot = r2(((deg % 360) + 540) % 360 - 180);
    applyFree(f); syncBox();
  }

  /* ---------- 選ぶ ---------- */
  function select(f, opt){
    opt = opt || {};
    if(!f){ deselect(); return; }
    if(G.sel !== f){ G.cellIdx = 0; }
    G.sel = f;
    G.armed = !!opt.armed ? false : true;       // BackSpace で選んだときは、キーを離すまで消さない
    G.fromBS = !!opt.armed;
    if(opt.cell != null) G.cellIdx = opt.cell;
    // 本文の図なら、文字の入力位置を図の後ろへ（そのまま打てば続きが書ける）
    if(!opt.keepCaret && !isFree(f) && f.parentNode === Book.flow && !editingCaption()){
      let nx = f.nextElementSibling;
      if(nx && MERGEABLE.test(nx.tagName)){ try{ Book.flow.focus({ preventScroll: true }); const r = document.createRange(); r.setStart(nx, 0); r.collapse(true); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }catch(e){} }
    } else if(isFree(f) && !editingCaption()){
      const s = getSelection(); if(s.rangeCount && Book.flow.contains(s.anchorNode)) {/* 本文の入力位置はそのまま */}
    }
    syncBox();
    Bus.emit("figure", f);
  }
  function deselect(){
    if(!G.sel) return;
    G.sel = null; G.armed = false; G.fromBS = false;
    syncBox();
    Bus.emit("figure", null);
  }
  G.select = select; G.deselect = deselect;
  G.selected = () => (G.sel && G.sel.isConnected ? G.sel : null);
  G.selectedCell = () => G.cellIdx || 0;
  function editingCaption(){
    const a = document.activeElement;
    return !!(a && a.tagName === "FIGCAPTION");
  }
  G.editingCaption = editingCaption;
  G.leaveCaption = cap => {
    const f = cap.closest("figure");
    if(f && f.parentNode === Book.flow){ Edit.placeAfter(f); }
    else { cap.blur(); }
    if(f) select(f, { keepCaret: true });
  };

  /* ---------- 選択枠と道具棚 ---------- */
  let box = null, bar = null;
  function buildUI(){
    box = h("div", { class: "selbox", id: "selbox" },
      h("div", { class: "fh fh-nw", "data-h": "nw" }), h("div", { class: "fh fh-ne", "data-h": "ne" }),
      h("div", { class: "fh fh-sw", "data-h": "sw" }), h("div", { class: "fh fh-se", "data-h": "se" }),
      h("div", { class: "fh fh-rot", "data-h": "rot", title: "回転（Shiftで15°ずつ）" }));
    bar = h("div", { class: "figbar", id: "figbar" });
    Book.ui.appendChild(box); Book.ui.appendChild(bar);
    box.addEventListener("mousedown", onHandleDown);
    bar.addEventListener("mousedown", e => { if(e.target.closest("button,select,input")) e.preventDefault(); });
    Book.ui.appendChild(h("div", { class: "dropline", id: "dropline" }, h("span", { class: "dl-lab" })));
    Book.ui.appendChild(h("div", { class: "dropzone", id: "dropzone" }, h("span", { class: "dz-lab" })));
    Book.ui.appendChild(h("div", { class: "dropghost", id: "dropghost" }));
  }
  function btn(ic, title, fn, on, cls){
    const b = h("button", { class: "fb" + (on ? " on" : "") + (cls ? " " + cls : ""), title, html: ic.startsWith("<") ? ic : icon(ic, 17) });
    b.addEventListener("click", e => { e.preventDefault(); fn(e); });
    return b;
  }
  function paintBar(){
    const f = G.selected();
    bar.innerHTML = "";
    if(!f) return;
    if(f.dataset.oid){
      late.Objs.paintBar(f, bar, btn);
      bar.append(h("span", { class: "fsep" }), btn("rotate", "回転をもどす", () => { const o = late.Objs.byId(f.dataset.oid); if(o) late.Objs.change(o, x => { x.rot = 0; }); }));
      return;
    }
    const pl = placeOf(f), free = isFree(f), multi = cells(f).length > 1;
    const sep = () => h("span", { class: "fsep" });
    if(!free){
      bar.append(
        btn("wrapL", "左に置いて文字を回り込ませる", () => setPlace(f, "wrap-s"), pl === "wrap-s"),
        btn("wrapR", "右に置いて文字を回り込ませる", () => setPlace(f, "wrap-e"), pl === "wrap-e"),
        sep(),
        btn("figL", "左寄せ（回り込みなし）", () => setPlace(f, "al-l"), pl === "al-l"),
        btn("figC", "中央（回り込みなし）", () => setPlace(f, ""), pl === ""),
        btn("figR", "右寄せ（回り込みなし）", () => setPlace(f, "al-r"), pl === "al-r"),
        sep(),
        btn("free", "自由配置（文字と関係なく紙の上に置く）", () => setPlace(f, "free"))
      );
    } else {
      bar.append(
        btn("figC", "本文の流れに戻す", () => setPlace(f, "")),
        btn(f.parentNode === Book.freeBack ? "front" : "back", f.parentNode === Book.freeBack ? "文字より前へ" : "文字の後ろへ", () => setLayer(f, f.parentNode !== Book.freeBack)),
        btn("rotate", "回転をもどす", () => { Hist.commit(); setRot(f, 0); after(f); })
      );
    }
    bar.append(sep(),
      btn("sizeDn", "小さく", () => stepWidth(f, -1)),
      h("span", { class: "fval", text: Math.round(widthOf(f)) + "%" }),
      btn("sizeUp", "大きく", () => stepWidth(f, 1)),
      sep(),
      btn("caption", "説明文をつける・外す", () => toggleCaption(f), !!f.querySelector("figcaption")),
      btn("number", "図番号をつける・外す", () => toggleNumber(f), !!f.querySelector("figcaption") && f.dataset.no !== "off"),
      sep(),
      btn("addPanel", "隣にもう一枚並べる", () => pickFiles(files => addPanels(f, files), true)),
      btn("replace", multi ? "選んだ一枚を差し替える" : "画像を差し替える", () => pickFiles(files => replaceImage(f, files[0], G.cellIdx))),
      btn("trash", "削除（Delete）", () => remove(f), false, "danger")
    );
  }
  G.paintBar = paintBar;
  function syncBox(){
    if(!box) return;
    const f = G.selected();
    const dl = $("#dropline");
    if(!f){ box.style.display = "none"; bar.style.display = "none"; return; }
    const z = Book.z, fitR = Book.fit.getBoundingClientRect();
    let x, y, w, hh, rot = 0;
    if(isFree(f)){
      x = f.offsetLeft * z; y = f.offsetTop * z; w = f.offsetWidth * z; hh = f.offsetHeight * z; rot = +f.dataset.frot || 0;
    } else {
      const q = f.getBoundingClientRect();
      x = q.left - fitR.left; y = q.top - fitR.top; w = q.width; hh = q.height;
    }
    box.style.display = "block";
    box.style.left = x + "px"; box.style.top = y + "px"; box.style.width = w + "px"; box.style.height = hh + "px";
    box.style.transform = rot ? "rotate(" + rot + "deg)" : "";
    box.classList.toggle("free", isFree(f));
    box.classList.toggle("armed", !G.armed);
    if(!bar.childNodes.length || bar._for !== f || bar._stamp !== stampOf(f)){ paintBar(); bar._for = f; bar._stamp = stampOf(f); }
    bar.style.display = "flex";
    // 道具棚は図の上、はみ出すなら下
    const deskR = Book.desk.getBoundingClientRect();
    const u = late.UI.scale(), bw = bar.offsetWidth * u, bh = bar.offsetHeight * u;
    // 自由配置の図は上に回転のつまみがあるので、道具棚はもう少し上へ
    const lift = isFree(f) ? 48 : 12;
    let bx = x + w / 2 - bw / 2, by = y - bh - lift;
    const topLimit = deskR.top - fitR.top + 6;
    if(by < topLimit) by = y + hh + 14;
    if(by + bh > deskR.bottom - fitR.top - 6 && y - bh - lift > topLimit) by = y - bh - lift;
    if(by + bh > deskR.bottom - fitR.top - 6) by = Math.max(topLimit, deskR.bottom - fitR.top - bh - 6);
    const minX = deskR.left - fitR.left + 6, maxX = deskR.right - fitR.left - bw - 6;
    bx = clamp(bx, minX, Math.max(minX, maxX));
    bar.style.left = bx + "px"; bar.style.top = by + "px";
    void dl;
  }
  function stampOf(f){ return f.className + "|" + (f.style.width || f.dataset.fw) + "|" + (f.querySelector("figcaption") ? 1 : 0) + (f.dataset.no || "") + "|" + (f.parentNode && f.parentNode.id); }
  G.syncBox = rafOnce(syncBox);

  /* ---------- つまみ：拡大縮小・回転 ---------- */
  function onHandleDown(e){
    const hd = e.target.closest(".fh"); const f = G.selected();
    if(!hd || !f || e.button !== 0) return;
    e.preventDefault(); e.stopPropagation();
    Hist.commit();
    const kind = hd.dataset.h, z = Book.z;
    const fr = f.getBoundingClientRect();
    const cx = fr.left + fr.width / 2, cy = fr.top + fr.height / 2;
    const startW = isFree(f) ? f.offsetWidth : f.getBoundingClientRect().width / z;
    const d0 = Math.hypot(e.clientX - cx, e.clientY - cy);
    const a0 = Math.atan2(e.clientY - cy, e.clientX - cx), r0 = +f.dataset.frot || 0;
    const base = isFree(f) ? S.w : Book.TW;
    document.body.classList.add("dragging");
    const saved = { fw: f.dataset.fw, fx: f.dataset.fx, fy: f.dataset.fy, frot: f.dataset.frot, width: f.style.width };
    let cancelled = false;
    const cancel = ev => {
      if(ev.button !== 2) return;
      ev.preventDefault(); ev.stopPropagation();
      cancelled = true;
      if(isFree(f)){ for(const k2 of ["fw", "fx", "fy", "frot"]) if(saved[k2] != null) f.dataset[k2] = saved[k2]; applyFree(f); }
      else f.style.width = saved.width;
      syncBox();
      up();
      const noMenu = e2 => { e2.preventDefault(); document.removeEventListener("contextmenu", noMenu, true); };
      document.addEventListener("contextmenu", noMenu, true);
    };
    document.addEventListener("mousedown", cancel, true);
    const move = ev => {
      if(kind === "rot"){
        let deg = r0 + (Math.atan2(ev.clientY - cy, ev.clientX - cx) - a0) * 180 / Math.PI;
        if(ev.shiftKey) deg = Math.round(deg / 15) * 15;
        setRot(f, deg);
        return;
      }
      let k;
      if(isFree(f)) k = Math.hypot(ev.clientX - cx, ev.clientY - cy) / Math.max(1, d0);
      else {
        // 本文の図は横方向のつまみで幅を変える（左右どちらでも）
        const dx = (kind === "ne" || kind === "se") ? ev.clientX - e.clientX : e.clientX - ev.clientX;
        const mult = placeOf(f) === "" ? 2 : 1;
        k = (startW * z + dx * mult) / (startW * z);
      }
      const nw = clamp(startW * k / base * 100, 6, 100);
      if(isFree(f)){
        // 中心を保って大きさを変える
        const oldW = f.offsetWidth, oldH = f.offsetHeight;
        f.dataset.fw = r2(nw); applyFree(f);
        const dW = f.offsetWidth - oldW, dH = f.offsetHeight - oldH;
        f.dataset.fx = r2((+f.dataset.fx) - dW / 2 / S.w * 100);
        f.dataset.fy = r2((+f.dataset.fy) - dH / 2 / S.h * 100);
        applyFree(f);
      } else f.style.width = Math.round(nw) + "%";
      syncBox();
      bar._stamp = "";
    };
    const up = () => {
      document.removeEventListener("mousemove", move); document.removeEventListener("mouseup", up);
      document.removeEventListener("mousedown", cancel, true);
      document.body.classList.remove("dragging");
      if(cancelled){ Bus.emit("objdrop", f); late.UI.toast("変えるのをやめました"); return; }
      if(!f.dataset.oid) rememberDefaults(f);
      after(f); Bus.emit("objdrop", f);
      setTimeout(() => checkPushed(f), 80);
    };
    document.addEventListener("mousemove", move); document.addEventListener("mouseup", up);
  }

  /* ---------- どこに落とすか ---------- */
  function textAreaHit(cx, cy){
    const p = Book.toBook(cx, cy);
    const page = Math.floor(p.y / Book.pitch);
    if(page < 0 || page >= Book.n) return null;
    const ly = p.y - page * Book.pitch;
    const inPage = p.x >= 0 && p.x <= S.w && ly >= 0 && ly <= S.h;
    if(!inPage) return { page, inPage: false, p };
    const M = Book.M || S;
    const inText = p.x >= M.mx - 4 && p.x <= S.w - M.mx + 4 && ly >= M.mt - 4 && ly <= S.h - M.mb + 4;
    return { page, inPage: true, inText, p, lx: p.x, ly };
  }
  /* 段落の境目のうち、指した所にいちばん近いもの */
  function nearestGap(cx, cy, exclude){
    const f = Book.flow, z = Book.z;
    const hit = textAreaHit(cx, cy);
    if(!hit || !hit.inPage) return null;
    // 指した丁の版面の中へ寄せて、そこにある段落を探す
    const M = Book.M || S;
    const x = clamp(hit.p.x, M.mx + 2, S.w - M.mx - 2), y = clamp(hit.p.y, hit.page * Book.pitch + M.mt + 2, hit.page * Book.pitch + S.h - M.mb - 2);
    const c = Book.toClient(x, y);
    let blk = null;
    const els = document.elementsFromPoint(c.x, c.y);
    for(const el of els){ const b = Sel.topBlock(el); if(b && b !== exclude){ blk = b; break; } }
    if(!blk){ const cp = Book.caretFromPoint(c.x, c.y); if(cp) blk = Sel.topBlock(cp.node); }
    const kids = Array.from(f.children).filter(k => k !== exclude && !k.hasAttribute("data-gap"));
    if(!kids.length) return { ref: null, before: false, page: hit.page };
    let i = blk ? kids.indexOf(blk) : -1;
    if(i < 0){
      // 見つからなければ、その丁の最後の段落
      const fr = Book.flowRect();
      i = 0;
      for(let j = 0; j < kids.length; j++){ const p = Book.posOf(kids[j], fr); if(p.page <= hit.page) i = j; else break; }
    }
    const fr = f.getBoundingClientRect();
    let best = null;
    for(let j = Math.max(0, i - 3); j <= Math.min(kids.length - 1, i + 3); j++){
      const el = kids[j], qs = Array.from(el.getClientRects()).filter(q => q.height > 0 || el.tagName === "HR");
      if(!qs.length) continue;
      const q0 = qs[0], q1 = qs[qs.length - 1];
      for(const [q, before] of [[q0, true], [q1, false]]){
        const by = before ? q.top : q.bottom;
        const pg = Math.floor(((by - fr.top) / z + (before ? .5 : -.5)) / Book.pitch);
        if(pg !== hit.page) continue;
        const d = Math.abs(by - cy) + ((cx < q.left - 12 || cx > q.right + 12) ? 1e4 : 0);
        if(!best || d < best.d) best = { d, ref: el, before, y: by, left: q.left, right: q.right };
      }
    }
    if(!best) return { ref: kids[i], before: false, page: hit.page };
    best.page = hit.page;
    return best;
  }
  function showLine(gap, label){
    const dl = $("#dropline");
    if(!gap || gap.y == null){ dl.style.display = "none"; return; }
    const fitR = Book.fit.getBoundingClientRect();
    const colL = Math.min(gap.left, Book.flow.getBoundingClientRect().left + 0);
    const fr = Book.flow.getBoundingClientRect();
    let left = gap.left, width = gap.right - gap.left;
    if(Book.cols === 1){ left = fr.left; width = fr.width; }
    void colL;
    dl.style.display = "block";
    dl.style.left = (left - fitR.left) + "px"; dl.style.width = width + "px";
    dl.style.top = (gap.y - fitR.top) + "px";
    dl.querySelector(".dl-lab").textContent = label || "";
  }
  function showZone(el, kind){
    const dz = $("#dropzone");
    if(!el){ dz.style.display = "none"; return; }
    const fitR = Book.fit.getBoundingClientRect(), q = el.getBoundingClientRect();
    dz.style.display = "block";
    dz.className = "dropzone " + kind;
    dz.style.left = (q.left - fitR.left) + "px"; dz.style.top = (q.top - fitR.top) + "px";
    dz.style.width = q.width + "px"; dz.style.height = q.height + "px";
    dz.querySelector(".dz-lab").textContent = kind === "replace" ? "差し替える" : kind === "before" ? "左に並べる" : "右に並べる";
  }
  function showGhost(cx, cy, wPct){
    const g = $("#dropghost");
    if(cx == null){ g.style.display = "none"; return; }
    const fitR = Book.fit.getBoundingClientRect(), w = (wPct || 34) / 100 * S.w * Book.z;
    g.style.display = "block"; g.style.width = w + "px"; g.style.height = w * .75 + "px";
    g.style.left = (cx - fitR.left - w / 2) + "px"; g.style.top = (cy - fitR.top - w * .375) + "px";
  }
  function clearDrop(){ showLine(null); showZone(null); showGhost(null); }
  function figAtPoint(cx, cy, exclude){
    for(const el of document.elementsFromPoint(cx, cy)){
      const f = el.closest && el.closest("figure.fig");
      if(f && f !== exclude && (Book.flow.contains(f) || Book.inFree(f))) return f;
    }
    return null;
  }
  /* 外から画像を落とすときの行き先 */
  function dropTarget(e){
    const cx = e.clientX, cy = e.clientY;
    const f = figAtPoint(cx, cy);
    if(f && !e.shiftKey){
      const q = f.getBoundingClientRect();
      const t = (cx - q.left) / Math.max(1, q.width);
      const kind = t < .2 ? "before" : t > .8 ? "after" : "replace";
      const ci = cells(f).findIndex(c => { const r = c.getBoundingClientRect(); return cx >= r.left && cx <= r.right; });
      return { type: "fig", fig: f, kind, cell: Math.max(0, ci) };
    }
    const hit = textAreaHit(cx, cy);
    if(!hit || !hit.inPage) return null;
    if(!hit.inText || e.shiftKey){ return { type: "free", page: hit.page, p: hit.p }; }
    const gap = nearestGap(cx, cy, null);
    if(!gap) return null;
    const side = (cx - Book.flow.getBoundingClientRect().left) < Book.flow.getBoundingClientRect().width / 2 ? "s" : "e";
    return { type: "flow", gap, side };
  }
  function paintDrop(t){
    clearDrop();
    if(!t) return;
    if(t.type === "fig") showZone(t.fig, t.kind);
    else if(t.type === "free"){ const c = Book.toClient(t.p.x, t.p.y); showGhost(c.x, c.y, 34); }
    else showLine(t.gap, "ここに入れる");
  }

  /* ---------- 差し込み ---------- */
  async function toSources(files){
    const out = [];
    late.UI.busy(true, "挿絵を読み込んでいます…");
    try{
      for(const fl of files){
        try{ out.push(await processFile(fl)); }catch(err){ late.UI.toast(err.message || "読めない画像がありました"); }
      }
    } finally { late.UI.busy(false); }
    return out;
  }
  function placeFigAtGap(fig, gap){
    if(!gap || !gap.ref){ const tail = Book.flow.lastElementChild; if(tail && Book.isBlankP(tail)) tail.before(fig); else Book.flow.appendChild(fig); }
    else if(gap.before) gap.ref.before(fig); else gap.ref.after(fig);
    // 回り込みの図の後ろには書ける段落を
    const nx = fig.nextElementSibling;
    if(!nx || !MERGEABLE.test(nx.tagName)){ const p = mkP(); fig.after(p); }
  }
  async function insertFiles(files, opt){
    files = Array.from(files || []).filter(f => /^image\//.test(f.type));
    if(!files.length) return [];
    const list = await toSources(files);
    return insertSources(list, opt);
  }
  G.insertFiles = insertFiles;
  async function insertSources(list, opt){
    opt = opt || {};
    list = await Promise.all(list.map(async x => (typeof x === "string") ? processSrc(x) : (x.w ? x : processSrc(x.src))));
    if(!list.length) return [];
    Hist.commit();
    const made = [];
    if(opt.free){
      for(const x of list){
        const f = makeFig([x], { place: "", w: 34, caption: false });
        f.classList.add("free");
        const w = opt.w || 34;
        const hPx = (w / 100 * S.w) * x.h / x.w;
        f.dataset.p = opt.page || 0;
        f.dataset.fw = w;
        // 落とした所を中心に、紙からはみ出さないように置く
        f.dataset.fx = r2(clamp((opt.p.x - w / 100 * S.w / 2) / S.w * 100, 0, Math.max(0, 100 - w)));
        f.dataset.fy = r2(clamp((opt.p.y - (opt.page || 0) * Book.pitch - hPx / 2) / S.h * 100, 0, Math.max(0, 100 - hPx / S.h * 100)));
        f.dataset.frot = "0";
        (opt.back ? Book.freeBack : Book.freeFront).appendChild(f);
        applyFree(f);
        made.push(f);
        opt.p = { x: opt.p.x + 16, y: opt.p.y + 16 };
      }
    } else {
      for(const x of list){
        const f = makeFig([x], { side: opt.side });
        if(opt.gap){ placeFigAtGap(f, opt.gap); opt.gap = { ref: f, before: false }; }
        else {
          Fmt.focusFlow();
          if(!Sel.inFlow()){ const pg = Book.cur; const ref = firstBlockOnPage(pg + 1); if(ref) ref.before(f); else Book.flow.appendChild(f); }
          else Edit.insertBlocks([f], { merge: false, split: false });
          const nx = f.nextElementSibling; if(!nx || !MERGEABLE.test(nx.tagName)) f.after(mkP());
        }
        made.push(f);
      }
    }
    Edit.normalizeFlow();
    renumber();
    Book.layoutNow();
    Hist.commit();
    const last = made[made.length - 1];
    if(last){
      select(last);
      if(!opt.free) setTimeout(() => checkPushed(last), 120);
      // 入れた図が見えるように
      const q = last.getBoundingClientRect(), d = Book.desk.getBoundingClientRect();
      if(q.bottom > d.bottom || q.top < d.top) last.scrollIntoView({ block: "center", behavior: "smooth" });
      if(!Prefs.get("figHintShown", false)){ Prefs.set("figHintShown", true); late.UI.toast("図の上の道具で、置き方・大きさ・説明文を変えられます"); }
    }
    Bus.emit("dirty");
    return made;
  }
  G.insertSources = insertSources;
  async function addPanels(f, files){
    const list = await toSources(Array.from(files));
    if(!list.length) return;
    Hist.commit();
    const set = f.querySelector(".figset");
    list.forEach(x => set.appendChild(makeCell(x.src, x.w, x.h)));
    const n = cells(f).length;
    if(!isFree(f)){
      if(f.classList.contains("wrap-s") || f.classList.contains("wrap-e")) { f.classList.remove("wrap-s", "wrap-e"); }
      f.style.width = Math.min(100, Math.max(widthOf(f), 44 * n)) + "%";
    } else { f.dataset.fw = r2(Math.min(100, (+f.dataset.fw || 30) * n / Math.max(1, n - list.length))); applyFree(f); }
    labelFig(f);
    after(f);
    late.UI.toast(n + "枚を一つの図にまとめました");
  }
  G.addPanels = addPanels;
  async function addPanelAt(f, src, before){
    Hist.commit();
    const c = makeCell(src.src, src.w, src.h);
    const set = f.querySelector(".figset");
    if(before) set.insertBefore(c, set.firstChild); else set.appendChild(c);
    const n = cells(f).length;
    if(!isFree(f)){ f.classList.remove("wrap-s", "wrap-e"); f.style.width = Math.min(100, Math.max(widthOf(f), 44 * n)) + "%"; }
    labelFig(f);
    after(f);
  }
  async function replaceImage(f, file, ci){
    if(!f || !file) return;
    let x;
    try{ x = (typeof file === "string") ? await processSrc(file) : (file.src ? file : await processFile(file)); }
    catch(err){ late.UI.toast(err.message); return; }
    Hist.commit();
    const cs = cells(f), c = cs[clamp(ci || 0, 0, cs.length - 1)];
    const img = c.querySelector("img");
    img.src = x.src; img.setAttribute("width", x.w); img.setAttribute("height", x.h);
    c.style.setProperty("--ar", r2(x.w / x.h));
    if(cs.length === 1) f.dataset.ori = oriOf(x.w, x.h);
    after(f);
    late.UI.toast("差し替えました（Ctrl+Z で戻せます）");
  }
  G.replaceImage = replaceImage;
  function remove(f){
    if(!f) return;
    if(f.dataset.oid){ late.Objs.remove(f.dataset.oid); return; }
    Hist.commit();
    const flow = f.parentNode === Book.flow;
    let caretTo = null;
    if(flow){ caretTo = f.nextElementSibling || f.previousElementSibling; }
    deselect();
    f.remove();
    Edit.normalizeFlow();
    if(caretTo && caretTo.isConnected && MERGEABLE.test(caretTo.tagName)) Sel.set(caretTo, 0);
    renumber();
    Book.layoutNow();
    Hist.commit();
    Bus.emit("dirty");
  }
  G.remove = remove;
  function removePanel(f, ci){
    const cs = cells(f); if(cs.length <= 1){ remove(f); return; }
    Hist.commit(); cs[clamp(ci, 0, cs.length - 1)].remove(); labelFig(f); after(f);
  }
  G.removePanel = removePanel;

  /* ファイルを選ばせる */
  let picker = null;
  function pickFiles(cb, multiple){
    if(!picker){ picker = h("input", { type: "file", accept: "image/*", style: "display:none" }); document.body.appendChild(picker); }
    picker.multiple = !!multiple;
    picker.onchange = () => { const fs = Array.from(picker.files || []); picker.value = ""; if(fs.length) cb(fs); };
    picker.click();
  }
  G.pickFiles = pickFiles;

  /* ---------- 写す・貼る ---------- */
  function copyFig(f, cut){
    const c = f.cloneNode(true);
    G.clip = { html: c.outerHTML, free: isFree(f) };
    try{
      const html = '<div data-grimoire-fig="1">' + c.outerHTML + "</div>";
      if(navigator.clipboard && window.ClipboardItem){
        navigator.clipboard.write([new ClipboardItem({ "text/html": new Blob([html], { type: "text/html" }), "text/plain": new Blob(["[挿絵]"], { type: "text/plain" }) })]).catch(() => {});
      }
    }catch(e){}
    if(cut) remove(f);
    late.UI.toast(cut ? "図を切り取りました" : "図を写しました（Ctrl+V で貼れます）");
  }
  function pasteFigureHTML(html){
    const tpl = document.createElement("template"); tpl.innerHTML = html;
    const src = tpl.content.querySelector("figure.fig");
    if(!src) return;
    placeCopy(src);
  }
  G.pasteFigureHTML = pasteFigureHTML;
  function placeCopy(src){
    Hist.commit();
    const f = adopt(src.cloneNode(true));
    if(isFree(f)){
      f.dataset.p = Book.cur;
      f.dataset.fx = r2((+f.dataset.fx || 10) + 3); f.dataset.fy = r2((+f.dataset.fy || 10) + 3);
      (f.dataset.z === "back" ? Book.freeBack : Book.freeFront).appendChild(f);
      applyFree(f);
    } else {
      Fmt.focusFlow();
      Edit.insertBlocks([f], { merge: false, split: false });
    }
    Edit.normalizeFlow(); renumber(); Book.layoutNow(); Hist.commit();
    select(f);
  }

  /* 図が今の丁の残りに収まらず、次の丁へ送られたら知らせる */
  let pushedWarnAt = 0;
  function checkPushed(f){
    if(!f || isFree(f) || f.parentNode !== Book.flow) return;
    Book.layoutNow();
    const prev = f.previousElementSibling; if(!prev) return;
    const fr = Book.flowRect(), z = Book.z;
    const qs = Array.from(prev.getClientRects()).filter(q => q.height > 0); if(!qs.length) return;
    const last = qs[qs.length - 1];
    const endY = (last.bottom - fr.top) / z;
    const prevPage = Math.floor((endY - .5) / Book.pitch);
    const figPage = Book.posOf(f, fr).page;
    const room = (prevPage * Book.pitch + Book.TH) - endY;
    if(figPage > prevPage && room > S.fs * S.lh * 3 && Date.now() - pushedWarnAt > 4000){
      pushedWarnAt = Date.now();
      late.UI.toast("図がこの丁の残りに収まらないので、次の丁へ送られました（少し小さくすると戻ります）", 5200);
    }
  }
  G.checkPushed = checkPushed;

  /* ---------- 操作の後始末 ---------- */
  function after(f){
    if(f && f.dataset.oid) late.Objs.fromInstance(f);
    else if(f) labelFig(f);
    Book.requestLayout(40);
    Hist.note();
    syncBox();
    setTimeout(syncBox, 60);
    Bus.emit("figure", G.selected());
  }

  /* ---------- マウス ---------- */
  function onMouseDown(e){
    if(e.button !== 0) return;
    if(e.target.closest("#ui .figbar, #ui .selbox .fh")) return;
    const cap = e.target.closest("figcaption");
    let f = e.target.closest("figure.fig");
    // Alt＋クリックで、文字の後ろの図を選ぶ
    if(e.altKey){
      for(const el of document.elementsFromPoint(e.clientX, e.clientY)){
        const bf = el.closest && el.closest("#freeBack figure.fig, #objBack figure.fig");
        if(bf){ f = bf; break; }
      }
    }
    if(!f || !(Book.flow.contains(f) || Book.inFree(f))){
      if(G.sel && !e.target.closest("#figbar, #panel, .sheet-modal")) deselect();
      return;
    }
    if(cap){ select(f, { keepCaret: true }); return; }         // 説明文はふつうに書ける
    e.preventDefault();
    const ci = cells(f).findIndex(c => c.contains(e.target));
    select(f, { cell: ci < 0 ? 0 : ci });
    startDrag(f, e);
  }
  function startDrag(f, e){
    const sx = e.clientX, sy = e.clientY, free = isFree(f);
    const z = Book.z;
    const fx0 = +f.dataset.fx || 0, fy0 = +f.dataset.fy || 0, p0 = +f.dataset.p || 0;
    let moved = false, target = null, cancelled = false;
    // ドラッグの途中で右クリック：そのドラッグをなかったことにする（Esc の代わり）
    const cancel = ev => {
      if(ev.button !== 2) return;
      ev.preventDefault(); ev.stopPropagation();
      cancelled = true;
      if(free){ f.dataset.p = p0; f.dataset.fx = fx0; f.dataset.fy = fy0; applyFree(f); syncBox(); }
      up();
    };
    const noMenu = ev => { ev.preventDefault(); document.removeEventListener("contextmenu", noMenu, true); };
    const move = ev => {
      if(!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 5) return;
      if(!moved){ moved = true; Hist.commit(); document.body.classList.add("dragging"); f.classList.add("is-dragging"); }
      if(free){
        const dx = (ev.clientX - sx) / z, dy = (ev.clientY - sy) / z;
        // 紙をまたいだら、その丁の図にする
        const absY = p0 * Book.pitch + fy0 / 100 * S.h + dy + f.offsetHeight / 2;
        const np = clamp(Math.floor(absY / Book.pitch), 0, Book.n - 1);
        f.dataset.p = np;
        f.dataset.fx = r2(fx0 + dx / S.w * 100);
        f.dataset.fy = r2(((p0 * Book.pitch + fy0 / 100 * S.h + dy) - np * Book.pitch) / S.h * 100);
        applyFree(f); syncBox();
      } else {
        target = nearestGap(ev.clientX, ev.clientY, f);
        const side = (ev.clientX - Book.flow.getBoundingClientRect().left) < Book.flow.getBoundingClientRect().width / 2 ? "s" : "e";
        target && (target.side = side);
        const wrap = f.classList.contains("wrap-s") || f.classList.contains("wrap-e");
        showLine(target, wrap ? (side === "s" ? "ここへ（左に回り込み）" : "ここへ（右に回り込み）") : "ここへ移す");
      }
    };
    const up = () => {
      document.removeEventListener("mousemove", move); document.removeEventListener("mouseup", up);
      document.removeEventListener("mousedown", cancel, true);
      if(cancelled) document.addEventListener("contextmenu", noMenu, true);
      document.body.classList.remove("dragging"); f.classList.remove("is-dragging");
      clearDrop();
      if(!moved || cancelled){ if(cancelled && moved){ Bus.emit("objdrop", f); late.UI.toast("動かすのをやめました"); } return; }
      if(!free && target && target.ref !== f){
        const wrap = f.classList.contains("wrap-s") || f.classList.contains("wrap-e");
        placeFigAtGap(f, target);
        if(wrap && target.side){ f.classList.remove("wrap-s", "wrap-e"); f.classList.add(target.side === "e" ? "wrap-e" : "wrap-s"); }
        Edit.normalizeFlow();
        renumber();
      }
      Book.layoutNow();
      after(f); Bus.emit("objdrop", f);
      select(f, { keepCaret: true });
    };
    document.addEventListener("mousemove", move); document.addEventListener("mouseup", up);
    document.addEventListener("mousedown", cancel, true);
  }
  function onDblClick(e){
    const f = e.target.closest("figure.fig");
    if(!f || e.target.closest("figcaption")) return;
    if(!(Book.flow.contains(f) || Book.inFree(f))) return;
    if(f.dataset.oid){ e.preventDefault(); const o = late.Objs.byId(f.dataset.oid); if(o && o.kind === "stamp") late.Objs.editText(o); else if(o && o.kind === "note") late.Objs.editNote(o); return; }
    e.preventDefault();
    let cap = f.querySelector("figcaption");
    if(!cap){ Hist.commit(); cap = addCaption(f, ""); renumber(); after(f); }
    focusCaption(cap);
  }

  /* ---------- キー（図を選んでいるとき） ---------- */
  function onKey(e){
    const f = G.selected();
    if(!f) return;
    if(editingCaption()) return;
    const t = e.target;
    if(t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT")) return;
    const k = e.key, ctrl = e.ctrlKey || e.metaKey;
    if(k === "Escape"){ e.preventDefault(); deselect(); return; }
    if(ctrl && (k === "a" || k === "A")){ deselect(); return; }        // 全選択は本文の文字を選ぶ
    if(k === "Delete" || k === "Backspace"){
      e.preventDefault(); e.stopPropagation();
      if(e.repeat) return;
      if(!G.armed) return;             // BackSpace で選んだ直後は、一度キーを離してから
      remove(f); return;
    }
    if(f.dataset.oid && ctrl && (k === "d" || k === "D")){ e.preventDefault(); e.stopPropagation(); late.Objs.duplicate(f.dataset.oid); return; }
    if(f.dataset.oid && ctrl && /^[cxCX]$/.test(k)){ e.preventDefault(); e.stopPropagation(); late.UI.toast("置きものは、手元バーの「複製」（Ctrl+D）で増やせます"); return; }
    if(ctrl && (k === "c" || k === "C")){ e.preventDefault(); e.stopPropagation(); copyFig(f, false); return; }
    if(ctrl && (k === "x" || k === "X")){ e.preventDefault(); e.stopPropagation(); copyFig(f, true); return; }
    if(isFree(f) && /^Arrow/.test(k)){
      e.preventDefault(); e.stopPropagation();
      const st = e.shiftKey ? 10 : 1;
      if(!e.repeat) Hist.commit();
      if(k === "ArrowLeft") f.dataset.fx = r2((+f.dataset.fx) - st / S.w * 100);
      if(k === "ArrowRight") f.dataset.fx = r2((+f.dataset.fx) + st / S.w * 100);
      if(k === "ArrowUp") f.dataset.fy = r2((+f.dataset.fy) - st / S.h * 100);
      if(k === "ArrowDown") f.dataset.fy = r2((+f.dataset.fy) + st / S.h * 100);
      applyFree(f);
      if(f.dataset.oid) late.Objs.fromInstance(f);
      syncBox(); Hist.note();
      return;
    }
    if(k === "Enter" && !ctrl){
      e.preventDefault(); e.stopPropagation();
      if(!isFree(f) && f.parentNode === Book.flow){ Edit.placeAfter(f); }
      deselect(); return;
    }
    // ふつうの文字：図の選択をやめて、そのまま本文を書く
    if(!ctrl && !e.altKey && (k.length === 1 || k === "Process")){
      if(isFree(f)) { deselect(); return; }
      deselect();
    }
  }
  function onKeyUp(e){
    if((e.key === "Backspace" || e.key === "Delete") && G.sel && !G.armed){ G.armed = true; syncBox(); }
  }

  /* ---------- 外からの画像（ファイル・挿絵棚） ---------- */
  const hasFiles = dt => dt && Array.from(dt.types || []).some(t => t === "Files" || t === "application/x-grimoire-path");
  let lastDrop = null;
  function onDragOver(e){
    if(!hasFiles(e.dataTransfer)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
    const t = dropTarget(e);
    const key = t ? t.type + (t.fig ? t.kind : "") + (t.gap ? (t.gap.y | 0) : "") + (t.p ? ((t.p.x / 8) | 0) + ":" + ((t.p.y / 8) | 0) : "") : "";
    if(key !== lastDrop){ lastDrop = key; paintDrop(t); }
  }
  function onDragLeave(e){
    if(e.relatedTarget && Book.desk.contains(e.relatedTarget)) return;
    lastDrop = null; clearDrop();
  }
  async function onDrop(e){
    if(!hasFiles(e.dataTransfer)) return;
    e.preventDefault();
    // 原稿（.json）とテキスト（.txt／.md）は、挿絵ではなく開く・流し込む
    const doc = Array.from(e.dataTransfer.files || []).find(f => /\.(json|txt|md|markdown)$/i.test(f.name));
    if(doc){
      clearDrop();
      const buf = await doc.arrayBuffer();
      let text = new TextDecoder("utf-8").decode(buf);
      if(/\.json$/i.test(doc.name)){
        const go = () => { try{ late.IO.load(JSON.parse(text), { name: doc.name.replace(/\.json$/i, "") }); late.UI.toast("開きました：" + doc.name); }catch(err){ late.UI.alert("開けませんでした", err.message); } };
        late.IO.replaceWith("いまの原稿を閉じて、「" + doc.name + "」を開きます。", go, "開く");
      } else {
        if(/\uFFFD/.test(text)){ try{ text = new TextDecoder("shift_jis").decode(buf); }catch(err){} }
        late.TextIO.importAsDoc(text, { name: doc.name.replace(/\.(txt|md|markdown)$/i, "") });
      }
      return;
    }
    const t = dropTarget(e);
    lastDrop = null; clearDrop();
    if(!t) return;
    let list = [];
    const dt = e.dataTransfer;
    const files = Array.from(dt.files || []).filter(f => /^image\//.test(f.type));
    if(files.length) list = await toSources(files);
    else if(late.Grimoire.handlers.resolveDrop){ try{ list = await late.Grimoire.handlers.resolveDrop(dt); }catch(err){ late.UI.toast(err.message || String(err)); } }
    if(!list.length) return;
    if(t.type === "fig"){
      if(t.kind === "replace") replaceImage(t.fig, list[0], t.cell);
      else for(const x of (t.kind === "before" ? list.slice().reverse() : list)) await addPanelAt(t.fig, x, t.kind === "before");
      select(t.fig);
      return;
    }
    if(t.type === "free"){ await insertSources(list, { free: true, page: t.page, p: t.p }); return; }
    await insertSources(list, { gap: t.gap, side: t.side });
  }

  /* ---------- 印 ---------- */
  /* 挿入タブの「印」：置きものとして置く（動かせて、出す丁を選べる） */
  function insertStamp(kind, opt){ return late.Objs.addSvg(kind, opt || {}); }
  G.insertStamp = insertStamp;

  function init(){
    buildUI();
    document.addEventListener("mousedown", onMouseDown, true);
    document.addEventListener("dblclick", onDblClick, true);
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("keyup", onKeyUp, true);
    // 図を選んだまま本文に文字が入ったら（日本語入力など）、図の選択はやめる
    Book.flow.addEventListener("beforeinput", () => { const f = G.selected(); if(f && !editingCaption()) deselect(); });
    Book.desk.addEventListener("dragover", onDragOver);
    Book.desk.addEventListener("dragleave", onDragLeave);
    Book.desk.addEventListener("drop", onDrop);
    // 本文以外の場所に落としても、ブラウザが画像を開いてしまわないように
    window.addEventListener("dragover", e => { if(hasFiles(e.dataTransfer)) e.preventDefault(); });
    window.addEventListener("drop", e => { if(hasFiles(e.dataTransfer) && !Book.desk.contains(e.target)) e.preventDefault(); });
    // ブラウザ標準の画像ドラッグを止める
    Book.el.addEventListener("dragstart", e => {
      const t = e.target && (e.target.nodeType === 1 ? e.target : e.target.parentElement);   // 文字を引きずると Text が来る
      if(t && (t.tagName === "IMG" || t.closest("figure"))) e.preventDefault();
    });
    Bus.on("layout", () => { renumber(); syncBox(); });
    Bus.on("zoom", syncBox); Bus.on("scroll", G.syncBox); Bus.on("resize", syncBox);
    Bus.on("restored", () => { if(G.sel && !G.sel.isConnected) deselect(); });
  }
  Object.assign(G, { init, setPlace, setWidth, stepWidth, setLook, toggleCaption, toggleNumber, setLayer, setRot, copyFig, placeCopy,
    dropTarget, WIDTHS, PLACES, oriOf, relayoutFree, firstBlockOnPage, addCaption });
  return G;
})();

Object.assign(late, { Figures });

export { Figures };
