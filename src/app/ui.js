/* =========================================================
   画面の小道具（知らせ・小窓・問い）
========================================================= */
import { icon } from "./icons.js";
import { $, $$, Bus, Prefs, h } from "../base/dom.js";
import { late } from "../base/late.js";
import { clamp, rafOnce } from "../base/util.js";
import { Hist, Sel } from "../doc/history.js";
import { IO } from "../doc/io.js";
import { TextIO } from "../doc/text.js";
import { World } from "../doc/world.js";
import { Edit, Fmt } from "../edit/editing.js";
import { Figures } from "../edit/figures.js";
import { Objs } from "../edit/objects.js";
import { Tables } from "../edit/tables.js";
import { Book } from "../layout/book.js";
import { Orn, svgURL } from "../parts/ornaments.js";
import { PAGE_SIZES, S } from "../parts/themes.js";
import { Export } from "../render/export.js";

const UI = (() => {
  const U = {};
  let toastT = null;
  U.toast = (msg, ms) => {
    const t = $("#toast"); t.textContent = msg; t.classList.add("show");
    clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("show"), ms || 2600);
  };
  let onClose = null;
  U.sheet = (content, opt) => {
    const m = $("#modal"); m.innerHTML = "";
    if(typeof content === "string") m.innerHTML = content; else m.appendChild(content);
    m.style.width = (opt && opt.width) || "";
    $("#veil").classList.add("show");
    onClose = (opt && opt.onClose) || null;
    const f = m.querySelector("[autofocus], input, button.primary");
    if(f) setTimeout(() => f.focus(), 30);
    return m;
  };
  U.closeSheet = () => {
    $("#veil").classList.remove("show"); $("#modal").innerHTML = "";
    const cb = onClose; onClose = null; if(cb) cb();
  };
  U.isOpen = () => $("#veil").classList.contains("show");
  U.prompt = (label, def, opt) => new Promise(res => {
    const box = h("div", {},
      h("h4", { text: label }),
      h("input", { type: "text", id: "askIn", value: def || "" }),
      opt && opt.hint ? h("p", { class: "phint", text: opt.hint }) : null,
      h("div", { class: "foot" }, h("button", { class: "mbtn", id: "askNo", text: "やめる" }), h("button", { class: "mbtn primary", id: "askOk", text: (opt && opt.ok) || "決める" })));
    U.sheet(box, { onClose: () => res(done ? val : null) });
    let done = false, val = null;
    const inp = $("#askIn"); inp.select();
    const ok = () => { done = true; val = inp.value; U.closeSheet(); };
    $("#askOk").onclick = ok; $("#askNo").onclick = () => U.closeSheet();
    inp.onkeydown = e => { if(e.key === "Enter" && !e.isComposing){ e.preventDefault(); ok(); } if(e.key === "Escape"){ e.preventDefault(); U.closeSheet(); } };
  });
  U.ask = (label, def, cb) => { const saved = Sel.save(); U.prompt(label, def).then(v => { if(saved) Sel.restore(saved); if(v != null) cb(v); }); };
  U.confirm = (msg, onYes, yes, no, onNo) => {
    const box = h("div", {}, h("p", { text: msg }),
      h("div", { class: "foot" }, h("button", { class: "mbtn", id: "cfNo", text: no || "やめる" }), h("button", { class: "mbtn primary", id: "cfYes", text: yes || "はい" })));
    U.sheet(box);
    $("#cfYes").onclick = () => { U.closeSheet(); onYes && onYes(); };
    $("#cfNo").onclick = () => { U.closeSheet(); onNo && onNo(); };
  };
  U.alert = (title, msg) => {
    U.sheet(h("div", {}, h("h4", { text: title }), h("p", { text: msg }), h("div", { class: "foot" }, h("button", { class: "mbtn primary", id: "alOk", text: "閉じる" }))));
    $("#alOk").onclick = U.closeSheet;
  };
  /* 途中でやめられる仕事：「やめる」ボタンを出し、押されたら onStop を呼ぶ */
  U.stoppable = onStop => {
    const b = $("#busyStop"); if(!b) return;
    b.style.display = onStop ? "" : "none";
    b.onclick = onStop ? () => { b.disabled = true; b.textContent = "やめています…"; onStop(); } : null;
    if(onStop){ b.disabled = false; b.textContent = "やめる"; }
  };
  U.busy = (on, msg) => {
    if(!on) U.stoppable(null);
    $("#busy").classList.toggle("show", !!on);
    if(msg) $("#busyMsg").textContent = msg;
    $(".busybox .bar").classList.remove("show");
  };
  U.progress = (done, total, label) => {
    if(done == null){ U.busy(false); U.stoppable(null); return; }
    $("#busy").classList.add("show");
    $("#busyMsg").textContent = (label || "処理しています") + "　" + done + " / " + total;
    const bar = $(".busybox .bar"); bar.classList.add("show");
    $("#busyBar").style.width = (total ? done / total * 100 : 0) + "%";
  };
  /* ---------- 画面の大きさ（100〜200%）。4K の画面では 150% から ---------- */
  U.autoScale = () => { const w = screen.width || innerWidth; return w >= 3400 ? 1.5 : w >= 2800 ? 1.25 : 1; };
  U.scale = () => +getComputedStyle(document.documentElement).getPropertyValue("--u") || 1;
  U.setScale = v => {
    const s = v == null ? U.autoScale() : clamp(+v, 1, 2);
    document.documentElement.style.setProperty("--u", String(s));
    Bus.emit("uiscale", s);
    Bus.emit("resize");
  };
  /* 吹き出しの小窓（表の升目・印・記号） */
  let popOwner = null;
  U.pop = (anchor, content) => {
    const p = $("#pop");
    if(popOwner === anchor && p.classList.contains("show")){ U.closePop(); return null; }
    p.innerHTML = ""; p.appendChild(content);
    p.classList.add("show");
    const r = anchor.getBoundingClientRect(), u = U.scale();
    const q = p.getBoundingClientRect(), w = q.width, hh = q.height;
    // 小窓は画面の大きさ（zoom）が掛かっているので、置く位置もその分で割る
    p.style.left = (clamp(r.left, 8, innerWidth - w - 8) / u) + "px";
    p.style.top = (clamp(r.bottom + 4, 8, innerHeight - hh - 8) / u) + "px";
    popOwner = anchor;
    return p;
  };
  U.closePop = () => { $("#pop").classList.remove("show"); popOwner = null; };
  document.addEventListener("mousedown", e => {
    if(popOwner && !e.target.closest("#pop") && !e.target.closest("[data-cmd]")) U.closePop();
  });
  document.addEventListener("keydown", e => {
    if(e.key === "Escape"){ if($("#pop").classList.contains("show")){ U.closePop(); e.preventDefault(); } else if(U.isOpen()){ U.closeSheet(); e.preventDefault(); } }
  });
  $("#veil") && $("#veil").addEventListener("mousedown", e => { if(e.target.id === "veil") U.closeSheet(); });
  U.statusSlot = () => $("#stSlot");
  return U;
})();

/* =========================================================
   リボン・命令
========================================================= */
const Ribbon = (() => {
  const R = {};
  const CMD = {
    new: () => { const go = () => { IO.newDoc(); UI.toast("新しい原稿です。装丁はそのまま引き継いでいます"); }; if(late.Grimoire.handlers.newDoc) return late.Grimoire.handlers.newDoc(go); IO.replaceWith("いまの原稿を閉じて、新しく始めます。", go, "新しく始める"); },
    open: () => IO.open(),
    save: () => IO.save(false),
    undo: () => Hist.undo(),
    redo: () => Hist.redo(),
    block: el => { const v = el.dataset.v; if(v === "quote") Fmt.toggleQuote(); else if(v === "ul" || v === "ol") Fmt.toggleList(v); else Fmt.setBlock(v); },
    bold: () => Fmt.inline("bold"), italic: () => Fmt.inline("italic"), underline: () => Fmt.inline("underline"),
    span: el => { if(!Fmt.toggleSpan(el.dataset.v)) UI.toast("先に文字を選んでください"); },
    ruby: () => Fmt.ruby(),
    sizeUp: () => { if(!Fmt.stepSize(1)) UI.toast("大きさを変える文字を選んでください"); syncSize(); },
    sizeDown: () => { if(!Fmt.stepSize(-1)) UI.toast("大きさを変える文字を選んでください"); syncSize(); },
    clear: () => Fmt.clearFormat(),
    align: el => Fmt.align(el.dataset.v),
    indent: () => Fmt.indent(),
    spacing: el => { Fmt.spacing(+el.dataset.v); syncState(); },
    dropcap: () => Fmt.dropcap(),
    divider: () => Fmt.insertDivider(),
    pagebreak: () => Fmt.insertBreak(),
    image: () => Figures.pickFiles(fs => Figures.insertFiles(fs, {}), true),
    tablePick: el => tablePicker(el),
    stampPick: el => stampPicker(el),
    hankoPick: () => Objs.pickStamp(),
    addonPick: el => addonPicker(el),
    worldVarPick: el => worldVarPicker(el),
    world: () => World.dialog(),
    addNote: () => Objs.addNote(), fonts: () => late.Fonts.open(),
    exJoin: () => exDialog("join"), exTile: () => exDialog("tile"), exLayers: () => exDialog("layers"), exDesk: () => exDialog("desk"),
    textOpen: () => TextIO.pickFile(),
    textSave: () => TextIO.exportFile(),
    startScreen: () => late.Start.show(),
    saveBunrei: () => late.Start.saveAsBunrei(),
    symbolPick: el => symbolPicker(el),
    gallery: () => late.Gallery.open(),
    uiScale: el => { const v = el.dataset.v; if(v === "auto"){ Prefs.set("uiScale", null); UI.setScale(null); } else { Prefs.set("uiScale", +v); UI.setScale(+v); } paintScale(); },
    reseed: () => { Hist.commit(); S.seed = Math.floor(Math.random() * 1e9); Export.clearCache(); Book.applyStyle(); Hist.note(); UI.toast("紙を漉き直しました（しみや焼けの出方が変わります）"); },
    registerTheme: () => late.Gallery.register(),
    lucky: () => late.Gallery.lucky(),
    panel: el => late.Panel.focus(el.dataset.v),
    exportCurrent: () => Export.exportCurrent(),
    exportAll: () => Export.exportAll(),
    exportRange: () => exportRangeDialog(),
    zoomIn: () => Book.setZoom(Book.z * 1.1),
    zoomOut: () => Book.setZoom(Book.z / 1.1),
    fitWidth: () => { Prefs.set("zoomMode", "width"); Book.fitZoom(); },
    fitPage: () => { Prefs.set("zoomMode", "page"); Book.fitZoom(); },
    help: () => late.Help.open()
  };
  R.CMD = CMD;
  R.run = (name, el) => { const f = CMD[name]; if(f) f(el || document.createElement("i")); };

  function fillIcons(root){
    $$("[data-ic]", root).forEach(b => {
      if(b.querySelector(".ic")) return;
      const big = b.classList.contains("rbig");
      b.insertAdjacentHTML("afterbegin", icon(b.dataset.ic, big ? 24 : 17));
    });
  }
  R.fillIcons = fillIcons;
  function onClick(e){
    const b = e.target.closest("[data-cmd]");
    if(!b) return;
    const name = b.dataset.cmd;
    if(!CMD[name]) return;
    e.preventDefault();
    CMD[name](b);
    syncState();
  }
  /* リボンを押しても本文の選択が消えないように */
  function keepSelection(e){
    const b = e.target.closest("#ribbon [data-cmd], #titlebar [data-cmd], .figbar button");
    if(b) e.preventDefault();
  }
  function syncSize(){
    const sel = $("#sizeSel"); if(!sel) return;
    const z = Fmt.currentRatio();
    let best = Fmt.STEPS.reduce((a, b) => Math.abs(b - z) < Math.abs(a - z) ? b : a, 1);
    sel.value = String(best);
  }
  R.syncSize = syncSize;
  function blockTag(){
    const b = Sel.blocks()[0];
    if(!b) return "";
    if(b.tagName === "BLOCKQUOTE") return "quote";
    return b.tagName.toLowerCase();
  }
  function markOn(cls){
    const r = Sel.range(); if(!r) return false;
    const e = r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentElement;
    return !!(e && e.closest && e.closest("span." + cls) && Book.flow.contains(e));
  }
  function paintScale(){
    const u = UI.scale(), auto = Prefs.get("uiScale", null) == null;
    $$("#uiScale [data-v]").forEach(b => b.classList.toggle("on", Math.abs(+b.dataset.v - u) < .01));
    const a = $('[data-cmd="uiScale"][data-v="auto"]'); if(a) a.classList.toggle("on", auto);
  }
  R.paintScale = paintScale;
  function syncState(){
    const inFlow = Sel.inFlow();
    const tag = inFlow ? blockTag() : "";
    $$("#styleGallery .sty").forEach(b => b.classList.toggle("on", b.dataset.v === tag));
    const al = inFlow ? Fmt.alignOf() : "";
    $$('#ribbon [data-cmd="align"]').forEach(b => b.classList.toggle("on", b.dataset.v === al));
    for(const c of ["rubric", "gold", "bouten", "spaced", "tcy", "redact"]){ const b = $('#ribbon [data-cmd="span"][data-v="' + c + '"]'); if(b) b.classList.toggle("on", inFlow && markOn(c)); }
    const st = (() => { try{ return { b: document.queryCommandState("bold"), i: document.queryCommandState("italic"), u: document.queryCommandState("underline") }; }catch(e){ return {}; } })();
    $('#ribbon [data-cmd="bold"]').classList.toggle("on", inFlow && !!st.b);
    $('#ribbon [data-cmd="italic"]').classList.toggle("on", inFlow && !!st.i);
    $('#ribbon [data-cmd="underline"]').classList.toggle("on", inFlow && !!st.u);
    const sp = Fmt.spacingOf();
    $("#spVal").textContent = ["詰めて", "やや詰め", "標準", "やや広く", "広く", "とても広く"][sp + 2] || "標準";
    const b0 = Sel.blocks()[0];
    $('#ribbon [data-cmd="indent"]').classList.toggle("on", !!(b0 && b0.tagName === "P" && !b0.classList.contains("noindent") && S.indent !== false));
    if(inFlow) syncSize();
    $("#qUndo").disabled = !Hist.canUndo(); $("#qRedo").disabled = !Hist.canRedo();
  }
  R.syncState = rafOnce(syncState);

  /* ---- 表の升目 ---- */
  function tablePicker(anchor){
    const grid = h("div", { class: "tgrid" });
    const lab = h("div", { class: "tlab", text: "表の大きさを選ぶ" });
    const head = h("label", { class: "rchk", style: "margin-top:6px" }, h("input", { type: "checkbox", id: "tpHead", checked: true }), " 1 行目を見出しに");
    for(let r = 0; r < 8; r++) for(let c = 0; c < 8; c++){ const i = h("i", { "data-r": r + 1, "data-c": c + 1 }); grid.appendChild(i); }
    grid.addEventListener("mouseover", e => {
      const i = e.target.closest("i"); if(!i) return;
      const R_ = +i.dataset.r, C = +i.dataset.c;
      grid.querySelectorAll("i").forEach(x => x.classList.toggle("on", +x.dataset.r <= R_ && +x.dataset.c <= C));
      lab.textContent = R_ + " 行 × " + C + " 列";
    });
    grid.addEventListener("mousedown", e => {
      const i = e.target.closest("i"); if(!i) return;
      e.preventDefault();
      const hd = $("#tpHead").checked;
      UI.closePop();
      Tables.insert(+i.dataset.r + (hd ? 1 : 0), +i.dataset.c, hd);
    });
    UI.pop(anchor, h("div", {}, grid, lab, head));
  }
  /* ---- 印 ---- */
  function stampPicker(anchor){
    const g = h("div", { class: "stampgrid" });
    const txt = h("input", { type: "text", value: Prefs.get("sealText", "写本工房"), maxlength: 4, title: "朱印の文字（4字まで）" });
    const let1 = h("input", { type: "text", value: Prefs.get("waxLetter", "G"), maxlength: 2, style: "width:44px", title: "封蝋の文字" });
    for(const [k, name] of Orn.STAMPS){
      const src = svgURL(Orn.stamp(k, { text: k === "seal" ? txt.value : let1.value }));
      const b = h("button", { title: name }, h("img", { src, alt: "" }), h("span", { text: name }));
      b.addEventListener("mousedown", e => {
        e.preventDefault(); UI.closePop();
        Prefs.set("sealText", txt.value); Prefs.set("waxLetter", let1.value);
        Figures.insertStamp(k, { text: k === "seal" ? txt.value : let1.value });
      });
      g.appendChild(b);
    }
    UI.pop(anchor, h("div", {}, g, h("div", { class: "stampopt" }, "朱印の文字", txt, "封蝋の文字", let1),
      h("p", { class: "phint", text: "紙の右下に置きます。ドラッグで動かし、角のつまみで大きさ、上の丸で回せます。" })));
  }
  /* ---- 書き出しの追加：小窓で選んで書き出す ---- */
  function exDialog(kind){
    const n = Book.n, cur = Book.cur;
    const num = (v, mn, mx) => h("input", { type: "number", min: mn, max: mx, value: v, style: { width: "64px" } });
    const from = num(1, 1, n), to = num(n, 1, n);
    const rows = [];
    const seg = (name, list, val) => { const s = h("select", { name }); list.forEach(([v, l]) => s.appendChild(h("option", { value: v, text: l, selected: v === val }))); return s; };
    let get;
    const title = { join: "縦につなぐ", tile: "並べて 1 枚", layers: "層ごと／PSD", desk: "置き撮り" }[kind];
    if(kind === "join"){
      const gap = num(24, 0, 200), col = h("input", { type: "color", value: "#1a1410" }), none = h("input", { type: "checkbox" });
      const sc = seg("sc", [["1", "1 倍"], ["1.5", "1.5 倍"], ["2", "2 倍"]], "1");
      rows.push(row2("丁", [from, h("span", { text: "〜" }), to]), row2("つなぎ目", [gap, h("span", { text: "px" }), col, h("label", {}, none, document.createTextNode(" 透明"))]), row2("倍率", sc));
      get = () => ({ pages: range(+from.value, +to.value), gap: +gap.value, gapColor: none.checked ? "none" : col.value, scale: +sc.value });
    } else if(kind === "tile"){
      const a = num(cur + 1, 1, n), cnt = seg("cnt", [["2", "2 丁"], ["3", "3 丁"], ["4", "4 丁"]], "2"), lay = seg("lay", [["row", "横に並べる"], ["square", "田の字"]], "row");
      const rtl = h("input", { type: "checkbox", checked: S.bind === "right" });
      const sc = seg("sc", [["1", "1 倍"], ["1.5", "1.5 倍"], ["2", "2 倍"]], "1");
      const bg = seg("bg", [["desk", "机"], ["black", "黒"], ["white", "白"], ["none", "透明"]], "desk");
      rows.push(row2("最初の丁", a), row2("枚数", cnt), row2("並べ方", lay), row2("右から左へ", rtl), row2("下地", bg), row2("倍率", sc));
      get = () => { const s0 = +a.value - 1, k2 = +cnt.value; return { pages: Array.from({ length: k2 }, (_, i) => s0 + i).filter(p => p < n), grid: lay.value, rtl: rtl.checked, bg: bg.value, scale: +sc.value }; };
    } else if(kind === "layers"){
      const pg = num(cur + 1, 1, n), how = seg("how", [["layers", "PNG を 3 枚（紙・字・置きもの）"], ["psd", "PSD 1 つにまとめる"]], "layers");
      const sc = seg("sc", [["1", "1 倍"], ["2", "2 倍"], ["3", "3 倍"], ["4", "4 倍"]], "2");
      rows.push(row2("丁", pg), row2("形", how), row2("倍率", sc), h("p", { class: "phint", text: "字と置きものは透明な背景で書き出します。クリスタなどで重ね直せます。" }));
      get = () => ({ page: +pg.value - 1, kind: how.value, scale: +sc.value });
    } else {
      const cnt = seg("cnt", [["1", "1 枚"], ["2", "2 枚"], ["3", "3 枚"]], "1"), light = seg("light", [["tl", "左上から"], ["tr", "右上から"], ["bl", "左下から"], ["br", "右下から"]], "tl");
      const bg = seg("bg", [["desk", "机"], ["black", "黒"], ["white", "白"]], "desk");
      rows.push(row2("置く枚数", cnt), row2("光の向き", light), row2("下地", bg), h("p", { class: "phint", text: "いま見ている丁から順に置きます。" }));
      get = () => ({ count: +cnt.value, light: light.value, bg: bg.value, scale: 1, pages: Array.from({ length: +cnt.value }, (_, i) => (cur + i) % n) });
    }
    UI.sheet(h("div", { class: "objedit" }, h("h4", { text: title }), ...rows,
      h("div", { class: "foot" }, h("button", { class: "mbtn", text: "やめる", onclick: () => UI.closeSheet() }),
        h("button", { class: "mbtn primary", text: "書き出す", onclick: () => { const o = get(); UI.closeSheet(); Export.extra(kind === "layers" ? o.kind : kind, o); } }))), { width: "440px" });
    function row2(l, c){ return h("label", { class: "objrow" }, h("span", { text: l }), ...(Array.isArray(c) ? c : [c])); }
    function range(a, b){ a = clamp(a, 1, n) - 1; b = clamp(b, a + 1, n) - 1; return Array.from({ length: b - a + 1 }, (_, i) => a + i); }
  }
  /* ---- 添え物（封蝋・浮き出し印・収入印紙・留め具） ---- */
  function addonPicker(anchor){
    const g = h("div", { class: "stampgrid" });
    for(const k of Object.keys(Objs.DRAW)){
      const th = Objs.drawThumb(k);
      const b = h("button", { title: Objs.DRAW[k].label }, th ? h("img", { src: th, alt: "" }) : null, h("span", { text: Objs.DRAW[k].label }));
      b.addEventListener("mousedown", e => { e.preventDefault(); UI.closePop(); Objs.addDraw(k); });
      g.appendChild(b);
    }
    UI.pop(anchor, h("div", {}, g, h("p", { class: "phint", text: "いま見ている丁に置きます。つかんで動かし、「どの丁に出すか」は手元バーで選べます。" })));
  }
  /* ---- 差し込み（世界設定のことば） ---- */
  function worldVarPicker(anchor){
    const v = World.vars();
    const g = h("div", { class: "symgrid wvgrid" });
    for(const k of ["日付", "国", "君主", "宰相", "暦", "年", "月", "日", "通貨", ...World.OFFICES]){
      if(v[k] == null || v[k] === "") continue;
      const b = h("button", { title: "{" + k + "}" }, h("b", { text: k }), h("span", { text: v[k] }));
      b.addEventListener("mousedown", e => { e.preventDefault(); UI.closePop(); World.insertVar(k); });
      g.appendChild(b);
    }
    UI.pop(anchor, h("div", {}, g, h("p", { class: "phint", text: "世界設定（装丁タブ）を変えると、差し込んだ所も一緒に変わります。" })));
  }
  /* ---- 記号 ---- */
  const SYMS = [
    ["約物", "※†‡§¶⁂‥…―〃々〆〇「」『』【】〔〕《》〈〉〝〟"],
    ["花形", "❦❧☙✠✢✣✤✥✦✧✩✪✫✬✭✮✯✱✲✳✴✵✶✷✸✹✺❀❁❂❃❄❅❆"],
    ["図形", "◆◇◈○●◎◉□■△▲▽▼☆★♠♡♢♣♤♥♦♧"],
    ["天と地", "☀☁☂☃☄☽☾♁♃♄♅♆♇☿♀♂♈♉♊♋♌♍♎♏♐♑♒♓"],
    ["錬金と紋", "⚗⚖⚔⚜⚚⚕☤☥☩✝☦☨☧⚘⚛∞∴∵⌘⚶⚷⚸"],
    ["刻み文字", "ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ"]
  ];
  function symbolPicker(anchor){
    const g = h("div", { class: "symgrid" });
    for(const [head, chars] of SYMS){
      g.appendChild(h("div", { class: "symhead", text: head }));
      for(const ch of Array.from(chars)){
        const b = h("button", { text: ch, title: ch });
        b.addEventListener("mousedown", e => { e.preventDefault(); Fmt.insertText(ch); });
        g.appendChild(b);
      }
    }
    UI.pop(anchor, h("div", {}, g, h("p", { class: "phint", text: "字体によっては出ない記号もあります（Windows では Segoe UI Symbol が代わりに使われます）。" })));
  }
  function exportRangeDialog(){
    const box = h("div", {},
      h("h4", { text: "範囲を選んで書き出す" }),
      h("div", { class: "prow" }, h("label", { text: "丁" }), h("div", { class: "ctl" },
        h("input", { type: "number", id: "erFrom", min: 1, max: Book.n, value: 1 }), " 〜 ", h("input", { type: "number", id: "erTo", min: 1, max: Book.n, value: Book.n }), " 丁目")),
      h("p", { class: "phint", text: "全 " + Book.n + " 丁。倍率・背景・形式はリボンの設定が使われます。" }),
      h("div", { class: "foot" }, h("button", { class: "mbtn", id: "erNo", text: "やめる" }), h("button", { class: "mbtn primary", id: "erGo", text: "書き出す" })));
    UI.sheet(box);
    $("#erNo").onclick = UI.closeSheet;
    $("#erGo").onclick = () => {
      const a = +$("#erFrom").value || 1, b = +$("#erTo").value || Book.n;
      UI.closeSheet();
      Export.run({ scope: "range", from: Math.min(a, b), to: Math.max(a, b), spread: Prefs.get("exSpread", false) });
    };
  }

  function segInit(id, key, cast, onSet){
    const el = $(id); if(!el) return;
    const paint = () => { const v = String(key()); el.querySelectorAll("button").forEach(b => b.classList.toggle("on", b.dataset.v === v)); };
    el.addEventListener("mousedown", e => e.preventDefault());
    el.addEventListener("click", e => { const b = e.target.closest("button"); if(!b) return; onSet(cast ? cast(b.dataset.v) : b.dataset.v); paint(); });
    paint();
    return paint;
  }
  R.segInit = segInit;

  function init(){
    fillIcons(document);
    // 大きさの選択肢
    const sel = $("#sizeSel");
    Fmt.STEPS.forEach(z => sel.appendChild(h("option", { value: String(z), text: Math.round(z * 100) + "%" })));
    sel.value = "1";
    sel.addEventListener("mousedown", () => Fmt.remember());
    sel.addEventListener("change", () => { if(!Fmt.setSize(+sel.value)) UI.toast("大きさを変える文字を選んでください"); });
    // 判型
    const rs = $("#rbSize");
    PAGE_SIZES.forEach(([k, name, w, hh]) => rs.appendChild(h("option", { value: k, text: name + "（" + w + "×" + hh + "）" })));
    rs.appendChild(h("option", { value: "custom", text: "自由な大きさ…" }));
    rs.addEventListener("change", () => late.Panel.setSize(rs.value));
    // 綴じ・組み
    R.paintDir = segInit("#rbDir", () => S.dir, null, v => late.Panel.set("dir", v));
    R.paintCols = segInit("#rbCols", () => S.cols, v => +v, v => late.Panel.set("cols", v));
    R.paintScale = segInit("#exScale", () => Prefs.get("exScale", 2), v => +v, v => { Prefs.set("exScale", v); exNote(); });
    R.paintBg = segInit("#exBg", () => Prefs.get("exBg", "none"), null, v => Prefs.set("exBg", v));
    R.paintType = segInit("#exType", () => Prefs.get("exType", "image/png"), null, v => Prefs.set("exType", v));
    const sp = $("#exSpread"); sp.checked = Prefs.get("exSpread", false); sp.onchange = () => Prefs.set("exSpread", sp.checked);
    const wt = $("#withType"); wt.checked = Prefs.get("withType", false); wt.onchange = () => Prefs.set("withType", wt.checked);
    // 表示
    const vg = $("#vGuides"); vg.checked = Prefs.get("guides", false); vg.onchange = () => { Prefs.set("guides", vg.checked); Book.el.classList.toggle("guides", vg.checked); };
    const vm = $("#vMarks"); vm.checked = Prefs.get("marks", true); vm.onchange = () => { Prefs.set("marks", vm.checked); Book.el.classList.toggle("nomarks", !vm.checked); };
    const vr = $("#vRail"); vr.checked = Prefs.get("rail", true); vr.onchange = () => { Prefs.set("rail", vr.checked); layoutMain(); };
    const vp = $("#vPanel"); vp.checked = Prefs.get("panel", true); vp.onchange = () => { Prefs.set("panel", vp.checked); layoutMain(); };
    layoutMain();
    // 見出しのタブ
    $$("#tabs button").forEach(b => b.addEventListener("click", () => {
      $$("#tabs button").forEach(x => x.classList.toggle("on", x === b));
      $$(".rpane").forEach(p => p.classList.toggle("on", p.dataset.pane === b.dataset.tab));
      Prefs.set("tab", b.dataset.tab);
      if(b.dataset.tab === "export") exNote();
    }));
    const tab = Prefs.get("tab", "home"); const tb = $('#tabs button[data-tab="' + tab + '"]'); if(tb) tb.click();
    document.addEventListener("mousedown", keepSelection, true);
    document.addEventListener("click", onClick);
    document.addEventListener("mousedown", e => { if(e.target.closest("#ribbon, #panel, #titlebar")) Fmt.remember(); }, true);
    document.addEventListener("selectionchange", R.syncState);
    Bus.on("hist", R.syncState); Bus.on("format", R.syncState);
  }
  function exNote(){
    const k = Prefs.get("exScale", 2);
    $("#exSizeNote").textContent = Math.round(S.w * k) + "×" + Math.round(S.h * k) + "px";
  }
  R.exNote = exNote;
  function layoutMain(){
    const m = $("#main");
    m.classList.toggle("norail", !Prefs.get("rail", true));
    m.classList.toggle("nopanel", !Prefs.get("panel", true));
    setTimeout(() => { if(Prefs.get("zoomMode", "page") !== "manual") Book.fitZoom(); }, 30);
  }
  R.init = init;
  return R;
})();

/* =========================================================
   打鍵の近道（画面全体）
========================================================= */
const Keys = (() => {
  function onKey(e){
    const ctrl = e.ctrlKey || e.metaKey;
    const t = e.target;
    const inField = t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT");
    if(UI.isOpen() && !inField && e.key !== "Escape") return;
    if(!ctrl) return;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    const stop = () => { e.preventDefault(); e.stopPropagation(); };
    if(inField && !["s", "o", "e"].includes(k)) return;
    if(k === "z" && !e.shiftKey){ stop(); Hist.undo(); return; }
    if(k === "y" || (k === "z" && e.shiftKey)){ stop(); Hist.redo(); return; }
    if(k === "s"){ stop(); IO.save(e.shiftKey); return; }
    if(k === "o"){ stop(); IO.open(); return; }
    if(k === "e" && !e.altKey){ stop(); if(e.shiftKey) Export.exportAll(); else Export.exportCurrent(); return; }
    // 全選択：図の説明文の中ならその説明文だけ、それ以外は本文すべて
    //（ブラウザ任せだと、先頭が図の原稿で何も選ばれなかったり、説明文の中から本文まで選ばれたりする）
    if(k === "a" && !e.shiftKey && !e.altKey && !inField){
      const a = document.activeElement;
      const cap = a && a.tagName === "FIGCAPTION" ? a : null;
      if(cap){ stop(); Edit.selectCaption(cap); return; }
      if(Sel.inFlow() || a === document.body || a === Book.flow || Figures.selected()){ stop(); Edit.selectAll(); return; }
      return;
    }
    if(!Sel.inFlow()) return;
    if(k === "b" && !e.shiftKey){ stop(); Fmt.inline("bold"); return; }
    if(k === "i" && !e.shiftKey){ stop(); Fmt.inline("italic"); return; }
    if(k === "u" && !e.shiftKey){ stop(); Fmt.inline("underline"); return; }
    if(e.key === "]" || (e.shiftKey && (e.key === ">" || e.key === "."))){ stop(); Fmt.stepSize(1); return; }
    if(e.key === "[" || (e.shiftKey && (e.key === "<" || e.key === ","))){ stop(); Fmt.stepSize(-1); return; }
    if(k === "l" && !e.shiftKey){ stop(); Fmt.align("l"); return; }
    if(k === "r" && !e.shiftKey){ stop(); Fmt.align("r"); return; }
    if(k === "j" && !e.shiftKey){ stop(); Fmt.align("j"); return; }
    if(e.altKey && (e.code === "Digit1" || e.code === "Digit2" || e.code === "Digit3")){ stop(); Fmt.setBlock("h" + e.code.slice(-1)); return; }
    if(e.shiftKey && k === "n"){ stop(); Fmt.setBlock("p"); return; }
  }
  function init(){
    document.addEventListener("keydown", onKey, true);
    // Ctrl＋ホイールで倍率
    $("#desk").addEventListener("wheel", e => {
      if(!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      Book.setZoom(Book.z * (e.deltaY < 0 ? 1.08 : 1 / 1.08));
    }, { passive: false });
  }
  return { init };
})();

Object.assign(late, { UI });

export { UI, Ribbon, Keys };
