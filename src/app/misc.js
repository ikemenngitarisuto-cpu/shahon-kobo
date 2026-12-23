/* =========================================================
   丁の一覧・状態の帯・使い方
========================================================= */
import { $, Bus, Prefs, h } from "../base/dom.js";
import { debounce, esc } from "../base/util.js";
import { IO } from "../doc/io.js";
import { Book } from "../layout/book.js";
import { S, themeById, waysOf } from "../parts/themes.js";

const Rail = (() => {
  const R = {};
  function render(){
    const list = $("#pagelist"); if(!list || !Prefs.get("rail", true)) return;
    const info = Book.pageDigest();
    while(list.children.length < info.length) list.appendChild(h("div", { class: "leaf" }, h("span", { class: "no" }), h("div", { class: "pv" }), h("span", { class: "fg" })));
    while(list.children.length > info.length) list.lastChild.remove();
    info.forEach((o, i) => {
      const el = list.children[i];
      el.dataset.i = i;
      el.children[0].textContent = String(i + 1);
      const pv = el.children[1];
      const html = (o.h ? "<b>" + esc(o.h.slice(0, 18)) + "</b>" : "") + esc((o.text || (o.fig ? "" : "（白紙）")).slice(0, o.h ? 16 : 34));
      if(pv.innerHTML !== html) pv.innerHTML = html;
      el.children[2].textContent = o.fig ? "図" + o.fig : "";
    });
    $("#railCount").textContent = String(info.length);
    highlight();
  }
  function highlight(){
    const list = $("#pagelist"); if(!list) return;
    const c = Book.cur;
    Array.from(list.children).forEach((el, i) => el.classList.toggle("cur", i === c));
    const cur = list.children[c];
    if(cur){
      const lr = list.getBoundingClientRect(), r = cur.getBoundingClientRect();
      if(r.top < lr.top || r.bottom > lr.bottom) cur.scrollIntoView({ block: "nearest" });
    }
  }
  R.render = debounce(render, 350);
  R.init = () => {
    $("#pagelist").addEventListener("click", e => { const l = e.target.closest(".leaf"); if(l) Book.scrollToPage(+l.dataset.i, true); });
    Bus.on("layout", R.render);
    Bus.on("page", highlight);
    Bus.on("loaded", () => render());
  };
  return R;
})();

const Status = (() => {
  const St = {};
  function paintPage(){ $("#stPage").textContent = "丁 " + (Book.cur + 1) + " / " + Book.n; }
  const countChars = debounce(() => {
    const t = Book.flow.textContent.replace(/[\s　]/g, "");
    $("#stChars").textContent = t.length.toLocaleString("ja-JP") + " 字";
  }, 700);
  function paintTheme(){
    const t = themeById(S.theme);
    const name = t ? (t.group === "mix" ? "取り合わせ" : t.name) + (S.way ? "（" + ((waysOf(t).find(w => w[0] === S.way) || [])[1] || "色違い") + "）" : "") : "自分で整えた装い";
    $("#stTheme").textContent = "装丁：" + name;
    const tn = $("#themeName"); if(tn) tn.textContent = name;
  }
  function paintSave(){
    const el = $("#stSave");
    const d = IO.dirty;
    const hm = x => x ? x.toTimeString().slice(0, 5) : "";
    let t = d ? "未保存の変更あり" : (IO.savedAt ? "保存しました " + hm(IO.savedAt) : "保存していません");
    if(IO.autoAt) t += "（自動保存 " + hm(IO.autoAt) + "）";
    if(IO.place) t = IO.place + "　" + t;
    el.textContent = t;
    el.classList.toggle("dirty", d);
    $("#dirtyDot").classList.toggle("dirty", d);
  }
  Bus.on("place", () => paintSave());
  St.paintSave = paintSave;
  function paintZoom(){
    const z = Book.z;
    $("#zoomRange").value = String(Math.round(z * 100));
    $("#zoomPct").textContent = Math.round(z * 100) + "%";
  }
  St.init = () => {
    Bus.on("page", paintPage); Bus.on("pages", paintPage); Bus.on("layout", paintPage);
    Bus.on("dirty", countChars); Bus.on("loaded", countChars);
    Bus.on("style", paintTheme); Bus.on("loaded", paintTheme);
    Bus.on("dirtystate", paintSave); Bus.on("autosaved", paintSave); Bus.on("saved", paintSave);
    Bus.on("zoom", paintZoom);
    $("#zoomRange").addEventListener("input", e => Book.setZoom(+e.target.value / 100));
    const dn = $("#docName");
    dn.value = IO.name || "";
    dn.addEventListener("change", () => { IO.name = dn.value.trim(); Bus.emit("name", IO.name); });
    dn.addEventListener("keydown", e => { if(e.key === "Enter"){ e.preventDefault(); dn.blur(); } });
    Bus.on("name", n => { if(dn.value !== n) dn.value = n || ""; });
    Bus.on("loaded", () => { dn.value = IO.name || ""; });
    paintPage(); countChars(); paintTheme(); paintSave(); paintZoom();
  };
  return St;
})();

/* 使い方は ui/18_help.js（説明書と同じ Markdown から作る） */

export { Rail, Status };
