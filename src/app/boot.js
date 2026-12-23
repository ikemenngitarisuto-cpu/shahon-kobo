/* =========================================================
   外から使う窓口（ランチャー連携 bridge.js はこれだけを使う）
========================================================= */
import { Gallery } from "./gallery.js";
import { icon } from "./icons.js";
import { Inside } from "./inside.js";
import { Rail, Status } from "./misc.js";
import { Panel } from "./panel.js";
import { Start } from "./start.js";
import { Keys, Ribbon, UI } from "./ui.js";
import { $, Bus, Prefs, h } from "../base/dom.js";
import { late } from "../base/late.js";
import { esc } from "../base/util.js";
import { Bridge } from "../doc/bridge.js";
import { Hist } from "../doc/history.js";
import { IO } from "../doc/io.js";
import { World } from "../doc/world.js";
import { Edit } from "../edit/editing.js";
import { Figures } from "../edit/figures.js";
import { Find } from "../edit/find.js";
import { HeadEdit } from "../edit/headedit.js";
import { Objs } from "../edit/objects.js";
import { TableBar } from "../edit/tablebar.js";
import { Book } from "../layout/book.js";
import { MY_THEMES, SEED_TEXT } from "../parts/themes.js";
import { Export } from "../render/export.js";
import { Live } from "../render/live.ts";

const Grimoire = window.Grimoire = {
  version: APP_VERSION,
  handlers: {},
  setHandlers(hs){ Object.assign(this.handlers, hs || {}); Bus.emit("handlers", this.handlers); },
  serialize: () => IO.serialize(),
  load: (d, opt) => IO.load(d, opt),
  newDoc: () => IO.newDoc(),
  docName: () => IO.name,
  setDocName: n => { IO.name = n || ""; Bus.emit("name", IO.name); },
  isDirty: () => IO.dirty,
  markSaved: () => { IO.savedAt = new Date(); IO.setDirty(false); Bus.emit("saved"); },
  markAutosaved: () => { IO.autoAt = new Date(); Bus.emit("autosaved", IO.autoAt); },
  pageCount: () => Book.n,
  currentPage: () => Book.cur,
  renderPage: (i, opt) => Export.renderPage(i, opt),
  exportPages: opt => Export.run(opt),
  insertImage: (src, opt) => Figures.insertSources([src], opt || {}),
  selectedFigure: () => Figures.selected(),
  loadThemes: list => Gallery.loadMine(list),
  setAutosave: sec => IO.startAutosave(sec),
  prefs: Prefs,
  on: (ev, fn) => Bus.on(ev, fn),
  ui: {
    toast: (m, ms) => UI.toast(m, ms), sheet: (c, o) => UI.sheet(c, o), closeSheet: () => UI.closeSheet(),
    prompt: (l, d, o) => UI.prompt(l, d, o), confirm: (m, y, a, b, n) => UI.confirm(m, y, a, b, n), alert: (t, m) => UI.alert(t, m),
    busy: (on, m) => UI.busy(on, m), progress: (a, b, c) => UI.progress(a, b, c),
    statusSlot: () => UI.statusSlot(),
    ribbonGroup: (tab, label) => {
      const pane = $('.rpane[data-pane="' + tab + '"]'); if(!pane) return null;
      const g = h("div", { class: "rg" }, h("div", { class: "rgb" }), h("div", { class: "rgl", text: label }));
      pane.appendChild(g);
      return g.firstChild;
    },
    ribbonButton: (group, ic, label, title, fn) => {
      const b = h("button", { class: "rbig", title: title || label, html: icon(ic, 24) + "<span>" + esc(label) + "</span>" });
      b.addEventListener("mousedown", e => e.preventDefault());
      b.addEventListener("click", fn);
      group.appendChild(b);
      return b;
    },
    icon
  },
  // 試験と連携のための内部への窓
  _: Inside
};
/* 好みを外（ランチャー）から読み込んだ後、画面に反映する */
Grimoire.refreshPrefs = () => {
  const P = Prefs;
  const setChk = (id, v) => { const e = $(id); if(e) e.checked = !!v; };
  setChk("#vGuides", P.get("guides", false)); Book.el.classList.toggle("guides", P.get("guides", false));
  setChk("#vMarks", P.get("marks", true)); Book.el.classList.toggle("nomarks", !P.get("marks", true));
  setChk("#vRail", P.get("rail", true)); setChk("#vPanel", P.get("panel", true));
  $("#main").classList.toggle("norail", !P.get("rail", true)); $("#main").classList.toggle("nopanel", !P.get("panel", true));
  setChk("#withType", P.get("withType", false)); setChk("#exSpread", P.get("exSpread", false));
  ["paintScale", "paintBg", "paintType"].forEach(k => Ribbon[k] && Ribbon[k]());
  const tb = $('#tabs button[data-tab="' + P.get("tab", "home") + '"]'); if(tb) tb.click();
  Gallery.loadMine(P.get("myThemes", MY_THEMES));
  Book.fitZoom();
};
/* 挿絵棚などから「選んでいる図に足す」 */
Grimoire.addToSelectedFigure = async src => {
  const f = Figures.selected(); if(!f) return false;
  const x = typeof src === "string" ? await Figures.processSrc(src) : src;
  const set = f.querySelector(".figset");
  Hist.commit();
  const tmp = Figures.makeFig([x], { caption: false });
  const cell = tmp.querySelector(".fcell");
  set.appendChild(cell);
  const n = Figures.cells(f).length;
  if(!Figures.isFree(f)){ f.classList.remove("wrap-s", "wrap-e"); f.style.width = Math.min(100, Math.max(Figures.widthOf(f), 44 * n)) + "%"; }
  Figures.labelFig(f); Book.requestLayout(40); Hist.note(); Figures.syncBox();
  UI.toast("図に足しました（計 " + n + " 枚）");
  return true;
};

/* =========================================================
   起動
========================================================= */
(function boot(){
  // 丁を縦に積む組版には「段の折り返し」（Chrome / Edge 145 以降）が要る
  const okWrap = window.CSS && CSS.supports && CSS.supports("column-wrap: wrap") && CSS.supports("column-height: 100px");
  if(!okWrap){
    const ver = (navigator.userAgent.match(/(?:Chrome|Edg)\/(\d+)/) || [])[1] || "?";
    setTimeout(() => UI.alert("ブラウザの更新が必要です",
      "写本工房の組版は、段を丁ごとに折り返す新しい機能（Chrome / Edge 145 以降）を使います。いまのブラウザ（版 " + ver + "）では丁の並びが崩れます。"
      + " Microsoft Edge か Google Chrome を最新版に更新してから開き直してください。ランチャーのアプリ窓（WebView2）も Edge の更新で新しくなります。"), 300);
  }
  UI.setScale(Prefs.get("uiScale", null));
  Book.init();
  Live.init();
  Hist.init();
  Edit.init();
  Figures.init();
  Objs.init();
  World.init();
  HeadEdit.init();
  TableBar.init();
  Ribbon.init();
  Keys.init();
  Panel.init();
  Rail.init();
  Status.init();
  Gallery.loadMine(Prefs.get("myThemes", []));
  const launcher = new URLSearchParams(location.search).has("t");
  Hist.suspend(() => {
    Book.flow.innerHTML = SEED_TEXT;
    Edit.normalizeFlow();
  });
  Book.el.classList.toggle("guides", Prefs.get("guides", false));
  Book.applyStyle();
  Book.fitZoom();
  Book.layoutNow();
  Hist.reset();
  IO.setDirty(false);
  IO.startAutosave();
  Bus.emit("loaded");
  Bus.emit("style");
  Ribbon.syncState();
  Ribbon.paintScale();
  Bridge.init();
  Start.initPlaceholders();
  Find.init();
  if(!launcher) setTimeout(() => Start.boot(), 400);
  // 入力位置は文書の終わりに置いておく（頭文字の段落の頭に置くと、打った字が頭文字になってしまう）
  try{ const ps = Book.flow.querySelectorAll(":scope > p, :scope > h1, :scope > h2, :scope > h3"); const p = ps[ps.length - 1]; if(p) Edit.caretAt(p, p.textContent.length, false); }catch(e){}
})();

Object.assign(late, { Grimoire });

export { Grimoire };
