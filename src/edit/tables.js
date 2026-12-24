/* =========================================================
   表（エクセルのような升目）
========================================================= */
import { Bus } from "../base/dom.js";
import { late } from "../base/late.js";
import { Hist, Sel } from "../doc/history.js";
import { Edit, Fmt, MERGEABLE, mkP, renameEl } from "./editing.js";
import { Book } from "../layout/book.js";

const Tables = (() => {
  const T = {};
  function cell(tag, text){
    const c = document.createElement(tag);
    if(text) c.textContent = text; else c.appendChild(document.createElement("br"));
    return c;
  }
  T.make = (rows, cols, data, head) => {
    const t = document.createElement("table"); t.className = "tbl";
    let start = 0;
    if(head){
      const th = document.createElement("thead"), tr = document.createElement("tr");
      for(let c = 0; c < cols; c++) tr.appendChild(cell("th", data && data[0] ? data[0][c] : ""));
      th.appendChild(tr); t.appendChild(th); start = 1;
    }
    const tb = document.createElement("tbody");
    for(let r = start; r < rows; r++){
      const tr = document.createElement("tr");
      for(let c = 0; c < cols; c++) tr.appendChild(cell("td", data && data[r] ? data[r][c] : ""));
      tb.appendChild(tr);
    }
    if(!tb.children.length){ const tr = document.createElement("tr"); for(let c = 0; c < cols; c++) tr.appendChild(cell("td")); tb.appendChild(tr); }
    t.appendChild(tb);
    return t;
  };
  function curCell(){
    const r = Sel.range(); if(!r) return null;
    const e = r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentElement;
    const c = e && e.closest("td,th");
    return c && Book.flow.contains(c) ? c : null;
  }
  T.curCell = curCell;
  T.current = () => { const c = curCell(); return c ? c.closest("table") : null; };
  const rowsOf = t => Array.from(t.querySelectorAll("tr"));
  const idx = c => Array.prototype.indexOf.call(c.parentNode.children, c);
  function focusCell(c, atEnd){
    if(!c) return;
    const r = document.createRange(); r.selectNodeContents(c); r.collapse(!atEnd);
    Book.flow.focus({ preventScroll: true });
    const s = getSelection(); s.removeAllRanges(); s.addRange(r);
  }
  T.focusCell = focusCell;
  T.tab = (c, back) => {
    const t = c.closest("table"), cells = Array.from(t.querySelectorAll("th,td")), i = cells.indexOf(c);
    if(back){ if(i > 0) focusCell(cells[i - 1], true); return; }
    if(i < cells.length - 1){ focusCell(cells[i + 1], true); return; }
    T.addRow(true); const cs = Array.from(t.querySelectorAll("th,td")); focusCell(cs[i + 1]);
  };
  T.exitAfter = c => {
    const t = c.closest("table"); let nx = t.nextElementSibling;
    if(!nx || !MERGEABLE.test(nx.tagName)){ nx = mkP(); t.after(nx); }
    Sel.set(nx, 0);
  };
  T.caretToEnd = t => { const cs = t.querySelectorAll("th,td"); focusCell(cs[cs.length - 1], true); };
  T.caretToStart = t => { const c = t.querySelector("th,td"); focusCell(c, false); };

  function after(){ Book.requestLayout(60); Hist.note(); Bus.emit("format"); }
  T.addRow = below => {
    const c = curCell(); if(!c) return;
    Hist.commit();
    const tr = c.parentNode, t = tr.closest("table");
    const n = tr.children.length;
    const nr = document.createElement("tr");
    for(let i = 0; i < n; i++) nr.appendChild(cell("td"));
    if(tr.parentNode.tagName === "THEAD"){ const tb = t.querySelector("tbody"); tb.insertBefore(nr, tb.firstChild); }
    else if(below) tr.after(nr); else tr.before(nr);
    focusCell(nr.children[Math.min(idx(c), n - 1)]);
    after();
  };
  T.delRow = () => {
    const c = curCell(); if(!c) return;
    const tr = c.parentNode, t = tr.closest("table"), rows = rowsOf(t);
    Hist.commit();
    if(rows.length <= 1){ T.remove(); return; }
    const i = rows.indexOf(tr), ci = idx(c);
    tr.remove();
    const rs = rowsOf(t); const nr = rs[Math.min(i, rs.length - 1)];
    if(t.tHead && !t.tHead.rows.length) t.tHead.remove();
    focusCell(nr.children[Math.min(ci, nr.children.length - 1)]);
    after();
  };
  T.addCol = right => {
    const c = curCell(); if(!c) return;
    Hist.commit();
    const t = c.closest("table"), i = idx(c);
    for(const tr of rowsOf(t)){
      const ref = tr.children[i];
      const nc = cell(tr.parentNode.tagName === "THEAD" ? "th" : "td");
      if(ref.classList.contains("ta-c")) nc.classList.add("ta-c");
      if(ref.classList.contains("ta-r")) nc.classList.add("ta-r");
      if(right) ref.after(nc); else ref.before(nc);
    }
    focusCell(c.parentNode.children[right ? i + 1 : i]);
    after();
  };
  T.delCol = () => {
    const c = curCell(); if(!c) return;
    const t = c.closest("table"), i = idx(c), tr0 = c.parentNode;
    Hist.commit();
    if(tr0.children.length <= 1){ T.remove(); return; }
    const rowIndex = rowsOf(t).indexOf(tr0);
    for(const tr of rowsOf(t)){ if(tr.children[i]) tr.children[i].remove(); }
    const tr = rowsOf(t)[rowIndex];
    focusCell(tr.children[Math.min(i, tr.children.length - 1)]);
    after();
  };
  T.setHead = on => {
    const t = T.current(); if(!t) return;
    Hist.commit();
    if(on && !t.tHead){
      const tb = t.tBodies[0], first = tb && tb.rows[0]; if(!first) return;
      const th = document.createElement("thead"); t.insertBefore(th, tb);
      for(const td of Array.from(first.children)){ const n = renameEl(td, "th"); void n; }
      th.appendChild(first);
    } else if(!on && t.tHead){
      const th = t.tHead, tb = t.tBodies[0] || t.appendChild(document.createElement("tbody"));
      for(const tr of Array.from(th.rows).reverse()){ for(const c of Array.from(tr.children)) renameEl(c, "td"); tb.insertBefore(tr, tb.firstChild); }
      th.remove();
    }
    after();
  };
  T.setAlign = v => {
    const c = curCell(); if(!c) return;
    Hist.commit();
    const t = c.closest("table"), i = idx(c);
    for(const tr of rowsOf(t)){ const x = tr.children[i]; if(!x) continue; x.classList.remove("ta-l", "ta-c", "ta-r"); if(v) x.classList.add("ta-" + v); }
    after();
  };
  const STYLES = ["", "tbl--rows", "tbl--frame", "tbl--none", "tbl--ledger"];
  T.STYLES = [["", "格子"], ["tbl--rows", "横罫のみ"], ["tbl--frame", "外枠のみ"], ["tbl--none", "罫なし"], ["tbl--ledger", "帳簿"]];
  T.setStyle = v => {
    const t = T.current(); if(!t) return;
    Hist.commit();
    STYLES.forEach(s => s && t.classList.remove(s)); if(v) t.classList.add(v);
    after();
  };
  T.styleOf = t => STYLES.find(s => s && t.classList.contains(s)) || "";
  T.toggle = cls => { const t = T.current(); if(!t) return; Hist.commit(); t.classList.toggle(cls); after(); };
  T.remove = () => {
    const t = T.current(); if(!t) return;
    Hist.commit();
    let nx = t.nextElementSibling;
    if(!nx || !MERGEABLE.test(nx.tagName)){ nx = mkP(); t.after(nx); }
    t.remove();
    Sel.set(nx, 0);
    after();
  };
  T.insert = (rows, cols, head) => {
    Fmt.focusFlow();
    Hist.commit();
    const t = T.make(rows, cols, null, head);
    Edit.insertBlocks([t], { merge: false });
    focusCell(t.querySelector("th,td"));
    after();
    return t;
  };
  return T;
})();

Object.assign(late, { Tables });

export { Tables };
