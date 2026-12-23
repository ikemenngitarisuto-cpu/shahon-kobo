/* =========================================================
   選択の保存と復元（段落の番号＋その中の文字数で覚える）
========================================================= */
import { Bus } from "../base/dom.js";
import { late } from "../base/late.js";
import { clamp, debounce } from "../base/util.js";
import { Book } from "../layout/book.js";
import { S } from "../parts/themes.js";

const Sel = (() => {
  function topBlock(n){
    const f = Book.flow;
    while(n && n.parentNode !== f){ if(n === f || n === document.body || !n.parentNode) return null; n = n.parentNode; }
    return n;
  }
  function textBefore(block, node, offset){
    // node/offset の手前にある文字数
    const r = document.createRange();
    r.setStart(block, 0);
    try{ r.setEnd(node, offset); }catch(e){ return 0; }
    return r.toString().length;
  }
  function pointOf(node, offset){
    const b = topBlock(node);
    if(!b) return null;
    return { b: Array.prototype.indexOf.call(Book.flow.children, b), o: textBefore(b, node, offset) };
  }
  /* after=true のときは、文字のつなぎ目で「後ろの文字の頭」を選ぶ（選択の始まりを飾りの内側に置くため） */
  function locate(p, after){
    const f = Book.flow;
    if(!p) return null;
    const b = f.children[clamp(p.b, 0, f.children.length - 1)];
    if(!b) return { node: f, offset: 0 };
    const w = document.createTreeWalker(b, NodeFilter.SHOW_TEXT);
    let acc = 0, n, last = null;
    while((n = w.nextNode())){
      // 図の中の文字（説明文）は本文の数え方からは外さない：textBefore と同じ数え方。
      // ルビの読み（rt）は数えるが、そこには置かない（書き換えられない所に入力位置を置くと、打った字が消える）
      const L = n.nodeValue.length;
      const inRt = n.parentElement && n.parentElement.closest("rt");
      if(!inRt && (acc + L > p.o || (acc + L === p.o && !after))) return rubyEdge({ node: n, offset: clamp(p.o - acc, 0, L) });
      acc += L; if(!inRt) last = n;
    }
    if(last) return rubyEdge({ node: last, offset: last.nodeValue.length });
    return { node: b, offset: 0 };
  }
  /* ルビの親字の終わりは、ルビの後ろへ（そこで打った字が親字に入らないように） */
  function rubyEdge(pt){
    const n = pt.node;
    if(n.nodeType !== 3 || pt.offset < n.nodeValue.length) return pt;
    const rb = n.parentElement && n.parentElement.closest("ruby");
    if(!rb || !rb.querySelector("rt") || !rb.parentNode) return pt;
    let x = n; while(x.parentNode !== rb) x = x.parentNode;
    const tail = []; for(let y = x.nextSibling; y; y = y.nextSibling) tail.push(y);
    if(tail.some(y => y.nodeName !== "RT" && y.nodeName !== "RP" && y.textContent)) return pt;
    return { node: rb.parentNode, offset: Array.prototype.indexOf.call(rb.parentNode.childNodes, rb) + 1 };
  }
  function save(){
    const s = getSelection();
    if(!s.rangeCount) return null;
    const r = s.getRangeAt(0);
    if(!Book.flow.contains(r.startContainer)) return null;
    const a = pointOf(r.startContainer, r.startOffset);
    const b = r.collapsed ? a : pointOf(r.endContainer, r.endOffset);
    if(!a) return null;
    return { a, b: b || a };
  }
  function restore(sv, focus){
    if(!sv) return false;
    const collapsed = sv.a.b === sv.b.b && sv.a.o === sv.b.o;
    const A = locate(sv.a, !collapsed), Bp = locate(sv.b, false);
    if(!A) return false;
    const r = document.createRange();
    try{ r.setStart(A.node, A.offset); if(Bp) r.setEnd(Bp.node, Bp.offset); else r.collapse(true); }
    catch(e){ return false; }
    if(focus !== false) Book.flow.focus({ preventScroll: true });
    const s = getSelection(); s.removeAllRanges(); s.addRange(r);
    return true;
  }
  function inFlow(){
    const s = getSelection();
    return s.rangeCount > 0 && Book.flow.contains(s.getRangeAt(0).commonAncestorContainer);
  }
  function range(){
    const s = getSelection();
    return s.rangeCount ? s.getRangeAt(0) : null;
  }
  function set(node, offset, focusEl){
    const r = document.createRange();
    r.setStart(node, offset); r.collapse(true);
    (focusEl || Book.flow).focus({ preventScroll: true });
    const s = getSelection(); s.removeAllRanges(); s.addRange(r);
    return r;
  }
  function selectNode(node){
    const r = document.createRange(); r.selectNodeContents(node);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r);
  }
  /* 選択にかかっている本文の段落（上位の要素）一覧 */
  function blocks(){
    const r = range();
    if(!r || !Book.flow.contains(r.commonAncestorContainer)) return [];
    const a = topBlock(r.startContainer), b = topBlock(r.endContainer);
    if(!a) return [];
    const out = []; let n = a;
    while(n){ out.push(n); if(n === b) break; n = n.nextElementSibling; }
    return out;
  }
  return { save, restore, inFlow, range, set, selectNode, blocks, topBlock, pointOf, locate, textBefore, rubyEdge };
})();

/* =========================================================
   取り消し・やり直し（変化が落ち着いた時点の写しを積む）
========================================================= */
const Hist = (() => {
  const H = { undo: [], redo: [], max: 300, settled: null, pending: false, suspended: 0, obs: null, groupSel: null };
  const LAYOUT_ATTRS = new Set(["data-gap", "data-b", "data-bh"]);

  function snapshot(){
    return {
      flow: Book.flow.cloneNode(true),
      back: Book.freeBack.cloneNode(true),
      front: Book.freeFront.cloneNode(true),
      S: JSON.stringify(S),
      sel: Sel.save(),
      at: Date.now()
    };
  }
  function same(a, b){
    return a && b && a.S === b.S && a.flow.isEqualNode(b.flow) && a.back.isEqualNode(b.back) && a.front.isEqualNode(b.front);
  }
  const settleLater = debounce(settle, 650);
  function settle(){
    if(!H.pending) return;
    // 日本語の変換中（候補を選んでいる間）は区切らない：確定前のかなを取り消しの段に残さない
    if(Book.composing){ settleLater(); return; }
    H.pending = false;
    const now = snapshot();
    now.selBefore = H.groupSel; H.groupSel = null;
    if(H.settled && !same(H.settled, now)){
      H.undo.push(H.settled);
      if(H.undo.length > H.max) H.undo.shift();
      H.redo.length = 0;
    }
    H.settled = now;
    Bus.emit("hist");
  }
  let groupAt = 0;
  /* 変更が始まる直前の入力位置を覚える（取り消したとき、そこへ戻す） */
  function mark(){
    if(H.suspended || H.pending || H.groupSel) return;
    H.groupSel = Sel.save();
  }
  function note(){
    if(H.suspended) return;
    // 長く打ち続けても、3 秒ほどで一区切りにする（変換中は除く）
    if(H.pending && Date.now() - groupAt > 3000 && !Book.composing){ settleLater.cancel(); settle(); }
    if(!H.pending){ groupAt = Date.now(); if(!H.groupSel) H.groupSel = Sel.save(); }
    H.pending = true;
    settleLater();
    Bus.emit("dirty");
  }
  function commit(){ if(H.pending && !Book.composing){ settleLater.cancel(); settle(); } }
  function isReal(m){
    if(m.type !== "attributes") return true;
    if(LAYOUT_ATTRS.has(m.attributeName)) return false;
    // 自由配置の図の style は data-* から作るだけなので数えない
    if(m.attributeName === "style" && m.target.closest && m.target.closest(".pg-free") && m.target.tagName === "FIGURE") return false;
    return true;
  }
  function suspend(fn){
    if(H.obs && !H.suspended){ const pend = H.obs.takeRecords(); if(pend.some(isReal)) note(); }
    H.suspended++;
    try{ return fn(); }
    finally{
      if(H.obs) H.obs.takeRecords();
      H.suspended--;
    }
  }
  function apply(sn, sel){
    suspend(() => {
      Book.flow.replaceChildren(...Array.from(sn.flow.cloneNode(true).childNodes));
      Book.freeBack.replaceChildren(...Array.from(sn.back.cloneNode(true).childNodes));
      Book.freeFront.replaceChildren(...Array.from(sn.front.cloneNode(true).childNodes));
      if(sn.S !== JSON.stringify(S)){
        const o = JSON.parse(sn.S);
        for(const k of Object.keys(S)) if(!(k in o)) delete S[k];
        Object.assign(S, o);
        Book.applyStyle({ soon: true });
        Bus.emit("style");
      }
    });
    Bus.emit("restored");
    late.Figures.relayoutFree();
    Book.layoutNow();
    const sv = sel || sn.sel;
    if(sv && Sel.restore(sv)) Book.revealCaret();
    Bus.emit("dirty");
  }
  function undo(){
    if(Book.composing) return false;
    commit();
    if(!H.undo.length) return false;
    const prev = H.undo.pop();
    const leaving = H.settled || snapshot();
    H.redo.push(leaving);
    H.settled = prev;
    H.groupSel = null;
    // 入力位置は「取り消した変更が始まった所」へ
    apply(prev, leaving.selBefore || prev.sel);
    Bus.emit("hist");
    return true;
  }
  function redo(){
    if(Book.composing) return false;
    commit();
    if(!H.redo.length) return false;
    const next = H.redo.pop();
    H.undo.push(H.settled || snapshot());
    H.settled = next;
    H.groupSel = null;
    apply(next, next.sel);
    Bus.emit("hist");
    return true;
  }
  function reset(){
    H.undo.length = 0; H.redo.length = 0; H.pending = false; settleLater.cancel(); H.groupSel = null;
    H.settled = snapshot();
    Bus.emit("hist");
  }
  function init(){
    H.obs = new MutationObserver(list => {
      if(H.suspended) return;
      if(list.some(isReal)) note();
    });
    const opt = { childList: true, subtree: true, characterData: true, attributes: true };
    H.obs.observe(Book.flow, opt);
    H.obs.observe(Book.freeBack, opt);
    H.obs.observe(Book.freeFront, opt);
  }
  const canUndo = () => H.undo.length > 0 || H.pending;
  const canRedo = () => H.redo.length > 0;
  return { init, note, mark, commit, suspend, undo, redo, reset, canUndo, canRedo, snapshot, H };
})();

Object.assign(late, { Hist });

export { Sel, Hist };
