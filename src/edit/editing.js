/* =========================================================
   書く（打鍵・貼り付け・書式）
========================================================= */
import { Bus } from "../base/dom.js";
import { late } from "../base/late.js";
import { clamp } from "../base/util.js";
import { Hist, Sel } from "../doc/history.js";
import { Book } from "../layout/book.js";

const MERGEABLE = /^(P|H1|H2|H3)$/;
const TEXT_BLOCK = /^(P|H1|H2|H3|LI|TD|TH|FIGCAPTION)$/;
function mkP(content){
  const p = document.createElement("p");
  if(content == null || content === "") p.appendChild(document.createElement("br"));
  else if(typeof content === "string") p.textContent = content;
  else p.appendChild(content);
  return p;
}
function fixEmpty(el){
  if(!el) return;
  if(!el.textContent && !el.querySelector("br,img,figure,hr,table")) el.appendChild(document.createElement("br"));
}
function dropTrailingBr(el){
  if(!el) return;
  const last = el.lastChild;
  if(last && last.nodeName === "BR" && el.childNodes.length > 1 && el.textContent) last.remove();
}
function unwrapEl(el){
  const p = el.parentNode; if(!p) return;
  while(el.firstChild) p.insertBefore(el.firstChild, el);
  el.remove();
}
function renameEl(el, tag){
  if(el.tagName === tag.toUpperCase()) return el;
  const n = document.createElement(tag);
  for(const a of Array.from(el.attributes)) n.setAttribute(a.name, a.value);
  while(el.firstChild) n.appendChild(el.firstChild);
  el.replaceWith(n);
  return n;
}
/* 選択の境目を「ノード＋位置」の値として控え、DOM を動かした後で戻す */
function rememberRange(){
  const r = Sel.range(); if(!r) return null;
  return { sc: r.startContainer, so: r.startOffset, ec: r.endContainer, eo: r.endOffset, sv: Sel.save() };
}
function recallRange(m){
  if(!m) return;
  try{
    if(m.sc.isConnected && m.ec.isConnected){
      const r = document.createRange(); r.setStart(m.sc, m.so); r.setEnd(m.ec, m.eo);
      const s = getSelection(); s.removeAllRanges(); s.addRange(r); return;
    }
  }catch(e){}
  Sel.restore(m.sv);
}

const Edit = (() => {
  const E = {};

  /* ---------- 流れの手入れ ---------- */
  const BLOCKISH = /^(P|H1|H2|H3|H4|H5|H6|BLOCKQUOTE|UL|OL|HR|FIGURE|TABLE|DIV|PRE)$/;
  function normalizeFlow(){
    const f = Book.flow;
    let node = f.firstChild, buf = null;
    while(node){
      const next = node.nextSibling;
      if(node.nodeType === 1 && BLOCKISH.test(node.tagName)){
        buf = null;
        if(node.tagName === "DIV" || node.tagName === "PRE"){ const p = renameEl(node, "p"); node = p; }
        else if(/^H[4-6]$/.test(node.tagName)) node = renameEl(node, "h3");
      } else if(node.nodeType === 3 && !node.nodeValue.trim() && !buf){
        node.remove();
      } else if(node.nodeType === 8){
        node.remove();
      } else {
        if(!buf){ buf = document.createElement("p"); f.insertBefore(buf, node); }
        buf.appendChild(node);
      }
      node = next;
    }
    if(!f.firstElementChild) f.appendChild(mkP());
    const last = f.lastElementChild;
    if(last && !MERGEABLE.test(last.tagName)) f.appendChild(mkP());
    for(const p of f.querySelectorAll(":scope > p, :scope > h1, :scope > h2, :scope > h3")) fixEmpty(p);
    // ルビの読みは直接は書き換えない（ルビの後ろに打った文字が読みへ入ってしまうため。直すときはルビの釦から）
    f.querySelectorAll("rt:not([contenteditable])").forEach(rt => rt.setAttribute("contenteditable", "false"));
  }
  E.normalizeFlow = normalizeFlow;

  /* ---------- 段落を割る ---------- */
  function splitBlockAt(B, node, offset){
    const r = document.createRange();
    r.setStart(node, offset); r.setEnd(B, B.childNodes.length);
    const frag = r.extractContents();
    const T = B.cloneNode(false);
    T.removeAttribute("data-gap");
    T.appendChild(frag);
    // 頭文字は後ろ半分に持ち越さない
    B.after(T);
    fixEmpty(B); fixEmpty(T);
    return T;
  }
  E.splitBlockAt = splitBlockAt;
  function caretInfo(){
    const r = Sel.range();
    if(!r || !Book.flow.contains(r.startContainer)) return null;
    const B = Sel.topBlock(r.startContainer);
    return { r, B };
  }
  function atStartOf(B, r){
    const t = document.createRange(); t.setStart(B, 0);
    try{ t.setEnd(r.startContainer, r.startOffset); }catch(e){ return false; }
    if(t.toString().length) return false;
    return !t.cloneContents().querySelector("br,img");
  }
  function atEndOf(B, r){
    const t = document.createRange();
    try{ t.setStart(r.endContainer, r.endOffset); }catch(e){ return false; }
    t.setEnd(B, B.childNodes.length);
    if(t.toString().length) return false;
    return !t.cloneContents().querySelector("img");
  }
  E.atStartOf = atStartOf; E.atEndOf = atEndOf;

  /* ---------- 塊を差し込む（貼り付け・図・罫） ----------
     最初と最後の段落は、いまの段落とつなげる（ワードと同じ） */
  function insertBlocks(blocks, opt){
    opt = opt || {};
    blocks = blocks.filter(Boolean);
    if(!blocks.length) return null;
    const f = Book.flow;
    let r = Sel.range();
    if(!r || !f.contains(r.startContainer)){
      // 置き場がなければ、いまの丁の終わりへ
      const tail = f.lastElementChild;
      for(const b of blocks) f.insertBefore(b, (tail && Book.isBlankP(tail)) ? tail : null);
      normalizeFlow();
      return blocks[blocks.length - 1];
    }
    if(!r.collapsed){ if(!deleteSelection({ replace: true })) document.execCommand("delete"); r = Sel.range(); }
    let B = Sel.topBlock(r.startContainer);
    if(!B){ f.appendChild(mkP()); B = f.lastElementChild; r = Sel.set(B, 0); }
    // 表や引用・箇条の中なら、その塊の後ろに置く
    if(!MERGEABLE.test(B.tagName)){
      let ref = B;
      for(const b of blocks){ ref.after(b); ref = b; }
      const nx = ref.nextElementSibling;
      if(!nx || !MERGEABLE.test(nx.tagName)) ref.after(mkP());
      placeAfter(ref);
      return ref;
    }
    const merge = opt.merge !== false;
    const blankHere = Book.isBlankP(B);
    // 空の段落なら置き換える
    if(blankHere){
      let ref = B;
      for(const b of blocks){ ref.after(b); ref = b; }
      if(merge && MERGEABLE.test(blocks[0].tagName) && blocks[0].tagName === "P"){ /* そのまま */ }
      B.remove();
      const nx = ref.nextElementSibling;
      if(!MERGEABLE.test(ref.tagName) && (!nx || !MERGEABLE.test(nx.tagName))) ref.after(mkP());
      finishCaret(ref, null);
      return ref;
    }
    const startHere = atStartOf(B, r), endHere = atEndOf(B, r);
    if(!merge || !blocks.some(b => MERGEABLE.test(b.tagName))){
      // 図や罫だけ：段落の頭なら前、終わりなら後ろ、途中なら割って間へ
      let ref;
      if(startHere){ for(const b of blocks) B.before(b); ref = blocks[blocks.length - 1]; placeAt(B, 0); return ref; }
      // 挿絵は段落を割らない（途中なら段落の後ろへ）。罫・改丁は入力位置で割る
      if(!endHere && opt.split !== false){ const T = splitBlockAt(B, r.startContainer, r.startOffset); ref = B; for(const b of blocks){ ref.after(b); ref = b; } placeAt(T, 0); return ref; }
      ref = B; for(const b of blocks){ ref.after(b); ref = b; }
      const nx = ref.nextElementSibling;
      if(!nx || !MERGEABLE.test(nx.tagName)) ref.after(mkP());
      placeAfter(ref);
      return ref;
    }
    // 一段落だけなら、いまの段落の中へ流し込む
    if(blocks.length === 1 && MERGEABLE.test(blocks[0].tagName)){
      const frag = document.createDocumentFragment();
      dropTrailingBr(blocks[0]);
      while(blocks[0].firstChild) frag.appendChild(blocks[0].firstChild);
      E.insertInline(frag);
      return B;
    }
    // 文章の貼り付け：前後とつなげる
    const T = splitBlockAt(B, r.startContainer, r.startOffset);
    let start = 0, end = blocks.length;
    const first = blocks[0], last = blocks[blocks.length - 1];
    let caretNode = null, caretOff = 0;
    if(MERGEABLE.test(first.tagName)){
      dropBr(B);
      while(first.firstChild) B.appendChild(first.firstChild);
      start = 1;
      caretNode = B; caretOff = B.childNodes.length;
    }
    let tailMerged = false;
    if(end > start && MERGEABLE.test(last.tagName) && last.tagName === "P"){
      dropBr(T);
      const n = last.childNodes.length;
      const firstTail = T.firstChild;
      while(last.lastChild) T.insertBefore(last.lastChild, T.firstChild);
      end -= 1; tailMerged = true;
      caretNode = T; caretOff = n;
      void firstTail;
    }
    let ref = B;
    for(let i = start; i < end; i++){ ref.after(blocks[i]); ref = blocks[i]; }
    if(!tailMerged && end > start){ caretNode = null; }
    fixEmpty(B); fixEmpty(T);
    if(Book.isBlankP(B) && start === 0) B.remove();
    if(!tailMerged && Book.isBlankP(T) && T.nextElementSibling && MERGEABLE.test(T.nextElementSibling.tagName) && end > start && MERGEABLE.test(blocks[end - 1].tagName)){ T.remove(); }
    if(caretNode && caretNode.isConnected){ try{ Sel.set(caretNode, Math.min(caretOff, caretNode.childNodes.length)); }catch(e){} }
    else finishCaret(ref, T);
    return ref;
  }
  function dropBr(el){ if(el && el.childNodes.length === 1 && el.firstChild.nodeName === "BR") el.firstChild.remove(); }
  function placeAt(el, off){ try{ Sel.set(el, off); }catch(e){} }
  function placeAfter(el){
    let nx = el.nextElementSibling;
    if(!nx || !MERGEABLE.test(nx.tagName)){ nx = mkP(); el.after(nx); }
    placeAt(nx, 0);
  }
  function finishCaret(ref, T){
    if(ref && MERGEABLE.test(ref.tagName)){ placeAt(ref, ref.childNodes.length); return; }
    placeAfter(ref || T);
  }
  E.insertBlocks = insertBlocks;
  E.placeAfter = placeAfter;

  /* ---------- 文字だけの貼り付け ---------- */
  function insertPlain(text, host){
    text = text.replace(/\r\n?/g, "\n");
    const r = Sel.range(); if(!r) return;
    const inCell = host || closestEditable(r.startContainer);
    if(inCell && inCell !== Book.flow){
      // 表の升目・図の説明文：改行は <br>
      const lines = text.split("\n");
      lines.forEach((ln, i) => {
        if(i) document.execCommand("insertLineBreak");
        if(ln) document.execCommand("insertText", false, ln);
      });
      return;
    }
    // 段落をまたぐ選択への貼り付けは、先に自前で消す（ブラウザ任せだと前後の段落が崩れる）
    if(!r.collapsed) deleteSelection({ replace: true });
    const lines = text.split("\n");
    if(lines.length === 1){ document.execCommand("insertText", false, text); return; }
    // 表計算からの貼り付けは表にする
    const grid = asGrid(lines);
    if(grid){ const t = late.Tables.make(grid.length, grid[0].length, grid, true); insertBlocks([t], { merge: false }); return; }
    if(lines[lines.length - 1] === "") lines.pop();
    const blocks = lines.map(ln => mkP(ln));
    insertBlocks(blocks);
  }
  E.insertPlain = insertPlain;
  function asGrid(lines){
    const ls = lines.filter((l, i) => !(i === lines.length - 1 && l === ""));
    if(ls.length < 2 || !ls.every(l => l.includes("\t"))) return null;
    const rows = ls.map(l => l.split("\t"));
    const w = Math.max(...rows.map(r => r.length));
    if(w < 2 || w > 20) return null;
    return rows.map(r => { while(r.length < w) r.push(""); return r; });
  }
  function closestEditable(n){
    let e = n.nodeType === 1 ? n : n.parentElement;
    while(e && e !== Book.flow){
      if(e.tagName === "TD" || e.tagName === "TH") return e;
      if(e.getAttribute && e.getAttribute("contenteditable") === "true") return e;
      e = e.parentElement;
    }
    return e;
  }
  E.closestEditable = closestEditable;

  /* ---------- 貼り付けの掃除 ---------- */
  const INLINE_KEEP = { B: "b", STRONG: "b", I: "i", EM: "i", U: "u", S: "s", SUB: "sub", SUP: "sup", RUBY: "ruby", RT: "rt", RP: "rp" };
  const OUR_CLS = /^(bouten|rubric|gold|spaced|tcy|redact|fz|dropcap|noindent|ta-[lcrj]|brk)$/;
  function sanitize(html, ours){
    const tpl = document.createElement("template");
    tpl.innerHTML = html;
    const out = [];
    let cur = null;
    const flush = () => { if(cur){ if(cur.textContent.trim() || cur.querySelector("br")) { dropTrailingBr(cur); out.push(cur); } cur = null; } };
    const para = () => { if(!cur) cur = document.createElement("p"); return cur; };
    const keepCls = (src, dst) => {
      if(!ours || !src.classList) return;
      for(const c of src.classList) if(OUR_CLS.test(c)) dst.classList.add(c);
      if(src.style && src.style.getPropertyValue("--z")) dst.style.setProperty("--z", src.style.getPropertyValue("--z"));
      if(src.dataset && src.dataset.sp) dst.dataset.sp = src.dataset.sp;
    };
    function inline(n, into){
      if(n.nodeType === 3){ into.appendChild(document.createTextNode(n.nodeValue.replace(/[\r\n]+/g, " "))); return; }
      if(n.nodeType !== 1) return;
      const t = n.tagName;
      if(t === "BR"){ into.appendChild(document.createElement("br")); return; }
      if(t === "IMG"){ return; }
      if(t === "SCRIPT" || t === "STYLE" || t === "META" || t === "LINK" || t === "TITLE") return;
      let wrap = null;
      if(INLINE_KEEP[t]) wrap = document.createElement(INLINE_KEEP[t]);
      else if(t === "SPAN" || t === "FONT"){
        if(ours && n.className && [...n.classList].some(c => OUR_CLS.test(c))){ wrap = document.createElement("span"); keepCls(n, wrap); }
        else {
          const st = n.getAttribute("style") || "";
          if(/font-weight:\s*(bold|[6-9]00)/i.test(st)) wrap = document.createElement("b");
          else if(/font-style:\s*italic/i.test(st)) wrap = document.createElement("i");
          else if(/text-decoration[^;]*underline/i.test(st)) wrap = document.createElement("u");
        }
      }
      const target = wrap || into;
      for(const c of Array.from(n.childNodes)) inline(c, target);
      if(wrap && (wrap.childNodes.length)) into.appendChild(wrap);
    }
    function block(n){
      if(n.nodeType === 3){ if(n.nodeValue.trim() || cur) inline(n, para()); return; }
      if(n.nodeType !== 1) return;
      const t = n.tagName;
      if(/^(SCRIPT|STYLE|META|LINK|TITLE|NOSCRIPT|TEMPLATE)$/.test(t)) return;
      if(/^H[1-6]$/.test(t)){
        flush();
        const h = document.createElement(t === "H1" ? "h1" : t === "H2" ? "h2" : "h3");
        keepCls(n, h);
        for(const c of Array.from(n.childNodes)) inline(c, h);
        if(h.textContent.trim()) out.push(h);
        return;
      }
      if(t === "P" || t === "DIV" || t === "SECTION" || t === "ARTICLE" || t === "HEADER" || t === "FOOTER" || t === "ASIDE" || t === "MAIN" || t === "NAV" || t === "PRE" || t === "CENTER" || t === "DD" || t === "DT"){
        // 中に塊があれば、そちらを優先してほどく
        if(n.querySelector("p,div,h1,h2,h3,h4,h5,h6,ul,ol,table,blockquote,figure,hr,section,article")){
          flush(); for(const c of Array.from(n.childNodes)) block(c); flush(); return;
        }
        flush();
        const p = document.createElement("p"); keepCls(n, p);
        if(t === "PRE"){
          n.textContent.split(/\r?\n/).forEach(ln => out.push(mkP(ln)));
          return;
        }
        for(const c of Array.from(n.childNodes)) inline(c, p);
        dropTrailingBr(p);
        if(!p.childNodes.length) p.appendChild(document.createElement("br"));
        out.push(p);
        return;
      }
      if(t === "BLOCKQUOTE"){
        flush();
        const q = document.createElement("blockquote");
        const saveOut = out.length;
        for(const c of Array.from(n.childNodes)) block(c);
        flush();
        const inner = out.splice(saveOut);
        inner.forEach(b => { if(MERGEABLE.test(b.tagName)) q.appendChild(renameEl(b, "p")); });
        if(!q.childNodes.length) q.appendChild(mkP());
        out.push(q);
        return;
      }
      if(t === "UL" || t === "OL"){
        flush();
        const l = document.createElement(t.toLowerCase());
        for(const li of n.querySelectorAll(":scope > li")){
          const x = document.createElement("li");
          for(const c of Array.from(li.childNodes)){
            if(c.nodeType === 1 && /^(UL|OL)$/.test(c.tagName)) continue;
            inline(c, x);
          }
          if(x.textContent.trim()) l.appendChild(x);
        }
        if(l.children.length) out.push(l);
        return;
      }
      if(t === "TABLE"){
        flush();
        const rows = Array.from(n.querySelectorAll("tr")).map(tr => Array.from(tr.children).map(td => td.textContent.trim()));
        if(rows.length && rows[0].length){
          const w = Math.max(...rows.map(r => r.length));
          rows.forEach(r => { while(r.length < w) r.push(""); });
          const head = !!n.querySelector("thead, th");
          out.push(late.Tables.make(rows.length, w, rows, head));
        }
        return;
      }
      if(t === "HR"){ flush(); const hr = document.createElement("hr"); if(ours && n.classList.contains("brk")) hr.className = "brk"; out.push(hr); return; }
      if(t === "FIGURE" && ours){ flush(); const f = n.cloneNode(true); out.push(f); return; }
      if(t === "IMG"){ return; }
      if(t === "LI"){ flush(); const p = document.createElement("p"); for(const c of Array.from(n.childNodes)) inline(c, p); out.push(p); return; }
      if(t === "BR"){ if(cur){ cur.appendChild(document.createElement("br")); } else { out.push(mkP()); } return; }
      inline(n, para());
    }
    for(const c of Array.from(tpl.content.childNodes)) block(c);
    flush();
    return out;
  }
  E.sanitize = sanitize;
  function imagesInHTML(html){
    const tpl = document.createElement("template"); tpl.innerHTML = html;
    return Array.from(tpl.content.querySelectorAll("img")).map(i => i.getAttribute("src")).filter(s => s && s.startsWith("data:image/"));
  }

  /* ---------- 写し（内部用の目印をつける） ---------- */
  function onCopy(e, cut){
    const r = Sel.range();
    if(!r || r.collapsed) return;
    const host = closestEditable(r.commonAncestorContainer);
    if(host && host !== Book.flow) return;                // 升目・説明文の中は標準どおり
    let frag = r.cloneContents();
    // 朱・金・大きさなどの飾りの中だけを選んだときも、飾りごと写す
    let anc = r.commonAncestorContainer; if(anc.nodeType === 3) anc = anc.parentNode;
    while(anc && anc !== Book.flow && anc.nodeType === 1 && !/^(P|H1|H2|H3|LI|BLOCKQUOTE|UL|OL|TD|TH|FIGCAPTION|FIGURE|TABLE)$/.test(anc.tagName)){
      if(/^(SPAN|B|I|U|S|SUB|SUP)$/.test(anc.tagName) && !anc.classList.contains("dropcap")){
        const w = anc.cloneNode(false); w.appendChild(frag); frag = document.createDocumentFragment(); frag.appendChild(w);
      }
      anc = anc.parentNode;
    }
    const box = document.createElement("div"); box.appendChild(frag);
    box.querySelectorAll("[data-gap]").forEach(x => x.removeAttribute("data-gap"));
    Book.untidy(box);
    box.querySelectorAll("hr[data-b], hr[data-bh]").forEach(x => { x.removeAttribute("data-b"); x.removeAttribute("data-bh"); });
    e.clipboardData.setData("text/html", '<div data-grimoire="1">' + box.innerHTML + "</div>");
    e.clipboardData.setData("text/plain", plainOf(box));
    e.preventDefault();
    if(cut){ Hist.commit(); Hist.mark(); if(!deleteSelection()) document.execCommand("delete"); afterEdit(); }
  }
  /* 写した中身をほかのソフトへ貼るための文字：段落ごとに改行、表はタブ区切り、ルビは「親字（よみ）」 */
  function plainOf(box){
    const c = box.cloneNode(true);
    c.querySelectorAll("ruby").forEach(rb => {
      const rt = Array.from(rb.querySelectorAll("rt")).map(x => x.textContent).join("");
      rb.querySelectorAll("rt,rp").forEach(x => x.remove());
      rb.appendChild(document.createTextNode(rt ? "（" + rt + "）" : ""));
    });
    c.querySelectorAll("br").forEach(b => b.replaceWith("\n"));
    c.querySelectorAll(".flab").forEach(x => x.remove());
    const lines = [];
    let inline = "";
    const flush = () => { if(inline){ lines.push(inline); inline = ""; } };
    const walk = el => {
      for(const n of Array.from(el.childNodes)){
        if(n.nodeType === 3){ inline += n.nodeValue; continue; }
        if(n.nodeType !== 1) continue;
        const t = n.tagName;
        if(/^(P|H1|H2|H3|LI|FIGCAPTION)$/.test(t)){ flush(); lines.push(n.textContent); }
        else if(/^(BLOCKQUOTE|UL|OL|DIV)$/.test(t)){ flush(); walk(n); }
        else if(t === "TABLE"){ flush(); for(const tr of n.querySelectorAll("tr")) lines.push(Array.from(tr.cells).map(td => td.textContent).join("\t")); }
        else if(t === "FIGURE"){ flush(); const cap = n.querySelector("figcaption"); if(cap && cap.textContent.trim()) lines.push(cap.textContent); }
        else if(t === "HR"){ flush(); }
        else inline += n.textContent;
      }
    };
    walk(c);
    flush();
    return lines.join("\n");
  }
  async function onPaste(e){
    const dt = e.clipboardData;
    if(!dt) return;
    const inFlow = Sel.inFlow();
    const figSel = late.Figures.selected();
    // 画像ファイル
    const files = Array.from(dt.files || []).filter(f => /^image\//.test(f.type));
    const html = dt.getData("text/html") || "";
    if(files.length){
      e.preventDefault();
      if(figSel && !late.Figures.editingCaption()) { late.Figures.replaceImage(figSel, files[0]); return; }
      late.Figures.insertFiles(files, {});
      return;
    }
    // 図の写し
    if(html.includes("data-grimoire-fig")){
      e.preventDefault();
      late.Figures.pasteFigureHTML(html);
      return;
    }
    if(!inFlow) return;
    const r = Sel.range();
    const host = closestEditable(r.startContainer);
    const text = dt.getData("text/plain") || "";
    e.preventDefault();
    Hist.commit();
    if(host && host !== Book.flow){ insertPlain(text, host); Hist.commit(); return; }
    const ours = html.includes('data-grimoire="1"');
    // 記法の付いた文章（# 見出し・｜ルビ《》・**太字** など）：見出しやルビに直して貼る。Ctrl+Shift+V なら文字のまま
    const plain = E.plainNext; E.plainNext = false;
    if(!plain && !ours && text && /\n/.test(text.trim()) && late.TextIO.looksMarked(text) && !/<(h[1-6]|ruby|table|ul|ol)\b/i.test(html)){
      const blocks = sanitize('<div data-grimoire="1">' + late.TextIO.toHTML(text) + "</div>", true);
      if(blocks.length){
        insertBlocks(blocks);
        normalizeFlow(); Book.layoutNow(); Hist.commit(); Bus.emit("dirty");
        late.UI.toast("記法を見出し・ルビなどに直して貼りました　Ctrl+Z で戻せます（文字のまま貼るなら Ctrl+Shift+V）", 5000);
        return;
      }
    }
    if(html && (ours || /<(p|div|h[1-6]|ul|ol|table|blockquote|b|strong|i|em|u|ruby|br)\b/i.test(html))){
      const imgs = ours ? [] : imagesInHTML(html);
      let blocks = sanitize(html, ours);
      if(ours && blocks.length === 1 && blocks[0].tagName === "P" && !/<p\b/i.test(html.replace(/^<div data-grimoire="1">/, "").slice(0, 6))){
        // 段落の一部だけの写し：いまの段落の中へ
        const frag = document.createDocumentFragment();
        while(blocks[0].firstChild) frag.appendChild(blocks[0].firstChild);
        insertInline(frag);
      } else if(blocks.length){
        blocks.forEach(b => { if(b.tagName === "FIGURE") late.Figures.adopt(b); });
        insertBlocks(blocks);
      } else if(text) insertPlain(text);
      if(imgs.length) late.Figures.insertSources(imgs, {});
    } else if(text){
      insertPlain(text);
    }
    normalizeFlow();
    Book.layoutNow();
    Hist.commit();
  }
  function insertInline(frag){
    const r = Sel.range(); if(!r) return;
    if(!r.collapsed) { if(!deleteSelection({ replace: true })) document.execCommand("delete"); }
    const rr = Sel.range();
    const last = frag.lastChild;
    rr.insertNode(frag);
    if(last){ const s = getSelection(); const n = document.createRange(); n.setStartAfter(last); n.collapse(true); s.removeAllRanges(); s.addRange(n); }
  }
  E.insertInline = insertInline;

  /* ---------- 段落の境目で消す ----------
     ブラウザに任せると、つないだ段落の見た目（色・大きさ・字下げ）が span style として焼き付き、
     装丁を替えても残ってしまう。段落の境目の BackSpace / Delete と、段落をまたぐ選択の消去は自前で行う。 */
  const BOX = /^(BLOCKQUOTE|UL|OL)$/;
  const TEXTY = /^(P|H1|H2|H3|LI)$/;
  /* 入力位置を含む「文字の段落」（本文直下の段落・見出し、引用や箇条の中の一段） */
  function innerOf(n){
    let e = n && (n.nodeType === 1 ? n : n.parentElement);
    while(e && e !== Book.flow){
      if(/^(TD|TH|FIGCAPTION|FIGURE|TABLE|RT)$/.test(e.tagName)) return null;
      if(TEXTY.test(e.tagName)){
        const par = e.parentElement;
        if(par === Book.flow) return e;
        if(par && BOX.test(par.tagName) && par.parentElement === Book.flow) return e;
        return null;
      }
      e = e.parentElement;
    }
    return null;
  }
  E.innerOf = innerOf;
  const blankBlock = el => !!el && TEXTY.test(el.tagName) && !el.textContent.replace(/\u200B/g, "") && !el.querySelector("img,ruby");
  const textLen = el => el.textContent.length;
  /* el の中の文字位置 off に入力位置を置く（after：つなぎ目では後ろの文字の頭へ。ルビの読みの中には置かない） */
  function caretAt(el, off, after){
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let acc = 0, n, last = null;
    while((n = w.nextNode())){
      const L = n.nodeValue.length;
      const inRt = n.parentElement && n.parentElement.closest("rt");
      if(!inRt && (acc + L > off || (acc + L === off && !after))){ const q = Sel.rubyEdge({ node: n, offset: clamp(off - acc, 0, L) }); Sel.set(q.node, q.offset); return; }
      acc += L; if(!inRt) last = n;
    }
    if(last){ const q = Sel.rubyEdge({ node: last, offset: last.nodeValue.length }); Sel.set(q.node, q.offset); }
    else Sel.set(el, 0);
  }
  E.caretAt = caretAt;
  /* 全選択（本文すべて）と、図の説明文の中だけの全選択 */
  function selectAll(){
    if(late.Figures.selected()) late.Figures.deselect();
    const f = Book.flow;
    f.focus({ preventScroll: true });
    const r = document.createRange(); r.setStart(f, 0); r.setEnd(f, f.childNodes.length);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r);
  }
  function selectCaption(cap){
    const no = cap.querySelector(".fno");
    const r = document.createRange();
    if(no && no.parentNode === cap) r.setStartAfter(no); else r.setStart(cap, 0);
    r.setEnd(cap, cap.childNodes.length);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r);
  }
  E.selectAll = selectAll; E.selectCaption = selectCaption;
  /* el の頭（手前に字も画像もない所）か */
  function atHead(el, node, off){
    const t = document.createRange(); t.setStart(el, 0);
    try{ t.setEnd(node, off); }catch(e){ return false; }
    return !t.toString().length && !t.cloneContents().querySelector("img");
  }
  /* 入力位置の、段落の頭からの文字数 */
  function offsetIn(el, r){ return Sel.textBefore(el, r.startContainer, r.startOffset); }
  /* src を dst の後ろへつなぐ（src の型・字下げ・揃えは捨て、dst のものを残す） */
  function joinInto(dst, src){
    const box = src.parentElement;
    const dc = src.querySelector(".dropcap"); if(dc) unwrapEl(dc);          // 頭文字は本文の字へ戻す
    if(blankBlock(dst)){ while(dst.firstChild) dst.firstChild.remove(); }
    else dropTrailingBr(dst);
    const at = textLen(dst);
    if(!blankBlock(src)){ while(src.firstChild) dst.appendChild(src.firstChild); }
    src.remove();
    if(box && box !== Book.flow && !box.children.length) box.remove();
    dropTrailingBr(dst);
    fixEmpty(dst);
    dst.removeAttribute("data-gap");
    Fmt.tidy(dst);
    caretAt(dst, at, false);
    return dst;
  }
  /* 引用・箇条の最初の一段を外へ出す（BackSpace で引用や箇条をやめる） */
  function liftOut(inner){
    const box = inner.parentElement;
    const b = inner.tagName === "LI" ? renameEl(inner, "p") : inner;
    box.before(b);
    if(!box.children.length) box.remove();
    fixEmpty(b);
    caretAt(b, 0, true);
  }
  function removeBlock(el){
    const box = el.parentElement;
    el.remove();
    if(box && box !== Book.flow && !box.children.length) box.remove();
  }
  /* 段落の頭で BackSpace */
  function backAtStart(e, r){
    const inner = innerOf(r.startContainer);
    if(!inner || !atStartOf(inner, r)) return false;
    const top = Sel.topBlock(inner);
    if(top !== inner){
      e.preventDefault();
      const pv = inner.previousElementSibling;
      if(!pv){ liftOut(inner); return true; }
      if(blankBlock(pv) && !blankBlock(inner)){ pv.remove(); caretAt(inner, 0, true); return true; }
      joinInto(pv, inner); return true;
    }
    let prev = top.previousElementSibling;
    const folded = [];                        // 丁の頭で畳んでいる空行（見えないので、見えている前の塊を相手にする）
    while(prev && prev.hasAttribute("data-gap")){ folded.push(prev); prev = prev.previousElementSibling; }
    if(!prev){ e.preventDefault(); folded.forEach(x => x.remove()); return true; }
    const t = prev.tagName;
    if(t === "FIGURE"){ e.preventDefault(); if(!e.repeat) late.Figures.select(prev, { armed: true }); return true; }
    if(t === "TABLE"){ e.preventDefault(); late.Tables.caretToEnd(prev); return true; }
    if(t === "HR"){
      e.preventDefault();
      if(e.repeat) return true;               // 押しっぱなしで罫や改丁まで消さない
      prev.remove(); caretAt(top, 0, true); return true;
    }
    if(BOX.test(t)){
      const last = prev.lastElementChild;
      if(!last || !TEXTY.test(last.tagName)) return false;
      e.preventDefault();
      folded.forEach(x => x.remove());
      if(blankBlock(top)){ top.remove(); caretAt(last, textLen(last), false); return true; }
      joinInto(last, top); return true;
    }
    if(MERGEABLE.test(t)){
      e.preventDefault();
      folded.forEach(x => x.remove());
      if(blankBlock(prev)){ prev.remove(); caretAt(top, 0, true); return true; }     // 前の空行を消す（この段落の型はそのまま）
      if(blankBlock(top)){ top.remove(); caretAt(prev, textLen(prev), false); return true; }
      joinInto(prev, top); return true;
    }
    return false;
  }
  /* 段落の終わりで Delete */
  function delAtEnd(e, r){
    const inner = innerOf(r.startContainer);
    if(!inner || !atEndOf(inner, r)) return false;
    const top = Sel.topBlock(inner);
    if(top !== inner && inner.nextElementSibling){
      const nx = inner.nextElementSibling;
      e.preventDefault();
      if(blankBlock(nx)) nx.remove();
      else if(blankBlock(inner)){ inner.remove(); caretAt(nx, 0, true); }
      else joinInto(inner, nx);
      return true;
    }
    let nx = top.nextElementSibling;
    const folded = [];
    while(nx && nx.hasAttribute("data-gap")){ folded.push(nx); nx = nx.nextElementSibling; }
    if(!nx){ e.preventDefault(); folded.forEach(x => x.remove()); return true; }
    const t = nx.tagName;
    if(t === "FIGURE"){ e.preventDefault(); if(!e.repeat) late.Figures.select(nx, { armed: true }); return true; }
    if(t === "TABLE"){ e.preventDefault(); late.Tables.caretToStart(nx); return true; }
    if(t === "HR"){ e.preventDefault(); if(!e.repeat) nx.remove(); return true; }
    let src = nx;
    if(BOX.test(t)){ src = nx.firstElementChild; if(!src || !TEXTY.test(src.tagName)) return false; }
    else if(!MERGEABLE.test(t)) return false;
    e.preventDefault();
    folded.forEach(x => x.remove());
    if(blankBlock(src)){ removeBlock(src); caretAt(inner, textLen(inner), false); return true; }
    if(blankBlock(inner) && top === inner){ inner.remove(); caretAt(src, 0, true); return true; }   // 空行で Delete：次の段落を型ごと引き上げる
    joinInto(inner, src);
    return true;
  }
  /* 段落をまたぐ選択を消す（Range で一度に消して、端の二つをつなぐ。全選択からの削除も一瞬で終わる） */
  function deleteSelection(opt){
    opt = opt || {};
    const r0 = Sel.range();
    if(!r0 || r0.collapsed) return false;
    const f = Book.flow;
    if(!f.contains(r0.startContainer) || !f.contains(r0.endContainer)) return false;
    const r = r0.cloneRange();
    const inCell = n => { const e = n.nodeType === 1 ? n : n.parentElement; return !!(e && e.closest && e.closest("td,th,figcaption")); };
    const edge = n => n === f || BOX.test(n.nodeName);
    // 端が図・表・罫そのものにかかっていたら、塊の境目へ寄せる（例：図の頭で終わる → 図の手前まで）
    const OBJ = /^(FIGURE|TABLE|HR)$/;
    const tS = Sel.topBlock(r.startContainer), tE = Sel.topBlock(r.endContainer);
    if(tS && OBJ.test(tS.tagName) && !inCell(r.startContainer)) r.setStartBefore(tS);
    if(tE && OBJ.test(tE.tagName) && !inCell(r.endContainer)){ if(atHead(tE, r.endContainer, r.endOffset)) r.setEndBefore(tE); else r.setEndAfter(tE); }
    // 打ち替えのとき、段落を頭から丸ごと選んで次の段落の頭で終わっていたら（三度押しで段落を選んだときなど）、
    // 次の段落には触れない（段落の境目だけを選んで打ったときは、ふつうにつなぐ）
    if(opt.replace && !edge(r.endContainer)){
      const e0 = innerOf(r.endContainer), s0 = edge(r.startContainer) ? null : innerOf(r.startContainer);
      if(e0 && s0 && e0 !== s0 && atHead(e0, r.endContainer, r.endOffset) && atHead(s0, r.startContainer, r.startOffset)) r.setEndBefore(e0);
    }
    if(r.collapsed) return false;
    const sIn = edge(r.startContainer) ? null : innerOf(r.startContainer);
    const eIn = edge(r.endContainer) ? null : innerOf(r.endContainer);
    if(sIn && sIn === eIn) return false;                                     // 一つの段落の中はブラウザに任せる
    if((!edge(r.startContainer) && !sIn) || (!edge(r.endContainer) && !eIn)) return false;   // 表・説明文にかかる選択は標準どおり
    const sWhole = sIn ? atStartOf(sIn, r) : true;
    const r2 = r;
    r2.deleteContents();
    let placed = false;
    const sOk = sIn && sIn.isConnected, eOk = eIn && eIn.isConnected && eIn !== sIn;
    if(sOk && eOk){
      // 始まりの段落を丸ごと選んでいたら、その段落は消して終わりの段落を残す
      if(sWhole && blankBlock(sIn)){ removeBlock(sIn); const dc = eIn.querySelector(".dropcap"); if(dc && !dc.textContent) dc.remove(); fixEmpty(eIn); caretAt(eIn, 0, true); }
      else joinInto(sIn, eIn);
      placed = true;
    } else if(sOk){
      // 段落を丸ごと選んで消した（打ち替えではない）ときは、その段落ごと消して前の段落の終わりへ
      const pv = sIn.previousElementSibling;
      if(!opt.replace && sWhole && blankBlock(sIn) && sIn.parentElement === f && pv && MERGEABLE.test(pv.tagName) && !pv.hasAttribute("data-gap")){
        sIn.remove(); caretAt(pv, textLen(pv), false);
      } else { fixEmpty(sIn); Fmt.tidy(sIn); caretAt(sIn, textLen(sIn), false); }
      placed = true;
    }
    else if(eOk){ fixEmpty(eIn); Fmt.tidy(eIn); caretAt(eIn, 0, true); placed = true; }
    for(const b of Array.from(f.children)) if(BOX.test(b.tagName) && !b.children.length) b.remove();
    normalizeFlow();
    if(!placed || !Sel.inFlow()) Sel.set(f.firstElementChild, 0);
    return true;
  }
  E.deleteSelection = deleteSelection;
  /* 自前で書き換えたあとの後始末（input が出ないので、ここで組版に知らせる） */
  function afterEdit(){
    Book.lastInputAt = Date.now();
    // 本文の決まり（最後は書ける段落で終わる、空の段落には <br>）を保つ
    const m = rememberRange(); normalizeFlow(); recallRange(m);
    Book.quick();
    Book.requestLayout();
  }
  E.afterEdit = afterEdit;

  /* ---------- ルビのすぐ後ろで BackSpace ----------
     読みは書き換えられない所なので、ブラウザに任せると読みだけが丸ごと消える。
     親字の最後の一字を消し、親字がなくなったらルビごと消す */
  function rubyBefore(r){
    let n = r.startContainer, o = r.startOffset;
    const el = n.nodeType === 1 ? n : n.parentElement;
    const inR = el && el.closest("ruby");
    if(inR){
      // ルビの中：読みの中、または親字の後ろなら、そのルビ
      if(el.closest("rt")) return inR;
      const base = Array.from(inR.childNodes).filter(x => x.nodeName !== "RT" && x.nodeName !== "RP");
      const lastT = base.length ? lastTextOf(base[base.length - 1]) : null;
      if(n === inR && inR.childNodes[o - 1] && (inR.childNodes[o - 1].nodeName === "RT" || inR.childNodes[o - 1].nodeName === "RP")) return inR;
      if(lastT && n === lastT && o === lastT.nodeValue.length) return null;   // 親字の終わり（ふつうに一字消す）
      return null;
    }
    let prev = null;
    if(n.nodeType === 3){ if(o > 0) return null; prev = n.previousSibling; }
    else prev = n.childNodes[o - 1] || null;
    while(prev && prev.nodeType === 3 && !prev.nodeValue) prev = prev.previousSibling;
    return prev && prev.nodeName === "RUBY" ? prev : null;
  }
  function lastTextOf(n){ if(n.nodeType === 3) return n; const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT); let t = null, x; while((x = w.nextNode())) t = x; return t; }
  function backOverRuby(rb){
    const texts = [];
    const w = document.createTreeWalker(rb, NodeFilter.SHOW_TEXT);
    let x; while((x = w.nextNode())) if(!(x.parentElement && x.parentElement.closest("rt,rp")) && x.nodeValue.length) texts.push(x);
    const par = rb.parentNode, idx = Array.prototype.indexOf.call(par.childNodes, rb);
    const t = texts[texts.length - 1];
    if(t){
      // サロゲートペア（異体字など）は二つで一字
      const v = t.nodeValue; const cut = /[\uDC00-\uDFFF]/.test(v.slice(-1)) && v.length > 1 ? 2 : 1;
      t.deleteData(v.length - cut, cut);
    }
    const rest = texts.reduce((a, y) => a + y.nodeValue.length, 0);
    if(!rest){ rb.remove(); Sel.set(par, Math.min(idx, par.childNodes.length)); }
    else Sel.set(par, idx + 1);
  }

  /* ---------- 頭文字のそばに打つ ----------
     頭文字（span.dropcap）の手前や直後に打つと、文字が頭文字の中に入ってしまう。
     いったん頭文字をほどいて打ち、打ったあとで段落のいちばん初めの字に頭文字をかけ直す。 */
  function nearDropcap(r){
    if(!r || !r.collapsed) return null;
    const p = innerOf(r.startContainer);
    if(!p || p.tagName !== "P" || p.parentElement !== Book.flow) return null;
    const dc = p.querySelector(".dropcap");
    if(!dc) return null;
    const k = offsetIn(p, r);
    const lead = Sel.textBefore(p, dc, 0);
    return k <= lead + dc.textContent.length ? { p, k } : null;
  }
  function typeNearDropcap(hit, data){
    const { p, k } = hit;
    const dc = p.querySelector(".dropcap");
    if(dc) unwrapEl(dc);
    p.normalize();
    caretAt(p, k, false);
    const r = Sel.range();
    const tn = document.createTextNode(data);
    if(r.startContainer.nodeType === 3) r.startContainer.insertData(r.startOffset, data);
    else r.insertNode(tn);
    p.normalize();
    Fmt.wrapDropcap(p);
    caretAt(p, k + data.length, true);
  }
  let redrop = null;                            // 変換（日本語入力）のあとで頭文字をかけ直す段落
  function prepareComposition(){
    const r = Sel.range(); if(!r) return;
    Hist.mark();
    if(!r.collapsed){ deleteSelection({ replace: true }); return; }
    const hit = nearDropcap(r);
    if(hit){
      const dc = hit.p.querySelector(".dropcap");
      if(dc){ unwrapEl(dc); hit.p.normalize(); caretAt(hit.p, hit.k, false); redrop = hit.p; }
    }
  }
  function onCompositionEnd(){
    const p = redrop; redrop = null;
    if(p && p.isConnected && !p.querySelector(".dropcap")){
      const r = Sel.range();
      const k = r && p.contains(r.startContainer) ? offsetIn(p, r) : null;
      Fmt.wrapDropcap(p);
      if(k != null) caretAt(p, k, true);
    }
    setTimeout(() => { if(!Book.composing) scrub(); }, 0);
    Hist.note();
  }

  /* ---------- ブラウザが紛れ込ませる書式の掃除 ----------
     段落の結合や移動のあとに残る span style・font・段落の style を外す（大きさの --z と図は残す） */
  function scrub(root){
    const f = root || Book.flow;
    const bad = f.querySelectorAll("span[style], font, b[style], i[style], u[style], p[style], h1[style], h2[style], h3[style], li[style], blockquote[style], ul[style], ol[style]");
    const dcs = f === Book.flow ? f.querySelectorAll(".dropcap") : [];
    if(!bad.length && !dcs.length) return;
    let m = null;
    const keep = () => { if(!m) m = rememberRange(); };
    for(const el of bad){
      if(!el.isConnected || (el.closest("figure") && !el.closest("figcaption"))) continue;
      if(el.tagName === "FONT" && el.getAttribute("face") === "gw-mark-ffff") continue;     // 書式をかける途中の目印
      if(el.tagName === "SPAN" && el.classList.contains("fz")){
        const z = el.style.getPropertyValue("--z");
        if(el.style.length === (z ? 1 : 0)) continue;
        keep(); el.removeAttribute("style"); if(z) el.style.setProperty("--z", z); continue;
      }
      if((el.tagName === "SPAN" && el.className) || /^(B|I|U|P|H1|H2|H3|LI|BLOCKQUOTE|UL|OL)$/.test(el.tagName)){ keep(); el.removeAttribute("style"); continue; }
      // 見出しの中で太字を外したときなどの「ふつうに戻す」包みは残す
      if(el.tagName === "SPAN" && el.style.length && Array.from(el.style).every(k => /^(font-weight|font-style|text-decoration(-line)?)$/.test(k))) continue;
      keep(); unwrapEl(el);
    }
    // 頭文字は段落の初めの一字だけ：空なら外し、二字以上入っていたら後ろを外へ出す
    for(const dc of dcs){
      if(!dc.isConnected) continue;
      const p = innerOf(dc);
      if(!dc.textContent){ keep(); dc.remove(); continue; }
      const pre = document.createRange(); if(p){ pre.setStart(p, 0); pre.setEnd(dc, 0); }
      if(!p || p.tagName !== "P" || pre.toString().replace(/[\s\u200B]/g, "")){ keep(); unwrapEl(dc); continue; }
      const t = dc.textContent, i = t.search(/\S/);
      if(i >= 0 && t.length > i + 1){
        keep();
        const rest = t.slice(i + 1);
        dc.textContent = t.slice(0, i + 1);
        dc.after(document.createTextNode(rest));
        p.normalize();
      }
    }
    if(m) recallRange(m);
  }
  E.scrub = scrub;

  /* ---------- 打鍵 ---------- */
  let lastKind = "";
  /* 取り消しの区切り：打つ・消す・改行が切り替わるところで一区切りにする */
  function boundary(k, e){
    const kind = (k === "Backspace" || k === "Delete") ? "del" : k === "Enter" ? "enter" : (k.length === 1 && !e.ctrlKey && !e.metaKey) || k === "Process" ? "type" : "";
    if(!kind) return;
    if(kind !== lastKind || kind === "enter") Hist.commit();
    lastKind = kind;
  }
  /* 図の説明文の中の打鍵（本文の図も自由配置の図も） */
  function captionKey(e, cap){
    const k = e.key;
    // 説明文から抜ける：Esc のほか、Ctrl+Enter・Tab でも（Esc が使えない人のため）。外をクリックしても抜ける
    if(k === "Escape" || k === "Tab" || (k === "Enter" && (e.ctrlKey || e.metaKey))){ e.preventDefault(); late.Figures.leaveCaption(cap); return; }
    if(k === "Enter"){ e.preventDefault(); document.execCommand("insertLineBreak"); return; }
    if(k === "Backspace"){
      // 図番号（図1 など）は消さない
      const r = Sel.range(); const no = cap.querySelector(".fno");
      if(r && r.collapsed && no && Sel.textBefore(cap, r.startContainer, r.startOffset) <= no.textContent.length){ e.preventDefault(); }
    }
  }
  E.captionKey = captionKey;
  /* 説明文の図番号が消えていたら、すぐに作り直す（入力位置は番号の後ろへ） */
  function ensureFno(cap){
    if(!cap || cap.querySelector(".fno")) return;
    const no = document.createElement("span"); no.className = "fno"; no.setAttribute("contenteditable", "false");
    cap.insertBefore(no, cap.firstChild);
    const r = Sel.range();
    if(r && r.collapsed && cap.contains(r.startContainer) && r.startContainer === cap && r.startOffset === 0){
      const n = document.createRange(); n.setStartAfter(no); n.collapse(true);
      const sl = getSelection(); sl.removeAllRanges(); sl.addRange(n);
    }
    late.Figures.renumber();
  }
  function onKeyDown(e){
    if(e.isComposing || e.keyCode === 229){
      if(lastKind !== "type"){ Hist.commit(); lastKind = "type"; }
      if(!e.isComposing && !Book.composing){
        const r0 = Sel.range(); const h0 = r0 && closestEditable(r0.startContainer);
        if(!h0 || h0 === Book.flow) prepareComposition();
      }
      return;
    }
    const k = e.key;
    boundary(k, e);
    const ctrl = e.ctrlKey || e.metaKey;
    const r = Sel.range();
    if(!r) return;
    const host = closestEditable(r.startContainer);
    // 図の説明文
    if(host && host.tagName === "FIGCAPTION"){ captionKey(e, host); return; }
    // 表の升目
    if(host && (host.tagName === "TD" || host.tagName === "TH")){
      if(k === "Tab"){ e.preventDefault(); late.Tables.tab(host, e.shiftKey); return; }
      if(k === "Enter" && !e.shiftKey && !ctrl){ e.preventDefault(); document.execCommand("insertLineBreak"); return; }
      if(k === "Enter" && ctrl){ e.preventDefault(); late.Tables.exitAfter(host); return; }
      if(k === "Backspace" || k === "Delete"){
        // 升目の外へ消しこまない
        const at0 = r.collapsed && Sel.textBefore(host, r.startContainer, r.startOffset) === 0;
        const tr = document.createRange(); tr.setStart(r.endContainer, r.endOffset); tr.setEnd(host, host.childNodes.length);
        const atEnd = r.collapsed && !tr.toString().length;
        if((k === "Backspace" && at0) || (k === "Delete" && atEnd)) e.preventDefault();
      }
      return;
    }
    if(!Book.flow.contains(r.startContainer)) return;
    const B = Sel.topBlock(r.startContainer);
    if(k === "Backspace" || k === "Delete" || k === "Enter") Hist.mark();

    if(ctrl && k === "Enter"){ e.preventDefault(); Fmt.insertBreak(); return; }
    if(k === "Tab" && !ctrl){
      e.preventDefault();
      if(!r.collapsed) deleteSelection({ replace: true });
      const hit = nearDropcap(Sel.range());
      if(hit){ typeNearDropcap(hit, "　"); afterEdit(); }
      else document.execCommand("insertText", false, "　");
      return;
    }

    // 段落をまたぐ選択を消す
    if((k === "Backspace" || k === "Delete") && !r.collapsed){
      if(deleteSelection()){ e.preventDefault(); afterEdit(); }
      return;
    }
    // 選択の上で Enter（全選択からでも。ブラウザは先頭が図のとき何もしないことがある）
    if(k === "Enter" && !ctrl && !r.collapsed){
      if(deleteSelection({ replace: true })){ e.preventDefault(); afterEdit(); document.execCommand(e.shiftKey ? "insertLineBreak" : "insertParagraph"); }
      return;
    }
    if(k === "Enter" && !e.shiftKey && !ctrl && B){
      // 引用・箇条の中の空の行で Enter → 外へ出る
      if(B.tagName === "BLOCKQUOTE"){
        const inner = r.startContainer.nodeType === 1 ? r.startContainer.closest("p") : r.startContainer.parentElement.closest("p");
        if(inner && Book.isBlankP(inner) && inner === B.lastElementChild && B.children.length > 1){
          e.preventDefault();
          inner.remove(); const p = mkP(); B.after(p); Sel.set(p, 0); afterEdit(); return;
        }
      }
      // 図のすぐ後ろの行が見えない位置（空行を畳んだ所）なら先に戻す
      if(B.hasAttribute("data-gap")) B.removeAttribute("data-gap");
      // 段落の頭で Enter：前に空行を一つ入れる（段落の型・頭文字はそのまま、入力位置も段落の頭のまま）
      if(MERGEABLE.test(B.tagName) && !blankBlock(B) && atStartOf(B, r)){
        e.preventDefault();
        B.before(mkP());
        caretAt(B, 0, true);
        afterEdit();
        return;
      }
      // 頭文字の直後で Enter：頭文字の一字だけを前に残し、後ろはふつうの段落に
      const hit = nearDropcap(r);
      if(hit && hit.k > 0){
        e.preventDefault();
        caretAt(hit.p, hit.k, true);
        const rr = Sel.range();
        const T = splitBlockAt(hit.p, rr.startContainer, rr.startOffset);
        T.classList.remove("noindent"); if(!T.classList.length) T.removeAttribute("class");
        T.querySelectorAll(".dropcap").forEach(unwrapEl);
        caretAt(T, 0, true);
        afterEdit();
        return;
      }
      return;
    }
    if(k === "Backspace" && B && r.collapsed){
      const rb = rubyBefore(r);
      if(rb){ e.preventDefault(); backOverRuby(rb); afterEdit(); return; }
      if(backAtStart(e, r)) afterEdit();
      return;
    }
    if(k === "Delete" && B && r.collapsed){ if(delAtEnd(e, r)) afterEdit(); return; }
  }
  E.onKeyDown = onKeyDown;

  function onBeforeInput(e){
    const t = e.inputType;
    if(t === "historyUndo"){ e.preventDefault(); Hist.undo(); return; }
    if(t === "historyRedo"){ e.preventDefault(); Hist.redo(); return; }
    Hist.mark();
    const r = Sel.range();
    if(!r) return;
    const host = closestEditable(r.startContainer);
    if(host && host !== Book.flow) return;
    // 段落をまたぐ選択の上に打つ・改行する・消す
    if(!r.collapsed && (t === "insertText" || t === "insertReplacementText" || t === "insertParagraph" || t === "insertLineBreak" ||
        t === "deleteContentBackward" || t === "deleteContentForward" || t === "deleteContent" || t.startsWith("deleteWord"))){
      if(deleteSelection({ replace: t.startsWith("insert") })){
        e.preventDefault();
        if((t === "insertText" || t === "insertReplacementText") && e.data) document.execCommand("insertText", false, e.data);
        else if(t === "insertParagraph") document.execCommand("insertParagraph");
        else if(t === "insertLineBreak") document.execCommand("insertLineBreak");
        afterEdit();
      }
      return;
    }
    // 頭文字の手前・直後に打つ
    if(t === "insertText" && e.data){
      const hit = nearDropcap(r);
      if(hit){ e.preventDefault(); typeNearDropcap(hit, e.data); afterEdit(); return; }
    }
  }
  function onInput(e){
    Book.lastInputAt = Date.now();
    if(!Book.composing){
      scrub();
      const cap0 = e && e.target && e.target.tagName === "FIGCAPTION" ? e.target : null;
      if(cap0) ensureFno(cap0);
      // 頭文字の段落を Enter で割ったとき、後ろ半分に写った「字下げなし」を外す
      if(e && e.inputType === "insertParagraph"){
        const cb = Book.caretBlock();
        const pv = cb && cb.previousElementSibling;
        if(cb && cb.tagName === "P" && cb.classList.contains("noindent") && !cb.querySelector(".dropcap") && pv && pv.querySelector(".dropcap")){ cb.classList.remove("noindent"); if(!cb.classList.length) cb.removeAttribute("class"); }
        // ルビで終わる段落の後ろに入る <br> は要らない
        const lb = pv && pv.lastChild;
        if(lb && lb.nodeName === "BR" && lb.previousSibling && lb.previousSibling.nodeName === "RUBY") lb.remove();
      }
    }
    // 空になったら段落を一つ置く
    const f = Book.flow;
    if(!f.firstElementChild || (f.childNodes.length === 1 && f.firstChild.nodeName === "BR")){
      Hist.suspend(() => { f.innerHTML = ""; f.appendChild(mkP()); });
      Sel.set(f.firstChild, 0);
    }
    // 直下に文字や div ができたら段落にする（打鍵中は位置を保つ）
    if(Array.from(f.childNodes).some(n => n.nodeType === 3 ? n.nodeValue.trim() : (n.nodeType === 1 && (n.tagName === "DIV" || n.tagName === "SPAN" || n.tagName === "BR" || n.tagName === "FONT")))){
      if(!Book.composing){ const m = rememberRange(); normalizeFlow(); recallRange(m); }
    }
    const cb = Book.caretBlock();
    if(cb && cb.hasAttribute("data-gap")) cb.removeAttribute("data-gap");
    Book.quick();
    Book.requestLayout();
  }

  function init(){
    try{ document.execCommand("defaultParagraphSeparator", false, "p"); }catch(e){}
    try{ document.execCommand("styleWithCSS", false, false); }catch(e){}
    const f = Book.flow;
    f.addEventListener("keydown", onKeyDown);
    f.addEventListener("beforeinput", onBeforeInput);
    f.addEventListener("input", onInput);
    f.addEventListener("copy", e => onCopy(e, false));
    f.addEventListener("cut", e => onCopy(e, true));
    f.addEventListener("compositionend", onCompositionEnd);
    Bus.on("compositionLost", onCompositionEnd);
    // 打鍵（229）を経ずに変換が始まったときの備え：段落をまたぐ選択はここで消しておく
    f.addEventListener("compositionstart", () => {
      const r = Sel.range();
      if(r && !r.collapsed && Book.flow.contains(r.startContainer)){ Hist.mark(); deleteSelection({ replace: true }); }
    });
    // Ctrl+Shift+V：記法を直さずに文字のまま貼る
    document.addEventListener("keydown", e => { if((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === "V" || e.key === "v")) { E.plainNext = true; setTimeout(() => { E.plainNext = false; }, 800); } }, true);
    document.addEventListener("paste", e => {
      // 図の説明文（本文の図・自由配置の図）には文字だけを貼る
      const r = Sel.range();
      const n = r && r.startContainer;
      const el = n && (n.nodeType === 1 ? n : n.parentElement);
      const cap = el && el.closest ? el.closest("figcaption") : null;
      if(cap && Book.el.contains(cap)){
        e.preventDefault();
        const text = (e.clipboardData && e.clipboardData.getData("text/plain")) || "";
        if(text){ Hist.commit(); insertPlain(text, cap); Hist.commit(); }
        return;
      }
      const inBook = Sel.inFlow() || late.Figures.selected();
      if(!inBook) return;
      onPaste(e);
    });
    // 自由配置の図の説明文でも、Enter は改行・Esc で抜ける・図番号は消さない
    for(const layer of [Book.freeFront, Book.freeBack]){
      layer.addEventListener("keydown", e => {
        if(e.isComposing || e.keyCode === 229) return;
        const cap = e.target.closest && e.target.closest("figcaption");
        if(cap) captionKey(e, cap);
      });
      layer.addEventListener("input", e => {
        if(Book.composing) return;
        const cap = e.target.closest && e.target.closest("figcaption");
        if(cap){ scrub(cap); ensureFno(cap); }
      });
    }
    // 畳んだ空行に入ったら見えるように戻し、出たらまた畳めるように組み直す
    let opened = null;
    document.addEventListener("selectionchange", () => {
      if(Book.composing) return;
      const cb = Book.caretBlock();
      if(cb && cb.hasAttribute("data-gap")){ cb.removeAttribute("data-gap"); opened = cb; Book.requestLayout(400); return; }
      if(opened && opened !== cb){ opened = null; Book.requestLayout(250); }
    });
  }
  E.init = init;
  return E;
})();

/* =========================================================
   書式
========================================================= */
const Fmt = (() => {
  const F = {};
  const STEPS = [.5, .6, .7, .8, .9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4];
  F.STEPS = STEPS;

  function focusFlow(){
    if(!Sel.inFlow()){
      const sv = F._lastSel;
      if(sv) Sel.restore(sv);
    }
  }
  /* リボンのボタンを押しても選択が消えないように、最後の選択を覚えておく */
  F.remember = () => { const sv = Sel.save(); if(sv) F._lastSel = sv; };
  F._lastSel = null;

  /* ---- 段落の型 ---- */
  function setBlock(tag){
    focusFlow();
    const bl = Sel.blocks(); if(!bl.length) return;
    Hist.commit();
    const m = rememberRange();
    for(let b of bl){
      if(b.tagName === "BLOCKQUOTE" || b.tagName === "UL" || b.tagName === "OL"){
        const kids = Array.from(b.children);
        for(const k of kids){ const n = renameEl(k, tag); b.before(n); }
        b.remove();
        continue;
      }
      if(!MERGEABLE.test(b.tagName)) continue;
      const n = renameEl(b, tag);
      if(tag !== "p"){ n.classList.remove("noindent"); const dc = n.querySelector(".dropcap"); if(dc) unwrapEl(dc); }
    }
    recallRange(m);
    after();
  }
  function toggleQuote(){
    focusFlow();
    const bl = Sel.blocks(); if(!bl.length) return;
    Hist.commit();
    const m = rememberRange();
    if(bl.length === 1 && bl[0].tagName === "BLOCKQUOTE"){
      const q = bl[0]; Array.from(q.children).forEach(c => q.before(c)); q.remove();
    } else {
      const q = document.createElement("blockquote");
      bl[0].before(q);
      for(const b of bl){
        if(b.tagName === "BLOCKQUOTE"){ while(b.firstChild) q.appendChild(b.firstChild); b.remove(); }
        else if(MERGEABLE.test(b.tagName)) q.appendChild(renameEl(b, "p"));
        else if(b.tagName === "UL" || b.tagName === "OL"){ for(const li of Array.from(b.children)) q.appendChild(renameEl(li, "p")); b.remove(); }
      }
      if(!q.children.length) q.remove();
    }
    recallRange(m);
    after();
  }
  function toggleList(type){
    focusFlow();
    const bl = Sel.blocks(); if(!bl.length) return;
    Hist.commit();
    const m = rememberRange();
    const T = type.toUpperCase();
    if(bl.every(b => b.tagName === T)){
      for(const l of bl){ for(const li of Array.from(l.children)) l.before(renameEl(li, "p")); l.remove(); }
    } else {
      const l = document.createElement(type);
      bl[0].before(l);
      for(const b of bl){
        if(b.tagName === "UL" || b.tagName === "OL"){ while(b.firstChild) l.appendChild(b.firstChild); b.remove(); }
        else if(MERGEABLE.test(b.tagName)){ const li = renameEl(b, "li"); li.removeAttribute("class"); l.appendChild(li); }
        else if(b.tagName === "BLOCKQUOTE"){ for(const p of Array.from(b.children)) l.appendChild(renameEl(p, "li")); b.remove(); }
      }
      if(!l.children.length) l.remove();
    }
    recallRange(m);
    after();
  }

  /* ---- 文字の飾り：一時的な目印で包んでから置き換える ---- */
  const MARK = "gw-mark-ffff";
  function wrapSelection(){
    const r = Sel.range(); if(!r || r.collapsed) return [];
    const host = Edit.closestEditable(r.commonAncestorContainer) || Book.flow;
    if(host.focus) host.focus({ preventScroll: true });
    document.execCommand("fontName", false, MARK);
    const root = host === Book.flow ? Book.flow : host;
    return Array.from(root.querySelectorAll('font[face="' + MARK + '"]'));
  }
  function blockOf(n){ return n.closest("p,h1,h2,h3,li,td,th,figcaption,blockquote") || Book.flow; }
  /* 目印を ancestor の外へ持ち上げる（途中の飾りは目印の内側で保つ） */
  function hoistOut(marker, target){
    let p = marker.parentNode;
    let guard = 0;
    while(p && guard++ < 40){
      const isTarget = p === target;
      const left = p.cloneNode(false), right = p.cloneNode(false);
      while(p.firstChild && p.firstChild !== marker) left.appendChild(p.firstChild);
      while(marker.nextSibling) right.appendChild(marker.nextSibling);
      if(!isTarget){ const w = p.cloneNode(false); while(marker.firstChild) w.appendChild(marker.firstChild); marker.appendChild(w); }
      const gp = p.parentNode;
      if(left.childNodes.length) gp.insertBefore(left, p);
      gp.insertBefore(marker, p);
      if(right.childNodes.length) gp.insertBefore(right, p);
      p.remove();
      if(isTarget) break;
      p = gp;
    }
  }
  function finishMarks(marks, make){
    const made = [];
    for(const mk of marks){
      const el = make(mk);
      if(el) made.push(el);
    }
    return made;
  }
  /* 包み直した文字をそのまま選び直す（続けて A＋ を押せるように、選択の端は文字の中に置く） */
  function firstText(n){ if(n.nodeType === 3) return n; const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT); return w.nextNode(); }
  function lastText(n){ if(n.nodeType === 3) return n; const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT); let t = null, x; while((x = w.nextNode())) t = x; return t; }
  function selectOver(nodes){
    nodes = nodes.filter(n => n && n.isConnected);
    if(!nodes.length) return;
    const r = document.createRange();
    const a = firstText(nodes[0]), b = lastText(nodes[nodes.length - 1]);
    if(a && b){ r.setStart(a, 0); r.setEnd(b, b.nodeValue.length); }
    else { r.setStartBefore(nodes[0]); r.setEndAfter(nodes[nodes.length - 1]); }
    const s = getSelection(); s.removeAllRanges(); s.addRange(r);
  }
  /* 包み直した後で選び直す（整理で包みが外れても、文字の位置で選び直す） */
  function reselect(made, roots){
    const nodes = made.filter(n => n && n.isConnected);
    const a = nodes.length ? firstText(nodes[0]) : null, b = nodes.length ? lastText(nodes[nodes.length - 1]) : null;
    const sv = (a && b && Book.flow.contains(a)) ? { a: Sel.pointOf(a, 0), b: Sel.pointOf(b, b.nodeValue.length) } : null;
    roots.forEach(tidy);
    if(sv && sv.a && sv.b) Sel.restore(sv, false);
    else selectOver(made);
  }
  function tidy(root){
    if(!root) return;
    // 空の飾りを消し、隣り合う同じ飾りをまとめる
    root.querySelectorAll("span,b,i,u,font").forEach(el => { if(!el.textContent && !el.querySelector("br,img")) el.remove(); });
    const same = (a, b) => a && b && a.nodeType === 1 && b.nodeType === 1 && a.tagName === b.tagName && a.className === b.className && (a.getAttribute("style") || "") === (b.getAttribute("style") || "");
    root.querySelectorAll("span,b,i,u").forEach(el => {
      if(!el.isConnected) return;
      let nx = el.nextSibling;
      while(same(el, nx)){ while(nx.firstChild) el.appendChild(nx.firstChild); const d = nx; nx = nx.nextSibling; d.remove(); }
    });
    // 大きさの包みが入れ子で重なったら、内側の大きさで一つにまとめる
    root.querySelectorAll("span.fz").forEach(el => {
      if(!el.isConnected) return;
      const only = el.childNodes.length === 1 && el.firstChild.nodeType === 1 && el.firstChild.matches("span.fz") ? el.firstChild : null;
      if(only){ el.style.setProperty("--z", only.style.getPropertyValue("--z")); unwrapEl(only); }
      if(Math.abs((parseFloat(el.style.getPropertyValue("--z")) || 1) - 1) < .001 && !(el.parentElement && el.parentElement.closest("span.fz"))) unwrapEl(el);
    });
    root.normalize();
  }
  function affectedRoots(marks){
    const set = new Set(); marks.forEach(m => set.add(blockOf(m))); return Array.from(set);
  }

  function toggleSpan(cls){
    focusFlow();
    const r = Sel.range(); if(!r || r.collapsed) return false;
    Hist.commit();
    // すでに全部その飾りの中なら外す
    const within = n => { const e = n.nodeType === 1 ? n : n.parentElement; return e && e.closest("span." + cls); };
    const texts = textNodesIn(r);
    const allOn = texts.length > 0 && texts.every(t => within(t));
    const marks = wrapSelection();
    if(!marks.length) return false;
    const roots = affectedRoots(marks);
    let made;
    if(allOn){
      made = finishMarks(marks, mk => {
        let anc = mk.parentElement && mk.parentElement.closest("span." + cls);
        while(anc){ hoistOut(mk, anc); anc = mk.parentElement && mk.parentElement.closest("span." + cls); }
        mk.querySelectorAll("span." + cls).forEach(unwrapEl);
        const kids = Array.from(mk.childNodes); unwrapEl(mk); return kids.length ? kids : null;
      }).flat();
    } else {
      made = finishMarks(marks, mk => {
        mk.querySelectorAll("span." + cls).forEach(unwrapEl);
        const s = document.createElement("span"); s.className = cls;
        while(mk.firstChild) s.appendChild(mk.firstChild);
        mk.replaceWith(s); return s;
      });
    }
    reselect(made, roots);
    after(true);
    return true;
  }
  function textNodesIn(r){
    const out = [];
    const root = r.commonAncestorContainer.nodeType === 1 ? r.commonAncestorContainer : r.commonAncestorContainer.parentNode;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let n;
    while((n = w.nextNode())){
      if(!r.intersectsNode(n)) continue;
      // 選択の端に触れているだけの文字（選ばれた字が一つもない）は数えない
      const a = n === r.startContainer ? r.startOffset : 0;
      const b = n === r.endContainer ? r.endOffset : n.nodeValue.length;
      if(b <= a || !n.nodeValue.slice(a, b).trim()) continue;
      out.push(n);
    }
    return out;
  }
  F.textNodesIn = textNodesIn;
  function inline(cmd){
    focusFlow();
    Hist.commit();
    document.execCommand(cmd);
    after(true);
  }

  /* ---- 文字の大きさ（段落の大きさに対する倍率） ---- */
  function ratioAt(node){
    let e = node && (node.nodeType === 1 ? node : node.parentElement);
    while(e && e !== Book.flow && !(e.matches && e.matches("p,h1,h2,h3,li,td,th,figcaption"))){
      if(e.classList && e.classList.contains("fz")) return parseFloat(e.style.getPropertyValue("--z")) || 1;
      e = e.parentElement;
    }
    return 1;
  }
  F.ratioAt = ratioAt;
  function currentRatio(){
    const r = Sel.range(); if(!r) return 1;
    if(!r.collapsed){ const t = textNodesIn(r)[0]; if(t) return ratioAt(t); }
    let n = r.startContainer;
    if(n.nodeType === 1){ const c = n.childNodes[r.startOffset]; n = (c && firstText(c)) || n; }
    return ratioAt(n);
  }
  F.currentRatio = currentRatio;
  function setSize(z){
    focusFlow();
    const r = Sel.range(); if(!r || r.collapsed) return false;
    Hist.commit();
    const marks = wrapSelection();
    if(!marks.length) return false;
    const roots = affectedRoots(marks);
    const made = finishMarks(marks, mk => {
      mk.querySelectorAll("span.fz").forEach(unwrapEl);
      const outer = mk.parentElement && mk.parentElement.closest("span.fz");
      if(Math.abs(z - 1) < .001 && !outer){ const kids = Array.from(mk.childNodes); unwrapEl(mk); return kids; }
      const s = document.createElement("span"); s.className = "fz"; s.style.setProperty("--z", String(z));
      while(mk.firstChild) s.appendChild(mk.firstChild);
      mk.replaceWith(s);
      // 外側と同じ大きさなら包みは要らない
      if(outer && Math.abs((parseFloat(outer.style.getPropertyValue("--z")) || 1) - z) < .001){ const kids = Array.from(s.childNodes); unwrapEl(s); return kids; }
      return s;
    }).flat();
    reselect(made, roots);
    after(true);
    return true;
  }
  function stepSize(dir){
    const z = currentRatio();
    let i = STEPS.findIndex(s => s >= z - .001);
    if(i < 0) i = STEPS.length - 1;
    if(dir > 0) i = STEPS[i] > z + .001 ? i : i + 1; else i = i - 1;
    i = clamp(i, 0, STEPS.length - 1);
    return setSize(STEPS[i]);
  }

  /* ---- 書式をすべて外す ---- */
  function clearFormat(){
    focusFlow();
    const r = Sel.range(); if(!r) return;
    Hist.commit();
    if(r.collapsed){
      // 段落の揃えと間隔を元に戻す
      for(const b of Sel.blocks()){ b.classList.remove("ta-l", "ta-c", "ta-r", "ta-j"); b.removeAttribute("data-sp"); }
      after(); return;
    }
    const marks = wrapSelection();
    const roots = affectedRoots(marks);
    const made = finishMarks(marks, mk => {
      let anc;
      while((anc = mk.parentElement && mk.parentElement.closest("b,i,u,s,strong,em,span,font")) && roots.some(rt => rt.contains(anc) && rt !== anc)) hoistOut(mk, anc);
      mk.querySelectorAll("b,i,u,s,strong,em,span,font").forEach(unwrapEl);
      const kids = Array.from(mk.childNodes); unwrapEl(mk); return kids;
    }).flat();
    reselect(made, roots);
    after(true);
  }

  /* ---- ルビ ---- */
  function ruby(){
    focusFlow();
    const r = Sel.range(); if(!r) return;
    const el = (r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentElement);
    const rb = el && el.closest("ruby");
    if(rb){
      const rt = rb.querySelector("rt");
      late.UI.ask("ルビ（空にすると外します）", rt ? rt.textContent : "", v => {
        Hist.commit();
        if(!v){ rb.querySelectorAll("rt,rp").forEach(x => x.remove()); unwrapEl(rb); }
        else if(rt) rt.textContent = v;
        after(true);
      });
      return;
    }
    if(r.collapsed){ late.UI.toast("ルビをふる文字を選んでください"); return; }
    const base = r.toString();
    if(!base.trim()){ return; }
    const bo = n => blockOf(n.nodeType === 1 ? n : n.parentElement);
    if(bo(r.startContainer) !== bo(r.endContainer)){ late.UI.toast("ルビは一つの段落の中の文字にふってください"); return; }
    if(r.cloneContents().querySelector("ruby,figure,table,.dropcap")){ late.UI.toast("ルビや頭文字を含む所には、ルビをふれません"); return; }
    const saved = Sel.save();
    late.UI.ask("「" + base.slice(0, 20) + "」のルビ", "", v => {
      if(!v) return;
      Sel.restore(saved);
      const rr = Sel.range(); if(!rr) return;
      Hist.commit();
      const rub = document.createElement("ruby");
      rub.appendChild(rr.extractContents());
      const rt = document.createElement("rt"); rt.textContent = v; rt.setAttribute("contenteditable", "false"); rub.appendChild(rt);
      rr.insertNode(rub);
      Sel.set(rub.parentNode, Array.prototype.indexOf.call(rub.parentNode.childNodes, rub) + 1);
      after(true);
    });
  }

  /* ---- 頭文字 ---- */
  function dropcap(){
    focusFlow();
    const bl = Sel.blocks(); const b = bl[0];
    if(!b || b.tagName !== "P"){ late.UI.toast("本文の段落に置いてください"); return; }
    Hist.commit();
    const dc = b.querySelector(".dropcap");
    if(dc){ unwrapEl(dc); b.classList.remove("noindent"); b.normalize(); after(); return; }
    if(!wrapDropcap(b)){ late.UI.toast("この段落の初めの字には頭文字を置けません（ルビで始まる段落など）"); return; }
    after();
  }
  /* 段落のいちばん初めの字を頭文字にする */
  function wrapDropcap(b){
    const w = document.createTreeWalker(b, NodeFilter.SHOW_TEXT);
    let n;
    while((n = w.nextNode())){
      if(n.parentElement && n.parentElement.closest("ruby")) return null;
      const m = n.nodeValue.match(/\S/);
      if(!m) continue;
      const i = m.index;
      const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + 1);
      const s = document.createElement("span"); s.className = "dropcap";
      r.surroundContents(s);
      b.classList.add("noindent");
      return s;
    }
    return null;
  }
  F.wrapDropcap = wrapDropcap;

  /* ---- 揃え・字下げ・段落の間 ---- */
  function align(v){
    focusFlow();
    const bl = Sel.blocks(); if(!bl.length) return;
    Hist.commit();
    for(const b of bl){
      const targets = (b.tagName === "BLOCKQUOTE" || b.tagName === "UL" || b.tagName === "OL") ? Array.from(b.children) : [b];
      for(const t of targets){
        t.classList.remove("ta-l", "ta-c", "ta-r", "ta-j");
        if(v) t.classList.add("ta-" + v);
      }
    }
    after();
  }
  function alignOf(){
    const b = Sel.blocks()[0]; if(!b) return "";
    for(const v of ["l", "c", "r", "j"]) if(b.classList.contains("ta-" + v)) return v;
    return "";
  }
  F.alignOf = alignOf;
  function indent(){
    focusFlow();
    const bl = Sel.blocks().filter(b => b.tagName === "P"); if(!bl.length) return;
    Hist.commit();
    const on = !bl[0].classList.contains("noindent");
    bl.forEach(b => b.classList.toggle("noindent", on));
    after();
  }
  function spacing(delta, abs){
    focusFlow();
    const bl = Sel.blocks(); if(!bl.length) return;
    Hist.commit();
    for(const b of bl){
      const cur = parseInt(b.dataset.sp || "0", 10) || 0;
      const v = abs != null ? abs : clamp(cur + delta, -2, 3);
      if(v) b.dataset.sp = String(v); else b.removeAttribute("data-sp");
    }
    after();
  }
  F.spacingOf = () => { const b = Sel.blocks()[0]; return b ? (parseInt(b.dataset.sp || "0", 10) || 0) : 0; };

  /* ---- 差し込み ---- */
  function insertDivider(){
    focusFlow();
    Hist.commit();
    const hr = document.createElement("hr");
    Edit.insertBlocks([hr], { merge: false });
    after();
  }
  function insertBreak(){
    focusFlow();
    Hist.commit();
    const r = Sel.range();
    const hr = document.createElement("hr"); hr.className = "brk";
    if(!r || !Book.flow.contains(r.startContainer)){ Book.flow.appendChild(hr); Book.flow.appendChild(mkP()); after(); return; }
    Edit.insertBlocks([hr], { merge: false });
    // 改丁の後ろには必ず書ける段落を
    let nx = hr.nextElementSibling;
    if(!nx || !MERGEABLE.test(nx.tagName)){ nx = mkP(); hr.after(nx); }
    Sel.set(nx, 0);
    after();
    Book.layoutNow();
    late.UI.toast("改丁：ここから次の丁になります");
  }
  function insertText(t){
    focusFlow();
    document.execCommand("insertText", false, t);
  }

  function after(inlineOnly){
    Book.flow.querySelectorAll('[class=""]').forEach(e => e.removeAttribute("class"));
    Book.requestLayout(60);
    Hist.note();
    Bus.emit("format");
  }

  Object.assign(F, { setBlock, toggleQuote, toggleList, toggleSpan, inline, setSize, stepSize, clearFormat, ruby, dropcap,
    align, indent, spacing, insertDivider, insertBreak, insertText, tidy, focusFlow });
  return F;
})();

Object.assign(late, { Edit, Fmt });

export { MERGEABLE, TEXT_BLOCK, mkP, fixEmpty, dropTrailingBr, unwrapEl, renameEl, rememberRange, recallRange, Edit, Fmt };
