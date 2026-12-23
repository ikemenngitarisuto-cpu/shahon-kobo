/* =========================================================
   保存・読み込み（原稿 v4。旧版 v2/v3 も開ける）
========================================================= */
import { Bus, IDB, Prefs, download, h, readAsText } from "../base/dom.js";
import { late } from "../base/late.js";
import { clamp, hashStr, uid } from "../base/util.js";
import { Hist, Sel } from "./history.js";
import { Edit } from "../edit/editing.js";
import { Figures } from "../edit/figures.js";
import { Objs } from "../edit/objects.js";
import { Book } from "../layout/book.js";
import { Heads } from "../parts/heads.js";
import { PaperParts } from "../parts/paper_parts.js";
import { DEF, S, THEME_MAP, paperOf } from "../parts/themes.js";

const IO = (() => {
  const O = { name: "", dirty: false, savedAt: null, autoAt: null };

  function flowHTML(){
    const c = Book.flow.cloneNode(true);
    c.querySelectorAll("[data-gap]").forEach(e => e.removeAttribute("data-gap"));
    c.querySelectorAll("hr[data-b], hr[data-bh]").forEach(e => { e.removeAttribute("data-b"); e.removeAttribute("data-bh"); });
    return c.innerHTML;
  }
  function freeHTML(){
    const out = [];
    for(const [layer, z] of [[Book.freeBack, "back"], [Book.freeFront, ""]]){
      for(const f of layer.children){
        const c = f.cloneNode(true);
        c.style.left = ""; c.style.top = ""; c.style.width = ""; c.style.transform = "";
        if(!c.getAttribute("style")) c.removeAttribute("style");
        if(z) c.dataset.z = z; else delete c.dataset.z;
        out.push(c.outerHTML);
      }
    }
    return out.join("");
  }
  /* ---------- 原稿の形式 5 ----------
     { v:5, app, appVersion, name, saved, world, page, look, flow, objects, assets, etc }
     page と look は設定（S）を組に分けたもの。紙は 4 つの組（素地・地模様・傷み・透かし）で持つ。
     objects は置きもの（S.objs）と自由配置の挿絵（kind:"figure"）。画像は assets に 1 度だけ持ち、src="asset:…" で指す */
  const MAP5 = [
    ["page.size", "size"], ["page.w", "w"], ["page.h", "h"], ["page.dir", "dir"], ["page.bind", "bind"],
    ["page.margins.x", "mx"], ["page.margins.t", "mt"], ["page.margins.b", "mb"], ["page.margins.auto", "autoInset"],
    ["page.cols.n", "cols"], ["page.cols.gap", "colgap"], ["page.cols.rule", "colrule"], ["page.gap", "gap"],
    ["page.folio.kind", "folio"], ["page.folio.start", "folioStart"], ["page.folio.skip", "folioSkip"], ["page.folio.pos", "folioPos"], ["page.folio.deco", "folioDeco"],
    ["page.runhead", "runhead"], ["page.title", "title"], ["page.sizeFrom", "sizeFrom"],
    ["look.theme", "theme"], ["look.way", "way"], ["look.age", "age"], ["look.prog", "prog"], ["look.seed", "seed"], ["look.paper", "paper"],
    ["look.colors.ink", "ink"], ["look.colors.rubric", "rubric"], ["look.colors.accent", "accent"], ["look.colors.frame", "frameC"], ["look.colors.halo", "halo"], ["look.colors.glow", "glow"],
    ["look.type.jp", "jp"], ["look.type.lt", "lt"], ["look.type.fh", "fh"], ["look.type.fs", "fs"], ["look.type.lh", "lh"], ["look.type.ls", "ls"], ["look.type.pgap", "pgap"],
    ["look.type.indent", "indent"], ["look.type.inkfx", "inkfx"], ["look.type.hdfx", "hdfx"],
    ["look.deco.dropcap", "dropcap"], ["look.deco.h1", "h1s"], ["look.deco.h2", "h2s"], ["look.deco.h2mark", "h2mark"], ["look.deco.divider", "divider"],
    ["look.deco.bullet", "bullet"], ["look.deco.gutter", "gutter"],
    ["look.frame.id", "frame"], ["look.frame.pages", "framePages"], ["look.head", "head"], ["look.foot", "foot"]
  ];
  const clone = v => v === undefined ? undefined : JSON.parse(JSON.stringify(v));
  function setPath(o, path, v){ const ks = path.split("."); let x = o; for(let i = 0; i < ks.length - 1; i++) x = x[ks[i]] || (x[ks[i]] = {}); x[ks[ks.length - 1]] = v; }
  function getPath(o, path){ return path.split(".").reduce((x, k) => (x == null ? undefined : x[k]), o); }
  /* 画像を assets へ（同じ絵は 1 度だけ） */
  const DATA_RE = /data:image\/(?:[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]+|svg\+xml;[^"'\s)]+)/g;
  function packAssets(str, assets){
    return str.replace(DATA_RE, u => {
      if(u.length < 400) return u;
      const key = "a" + (hashStr(u) >>> 0).toString(36) + u.length.toString(36);
      assets[key] = u;
      return "asset:" + key;
    });
  }
  function unpackAssets(str, assets){
    if(!str || !assets) return str;
    return str.replace(/asset:(a[a-z0-9]+)/g, (m, key) => assets[key] || m);
  }
  function figureObjects(){
    const out = [];
    for(const [layer, z] of [[Book.freeBack, "back"], [Book.freeFront, "front"]]){
      for(const f of layer.children){
        const c = f.cloneNode(true);
        c.style.left = ""; c.style.top = ""; c.style.width = ""; c.style.transform = "";
        if(!c.getAttribute("style")) c.removeAttribute("style");
        if(z === "back") c.dataset.z = "back"; else delete c.dataset.z;
        out.push({ id: uid("f"), kind: "figure", pages: "this", page: +f.dataset.p || 0, layer: z, from: "user", html: c.outerHTML });
      }
    }
    return out;
  }
  function serialize(){
    const X = JSON.parse(JSON.stringify(S));
    const out = { v: 5, app: "写本工房", appVersion: APP_VERSION, name: O.name || "", saved: new Date().toISOString(), world: X.world || null, page: {}, look: {}, flow: "", objects: [], assets: {} };
    const used = new Set(["objs", "world"]);
    for(const [path, k] of MAP5){
      used.add(k);
      if(X[k] === undefined) continue;
      setPath(out, path, k === "paper" ? PaperParts.toGroups(X[k]) : X[k]);
    }
    const etc = {};
    for(const k of Object.keys(X)) if(!used.has(k)) etc[k] = X[k];
    if(Object.keys(etc).length) out.etc = etc;
    out.flow = packAssets(flowHTML(), out.assets);
    out.objects = (X.objs || []).concat(figureObjects().map(o => Object.assign(o, { html: packAssets(o.html, out.assets) })));
    return out;
  }
  O.serialize = serialize;
  /* 形式 5 → 読み込み用の形（S・本文・自由配置の挿絵・置きもの） */
  function fromV5(d){
    const X = JSON.parse(JSON.stringify(DEF));
    for(const [path, k] of MAP5){
      const v = getPath(d, path);
      if(v === undefined) continue;
      X[k] = k === "paper" ? PaperParts.fromGroups(v) : clone(v);
    }
    Object.assign(X, clone(d.etc) || {});
    if(d.world) X.world = clone(d.world);
    const objs = (d.objects || []).filter(o => o && o.kind !== "figure");
    const free = (d.objects || []).filter(o => o && o.kind === "figure").map(o => unpackAssets(o.html || "", d.assets)).join("");
    X.objs = clone(objs);
    return { v: 5, S: X, flow: unpackAssets(d.flow || "", d.assets), free, name: d.name };
  }

  /* ---------- 旧版からの移し替え ---------- */
  const SENT_END = /[。．.！!？?」』）)…―—〕】]$/;
  function migrateS(o){
    const X = JSON.parse(JSON.stringify(DEF));
    if(o.w) X.w = o.w; if(o.h) X.h = o.h;
    if(o.dir) X.dir = o.dir;
    if(o.bind) X.bind = o.bind;
    const pad = +o.pad || 64; X.mx = pad; X.mt = pad; X.mb = Math.round(pad * 1.1);
    for(const k of ["fs", "lh", "ls", "ink", "rubric", "frame", "frameC", "folio", "seed", "jp", "lt"]) if(o[k] != null) X[k] = o[k];
    if(o.indent === false) X.indent = false;
    X.accent = o.frameC || X.accent;
    X.inkfx = o.bleed === "ink-heavy" ? "heavy" : o.bleed === "ink-bleed" ? "bleed" : "";
    if(typeof o.mark === "string"){ const m = o.mark.replace(/^["']|["']$/g, "").replace(/\\([0-9a-f]{2,6})\s?/gi, (_, hx) => String.fromCodePoint(parseInt(hx, 16))).trim(); X.h2mark = m; }
    const t = THEME_MAP[o.theme];
    const paper = t ? paperOf(t) : { mottle: .4, grain: .35, edge: "clean" };
    if(o.paper) paper.base = o.paper;
    for(const k of ["burn", "burnC", "fox", "grain", "wear"]) if(o[k] != null) paper[k] = o[k];
    X.paper = paper;
    if(t){
      X.theme = t.id;
      for(const k of ["dropcap", "h1s", "h2s", "divider", "hdfx", "glow", "halo", "folioDeco", "folioPos", "runhead", "gutter", "bullet"]) if(t.look[k] != null) X[k] = t.look[k];
    } else X.theme = "";
    if(o.custom) X.jp = '"' + o.custom.replace(/"/g, "") + '",' + X.jp;
    return X;
  }
  /* 変換の鎖：形式 2／3 → 4 → 5 */
  function migrate(d){
    if(!d || typeof d !== "object") throw new Error("原稿の形式が違います");
    if(d.v === 5) return fromV5(d);
    if(d.v > 5) throw new Error("この原稿は新しい版の写本工房で作られています（形式 " + d.v + "）");
    const d4 = migrate4(d);
    // 形式 4（v3.2）→ 5：紙に刷り込んでいた判・封蝋・添え物を、すべての丁の置きものにする（見た目は変えない）
    const X = Object.assign(JSON.parse(JSON.stringify(DEF)), d4.S || {});
    X.paper = Object.assign({}, (d4.S && d4.S.paper) || {});
    X.objs = Objs.migrateLegacy(X);
    X.legacy = 4;
    // 余白は保存された値のまま（枠の分の自動は切る）。用箋などの枠は、枠・頭書き・脚に分けて「すべての丁」に出す
    X.autoInset = false;
    const sp = Heads.split(X.frame);
    if(sp.head || sp.foot || sp.frame !== X.frame){
      X.frame = sp.frame;
      X.head = sp.head ? { id: sp.head, pages: "all", cont: false, fields: {} } : null;
      X.foot = sp.foot ? { id: sp.foot, pages: "all", fields: {} } : null;
    }
    return { v: 5, S: X, flow: d4.flow, free: d4.free, name: d4.name || d.name, migrated: d4.migrated || 4 };
  }
  function migrate4(d){
    if(d.v === 4) return d;
    if(!Array.isArray(d.pages)) throw new Error("原稿の形式が違います");
    const X = migrateS(d.S || {});
    const box = document.createElement("div");
    const free = [];
    d.pages.forEach((pg, k) => {
      const b = typeof pg === "string" ? pg : (pg.b || "");
      const tmp = document.createElement("div"); tmp.innerHTML = b;
      tmp.querySelectorAll("[data-auto]").forEach(e => e.removeAttribute("data-auto"));
      const kids = Array.from(tmp.children);
      if(k > 0 && kids.length){
        const prev = box.lastElementChild, first = kids[0];
        // 丁の境目で割れていた段落はつなぎ直す
        if(prev && prev.tagName === "P" && first.tagName === "P" && !first.classList.contains("noindent") && !first.querySelector(".dropcap")
           && prev.textContent.trim() && first.textContent.trim() && !SENT_END.test(prev.textContent.trim())){
          while(first.firstChild) prev.appendChild(first.firstChild);
          kids.shift(); first.remove();
        }
      }
      kids.forEach(c => box.appendChild(c));
      if(pg && pg.f){
        const ft = document.createElement("div"); ft.innerHTML = pg.f;
        ft.querySelectorAll("figure").forEach(f => {
          f.dataset.p = k;
          if(f.classList.contains("behind")){ f.classList.remove("behind"); f.dataset.z = "back"; }
          free.push(f.outerHTML);
        });
      }
    });
    return { v: 4, S: X, flow: box.innerHTML, free: free.join(""), migrated: d.v || 2 };
  }

  /* ---------- 読み込み ---------- */
  function load(data, opt){
    opt = opt || {};
    const d = migrate(data);
    const X = Object.assign(JSON.parse(JSON.stringify(DEF)), d.S || {});
    X.paper = Object.assign({}, (d.S && d.S.paper) || {});
    if(!Array.isArray(X.objs)) X.objs = [];
    Hist.suspend(() => {
      for(const k of Object.keys(S)) delete S[k];
      Object.assign(S, X);
      Book.flow.innerHTML = d.flow || "<p><br></p>";
      Book.freeBack.innerHTML = ""; Book.freeFront.innerHTML = "";
      const tpl = document.createElement("template"); tpl.innerHTML = d.free || "";
      for(const f of Array.from(tpl.content.querySelectorAll("figure"))){
        f.classList.add("free");
        (f.dataset.z === "back" ? Book.freeBack : Book.freeFront).appendChild(f);
      }
      Book.flow.querySelectorAll("figure").forEach(f => Figures.normalizeFig(f));
      [...Book.freeBack.children, ...Book.freeFront.children].forEach(f => Figures.normalizeFig(f));
      Book.flow.querySelectorAll("p[data-auto]").forEach(p => p.removeAttribute("data-auto"));
      Edit.normalizeFlow();
    });
    O.name = opt.name != null ? opt.name : (d.name || O.name || "");
    O.draftId = opt.draftId || "";
    Figures.deselect();
    Book.applyStyle();
    Figures.relayoutFree();
    Book.layoutNow();
    Hist.reset();
    setDirty(false);
    Book.desk.scrollTop = 0;
    Bus.emit("loaded", d);
    Bus.emit("style");
    if(d.migrated) late.UI.toast("旧版の原稿を新しい形式に移しました。判や封蝋は動かせる「置きもの」になっています（元のファイルはそのままです）", 5200);
    return d;
  }
  O.load = load;
  function newDoc(){
    O.handle = null; setPlace("");
    Hist.suspend(() => {
      Book.flow.innerHTML = "<p><br></p>";
      Book.freeBack.innerHTML = ""; Book.freeFront.innerHTML = "";
      S.objs = (S.objs || []).filter(o => o.from === "theme" && !o.touched);
      delete S.legacy;
    });
    Objs.sync();
    O.name = ""; O.draftId = "";
    S.title = "";
    Figures.deselect();
    Book.layoutNow();
    Hist.reset();
    setDirty(false);
    Book.desk.scrollTop = 0;
    Sel.set(Book.flow.firstChild, 0);
    Bus.emit("loaded");
  }
  O.newDoc = newDoc;

  /* ---------- 変更の印 ----------
     changeNo は直した回数、keptNo は自動保存（か保存）で残し終わった所。同じなら、失うものはない */
  let changeNo = 0, keptNo = 0;
  function setDirty(v){
    if(O.dirty === v) return;
    O.dirty = v;
    if(v) changeNo++;
    Bus.emit("dirtystate", v);
  }
  O.setDirty = setDirty;
  O.changeNo = () => changeNo;
  O.keptUpTo = no => { keptNo = Math.max(keptNo, no == null ? changeNo : no); };
  O.pendingAutosave = () => O.dirty && changeNo !== keptNo;
  Bus.on("dirty", () => { if(O.dirty) changeNo++; else setDirty(true); quietly(); });

  /* ---------- ブラウザで開いたときの保存（ランチャーがあれば差し替わる） ---------- */
  function fileName(){ return ((O.name || S.title || Book.docTitle() || "原稿").replace(/[\\/:*?"<>|]+/g, "_").trim() || "原稿") + ".json"; }
  /* 保存先（状態の帯に常に出す） */
  O.place = "";
  function setPlace(p){ O.place = p || ""; Bus.emit("place", O.place); }
  O.setPlace = setPlace;
  O.importText = (text, opt) => late.TextIO.importAsDoc(text, opt);
  O.useHandle = (hd, name) => { O.handle = hd; setPlace(name || (hd && hd.name) || ""); };
  const PICK_TYPES = [{ description: "写本工房の原稿", accept: { "application/json": [".json"] } }];
  async function writeHandle(hd){
    const w = await hd.createWritable();
    await w.write(JSON.stringify(serialize()));
    await w.close();
  }
  async function save(asNew){
    if(late.Grimoire.handlers.save) return late.Grimoire.handlers.save(asNew);
    // HTML だけで開いているとき：初めの保存で場所を選び、2 回目からは同じファイルへ上書きする
    if(window.showSaveFilePicker){
      try{
        if(!O.handle || asNew) O.handle = await window.showSaveFilePicker({ suggestedName: fileName(), types: PICK_TYPES });
        await writeHandle(O.handle);
        O.name = O.handle.name.replace(/\.json$/i, "");
        Bus.emit("name", O.name);
        setPlace(O.handle.name);
        O.savedAt = new Date();
        setDirty(false);
        late.Start.remember(O.name, { handle: O.handle });
        late.UI.toast("保存しました　" + O.handle.name);
        return;
      }catch(e){
        if(e && e.name === "AbortError") return;
        console.warn("上書き保存ができないので、ダウンロードで保存します", e);
        O.handle = null;
      }
    }
    if(!O.name || asNew){
      const v = await late.UI.prompt("原稿の名前", O.name || Book.docTitle() || "無題の書");
      if(v == null) return;
      O.name = v.trim() || "無題の書";
      Bus.emit("name", O.name);
    }
    const blob = new Blob([JSON.stringify(serialize())], { type: "application/json" });
    download(blob, fileName());
    O.savedAt = new Date();
    setDirty(false);
    late.UI.toast("原稿を保存しました（" + Math.max(1, Math.round(blob.size / 1024)) + "KB）");
  }
  O.save = save;
  let openInput = null;
  function open(){
    if(late.Grimoire.handlers.open) return late.Grimoire.handlers.open();
    if(window.showOpenFilePicker){
      const go2 = async () => {
        try{
          const [hd] = await window.showOpenFilePicker({ types: PICK_TYPES, multiple: false });
          const f = await hd.getFile();
          const d = JSON.parse(await f.text());
          load(d, { name: f.name.replace(/\.json$/i, "") });
          O.handle = d.v === 5 ? hd : null;          // 旧版の原稿は、最初の保存で別の名前を選んでもらう（元のファイルを残すため）
          setPlace(O.handle ? f.name : "");
          if(O.handle) late.Start.remember(O.name || f.name.replace(/\.json$/i, ""), { handle: hd });
          late.UI.toast("開きました：" + f.name + (O.handle ? "" : "（旧版の原稿なので、保存するときは新しい名前で）"));
        }catch(err){ if(!err || err.name !== "AbortError") late.UI.alert("開けませんでした", (err && err.message) || "この原稿は読み込めませんでした"); }
      };
      O.replaceWith("いまの原稿を閉じて、別の原稿を開きます。", go2, "開く");
      return;
    }
    const go = () => {
      if(!openInput){ openInput = h("input", { type: "file", accept: ".json,application/json", style: "display:none" }); document.body.appendChild(openInput); }
      openInput.onchange = async () => {
        const f = openInput.files[0]; openInput.value = "";
        if(!f) return;
        try{
          const d = JSON.parse(await readAsText(f));
          load(d, { name: f.name.replace(/\.json$/i, "") });
          late.UI.toast("開きました：" + f.name);
        }catch(err){ late.UI.alert("開けませんでした", err.message || "この原稿は読み込めませんでした"); }
      };
      openInput.click();
    };
    O.replaceWith("いまの原稿を閉じて、別の原稿を開きます。", go, "開く");
  }
  O.open = open;

  /* ---------- 自動保存（ブラウザでは端末の中に、ランチャーでは data\autosave に） ----------
     4.2.1：直したあと 3 秒ほど手が止まったら、2 分を待たずに残す。打ち続けていても 15 秒ごとに残す */
  let quietT = null, quietMs = 3000, waitFrom = 0, failN = 0;
  /* 名前のない原稿の、下書きとしての名前（原稿ごとに別。次の原稿の自動保存に上書きされないように） */
  O.draftId = "";
  function newDraftId(){
    const d = new Date(), z = (n, k) => String(n).padStart(k || 2, "0");
    return "名前のない原稿 " + d.getFullYear() + "-" + z(d.getMonth() + 1) + "-" + z(d.getDate()) + " " + z(d.getHours()) + z(d.getMinutes()) + z(d.getSeconds()) + z(d.getMilliseconds(), 3);
  }
  O.autoName = () => O.name || O.draftId || (O.draftId = newDraftId());
  O.autoNameNow = () => O.name || O.draftId;
  async function autosave(){
    if(!O.pendingAutosave()) return true;
    const no = changeNo, t0 = performance.now();
    const data = serialize();
    try{
      if(late.Grimoire.handlers.autosave) await late.Grimoire.handlers.autosave(data);
      else await IDB.set("autosave", { data, at: Date.now(), name: O.name });
      O.keptUpTo(no); failN = 0; waitFrom = 0;
      // 大きい原稿ほど間をあける（残すのにかかる時間の 20 倍、3〜15 秒）
      quietMs = clamp((performance.now() - t0) * 20, 3000, 15000);
      O.autoAt = new Date();
      Bus.emit("autosaved", O.autoAt);
      return true;
    }catch(e){
      if(++failN === 2) late.UI.toast("自動保存ができていません。Ctrl+S で保存してください（" + ((e && e.message) || e) + "）", 9000);
      return false;
    }
  }
  function quietly(){
    if(!late.Grimoire.handlers.autosave) return;
    clearTimeout(quietT);
    const now = Date.now(); if(!waitFrom) waitFrom = now;
    const go = () => { if(Book.composing){ quietT = setTimeout(go, 1000); return; } autosave(); };   // 日本語の変換中は待つ
    quietT = setTimeout(go, Math.max(200, Math.min(quietMs, waitFrom + 15000 - now)));
  }
  /* いまの原稿を閉じて fn を行う（新しく・文例・流し込み・別の原稿を開く の共通の入口）。
     保存していない変更があれば尋ね、「はい」なら自動保存へ残してから行う。残せなければ閉じない */
  O.replaceWith = (ask, fn, yes) => {
    const kept = !!late.Grimoire.handlers.autosave;
    const run = async () => {
      clearTimeout(quietT);
      if(kept && !await autosave()){
        late.UI.alert("いまの原稿を残せなかったので、閉じませんでした", "ランチャーが応答しません。「書き出し」タブのテキストの書き出しなどで文章を控えてから、起動し直してください。");
        return;
      }
      fn();
    };
    if(!O.dirty) fn();
    else late.UI.confirm(ask + (kept ? "保存していない変更は自動保存に残します（「開く」の「保存していない下書き」から戻せます）。" : "保存していない変更は失われます。"), run, yes);
  };
  O.autosave = autosave;
  let autoT = null;
  function startAutosave(sec){
    clearInterval(autoT);
    autoT = setInterval(autosave, Math.max(30, sec || Prefs.get("autosaveSec", 120)) * 1000);
  }
  O.startAutosave = startAutosave;
  async function recoverOffer(){
    if(late.Grimoire.handlers.save) return false;
    let rec = null;
    try{ rec = await IDB.get("autosave"); }catch(e){ return false; }
    if(!rec || !rec.data) return false;
    const when = new Date(rec.at);
    const t = when.toLocaleString("ja-JP", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
    late.UI.confirm("前回の続き（" + t + " の自動保存" + (rec.name ? "「" + rec.name + "」" : "") + "）を開きますか？", () => {
      load(rec.data, { name: rec.name || "" });
      setDirty(true);
    }, "続きを開く", "新しく始める");
    return true;
  }
  O.recoverOffer = recoverOffer;
  window.addEventListener("beforeunload", e => { if(O.dirty && !late.Grimoire.handlers.save){ autosave(); e.preventDefault(); e.returnValue = ""; } });
  return O;
})();

Object.assign(late, { IO });

export { IO };
