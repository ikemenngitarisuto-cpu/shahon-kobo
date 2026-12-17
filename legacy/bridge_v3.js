/* =========================================================
   写本工房 — ランチャー連携（再設計版）
   grimoire_launcher.py 経由で開いたときだけ働きます。
   本体の中身には触らず、window.Grimoire の窓口だけを使います。
   ========================================================= */
(function(){
  "use strict";
  const TOKEN = new URLSearchParams(location.search).get("t");
  const G = window.Grimoire;
  if(!TOKEN || !G) return;
  const ui = G.ui;
  const $ = s => document.querySelector(s);
  let INFO = null;

  async function rpc(method, args){
    const r = await fetch("/api", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: TOKEN, method, args: args || {} }) });
    const j = await r.json();
    if(!j.ok) throw new Error(j.error || "処理に失敗しました");
    return j.result;
  }
  function beacon(method, args){
    try{ navigator.sendBeacon("/api", new Blob([JSON.stringify({ token: TOKEN, method, args: args || {} })], { type: "application/json" })); }catch(e){}
  }
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const el = (tag, attrs, html) => { const e = document.createElement(tag); if(attrs) for(const k in attrs) e.setAttribute(k, attrs[k]); if(html != null) e.innerHTML = html; return e; };
  const shortPath = p => (p || "").length > 44 ? "…" + p.slice(-43) : (p || "");
  const blobToDataURL = b => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = () => rej(fr.error); fr.readAsDataURL(b); });
  const firstTitle = () => { const h = document.querySelector("#flow > h1"); return h ? h.textContent.trim().replace(/\s+/g, "") : ""; };

  /* ---------- 見た目 ---------- */
  function addStyle(){
    const css = document.createElement("style");
    css.textContent = `
      .lnk{display:inline-flex; align-items:center; gap:6px;}
      .lnk button{height:18px; padding:0 8px; border:1px solid var(--hair2); border-radius:3px; background:none; color:var(--mute); font-size:10.5px;}
      .lnk button:hover{border-color:var(--brass-dim); color:var(--brass);}
      .mslist{min-width:min(86vw,560px); max-height:60vh; overflow:auto;}
      .msrow{display:flex; align-items:center; gap:10px; padding:9px 11px; border:1px solid var(--hair); border-radius:4px; margin-bottom:6px; cursor:pointer; background:#17120e;}
      .msrow:hover{border-color:var(--brass-dim); background:#1f1913;}
      .msrow b{font-weight:400; color:var(--parch); flex:1; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-family:var(--serif); letter-spacing:.06em;}
      .msrow span{font-size:10.5px; color:var(--mute);}
      #shelf{position:absolute; right:0; top:0; bottom:0; width:292px; background:#17120e; border-left:1px solid var(--hair); display:none; flex-direction:column; z-index:8;}
      #shelf.show{display:flex;}
      .shhead{display:flex; align-items:center; gap:6px; padding:9px 10px; border-bottom:1px solid var(--hair);}
      .shhead b{font-weight:500; letter-spacing:.2em; color:var(--brass); font-size:11px; flex:1;}
      .shhead button{height:24px; padding:0 8px; border:1px solid var(--hair2); border-radius:4px; background:#221b15; color:var(--parch); font-size:11px;}
      .shhead button:hover{border-color:var(--brass-dim);}
      .shdir{padding:6px 10px; font-size:10px; color:var(--mute2); border-bottom:1px solid var(--hair); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;}
      .shgrid{flex:1; overflow-y:auto; padding:8px; display:grid; grid-template-columns:1fr 1fr; gap:8px; align-content:start;}
      .shitem{border:1px solid var(--hair); border-radius:4px; background:#0f0c09; cursor:grab; overflow:hidden;}
      .shitem:hover{border-color:var(--brass-dim);}
      .shitem img{display:block; width:100%; height:112px; object-fit:contain; background:#0b0907; pointer-events:none;}
      .shitem .ph{height:112px; display:flex; align-items:center; justify-content:center; color:#5d5346; font-size:10px;}
      .shitem .cap{padding:4px 6px; font-size:9.5px; color:var(--mute); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;}
      .shfoot{padding:8px 10px; font-size:10.5px; line-height:1.7; color:var(--mute2); border-top:1px solid var(--hair);}
      .shempty{grid-column:1/-1; font-size:11.5px; line-height:1.8; color:var(--mute); padding:10px 4px;}
    `;
    document.head.appendChild(css);
  }

  /* ---------- 状態の帯 ---------- */
  function paintSlot(){
    const slot = ui.statusSlot(); if(!slot || !INFO) return;
    slot.innerHTML = "";
    const box = el("span", { class: "lnk" });
    const b1 = el("button", { title: INFO.manuscripts }, "原稿フォルダ");
    const b2 = el("button", { title: INFO.exports }, "書き出しフォルダ");
    b1.onclick = () => rpc("reveal", { path: INFO.manuscripts }).catch(e => ui.toast(e.message));
    b2.onclick = () => rpc("reveal", { path: INFO.exports }).catch(e => ui.toast(e.message));
    box.append(document.createTextNode("ランチャー接続中"), b1, b2);
    slot.appendChild(box);
  }

  /* ---------- 保存・開く ---------- */
  async function save(asNew){
    let name = G.docName();
    if(!name || asNew){
      const v = await ui.prompt("原稿の名前", name || firstTitle() || "灰の書", { hint: "原稿フォルダに「名前.json」で保存します。同じ名前なら上書きし、前の版は data\\backup に残ります。" });
      if(v == null) return;
      name = v.trim() || "無題の書";
    }
    try{
      const r = await rpc("save_manuscript", { name, data: G.serialize() });
      G.setDocName(r.name);
      G.markSaved();
      rpc("autosave_clear", { name: r.name }).catch(() => {});
      ui.toast("保存しました　" + r.name + ".json（" + r.kb + "KB）");
    }catch(e){ ui.alert("保存できませんでした", e.message); }
  }
  async function openList(){
    let list;
    try{ list = await rpc("list_manuscripts"); }catch(e){ ui.toast(e.message); return; }
    const box = el("div");
    box.appendChild(el("h4", null, "原稿を開く"));
    if(!list.length) box.appendChild(el("p", null, "原稿フォルダにまだ原稿がありません。"));
    const ls = el("div", { class: "mslist" });
    list.forEach(m => {
      const row = el("div", { class: "msrow" }, "<b></b><span>" + esc(m.mtime) + "</span><span>" + m.kb + "KB</span>");
      row.querySelector("b").textContent = m.name;
      row.onclick = async () => {
        ui.closeSheet();
        const go = async () => {
          try{
            const r = await rpc("load_manuscript", { name: m.name });
            G.load(r.data, { name: r.name });
            G.markSaved();
            ui.toast("開きました　" + r.name);
          }catch(e){ ui.alert("開けませんでした", e.message); }
        };
        if(G.isDirty()) ui.confirm("保存していない変更があります。このまま「" + m.name + "」を開きますか？", go, "開く");
        else go();
      };
      ls.appendChild(row);
    });
    box.appendChild(ls);
    const foot = el("div", { class: "foot" });
    const rv = el("button", { class: "mbtn" }, "原稿フォルダを開く"); rv.onclick = () => rpc("reveal", { path: INFO.manuscripts });
    const cl = el("button", { class: "mbtn primary" }, "閉じる"); cl.onclick = () => ui.closeSheet();
    foot.append(rv, cl); box.appendChild(foot);
    ui.sheet(box);
  }
  function newDoc(go){
    const run = () => { go(); G.setDocName(""); };
    if(G.isDirty()) ui.confirm("いまの原稿を閉じて、新しく始めます。保存していない変更は自動保存に残っています。", run, "新しく始める");
    else run();
  }

  /* ---------- 画像の書き出し（フォルダへ直接） ---------- */
  async function saveImages(list, meta){
    const d = new Date(), z = n => String(n).padStart(2, "0");
    const folder = (G.docName() || meta.base || "無題") + "_" + d.getFullYear() + z(d.getMonth() + 1) + z(d.getDate()) + "-" + z(d.getHours()) + z(d.getMinutes()) + z(d.getSeconds());
    let last = null;
    for(let i = 0; i < list.length; i++){
      ui.progress(i, list.length, "フォルダへ書き出しています");
      const url = await blobToDataURL(list[i].blob);
      last = await rpc("export_png", { folder, name: list[i].name, dataurl: url });
    }
    ui.progress(null);
    const box = el("div");
    box.appendChild(el("h4", null, "書き出しました（" + list.length + " 枚）"));
    box.appendChild(el("p", null, esc(last.folder)));
    if(list[0]) box.appendChild(el("p", { class: "phint" }, list[0].w + " × " + list[0].h + " px"));
    const foot = el("div", { class: "foot" });
    const rv = el("button", { class: "mbtn" }, "フォルダを開く"); rv.onclick = () => rpc("reveal", { path: last.folder });
    const cl = el("button", { class: "mbtn primary" }, "閉じる"); cl.onclick = () => ui.closeSheet();
    foot.append(rv, cl); box.appendChild(foot);
    ui.sheet(box);
  }

  /* ---------- 挿絵棚 ---------- */
  let shelf = null, shelfT = null, shelfSig = "";
  function buildShelf(){
    shelf = el("div", { id: "shelf" });
    shelf.innerHTML = '<div class="shhead"><b>挿絵棚</b><button data-a="pick">フォルダを選ぶ</button><button data-a="close">×</button></div>'
      + '<div class="shdir"></div><div class="shgrid"></div>'
      + '<div class="shfoot">紙の上へドラッグで挿入（余白へ落とすと自由配置）。<br>クリックで入力位置へ、Shift＋クリックで選んでいる図に並べます。</div>';
    $("#main").style.position = "relative";
    $("#main").appendChild(shelf);
    shelf.querySelector('[data-a="close"]').onclick = () => toggleShelf(false);
    shelf.querySelector('[data-a="pick"]').onclick = async () => {
      try{ INFO = await rpc("pick_folder", { which: "watch" }); shelfSig = ""; drawShelf(); }catch(e){ ui.toast(e.message); }
    };
  }
  function toggleShelf(on){
    if(!shelf) buildShelf();
    const show = on == null ? !shelf.classList.contains("show") : on;
    shelf.classList.toggle("show", show);
    clearInterval(shelfT);
    if(show){ drawShelf(); shelfT = setInterval(() => drawShelf(true), 4000); }
  }
  async function drawShelf(quiet){
    let r;
    try{ r = await rpc("list_images", { limit: 60 }); }catch(e){ if(!quiet) ui.toast(e.message); return; }
    const sig = r.dir + "|" + r.items.map(i => i.name + i.at).join(",");
    if(sig === shelfSig) return;
    shelfSig = sig;
    shelf.querySelector(".shdir").textContent = r.dir ? shortPath(r.dir) : "監視するフォルダが未設定です";
    const grid = shelf.querySelector(".shgrid");
    grid.innerHTML = "";
    if(!r.items.length){
      grid.appendChild(el("div", { class: "shempty" }, r.dir ? "このフォルダに画像がありません。新しい画像ができると自動で並びます。" : "「フォルダを選ぶ」で ComfyUI の出力フォルダなどを指定すると、新しい順に並びます。"));
      return;
    }
    for(const it of r.items){
      const cell = el("div", { class: "shitem", draggable: "true", title: it.name });
      cell.innerHTML = (it.thumb ? '<img alt="">' : '<div class="ph">画像</div>') + '<div class="cap"></div>';
      if(it.thumb) cell.querySelector("img").src = it.thumb;
      cell.querySelector(".cap").textContent = it.at + "　" + it.name;
      cell.addEventListener("dragstart", e => {
        e.dataTransfer.setData("application/x-grimoire-path", it.path);
        e.dataTransfer.setData("text/plain", it.name);
        e.dataTransfer.effectAllowed = "copy";
        const im = cell.querySelector("img"); if(im) e.dataTransfer.setDragImage(im, 40, 40);
      });
      cell.addEventListener("click", async ev => {
        try{
          const img = await rpc("read_image", { path: it.path });
          const src = { src: img.dataurl, w: img.w, h: img.h };
          if(ev.shiftKey && G.selectedFigure()){ await G.addToSelectedFigure(src.w ? src : src.src); return; }
          await G.insertImage(src.w ? src : src.src, {});
          ui.toast("挿絵を入れました（" + img.kb + "KB）");
        }catch(e){ ui.toast(e.message); }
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

  /* ---------- 組み込み ---------- */
  async function install(){
    addStyle();
    G.setHandlers({
      save, open: openList, newDoc,
      autosave: async data => { const r = await rpc("autosave", { data, name: G.docName() }); G.markAutosaved(); return r; },
      saveImages, resolveDrop,
      saveThemes: list => rpc("themes_set", { themes: list }).catch(() => {})
    });
    // 好みと登録した装い
    try{ const pr = await rpc("prefs_get"); if(pr && typeof pr === "object"){ G.prefs.merge(pr); G.refreshPrefs(); } }catch(e){}
    G.prefs.saver = data => rpc("prefs_set", { prefs: data }).catch(() => {});
    try{ const th = await rpc("themes_get"); if(Array.isArray(th) && th.length) G.loadThemes(th); }catch(e){}
    // 挿入タブに挿絵棚、書き出しに 6 倍・8 倍
    const grp = document.getElementById("insImgGroup");
    if(grp) ui.ribbonButton(grp, "shelf", "挿絵棚", "監視フォルダの画像を並べる（ドラッグで挿入）", () => toggleShelf());
    const sc = document.getElementById("exScale");
    if(sc) [6, 8].forEach(v => { const b = document.createElement("button"); b.dataset.v = String(v); b.textContent = v + "倍"; sc.appendChild(b); });
    paintSlot();
    // 自動保存の間隔（ランチャーの設定に合わせる）
    if(G.setAutosave) G.setAutosave(Math.max(30, INFO.autosave_sec || 120));
    // 前回の続き
    try{
      const a = await rpc("autosave_latest");
      if(a && a.newer && a.data){
        ui.confirm("前回の続き（" + a.at + " の自動保存" + (a.name ? "「" + a.name + "」" : "") + "）を開きますか？", () => {
          G.load(a.data, { name: a.name || "" });
          ui.toast("自動保存から開きました。保存するには Ctrl+S");
        }, "続きを開く", "新しく始める");
      }
    }catch(e){}
    // 閉じるときは自動保存へ退避
    window.addEventListener("beforeunload", () => { if(G.isDirty()) beacon("autosave", { data: G.serialize(), name: G.docName() }); });
    ui.toast("ランチャーに接続しました（保存・書き出しはフォルダへ直接）");
  }

  rpc("ping").then(info => { INFO = info; install(); }).catch(() => { /* ランチャーが応答しなければ通常のブラウザ動作のまま */ });
})();
