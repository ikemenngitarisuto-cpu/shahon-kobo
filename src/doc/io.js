/* =========================================================
   原稿を開く・新しく始める・名前を付ける・控えを取る。
   書いた分は 1 手ごとに残る（history.js → keep.ts）ので、「保存」は要らない。
   4.2 の形（形式 5 の .json）の読み書きと、それより前の版からの変換も、ここにある
========================================================= */
import { Bus, blobToDataURL, download, h } from "../base/dom.js";
import { late } from "../base/late.js";
import { hashStr, uid } from "../base/util.js";
import { Hist, Sel } from "./history.js";
import { Keep } from "./keep.ts";
import { matomeru, yomu } from "./kiroku.ts";
import { KEEP_STEPS } from "./rec.ts";
import { Ura } from "./ura.ts";
import { Edit } from "../edit/editing.js";
import { Figures } from "../edit/figures.js";
import { Objs } from "../edit/objects.js";
import { Book } from "../layout/book.js";
import { Heads } from "../parts/heads.js";
import { PaperParts } from "../parts/paper_parts.js";
import { DEF, S, THEME_MAP, paperOf } from "../parts/themes.js";

const IO = (() => {
  const O = { get name(){ return Keep.title; } };

  function flowHTML(){
    const c = Book.flow.cloneNode(true);
    c.querySelectorAll("[data-gap]").forEach(e => e.removeAttribute("data-gap"));
    Book.untidy(c);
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

  /* ---------- 前の版の原稿・文例を、紙に広げる ---------- */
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
      tidy();
      Book.flow.querySelectorAll("p[data-auto]").forEach(p => p.removeAttribute("data-auto"));
      Edit.normalizeFlow();
    });
    spread(d);
    Hist.reset(opt.name != null ? opt.name : (d.name || ""));
    if(d.migrated) late.UI.toast("旧版の原稿を新しい形式に移しました。判や封蝋は動かせる「置きもの」になっています（元のファイルはそのままです）", 5200);
    return d;
  }
  O.load = load;
  function tidy(){ Book.flow.querySelectorAll("figure").forEach(f => Figures.normalizeFig(f)); [...Book.freeBack.children, ...Book.freeFront.children].forEach(f => Figures.normalizeFig(f)); }
  /* 紙に広げたあと、画面に行き渡らせる */
  function spread(d){
    Figures.deselect();
    Book.applyStyle();
    Figures.relayoutFree();
    Book.layoutNow();
    Book.desk.scrollTop = 0;
    Bus.emit("loaded", d || null);
    Bus.emit("style");
  }

  /* 新しい原稿。装丁はそのまま引き継ぐ */
  function newDoc(){
    Hist.suspend(() => {
      Book.flow.innerHTML = "<p><br></p>";
      Book.freeBack.innerHTML = ""; Book.freeFront.innerHTML = "";
      S.objs = (S.objs || []).filter(o => o.from === "theme" && !o.touched);
      delete S.legacy;
      S.title = ""; S.k5 = true;
    });
    Objs.sync();
    Figures.deselect();
    Book.applyStyle({ textures: false });
    Book.layoutNow();
    Hist.reset("");
    Book.desk.scrollTop = 0;
    Sel.set(Book.flow.firstChild, 0);
    Bus.emit("loaded", null);
  }
  O.newDoc = newDoc;

  /* いまの原稿を閉じて fn を行う（新しく・文例・流し込み・別の原稿を開く の共通の入口）。
     書いた分はもう残っているので、ふつうは何も聞かない。残せていないときだけ、閉じずに知らせる */
  O.replaceWith = async (ask, fn, yes) => {
    Hist.commit();
    if(!Ura.on){ if(Hist.canUndo()) late.UI.confirm(ask + "この開き方では、いまの原稿は残りません。", fn, yes); else fn(); return; }
    if(await Keep.settled(8000)) fn();
    else late.UI.confirm("いまの原稿の最後の分を、まだファイルに残せていません（" + (Keep.cur.why || "裏方が応答しません") + "）。閉じると、その分は消えるかもしれません。", fn, "それでも閉じる");
  };

  /* ---------- 開く ---------- */
  const text = b => new TextDecoder().decode(b);
  /* 読んだ .shahon を紙に出す。info があれば、そのファイルの続きに書く。無ければ、別の原稿として始める */
  function show(y, info, name){
    if(info) Hist.resume(y, info, y.last);
    else { Hist.suspend(() => Hist.H.rec.open(y)); }
    Hist.suspend(tidy);
    spread(null);
    if(!info) Hist.reset(name || "");
  }
  O.show = show;
  async function openDoc(name, ext){
    let r; try{ r = await Ura.raw("open", { name, ext: ext || ".shahon" }); }catch(e){ late.UI.alert("開けませんでした", e.message); return false; }
    if(r.info.ext === ".json"){ try{ load(JSON.parse(text(r.body)), { name: r.info.name }); }catch(e){ late.UI.alert("開けませんでした", (e && e.message) || "この原稿は読めませんでした"); return false; } late.UI.toast("前の版の原稿を開きました。直し始めると、同じ場所に新しい形の原稿を作ります（元のファイルは書き換えません）", 5200); return true; }
    const y = yomu(text(r.body));
    if(!y.ok){ broken(y, r.info); return false; }
    const big = y.lines > 2000 ? { ...y, now: y.now.clone(), ops: y.ops.slice() } : null;      // 紙に出すと中身が動くので、まとめ直す分は写しを取っておく
    show(y, r.info);
    if(big) await pack(big);
    if(r.info.cut) late.UI.toast("前に電源が切れたようです。書きかけだった最後の 1 手を除いて開きました", 5200);
    return true;
  }
  O.openDoc = openDoc;
  /* 書き足した行が増えたら、300 手前からの分だけにまとめ直す */
  async function pack(y){ try{ const t = matomeru(y, KEEP_STEPS, APP_VERSION); await Ura.call("pack", { doc: Keep.cur.doc, upto: y.last }, t); Keep.packed(y.last, t.trimEnd().split("\n").pop()); }catch(e){ console.warn("まとめ直しは、次に開いたときにします", e); } }
  /* 途中の行が壊れていた：読める所まで開くか、控えから開くかを聞く */
  function broken(y, info){
    if(y.form > 6){ late.UI.alert("開けませんでした", y.why); return; }
    const part = y.now.order.f.length > 0;
    late.UI.sheet(h("div", {}, h("h4", { text: "「" + info.name + "」の途中が壊れています" }),
      h("p", { text: part ? (y.bad + 1) + " 行目が読めません（全部で " + y.lines + " 行）。そこまでの姿を別の原稿として開くか、控えから開くかを選んでください。壊れたファイルは、そのまま残します。" : "土台の行が読めません。控えから開いてください。壊れたファイルは、そのまま残します。" }),
      h("div", { class: "foot" }, h("button", { class: "mbtn", text: "やめる", onclick: () => late.UI.closeSheet() }),
        part ? h("button", { class: "mbtn", text: "読める所まで開く", onclick: () => { late.UI.closeSheet(); show(y, null, info.name + "（読めた所まで）"); } }) : null,
        h("button", { class: "mbtn primary", text: "控えから選ぶ", onclick: () => { late.UI.closeSheet(); late.Start.backups(info.name); } }))));
  }
  /* 控えは別の原稿として開く。今の原稿は上書きしない */
  O.openBackup = async (name, file) => {
    try{ const r = await Ura.raw("open_backup", { name, file }), y = yomu(text(r.body)); if(!y.ok){ late.UI.alert("この控えは読めませんでした", y.why); return; }
      show(y, null, name + "（" + file.slice(5, 10) + " " + file.slice(11, 15) + " の控え）"); late.UI.toast("控えを、別の原稿として開きました。元の原稿はそのままです", 4200); }catch(e){ late.UI.alert("開けませんでした", e.message); }
  };
  /* 起動.bat へ落とされたファイル */
  O.take = async f => {
    try{
      if(f.home){ await O.replaceWith("", () => openDoc(f.name, f.ext)); return; }
      const r = await Ura.raw("take", { i: f.i }), n = r.info.name, x = r.info.ext;
      if(x === ".shahon"){ const y = yomu(text(r.body)); if(!y.ok){ late.UI.alert("「" + n + "」を開けませんでした", y.why); return; } await O.replaceWith("", () => { show(y, null, n); late.UI.toast("開きました：" + n); }); }
      else if(x === ".json") await O.replaceWith("", () => { load(JSON.parse(text(r.body)), { name: n }); late.UI.toast("開きました：" + n); });
      else if(/^\.(txt|md|markdown)$/.test(x)) late.TextIO.importAsDoc(text(r.body), { name: n });
      else await Figures.insertSources([await blobToDataURL(new Blob([r.body], { type: r.info.mime }))], {});
    }catch(e){ late.UI.alert("開けませんでした", (e && e.message) || String(e)); }
  };

  /* ---------- 名前を付ける・控えを取る（Ctrl+S） ---------- */
  async function rename(name){
    name = String(name || "").trim(); if(!name || name === Keep.title) return true;
    if(!Ura.on){ Keep.cur.name = Keep.cur.want = name; Bus.emit("name", name); return true; }
    if(!Keep.cur.doc){ Keep.cur.want = name; Keep.cur.make(); if(!await Keep.settled()) return false; Bus.emit("name", Keep.title); return true; }
    try{ Hist.commit(); await Keep.settled(); const r = await Ura.call("rename", { doc: Keep.cur.doc, name }); Keep.cur.name = r.name; Keep.cur.place = r.place; Bus.emit("name", Keep.title); Bus.emit("place", r.place); return true; }
    catch(e){ late.UI.toast(e.message, 4200); Bus.emit("name", Keep.title); return false; }
  }
  O.rename = rename;
  const firstTitle = () => { const t = Book.flow.querySelector(":scope > h1"); return t ? t.textContent.trim().replace(/\s+/g, "") : ""; };
  async function save(asNew){
    Hist.commit();
    if(!Ura.on){ late.UI.alert("この開き方では残せません", "起動.bat から開くと、書き始めた時からファイルに残ります。"); return; }
    if(!Keep.title || asNew){
      const v = await late.UI.prompt("原稿の名前", Keep.title || firstTitle() || Book.docTitle() || "", { hint: "書いた分は、もうファイルに残っています。ここで付けるのは名前だけです。" });
      if(v == null) return;
      if(!await rename(v.trim() || "無題の書")) return;
    } else Keep.cur.make();
    if(!await Keep.settled()){ late.UI.toast("まだファイルに残せていません（" + (Keep.cur.why || "裏方が応答しません") + "）", 5200); return; }
    try{ await Ura.call("backup", { doc: Keep.cur.doc }); late.UI.toast("控えを取りました：" + Keep.title); late.Start.remember(); }catch(e){ late.UI.toast(e.message, 4200); }
  }
  O.save = save;
  O.open = () => late.Start.show({ tab: "recent" });
  O.importText = (t, opt) => late.TextIO.importAsDoc(t, opt);
  /* 4.2 の形で書き出す（前の版でも開けるように）。質感の強さや素材の替えは、4.2 には無いので落ちる */
  O.export42 = async () => {
    Hist.commit(); const name = Keep.title || Book.docTitle() || "原稿", blob = new Blob([JSON.stringify(serialize())], { type: "application/json" });
    if(Ura.on){ const r = await Ura.call("export", { folder: name + "_前の版の形", name: name + ".json" }, blob); late.UI.toast("4.2 で開ける形で書き出しました：" + r.place, 5200); } else download(blob, name + ".json");
  };
  /* ほかの所で書き換わっていた・ほかの窓で開いた */
  Bus.on("keepstuck", c => {
    const why = c.stuck === "taken" ? "この原稿を、ほかの窓で開きました。この窓で書いた分は、もう同じファイルへは書き足せません。" : c.stuck === "gone" ? "この原稿のファイルが見当たりません（消したか、名前が変わったようです）。" : "この原稿のファイルが、ほかの所で書き換わっています。上書きせずに止めました。";
    late.UI.sheet(h("div", {}, h("h4", { text: "どちらを使うか選んでください" }), h("p", { text: why }),
      h("div", { class: "foot" }, c.stuck === "gone" ? null : h("button", { class: "mbtn", text: "ファイルのほうを開き直す", onclick: () => { late.UI.closeSheet(); openDoc(c.name); } }),
        h("button", { class: "mbtn primary", text: "この窓の分を、別の原稿として残す", onclick: () => { late.UI.closeSheet(); Hist.reset((c.name || "原稿") + "（この窓の分）"); Keep.cur.make(); } }))), { sticky: true });
  });
  window.addEventListener("beforeunload", e => { if(!Hist.last()){ e.preventDefault(); e.returnValue = ""; } });
  window.addEventListener("pagehide", () => { Hist.last(); Ura.bye(); });
  return O;
})();

Object.assign(late, { IO });

export { IO };
