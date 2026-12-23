/* =========================================================
   ランチャーとのつながり（v3.2 の bridge.js を本体に取り込んだもの）
   ランチャー（grimoire_launcher.py）から ?t=合言葉 で開かれたときだけ働く。
   window.Grimoire の窓口だけを使うので、v3.2 のランチャーとも話せる（v4 の機能は ping の features で見分ける）
========================================================= */
import { $, Bus, Prefs, _fontCache, blobToDataURL, h } from "../base/dom.js";
import { late } from "../base/late.js";
import { debounce } from "../base/util.js";
import { IO } from "./io.js";
import { Book } from "../layout/book.js";

const Bridge = (() => {
  const TOKEN = new URLSearchParams(location.search).get("t");
  const on = !!TOKEN && /^https?:$/.test(location.protocol);
  let INFO = null;
  const has = f => !!(INFO && INFO.features && INFO.features.includes(f));

  async function rpc(method, args){
    const r = await fetch("/api", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: TOKEN, method, args: args || {} }) });
    const j = await r.json();
    if(!j.ok) throw new Error(j.error || "処理に失敗しました");
    return j.result;
  }
  const G = () => window.Grimoire;
  const shortPath = p => (p || "").length > 44 ? "…" + p.slice(-43) : (p || "");
  const firstTitle = () => { const t = document.querySelector("#flow > h1"); return t ? t.textContent.trim().replace(/\s+/g, "") : ""; };

  /* ---------- 状態の帯 ---------- */
  function paintSlot(){
    const slot = late.UI.statusSlot(); if(!slot || !INFO) return;
    slot.innerHTML = "";
    const b1 = h("button", { title: INFO.manuscripts, text: "原稿フォルダ", onclick: () => rpc("reveal", { path: INFO.manuscripts }).catch(e => late.UI.toast(e.message)) });
    const b2 = h("button", { title: INFO.exports, text: "書き出しフォルダ", onclick: () => rpc("reveal", { path: INFO.exports }).catch(e => late.UI.toast(e.message)) });
    slot.appendChild(h("span", { class: "lnk" }, document.createTextNode("ランチャー接続中"), b1, b2));
  }

  /* ---------- 保存・開く ---------- */
  async function save(asNew){
    let name = G().docName();
    if(!name || asNew){
      const v = await late.UI.prompt("原稿の名前", name || firstTitle() || "灰の書", { hint: "原稿フォルダに「名前.json」で保存します。同じ名前なら上書きし、前の版は data\\backup に残ります。v3.2 の原稿を初めて上書きするときは「形式4の控え」も残します。" });
      if(v == null) return;
      name = v.trim() || "無題の書";
    }
    try{
      const no = IO.changeNo(), draft = IO.draftId;
      const r = await rpc("save_manuscript", { name, data: G().serialize() });
      G().setDocName(r.name);
      IO.keptUpTo(no);
      if(IO.changeNo() === no) G().markSaved(); else IO.savedAt = new Date();   // 保存している間に打った分は、未保存のまま残す
      dropDraft(draft);
      IO.setPlace && IO.setPlace(r.path || ("原稿\\" + r.name + ".json"));
      late.Start.remember(r.name, { via: "launcher" });
      rpc("autosave_clear", { name: r.name }).catch(() => {});
      late.UI.toast("保存しました　" + r.name + ".json（" + r.kb + "KB）");
    }catch(e){ late.UI.alert("保存できませんでした", e.message); }
  }
  /* 原稿フォルダの原稿を開く。保存していない続きが残っていれば、どちらから始めるか尋ねる */
  async function openManuscript(name){
    try{
      const r = await rpc("load_manuscript", { name });
      G().load(r.data, { name: r.name });
      G().markSaved();
      IO.setPlace && IO.setPlace("原稿\\" + r.name + ".json");
      late.UI.toast("開きました　" + r.name);
      if(r.unsaved){
        let rest = false;
        late.UI.sheet(h("div", {}, h("p", { text: "「" + r.name + "」には、保存していない続き（" + r.unsaved + " の自動保存）があります。続きから開きますか？" }),
          h("div", { class: "foot" },
            h("button", { class: "mbtn", id: "cfNo", text: "保存した所から始める", onclick: () => late.UI.closeSheet() }),
            h("button", { class: "mbtn primary", id: "cfYes", text: "続きから開く", onclick: () => { rest = true; late.UI.closeSheet(); openDraft(r.name); } }))),
          { onClose: () => { if(!rest) rpc("autosave_clear", { name: r.name, keep: true }).catch(() => {}); } });      // 使わない続きも、消さずに控えへ移す
      }
    }catch(e){ late.UI.alert("開けませんでした", e.message); }
  }
  async function openList(){
    let list;
    try{ list = await rpc("list_manuscripts"); }catch(e){ late.UI.toast(e.message); return; }
    const ls = h("div", { class: "mslist" });
    list.forEach(m => {
      const row = h("div", { class: "msrow" }, h("b", { text: m.name }), h("span", { text: m.mtime }), h("span", { text: m.kb + "KB" }));
      row.onclick = () => {
        late.UI.closeSheet();
        IO.replaceWith("いまの原稿を閉じて、「" + m.name + "」を開きます。", () => openManuscript(m.name), "開く");
      };
      ls.appendChild(row);
    });
    // 4.2.1：保存しないまま閉じた原稿（自動保存に残っているもの）も並べる
    let drafts = [];
    if(has("autosave_list")) try{ drafts = await rpc("autosave_list"); }catch(e){}
    drafts = drafts.filter(d => d.id !== IO.autoNameNow());
    const ds = h("div", { class: "mslist" });
    drafts.forEach(d => {
      const row = h("div", { class: "msrow" }, h("b", { text: d.name || d.title || "名前のない原稿" }), h("span", { text: d.at }), h("span", { text: d.kb + "KB" }));
      row.onclick = () => {
        late.UI.closeSheet();
        IO.replaceWith("いまの原稿を閉じて、下書きを開きます。", () => openDraft(d.id), "開く");
      };
      ds.appendChild(row);
    });
    late.UI.sheet(h("div", {}, h("h4", { text: "原稿を開く" }), list.length ? null : h("p", { text: "原稿フォルダにまだ原稿がありません。" }), ls,
      drafts.length ? h("h4", { text: "保存していない下書き（自動保存に残っているもの）", style: "margin-top:14px" }) : null, drafts.length ? ds : null,
      h("div", { class: "foot" },
        h("button", { class: "mbtn", text: "原稿フォルダを開く", onclick: () => rpc("reveal", { path: INFO.manuscripts }) }),
        h("button", { class: "mbtn primary", text: "閉じる", onclick: () => late.UI.closeSheet() }))));
  }
  /* 自動保存の 1 つを開く（a = autosave_latest か autosave_load の返り）。残っているものなので、直すまでは残し直さない */
  function openAuto(a){
    G().load(a.data, { name: a.name || "", draftId: a.name ? "" : (a.id || "") });
    IO.setPlace && IO.setPlace("");
    IO.setDirty(true); IO.keptUpTo();
    late.UI.toast("自動保存から開きました。保存するには Ctrl+S");
  }
  async function openDraft(id){
    try{ openAuto(await rpc("autosave_load", { name: id })); }catch(e){ late.UI.alert("開けませんでした", e.message); }
  }
  /* 名前を付けた・保存したあとは、名前のないころの下書きを片づける */
  function dropDraft(draft){
    if(!draft) return;
    if(has("autosave_list")) rpc("autosave_clear", { name: draft }).catch(() => {});
    if(IO.draftId === draft) IO.draftId = "";
  }
  function newDoc(go){
    IO.replaceWith("いまの原稿を閉じて、新しく始めます。", () => { go(); G().setDocName(""); }, "新しく始める");
  }

  /* ---------- 画像の書き出し（フォルダへ直接） ---------- */
  async function saveImages(list, meta){
    const d = new Date(), z = n => String(n).padStart(2, "0");
    const folder = (G().docName() || meta.base || "無題") + "_" + d.getFullYear() + z(d.getMonth() + 1) + z(d.getDate()) + "-" + z(d.getHours()) + z(d.getMinutes()) + z(d.getSeconds());
    let last = null;
    for(let i = 0; i < list.length; i++){
      late.UI.progress(i, list.length, "フォルダへ書き出しています");
      const url = await blobToDataURL(list[i].blob);
      last = await rpc("export_png", { folder, name: list[i].name, dataurl: url });
    }
    late.UI.progress(null);
    late.UI.sheet(h("div", {}, h("h4", { text: "書き出しました（" + list.length + " 枚）" }), h("p", { text: last.folder }),
      list[0] && list[0].w ? h("p", { class: "phint", text: list[0].w + " × " + list[0].h + " px" }) : null,
      h("div", { class: "foot" },
        h("button", { class: "mbtn", text: "フォルダを開く", onclick: () => rpc("reveal", { path: last.folder }) }),
        h("button", { class: "mbtn primary", text: "閉じる", onclick: () => late.UI.closeSheet() }))));
  }

  /* ---------- 挿絵棚（フォルダはいくつでも、名前で絞り込み。見本の絵はブラウザが縮めて出す） ---------- */
  let shelf = null, shelfT = null, shelfSig = "", curDir = "", filter = "";
  function buildShelf(){
    shelf = h("div", { id: "ishelf" });
    const pick = h("button", { text: "フォルダを足す", onclick: async () => { try{ INFO = await rpc("pick_folder", { which: "watch" }); curDir = INFO.watch || curDir; shelfSig = ""; drawShelf(); }catch(e){ late.UI.toast(e.message); } } });
    const close = h("button", { text: "×", title: "閉じる", onclick: () => toggleShelf(false) });
    const flt = h("input", { type: "search", placeholder: "名前で絞り込む", class: "isfilter" });
    flt.addEventListener("input", debounce(() => { filter = flt.value.trim(); shelfSig = ""; drawShelf(); }, 250));
    shelf.append(h("div", { class: "ishead" }, h("b", { text: "挿絵棚" }), pick, close), h("div", { class: "isdirs" }), flt, h("div", { class: "isgrid" }),
      h("div", { class: "isfoot", text: "紙の上へドラッグで挿入（余白へ落とすと自由配置）。クリックで入力位置へ、Shift＋クリックで選んでいる図に並べます。" }));
    $("#main").style.position = "relative";
    $("#main").appendChild(shelf);
  }
  function toggleShelf(show){
    if(!shelf) buildShelf();
    const v = show == null ? !shelf.classList.contains("show") : show;
    shelf.classList.toggle("show", v);
    clearInterval(shelfT);
    if(v){ drawShelf(); shelfT = setInterval(() => drawShelf(true), 4000); }
  }
  async function drawShelf(quiet){
    let r;
    try{ r = await rpc("list_images", has("watch_dirs") ? { limit: 80, dir: curDir, filter } : { limit: 60 }); }catch(e){ if(!quiet) late.UI.toast(e.message); return; }
    curDir = r.dir || curDir;
    const sig = r.dir + "|" + (r.dirs || []).join(",") + "|" + r.items.map(i => i.name + i.at).join(",");
    if(sig === shelfSig) return;
    shelfSig = sig;
    const dirs = shelf.querySelector(".isdirs"); dirs.innerHTML = "";
    for(const d of (r.dirs || (r.dir ? [r.dir] : []))){
      const tab = h("button", { class: d === r.dir ? "on" : "", title: d, text: shortPath(d.split(/[\\/]/).pop() || d) });
      tab.onclick = () => { curDir = d; shelfSig = ""; drawShelf(); };
      if(has("watch_dirs")){
        tab.oncontextmenu = e => { e.preventDefault(); late.UI.confirm("挿絵棚から「" + d + "」を外しますか？（フォルダの中身は消えません）", async () => { INFO = await rpc("watch_remove", { dir: d }); curDir = ""; shelfSig = ""; drawShelf(); }, "外す"); };
      }
      dirs.appendChild(tab);
    }
    const grid = shelf.querySelector(".isgrid"); grid.innerHTML = "";
    if(!r.items.length){
      grid.appendChild(h("div", { class: "isempty", text: r.dir ? (filter ? "名前に「" + filter + "」を含む画像がありません。" : "このフォルダに画像がありません。新しい画像ができると自動で並びます。") : "「フォルダを足す」で ComfyUI の出力フォルダなどを指定すると、新しい順に並びます。" }));
      return;
    }
    for(const it of r.items){
      const src = it.url || it.thumb;
      const cell = h("div", { class: "isitem", draggable: "true", title: it.name },
        src ? h("img", { src, alt: "", loading: "lazy", decoding: "async" }) : h("div", { class: "ph", text: "画像" }),
        h("div", { class: "cap", text: it.at + "　" + it.name }));
      cell.addEventListener("dragstart", e => {
        e.dataTransfer.setData("application/x-grimoire-path", it.path);
        e.dataTransfer.setData("text/plain", it.name);
        e.dataTransfer.effectAllowed = "copy";
        const im = cell.querySelector("img"); if(im) e.dataTransfer.setDragImage(im, 40, 40);
      });
      cell.addEventListener("click", async ev => {
        try{
          const img = await rpc("read_image", { path: it.path });
          const s2 = img.w ? { src: img.dataurl, w: img.w, h: img.h } : img.dataurl;
          if(ev.shiftKey && G().selectedFigure()){ await G().addToSelectedFigure(s2); return; }
          await G().insertImage(s2, {});
          late.UI.toast("挿絵を入れました（" + img.kb + "KB）");
        }catch(e){ late.UI.toast(e.message); }
      });
      grid.appendChild(cell);
    }
  }
  async function resolveDrop(dt){
    const path = dt.getData("application/x-grimoire-path");
    if(!path) return [];
    const img = await rpc("read_image", { path });
    return [img.w ? { src: img.dataurl, w: img.w, h: img.h } : img.dataurl];
  }

  /* ---------- 字体：fonts フォルダの字体をそのまま使う ---------- */
  async function loadFonts(){
    if(!has("fonts")) return;
    let r;
    try{ r = await rpc("list_fonts"); }catch(e){ return; }
    let n = 0;
    // 字体ファイルの中の名前（英字名・日本語名）とファイル名の、どれで書いても使えるように
    for(const f of r.items || []){
      try{
        const buf = await (await fetch(f.url)).arrayBuffer();
        const desc = { weight: String(f.weight || 400), style: f.italic ? "italic" : "normal" };
        for(const fam of (f.families && f.families.length ? f.families : [f.name])){
          const ff = new FontFace(fam, buf, desc);
          await ff.load();
          document.fonts.add(ff);
        }
        late.Fonts.keep(f.families && f.families.length ? f.families : [f.name], buf, desc);
        n++;
      }catch(e){ console.warn("字体を読めませんでした", f.file); }
    }
    window.__launcherFonts = (r.items || []).map(f => ({ file: f.file, families: f.families || [f.name], weight: f.weight }));
    late.Fonts.dir = r.dir || "";
    if(n){ _fontCache.clear(); Bus.emit("fonts", r.items); Book.applyStyle({ textures: false }); }
  }

  /* ---------- 起動.bat やショートカットへ落としたファイル ---------- */
  async function openDropped(paths){
    for(const p of paths || []){
      try{
        const f = await rpc("read_file", { path: p });
        if(f.kind === "json"){
          IO.replaceWith("いまの原稿を閉じて、「" + f.name + "」を開きます。", () => { G().load(f.data, { name: f.name }); IO.setPlace && IO.setPlace(p); late.UI.toast("開きました　" + f.name); }, "開く");
        } else if(f.kind === "text"){
          if(IO.importText) IO.importText(f.text, { name: f.name, md: f.ext !== ".txt" || true });
        } else if(f.kind === "image"){
          await G().insertImage(f.dataurl, {});
        }
      }catch(e){ late.UI.toast(e.message); }
    }
  }
  function listen(){
    if(!has("events") || !window.EventSource) return;
    const es = new EventSource("/events?t=" + encodeURIComponent(TOKEN));
    es.onmessage = e => {
      let ev = null; try{ ev = JSON.parse(e.data); }catch(err){ return; }
      if(ev && ev.type === "files"){ window.focus(); openDropped(ev.paths); }
    };
  }

  /* ---------- 組み込み ---------- */
  /* 自動保存の名前：原稿の名前。まだ名前がなければ、原稿ごとに別の下書きの名前（古いランチャーなら、これまでどおり 1 つ） */
  const autoName = () => has("autosave_list") ? IO.autoName() : IO.name;
  const autoArgs = (data, name) => has("autosave_list") ? { data, name, at: Date.now() } : { data, name };
  async function install(){
    const g = G();
    g.setHandlers({
      save, open: openList, newDoc,
      autosave: async data => {
        const name = autoName(), draft = IO.draftId, r = await rpc("autosave", autoArgs(data, name));
        if(draft !== name) dropDraft(draft);          // 途中で名前が付いた：名前のないころの下書きは要らない
        g.markAutosaved(); return r;
      },
      saveImages, resolveDrop,
      saveThemes: list => rpc("themes_set", { themes: list }).catch(() => {})
    });
    try{ const pr = await rpc("prefs_get"); if(pr && typeof pr === "object"){ g.prefs.merge(pr); g.refreshPrefs(); } }catch(e){}
    g.prefs.saver = data => rpc("prefs_set", { prefs: data }).catch(() => {});
    try{ const th = await rpc("themes_get"); if(Array.isArray(th) && th.length) g.loadThemes(th); }catch(e){}
    const grp = document.getElementById("insImgGroup");
    if(grp) g.ui.ribbonButton(grp, "shelf", "挿絵棚", "挿絵棚のフォルダの画像を並べる（ドラッグで挿入）", () => toggleShelf());
    paintSlot();
    if(g.setAutosave) g.setAutosave(Math.max(30, INFO.autosave_sec || 120));
    loadFonts();
    listen();
    // 最初の画面と前回の続き（ファイルを落として開いたときは出さない）
    if(!new URLSearchParams(location.search).has("open")){
      let cont = null;
      try{
        const a = await rpc("autosave_latest");
        if(a && a.newer && a.data) cont = { label: a.at + " の自動保存" + (a.name ? "「" + a.name + "」" : ""), open: () => openAuto(a) };
      }catch(e){}
      if(Prefs.get("startScreen", true) === false){
        if(cont) late.UI.confirm("前回の続き（" + cont.label + "）を開きますか？", cont.open, "続きを開く", "新しく始める");
      } else {
        let list = [];
        try{ list = await rpc("list_manuscripts"); }catch(e){}
        const seen = await late.Start.recent();
        const recent = list.slice(0, 8).map(m => ({ name: m.name, mtime: m.mtime, thumb: (seen.find(x => x.name === m.name) || {}).thumb || "",
          open: () => IO.replaceWith("いまの原稿を閉じて、「" + m.name + "」を開きます。", () => openManuscript(m.name), "開く") }));
        late.Start.show({ cont, recent });
      }
    }
    // 窓を閉じるとき：残っていない変更があれば送る。閉じぎわに送れるのは 64KB までなので、
    // それより大きい原稿（挿絵入り）は、送りはじめてから「閉じますか」を出し、その間に届かせる
    window.addEventListener("beforeunload", e => {
      if(!IO.pendingAutosave()) return;
      const no = IO.changeNo(), body = JSON.stringify({ token: TOKEN, method: "autosave", args: autoArgs(g.serialize(), autoName()) });
      const blob = new Blob([body], { type: "application/json" });
      if(blob.size < 60000){ try{ if(navigator.sendBeacon("/api", blob)) return; }catch(err){} }
      fetch("/api", { method: "POST", headers: { "Content-Type": "application/json" }, body }).then(r => r.json()).then(j => { if(j.ok){ IO.keptUpTo(no); g.markAutosaved(); } }).catch(() => {});
      e.preventDefault(); e.returnValue = "";
    });
    late.UI.toast("ランチャーに接続しました（保存・書き出しはフォルダへ直接）");
  }
  function init(){
    if(!on) return;
    rpc("ping").then(info => { INFO = info; install(); }).catch(() => { /* ランチャーが応答しなければ、ふつうのブラウザの動きのまま */ });
  }
  return { init, get on(){ return on; }, rpc, toggleShelf };
})();

export { Bridge };
