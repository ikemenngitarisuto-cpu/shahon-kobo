/* =========================================================
   表の手元バー：入力位置が表の中にあるとき、表の上に出す小さな帯
   行と列の追加・削除、罫の形（格子・横罫だけ・帳簿…）、揃え
========================================================= */
import { Bus, h } from "../base/dom.js";
import { late } from "../base/late.js";
import { clamp, rafOnce } from "../base/util.js";
import { Figures } from "./figures.js";
import { Tables } from "./tables.js";
import { Book } from "../layout/book.js";

const TableBar = (() => {
  let bar = null, cur = null;
  function build(){
    bar = h("div", { class: "figbar tblbar" });
    Book.ui.appendChild(bar);
    bar.addEventListener("mousedown", e => { if(e.target.tagName !== "SELECT") e.preventDefault(); });
  }
  function btn(text, title, fn, cls){
    const b = h("button", { class: "fb tb" + (cls ? " " + cls : ""), title, text });
    b.addEventListener("click", e => { e.preventDefault(); fn(); setTimeout(sync, 0); });
    return b;
  }
  function paint(t){
    bar.innerHTML = "";
    const sep = () => h("span", { class: "fsep" });
    const st = h("select", { class: "objpages", title: "罫の形" }, ...Tables.STYLES.map(([v, n]) => h("option", { value: v, text: n, selected: Tables.styleOf(t) === v })));
    st.onchange = () => { Tables.setStyle(st.value); setTimeout(sync, 0); };
    bar.append(
      h("span", { class: "objname", text: "表" }),
      btn("↑行", "上に行を足す", () => Tables.addRow(false)), btn("↓行", "下に行を足す", () => Tables.addRow(true)), btn("行✕", "この行を消す", Tables.delRow, "danger"),
      sep(),
      btn("←列", "左に列を足す", () => Tables.addCol(false)), btn("→列", "右に列を足す", () => Tables.addCol(true)), btn("列✕", "この列を消す", Tables.delCol, "danger"),
      sep(), st, sep(),
      btn("左", "この列を左揃え", () => Tables.setAlign("")), btn("中", "この列を中央揃え", () => Tables.setAlign("c")), btn("右", "この列を右揃え", () => Tables.setAlign("r"))
    );
  }
  function sync(){
    if(!bar) build();
    const t = Tables.current();
    if(!t || Figures.selected() || Book.composing){ bar.style.display = "none"; cur = null; return; }
    if(cur !== t || !bar.childNodes.length) paint(t);
    cur = t;
    const fit = Book.fit.getBoundingClientRect(), q = t.getClientRects()[0] || t.getBoundingClientRect();
    const u = late.UI.scale();
    bar.style.display = "flex";
    const bw = bar.offsetWidth * u, bh = bar.offsetHeight * u;
    let x = q.left - fit.left + q.width / 2 - bw / 2, y = q.top - fit.top - bh - 8;
    if(y < 4) y = q.bottom - fit.top + 8;
    x = clamp(x, 4, Math.max(4, fit.width - bw - 4));
    bar.style.left = x + "px"; bar.style.top = y + "px";
  }
  const syncSoon = rafOnce(sync);
  function init(){
    document.addEventListener("selectionchange", syncSoon);
    Bus.on("layout", syncSoon); Bus.on("scroll", syncSoon); Bus.on("zoom", syncSoon); Bus.on("figure", syncSoon); Bus.on("uiscale", syncSoon);
  }
  return { init, sync };
})();

export { TableBar };
