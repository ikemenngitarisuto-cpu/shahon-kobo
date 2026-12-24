/* =========================================================
   裏方（起動.bat で動く Python）につながっているときの、画面の側の用意
   好み・登録した装い・字体・挿絵棚・落とされたファイル・書き出し先
========================================================= */
import { $, Bus, Prefs, _fontCache, blobToDataURL, h } from "../base/dom.js";
import { late } from "../base/late.js";
import { debounce } from "../base/util.js";
import { IO } from "../doc/io.js";
import { Keep } from "../doc/keep.ts";
import { Ura } from "../doc/ura.ts";
import { Figures } from "../edit/figures.js";
import { Book } from "../layout/book.js";

const Link = (() => {
  let INFO = null;

  /* ---------- 字体：fonts フォルダの字体をそのまま使う ---------- */
  async function loadFonts(){
    let r; try{ r = await Ura.call("fonts"); }catch(e){ return; }
    let n = 0;
    // 字体ファイルの中の名前（英字名・日本語名）とファイル名の、どれで書いても使えるように
    for(const f of r.items || []){
      try{
        const buf = await (await Ura.get("/font", { i: f.i })).arrayBuffer();
        const desc = { weight: String(f.weight || 400), style: f.italic ? "italic" : "normal" };
        for(const fam of f.families){ const ff = new FontFace(fam, buf, desc); await ff.load(); document.fonts.add(ff); }
        late.Fonts.keep(f.families, buf, desc);
        n++;
      }catch(e){ console.warn("字体を読めませんでした", f.file); }
    }
    window.__launcherFonts = (r.items || []).map(f => ({ file: f.file, families: f.families, weight: f.weight }));
    late.Fonts.dir = r.place || "";
    if(n){ _fontCache.clear(); Bus.emit("fonts", r.items); Book.applyStyle({ textures: false }); }
  }

  /* ---------- 絵の書き出し（フォルダへ直接） ---------- */
  async function saveImages(list, meta){
    const d = new Date(), z = n => String(n).padStart(2, "0");
    const folder = (Keep.title || meta.base || "無題") + "_" + d.getFullYear() + z(d.getMonth() + 1) + z(d.getDate()) + "-" + z(d.getHours()) + z(d.getMinutes()) + z(d.getSeconds());
    let last = null;
    for(let i = 0; i < list.length; i++){ late.UI.progress(i, list.length, "フォルダへ書き出しています"); last = await Ura.call("export", { folder, name: list[i].name }, list[i].blob); }
    late.UI.progress(null);
    late.UI.sheet(h("div", {}, h("h4", { text: "書き出しました（" + list.length + " 枚）" }), h("p", { text: last.folder }),
      list[0] && list[0].w ? h("p", { class: "phint", text: list[0].w + " × " + list[0].h + " px" }) : null,
      h("div", { class: "foot" },
        h("button", { class: "mbtn", text: "フォルダを開く", onclick: () => reveal("folder", last.id) }),
        h("button", { class: "mbtn primary", text: "閉じる", onclick: () => late.UI.closeSheet() }))));
  }
  const reveal = (what, i) => Ura.call("reveal", i == null ? { what } : { what, i }).catch(e => late.UI.toast(e.message));

  /* ---------- 挿絵棚（フォルダはいくつでも、名前で絞り込み） ---------- */
  let shelf = null, timer = null, sig = "", dir = 0, filter = "";
  const urls = new Map();
  const picture = i => { if(!urls.has(i)) urls.set(i, Ura.blob("/img", { i }).then(b => URL.createObjectURL(b))); return urls.get(i); };
  const dataOf = async i => blobToDataURL(await Ura.blob("/img", { i }));
  function buildShelf(){
    const flt = h("input", { type: "search", placeholder: "名前で絞り込む", class: "isfilter" });
    flt.addEventListener("input", debounce(() => { filter = flt.value.trim(); sig = ""; drawShelf(); }, 250));
    shelf = h("div", { id: "ishelf" }, h("div", { class: "ishead" }, h("b", { text: "挿絵棚" }),
      h("button", { text: "フォルダを足す", onclick: async () => { try{ const r = await Ura.call("pick", { what: "watch" }); if(r.picked){ dir = 0; sig = ""; drawShelf(); } }catch(e){ late.UI.toast(e.message); } } }),
      h("button", { text: "×", title: "閉じる", onclick: () => toggleShelf(false) })), h("div", { class: "isdirs" }), flt, h("div", { class: "isgrid" }),
      h("div", { class: "isfoot", text: "紙の上へドラッグで挿入（余白へ落とすと自由配置）。クリックで入力位置へ、Shift＋クリックで選んでいる図に並べます。" }));
    $("#main").appendChild(shelf);
  }
  function toggleShelf(show){
    if(!Ura.on){ late.UI.toast("挿絵棚は、起動.bat から開いたときに使えます"); return; }
    if(!shelf) buildShelf();
    const v = show == null ? !shelf.classList.contains("show") : show;
    shelf.classList.toggle("show", v); clearInterval(timer);
    if(v){ drawShelf(); timer = setInterval(() => drawShelf(true), 4000); }
  }
  async function drawShelf(quiet){
    let r; try{ r = await Ura.call("shelf", { dir, filter }); }catch(e){ if(!quiet) late.UI.toast(e.message); return; }
    const s = JSON.stringify([r.dir, r.dirs, r.items]); if(s === sig) return; sig = s;
    const tabs = shelf.querySelector(".isdirs"); tabs.innerHTML = "";
    r.dirs.forEach((d, i) => {
      const t = h("button", { class: i === r.dir ? "on" : "", title: d.place, text: d.name, onclick: () => { dir = i; sig = ""; drawShelf(); } });
      const x = i === r.dir ? h("button", { class: "isx", title: "この棚を外す（フォルダの中身は消えません）", text: "外す", onclick: async () => { await Ura.call("shelf_remove", { dir: i }); dir = 0; sig = ""; drawShelf(); } }) : null;
      tabs.append(t); if(x) tabs.append(x);
    });
    const grid = shelf.querySelector(".isgrid"); grid.innerHTML = "";
    if(!r.items.length){ grid.appendChild(h("div", { class: "isempty", text: r.dirs.length ? (filter ? "名前に「" + filter + "」を含む画像がありません。" : "このフォルダに画像がありません。新しい画像ができると自動で並びます。") : "「フォルダを足す」で ComfyUI の出力フォルダなどを選ぶと、新しい順に並びます。" })); return; }
    const seen = new IntersectionObserver(l => { for(const e of l) if(e.isIntersecting){ seen.unobserve(e.target); picture(+e.target.dataset.i).then(u => { e.target.src = u; }).catch(() => {}); } }, { root: grid, rootMargin: "200px" });
    for(const it of r.items){
      const im = h("img", { alt: "", "data-i": it.i }), cell = h("div", { class: "isitem", draggable: "true", title: it.name }, im, h("div", { class: "cap", text: it.at + "　" + it.name }));
      seen.observe(im);
      cell.addEventListener("dragstart", e => { e.dataTransfer.setData("application/x-shahon-img", String(it.i)); e.dataTransfer.setData("text/plain", it.name); e.dataTransfer.effectAllowed = "copy"; if(im.src) e.dataTransfer.setDragImage(im, 40, 40); });
      cell.addEventListener("click", async ev => {
        try{ const src = await dataOf(it.i); if(ev.shiftKey && Figures.selected()){ await late.Grimoire.addToSelectedFigure(src); return; } await Figures.insertSources([src], {}); }catch(e){ late.UI.toast(e.message); }
      });
      grid.appendChild(cell);
    }
  }
  const resolveDrop = async dt => { const i = dt.getData("application/x-shahon-img"); return i ? [await dataOf(+i)] : []; };

  /* ---------- つなぐ ---------- */
  async function init(){
    if(!Ura.on) return;
    try{ INFO = Ura.info = await Ura.call("ping"); }catch(e){ late.UI.alert("裏方につながりません", "この窓を閉じて、起動.bat から開き直してください。（" + e.message + "）"); return; }
    try{ const r = await Ura.call("prefs"); if(r.prefs && Object.keys(r.prefs).length){ Prefs.merge(r.prefs); late.Grimoire.refreshPrefs(); } }catch(e){}
    Prefs.saver = data => { Ura.call("prefs", {}, JSON.stringify(data)).catch(() => {}); };
    try{ const r = await Ura.call("themes"); if(r.themes && r.themes.length) late.Grimoire.loadThemes(r.themes); }catch(e){}
    Object.assign(late.Grimoire.handlers, { saveImages, resolveDrop, saveThemes: list => Ura.call("themes", {}, JSON.stringify(list)).catch(() => {}) });
    Bus.emit("place", Keep.cur.place); Bus.emit("linked", INFO);
    loadFonts();
    const back = await Keep.recover();
    if(back) late.UI.toast("前に残せなかった分を「" + back + "」に残しました", 5200);
    // 黒い窓だけが閉じて、起動.bat がもう一度開かれた：この窓のまま、続きから書けるようにする
    Ura.turned = down => { Bus.emit("keep", Keep.state); if(down) late.UI.toast("原稿を残す黒い窓が閉じたようです。起動.bat をもう一度開くと、この窓がつなぎ直します", 9000); };
    Ura.relinked = async () => { urls.clear(); sig = ""; if(await Keep.relink() && await Keep.settled()) late.UI.toast("つなぎ直しました。書いた分は残っています", 4200); };
    Ura.listen(ev => { if(ev && ev.type === "files"){ window.focus(); (async () => { for(const f of ev.files) await IO.take(f); })(); } });
  }
  return { init, toggleShelf, reveal, get info(){ return INFO; }, get openFirst(){ return Ura.openFirst; } };
})();

Object.assign(late, { Link });

export { Link };
