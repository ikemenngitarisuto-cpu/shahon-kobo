/* =========================================================
   頭書き・脚の欄に、紙の上で直接打つ
   ・欄の上にポインタを乗せると点線の囲み。クリックで打てる小窓がその場に開く
   ・Enter で決める、Tab で次の欄、Shift＋Tab で前の欄。外をクリックしても決まる（Esc は使わない）
   ・値は S.head / S.foot に持つ（本文と同じ「元に戻す」の履歴に乗る）
========================================================= */
import { icon } from "../app/icons.js";
import { Bus, h } from "../base/dom.js";
import { late } from "../base/late.js";
import { rafOnce } from "../base/util.js";
import { Hist } from "../doc/history.js";
import { Book } from "../layout/book.js";
import { Heads } from "../parts/heads.js";
import { S } from "../parts/themes.js";

const HeadEdit = (() => {
  const E = { box: null, hover: null, cur: null };

  /* いま紙の上にある欄の一覧（丁の番号・頭か脚か・欄の位置） */
  function slotsOn(page){
    const out = [];
    if(S.dir === "v") return out;
    const n = Book.n || 1;
    const hp = (S.head && S.head.pages) || "first", fp = (S.foot && S.foot.pages) || "last";
    if(S.head && S.head.id && hp !== "none" && (hp === "all" || page === 0)){
      const r = Heads.head(S);
      if(r) for(const s of r.slots) out.push(Object.assign({ which: "head" }, s));
    }
    if(S.foot && S.foot.id && fp !== "none" && (fp === "all" || page === n - 1)){
      const r = Heads.foot(S);
      if(r) for(const s of r.slots) out.push(Object.assign({ which: "foot" }, s));
    }
    return out;
  }
  function hit(cx, cy){
    const p = Book.toBook(cx, cy);
    const page = Math.floor(p.y / Book.pitch);
    if(page < 0 || page >= (Book.n || 1)) return null;
    const y = p.y - page * Book.pitch;
    const pad = 2;
    for(const s of slotsOn(page)){
      if(p.x >= s.x - pad && p.x <= s.x + s.w + pad && y >= s.y - pad && y <= s.y + s.h + pad) return Object.assign({ page }, s);
    }
    return null;
  }
  /* 欄の値を読む・書く */
  function stOf(which){ return which === "foot" ? S.foot : S.head; }
  function defOf(which){ const st = stOf(which); return st && (which === "foot" ? Heads.FOOT : Heads.HEAD)[st.id]; }
  function read(s){
    const st = stOf(s.which), def = defOf(s.which);
    if(!st || !def) return "";
    const F = Heads.fieldsAPI(def, st);
    if(s.name === "grid"){
      const i = +String(s.part).slice(1), g = F.grid()[i] || {};
      return s.part[0] === "t" ? g.t || "" : g.m || "";
    }
    return s.part === "l" ? F.label(s.name) : F.v(s.name);
  }
  function write(s, val){
    const st = stOf(s.which), def = defOf(s.which);
    if(!st || !def) return;
    if(s.name === "grid"){
      const i = +String(s.part).slice(1);
      const base = st.grid || (def.fields.find(f => f.name === "grid") || {}).cells || [];
      const g = base.map(c => Object.assign({}, c));
      if(!g[i]) return;
      if(s.part[0] === "t") g[i].t = val; else g[i].m = Array.from(val).slice(0, 2).join("");
      st.grid = g;
      return;
    }
    if(s.part === "l"){ st.labels = Object.assign({}, st.labels, { [s.name]: val }); return; }
    st.fields = Object.assign({}, st.fields, { [s.name]: val });
  }
  function apply(){
    Book.applyStyle({ textures: false });
    Bus.emit("head");
    Bus.emit("dirty");
  }

  /* ---------- 打つ小窓 ---------- */
  function open(s){
    close(true);
    const z = Book.z || 1;
    const top = s.page * Book.pitch + s.y;
    const ed = h("div", { class: "hdedit", contenteditable: "plaintext-only", spellcheck: "false" });
    const fs = Math.max(9, s.fs || 12);
    Object.assign(ed.style, {
      left: (s.x * z) + "px", top: (top * z) + "px", minWidth: Math.max(40, s.w * z) + "px", height: Math.max(16, s.h * z) + "px",
      fontSize: (fs * z) + "px", lineHeight: (s.h * z) + "px", textAlign: s.anchor === "middle" ? "center" : s.anchor === "end" ? "right" : "left"
    });
    ed.textContent = read(s);
    const cancel = h("button", { class: "hdx", title: "やめる（打った字を捨てる）", html: icon("close", 12) });
    cancel.style.left = ((s.x + Math.max(40 / z, s.w)) * z + 4) + "px"; cancel.style.top = (top * z) + "px";
    cancel.addEventListener("mousedown", e => { e.preventDefault(); close(false); });
    // 手元バー：頭書き（脚）の種類・出す丁・欄の出し入れ
    const st = stOf(s.which), isFoot = s.which === "foot";
    const pagesSel = h("select", { class: "objpages", title: "どの丁に出すか" },
      ...(isFoot ? [["last", "最後の丁"], ["all", "すべての丁"], ["none", "出さない"]] : [["first", "最初の丁"], ["all", "すべての丁"], ["none", "出さない"]])
        .map(([v, l]) => h("option", { value: v, text: l, selected: ((st && st.pages) || (isFoot ? "last" : "first")) === v })));
    pagesSel.addEventListener("change", () => { close(true); Hist.commit(); const o = stOf(s.which); if(o){ o.pages = pagesSel.value; } apply(); Hist.note(); });
    const bar = h("div", { class: "figbar hdbar" },
      h("span", { class: "objname", text: isFoot ? "脚" : "頭書き" }),
      h("button", { class: "fb tb", text: "種類…", title: isFoot ? "脚を選ぶ" : "頭書きを選ぶ", onmousedown: e => { e.preventDefault(); close(true); late.Shelf.head(null, s.which); } }),
      pagesSel,
      h("button", { class: "fb tb", text: "欄…", title: "欄の出し入れと見出し（右の欄）", onmousedown: e => { e.preventDefault(); close(true); late.Panel.openSection && late.Panel.openSection("frame"); } }));
    Book.ui.append(ed, cancel, bar);
    bar.style.display = "flex";
    const u = late.UI.scale();
    bar.style.left = Math.max(4, s.x * z) + "px";
    bar.style.top = Math.max(4, top * z - bar.offsetHeight * u - 8) + "px";
    E.cur = { s, ed, cancel, bar, before: ed.textContent };
    ed.focus();
    const r = document.createRange(); r.selectNodeContents(ed); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
    ed.addEventListener("keydown", e => {
      if(e.isComposing || e.keyCode === 229) return;
      if(e.key === "Enter"){ e.preventDefault(); close(true); }
      else if(e.key === "Tab"){ e.preventDefault(); move(e.shiftKey ? -1 : 1); }
      else if(e.key === "Escape"){ e.preventDefault(); close(false); }
      e.stopPropagation();
    });
    ed.addEventListener("blur", () => setTimeout(() => { if(E.cur && E.cur.ed === ed && !(E.cur.bar && E.cur.bar.contains(document.activeElement))) close(true); }, 0));
  }
  function close(commit){
    const c = E.cur; if(!c) return;
    E.cur = null;
    c.ed.remove(); c.cancel.remove(); if(c.bar) c.bar.remove();
    const val = c.ed.textContent.replace(/\n/g, "");
    if(commit && val !== c.before){
      Hist.commit();
      write(c.s, val);
      apply();
      Hist.note();
    }
  }
  /* Tab：同じ紙の上の次の欄へ（見出しは飛ばし、値の欄だけを巡る） */
  function move(dir){
    const c = E.cur; if(!c) return;
    const page = c.s.page;
    close(true);
    const list = slotsOn(page).filter(s => s.part !== "l");
    const i = list.findIndex(s => s.which === c.s.which && s.name === c.s.name && (s.part || "") === (c.s.part || ""));
    const nx = list[(i + dir + list.length) % list.length];
    if(nx) open(Object.assign({ page }, nx));
  }

  /* ---------- ポインタ ---------- */
  function onMove(e){
    if(E.cur || document.body.classList.contains("dragging")) return;
    const s = onPaper(e.target) ? hit(e.clientX, e.clientY) : null;
    if(!s){ if(E.hover){ E.hover.style.display = "none"; Book.el.classList.remove("hd-hover"); } return; }
    if(!E.hover){ E.hover = h("div", { class: "hdhover" }); Book.ui.appendChild(E.hover); }
    const z = Book.z || 1;
    Object.assign(E.hover.style, { display: "block", left: (s.x * z - 2) + "px", top: ((s.page * Book.pitch + s.y) * z - 2) + "px", width: (s.w * z + 4) + "px", height: (s.h * z + 4) + "px" });
    E.hover.title = s.part === "l" ? "見出しを書き換える" : "クリックして書く（Tab で次の欄）";
    Book.el.classList.add("hd-hover");
  }
  /* 紙の上の、文字のない所（紙・本文の空き・詰め物）か */
  function onPaper(t){
    if(!t || !t.closest) return false;
    if(t === Book.flow || t === Book.sheets || t === Book.over) return true;
    return !!(t.closest("#sheets") || t.closest("#over"));
  }
  function onDown(e){
    if(e.button !== 0 || !onPaper(e.target)) return;
    const s = hit(e.clientX, e.clientY);
    if(!s) return;
    e.preventDefault(); e.stopPropagation();
    if(E.hover) E.hover.style.display = "none";
    open(s);
  }
  function init(){
    document.addEventListener("mousedown", onDown, true);
    let last = null;
    const tick = rafOnce(() => { if(last) onMove(last); });
    document.addEventListener("mousemove", e => { last = e; tick(); });
    Bus.on("zoom", () => close(true));
    Bus.on("restored", () => close(false));
  }
  return { init, slotsOn, open, close, read, write };
})();

export { HeadEdit };
