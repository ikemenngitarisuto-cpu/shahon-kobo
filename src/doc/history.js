/* =========================================================
   選択の保存と復元（段落の番号＋その中の文字数で覚える）
========================================================= */
import { Bus } from "../base/dom.js";
import { late } from "../base/late.js";
import { clamp, debounce } from "../base/util.js";
import { Keep } from "./keep.ts";
import { KEEP_STEPS, Rec } from "./rec.ts";
import { Book } from "../layout/book.js";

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
   取り消し・やり直し
   変わった段落と設定だけを 1 手にして、そのままファイルへ書き足す（rec.ts と keep.ts）。
   字は 0.3 秒手が止まるか 1 秒続いたら書く。続けて打った分は、元に戻すときは 1 手にまとめる。
   日本語の変換中は書かない（確定前のかなを残さないため）
========================================================= */
const Hist = (() => {
  const rec = new Rec();
  const H = { rec, max: KEEP_STEPS, pending: false, suspended: 0, obs: null, before: null };
  const LAYOUT_ATTRS = new Set(["data-gap", "data-b", "data-bh", "data-ic", "data-ir", "data-ix", "data-iy", "data-tk"]);
  let firstAt = 0, groupAt = 0, run = 0, first = true;
  const writeLater = debounce(() => write(), 300), endLater = debounce(() => { if(Book.composing){ endLater(); return; } write(); groupAt = 0; H.before = null; }, 650);
  const caret = () => { const s = Sel.save(); return s ? [s.a.b, s.a.o, s.b.b, s.b.o] : null; };
  const toSel = c => c ? { a: { b: c[0], o: c[1] }, b: { b: c[2], o: c[3] } } : null;

  /* いまの違いを 1 手にして送る */
  function write(force){
    if(!H.pending) return;
    if(Book.composing && !force){ writeLater(); return; }
    writeLater.cancel(); H.pending = false; firstAt = 0;
    const l = rec.tick(run, first ? H.before : null, caret());
    if(l){ first = false; Keep.push(l); Bus.emit("hist"); }
  }
  /* 変更が始まる直前の入力位置を覚える（取り消したとき、そこへ戻す） */
  function mark(){ if(H.suspended || groupAt || H.before) return; H.before = caret(); }
  function note(){
    if(H.suspended) return;
    const now = Date.now();
    // 長く打ち続けても、3 秒ほどで一区切りにする（変換中は除く）
    if(groupAt && now - groupAt > 3000 && !Book.composing){ write(); groupAt = 0; H.before = null; }
    if(!groupAt){ groupAt = now; run = rec.newRun(); first = true; if(!H.before) H.before = caret(); }
    if(!H.pending){ H.pending = true; firstAt = now; }
    if(now - firstAt > 1000 && !Book.composing) write(); else writeLater();
    endLater();
    Bus.emit("dirty");
  }
  /* ここまでを 1 手として区切る。次の変更は、別の手になる */
  function commit(){ if(Book.composing) return; if(H.obs && !H.suspended && H.obs.takeRecords().some(isReal)) note(); write(); endLater.cancel(); groupAt = 0; H.before = null; }
  function isReal(m){
    if(m.type !== "attributes") return true;
    if(LAYOUT_ATTRS.has(m.attributeName)) return false;
    // 自由配置の図の style は data-* から作るだけなので数えない
    if(m.attributeName === "style" && m.target.closest && m.target.closest(".pg-free") && m.target.tagName === "FIGURE") return false;
    // 画面だけの印（変換中・つかんでいる最中）の付け外しは、変更ではない
    if(m.attributeName === "class"){ const f = s => (s || "").split(/\s+/).filter(x => x && x !== "wet" && x !== "is-dragging" && x !== "lifted").join(" "); if(f(m.oldValue) === f(m.target.className)) return false; }
    return true;
  }
  function suspend(fn){
    if(H.obs && !H.suspended){ const pend = H.obs.takeRecords(); if(pend.some(isReal)) note(); }
    H.suspended++;
    try{ return fn(); }
    finally{ if(H.obs) H.obs.takeRecords(); H.suspended--; }
  }
  /* 戻した・やり直した姿を、紙と画面に行き渡らせる */
  function settle(r){
    if(r.styled){ Book.applyStyle({ soon: true }); Bus.emit("style"); }
    Bus.emit("restored");
    late.Figures.relayoutFree();
    Book.layoutNow();
    const sv = toSel(r.caret);
    if(sv && Sel.restore(sv)) Book.revealCaret();
    Bus.emit("dirty"); Bus.emit("hist");
  }
  function go(what){
    if(Book.composing) return false;
    commit();
    let r = null; suspend(() => { r = rec[what](); });
    if(!r) return false;
    Keep.push([r.line]); settle(r); return true;
  }
  const undo = () => go("undo"), redo = () => go("redo");
  /* いまの紙から、新しい記録を始める */
  function reset(name){
    writeLater.cancel(); endLater.cancel(); H.pending = false; groupAt = 0; H.before = null;
    if(H.obs) H.obs.takeRecords();
    rec.start(); Keep.begin(rec.head(APP_VERSION), name || ""); Bus.emit("hist");
  }
  /* 読んだ原稿の続きから始める（戻れる手も引き継ぐ） */
  function resume(y, info, last){
    writeLater.cancel(); endLater.cancel(); H.pending = false; groupAt = 0; H.before = null;
    suspend(() => rec.open(y)); Keep.attach(info, last, y.tail); Bus.emit("hist");
  }
  /* 窓を閉じる瞬間：変換の途中でも、いまある分を残す。送りきれなければ false */
  function last(){ if(H.obs && H.obs.takeRecords().some(isReal)) note(); write(true); return Keep.last(); }
  function init(){
    H.obs = new MutationObserver(list => { if(H.suspended) return; if(list.some(isReal)) note(); });
    const opt = { childList: true, subtree: true, characterData: true, attributes: true, attributeOldValue: true };
    for(const b of [Book.flow, Book.freeBack, Book.freeFront]) H.obs.observe(b, opt);
    // 見張りの取りこぼしが無いか、手の空いたときに全部の段落を見直す
    setInterval(() => { if(!H.pending && !Book.composing && !groupAt && document.visibilityState === "visible" && rec.check()){ console.warn("見張りの取りこぼしを直しました"); note(); } }, 45000);
  }
  const canUndo = () => rec.canUndo || H.pending, canRedo = () => rec.canRedo;
  return { init, note, mark, commit, suspend, undo, redo, reset, resume, last, canUndo, canRedo, rec, H };
})();

Object.assign(late, { Hist });

export { Sel, Hist };
