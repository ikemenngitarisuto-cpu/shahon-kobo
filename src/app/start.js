/* =========================================================
   最初の画面：白紙から／文例から／最近の原稿（紙面の小さな絵つき）／前回の続き
   ・閉じるのは「白紙から」か × か外側のクリック（Esc に頼らない）
   ・「次から出さない」で出なくなる（表示タブの「最初の画面」でいつでも開ける）
   あわせて、文例の当て方・「○○」の仮の文字・最近の原稿の記録もここで持つ
========================================================= */
import { Gallery } from "./gallery.js";
import { icon } from "./icons.js";
import { UI } from "./ui.js";
import { Bus, IDB, Prefs, h } from "../base/dom.js";
import { late } from "../base/late.js";
import { Bridge } from "../doc/bridge.js";
import { Hist } from "../doc/history.js";
import { IO } from "../doc/io.js";
import { TextIO } from "../doc/text.js";
import { World } from "../doc/world.js";
import { Edit } from "../edit/editing.js";
import { Book } from "../layout/book.js";
import { BUNREI } from "../parts/bunrei.js";
import { THEMES } from "../parts/themes.js";
import { Export } from "../render/export.js";

const Start = (() => {
  /* ---------- 最近の原稿（HTML だけのときは、ファイルの手がかりを端末の中に残す） ---------- */
  async function remember(name, opt){
    opt = opt || {};
    if(!name) return;
    let thumb = "";
    try{ const c = await Export.renderPage(0, { scale: .22 }); thumb = c.toDataURL("image/jpeg", .72); }catch(e){}
    let list = [];
    try{ list = (await IDB.get("recent")) || []; }catch(e){}
    list = list.filter(x => x.name !== name);
    list.unshift({ name, at: Date.now(), thumb, handle: opt.handle || null, via: opt.via || (opt.handle ? "handle" : "") });
    try{ await IDB.set("recent", list.slice(0, 8)); }catch(e){}
  }
  async function recent(){ try{ return (await IDB.get("recent")) || []; }catch(e){ return []; } }

  /* ---------- 文例を当てる ---------- */
  function applyBunrei(b){
    const go = () => {
      IO.newDoc();
      if(b.doc){ IO.load(JSON.parse(JSON.stringify(b.doc)), { name: "" }); IO.name = ""; Bus.emit("name", ""); }
      else {
        Gallery.apply(b.theme, true, "", 1);
        Hist.suspend(() => { Book.flow.innerHTML = TextIO.toHTML(World.fill(b.body)); });
        Edit.normalizeFlow();
        Book.layoutNow();
      }
      Hist.reset();
      IO.setDirty(true); IO.keptUpTo();          // 開いただけの文例は、直すまで残さない（いつでも開き直せる）
      UI.toast("文例「" + b.label + "」から始めます。「○○」はクリックで丸ごと選べます");
    };
    IO.replaceWith("いまの原稿を閉じて、文例「" + b.label + "」から始めます。", go, "始める");
  }
  async function myBunrei(){ try{ return (await IDB.get("myBunrei")) || []; }catch(e){ return []; } }
  async function saveAsBunrei(){
    const label = await UI.prompt("文例の名前", (Book.docTitle() || "わたしの文例").slice(0, 20), { hint: "いまの原稿（装丁・頭書きの欄・本文）を、文例として残します。最初の画面の「文例から」に並びます。" });
    if(!label) return;
    const list = (await myBunrei()).filter(x => x.label !== label);
    list.push({ id: "my:" + Date.now(), label, note: "自分で残した文例", doc: IO.serialize() });
    await IDB.set("myBunrei", list);
    UI.toast("文例「" + label + "」を残しました");
  }

  /* ---------- 画面 ---------- */
  function card(title, note, body, onClick, cls){
    const c = h("button", { class: "stcard" + (cls ? " " + cls : "") }, body || null, h("b", { text: title }), note ? h("span", { text: note }) : null);
    c.addEventListener("click", onClick);
    return c;
  }
  async function show(opt){
    opt = opt || {};
    const cont = opt.cont || null;
    const rec = opt.recent || (await recent()).map(r => ({ name: r.name, at: r.at, thumb: r.thumb, open: () => openRecent(r) }));
    const mine = await myBunrei();
    const pane = h("div", { class: "stpane" });
    const tabs = h("div", { class: "sttabs" });
    const showBunrei = () => {
      pane.innerHTML = "";
      const grid = h("div", { class: "stgrid" });
      for(const b of BUNREI.concat(mine)){
        const th = h("div", { class: "stmini" });
        const t = THEMES.find(x => x.id === b.theme);
        if(t){ try{ th.appendChild(Gallery.mini(t, 120, true)); }catch(e){} }
        grid.appendChild(card(b.label, b.note, th, () => { UI.closeSheet(); applyBunrei(b); }));
      }
      pane.appendChild(grid);
    };
    const showRecent = () => {
      pane.innerHTML = "";
      if(!rec.length){ pane.appendChild(h("p", { class: "phint", text: "まだありません。保存した原稿がここに並びます。" })); return; }
      const grid = h("div", { class: "stgrid" });
      for(const r of rec){
        const th = h("div", { class: "stmini" }, r.thumb ? h("img", { src: r.thumb, alt: "" }) : h("i", { text: "—" }));
        const when = r.at ? new Date(r.at).toLocaleString("ja-JP", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }) : (r.mtime || "");
        grid.appendChild(card(r.name, when, th, () => { UI.closeSheet(); r.open(); }));
      }
      pane.appendChild(grid);
    };
    const tabDefs = [["bunrei", "文例から", showBunrei], ["recent", "最近の原稿", showRecent]];
    let cur = opt.tab || (cont ? "" : "bunrei");
    const paintTabs = () => {
      tabs.innerHTML = "";
      tabs.appendChild(card("白紙から", "いまの装丁で、何も書いていない紙から", null, () => UI.closeSheet(), "big"));
      for(const [k, l, fn] of tabDefs){
        tabs.appendChild(card(l, k === "bunrei" ? BUNREI.length + mine.length + " 種" : rec.length + " 件", null, () => { cur = k; paintTabs(); fn(); }, "big" + (cur === k ? " on" : "")));
      }
      if(cont) tabs.appendChild(card("前回の続き", cont.label, null, () => { UI.closeSheet(); cont.open(); }, "big gold"));
    };
    paintTabs();
    const def = tabDefs.find(t => t[0] === cur); if(def) def[2]();
    const never = h("input", { type: "checkbox", checked: Prefs.get("startScreen", true) === false });
    never.onchange = () => Prefs.set("startScreen", never.checked ? false : true);
    UI.sheet(h("div", { class: "start" },
      h("div", { class: "sthead" }, h("h4", { text: "写本工房" }), h("span", { class: "phint", text: "どこから始めますか" }),
        h("button", { class: "shx", title: "閉じる（白紙から）", html: icon("close", 14), onclick: () => UI.closeSheet() })),
      tabs, pane,
      h("label", { class: "stnever" }, never, document.createTextNode(" 次から、この画面を出さない（表示タブの「最初の画面」でいつでも開けます）"))), { width: "min(1080px, 94vw)" });
  }
  function openRecent(r){
    if(r.handle) IO.replaceWith("いまの原稿を閉じて、「" + r.name + "」を開きます。", () => openHandle(r), "開く");
    else UI.toast("この原稿は「原稿を開く」から開いてください");
  }
  async function openHandle(r){
      try{
        if((await r.handle.queryPermission({ mode: "readwrite" })) !== "granted") await r.handle.requestPermission({ mode: "readwrite" });
        const f = await r.handle.getFile();
        IO.load(JSON.parse(await f.text()), { name: r.name });
        IO.useHandle && IO.useHandle(r.handle, f.name);
        UI.toast("開きました：" + f.name);
      }catch(e){ UI.alert("開けませんでした", (e && e.message) || "ファイルが見つかりません（動かしたか、消したかもしれません）"); }
  }
  /* 起動のとき：HTML だけなら前回の続き（端末の中の自動保存）と一緒に出す */
  async function boot(){
    if(Bridge.on) return;          // ランチャーのときは、つながってから Bridge が出す
    let cont = null;
    try{
      const rec = await IDB.get("autosave");
      if(rec && rec.data){
        const t = new Date(rec.at).toLocaleString("ja-JP", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
        cont = { label: t + " の自動保存" + (rec.name ? "「" + rec.name + "」" : ""), open: () => { IO.load(rec.data, { name: rec.name || "" }); IO.setDirty(true); } };
      }
    }catch(e){}
    if(Prefs.get("startScreen", true) === false){ if(cont) IO.recoverOffer(); window.__booted = true; return; }
    await show({ cont });
    window.__booted = true;
  }

  /* ---------- 「○○」：クリックすると丸ごと選ぶ ---------- */
  function initPlaceholders(){
    Book.flow.addEventListener("click", e => {
      if(e.detail > 1) return;
      const sel = getSelection();
      if(!sel.isCollapsed || !sel.anchorNode || sel.anchorNode.nodeType !== 3) return;
      const t = sel.anchorNode.nodeValue, o = sel.anchorOffset;
      let a = o, b = o;
      while(a > 0 && t[a - 1] === "○") a--;
      while(b < t.length && t[b] === "○") b++;
      if(b - a >= 2){
        const r = document.createRange(); r.setStart(sel.anchorNode, a); r.setEnd(sel.anchorNode, b);
        sel.removeAllRanges(); sel.addRange(r);
      }
    });
  }
  return { show, boot, remember, recent, applyBunrei, saveAsBunrei, initPlaceholders };
})();

Object.assign(late, { Start });

export { Start };
