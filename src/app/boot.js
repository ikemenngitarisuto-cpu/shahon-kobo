/* =========================================================
   ほかの部品と試験から使う窓口と、起動の順番
========================================================= */
import { Gallery } from "./gallery.js";
import { Inside } from "./inside.js";
import { Link } from "./link.js";
import { Panel } from "./panel.ts";
import { Rail, Status } from "./rail.ts";
import { Start } from "./start.ts";
import { Strip } from "./strip.ts";
import { Cmd, Keys, UI } from "./ui.ts";
import { Bus, Prefs } from "../base/dom.js";
import { late } from "../base/late.js";
import { Hist } from "../doc/history.js";
import { IO } from "../doc/io.js";
import { World } from "../doc/world.js";
import { Edit } from "../edit/editing.js";
import { Figures } from "../edit/figures.js";
import { Find } from "../edit/find.js";
import { HeadEdit } from "../edit/headedit.js";
import { Objs } from "../edit/objects.js";
import { Book } from "../layout/book.js";
import { MY_THEMES, S, SEED_TEXT } from "../parts/themes.js";
import { Export } from "../render/export.js";
import { Live, paintPage } from "../render/live.ts";

const Grimoire = window.Grimoire = {
  version: APP_VERSION,
  handlers: {},
  serialize: () => IO.serialize(), load: (d, opt) => IO.load(d, opt), newDoc: () => IO.newDoc(), docName: () => IO.name,
  pageCount: () => Book.n, currentPage: () => Book.cur,
  renderPage: (i, opt) => Export.renderPage(i, opt), exportPages: opt => Export.run(opt),
  insertImage: (src, opt) => Figures.insertSources([src], opt || {}), selectedFigure: () => Figures.selected(),
  loadThemes: list => Gallery.loadMine(list), prefs: Prefs, on: (ev, fn) => Bus.on(ev, fn),
  // 試験と連携のための内部への窓
  _: Inside
};
/* 好みを裏方から読み込んだ後、画面に反映する */
Grimoire.refreshPrefs = () => { UI.setScale(Prefs.get("uiScale", null)); Cmd.view(); Gallery.loadMine(Prefs.get("myThemes", MY_THEMES)); Rail.render(); Book.fitZoom(); };
/* 挿絵棚などから「選んでいる図に足す」 */
Grimoire.addToSelectedFigure = async src => {
  const f = Figures.selected(); if(!f) return false;
  const x = typeof src === "string" ? await Figures.processSrc(src) : src;
  const set = f.querySelector(".figset");
  Hist.commit();
  const tmp = Figures.makeFig([x], { caption: false });
  set.appendChild(tmp.querySelector(".fcell"));
  const n = Figures.cells(f).length;
  if(!Figures.isFree(f)){ f.classList.remove("wrap-s", "wrap-e"); f.style.width = Math.min(100, Math.max(Figures.widthOf(f), 44 * n)) + "%"; }
  Figures.labelFig(f); Book.requestLayout(40); Hist.note(); Figures.syncBox();
  UI.toast("図に足しました（計 " + n + " 枚）");
  return true;
};
Object.assign(late, { Grimoire });

/* 見本を描くためだけの小窓（mihon.ts が隠して開く）。原稿も裏方も使わない */
function mihon(){
  document.documentElement.classList.add("mihon"); Prefs.saver = null; Prefs._save = () => {};
  Book.init(); Live.init({ quiet: true }); Hist.init(); Edit.init(); Figures.init(); Objs.init(); World.init();
  let line = Promise.resolve();
  Grimoire.mihon = (X, html, K) => { const go = line.then(async () => {
    Hist.suspend(() => { for(const k of Object.keys(S)) delete S[k]; Object.assign(S, X); Book.flow.innerHTML = html; Book.freeBack.innerHTML = ""; Book.freeFront.innerHTML = ""; Edit.normalizeFlow(); });
    Book.applyStyle({ textures: false }); if(!(S.objs || []).length) Objs.retheme(); Objs.sync(); Book.layoutNow(); return paintPage(0, K);
  }); line = go.catch(() => {}); return go; };
}

/* =========================================================
   起動
========================================================= */
function boot(){
  // 丁を縦に積む組版には「段の折り返し」（Chrome / Edge 145 以降）が要る
  if(!(window.CSS && CSS.supports && CSS.supports("column-wrap: wrap") && CSS.supports("column-height: 100px"))){
    const ver = (navigator.userAgent.match(/(?:Chrome|Edg)\/(\d+)/) || [])[1] || "?";
    setTimeout(() => UI.alert("ブラウザの更新が必要です", "写本工房の組版は、Chrome・Edge の 145 から入った機能を使います。いまのブラウザ（" + ver + "）では丁の並びが崩れます。Microsoft Edge か Google Chrome を最新版に更新してから、開き直してください。"), 300);
  }
  UI.setScale(Prefs.get("uiScale", null));
  Book.init(); Live.init();
  Hist.init(); Edit.init(); Figures.init(); Objs.init(); World.init(); HeadEdit.init();
  Cmd.init(); Strip.init(); Keys.init(); Panel.init(); Rail.init(); Status.init();
  Gallery.loadMine(Prefs.get("myThemes", []));
  Hist.suspend(() => { S.k5 = true; Book.flow.innerHTML = SEED_TEXT; Edit.normalizeFlow(); });
  Book.applyStyle(); Book.fitZoom(); Book.layoutNow();
  Hist.reset("");
  Bus.emit("loaded"); Bus.emit("style");
  Start.initPlaceholders(); Find.init();
  // 入力位置は文書の終わりに置いておく（頭文字の段落の頭に置くと、打った字が頭文字になってしまう）
  try{ const ps = Book.flow.querySelectorAll(":scope > p, :scope > h1, :scope > h2, :scope > h3"); const p = ps[ps.length - 1]; if(p) Edit.caretAt(p, p.textContent.length, false); }catch(e){}
  Link.init().then(() => { if(!Link.openFirst) return Start.boot(); }).catch(e => console.error(e)).finally(() => { window.__booted = true; });
}
if(location.hash === "#mihon") mihon(); else boot();

export { Grimoire };
