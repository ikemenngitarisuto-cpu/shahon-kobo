/* =========================================================
   検索と置換（Ctrl+F）：本文・頭書きと脚の欄・判の文字をまとめて探す
   見つけた所は本文に印をつけ（CSS の Highlight）、Enter で次へ、Shift+Enter で前へ。
   閉じるのは × か、検索窓の外の本文をクリック（Esc でも閉じる）
========================================================= */
import { icon } from "../app/icons.js";
import { Bus, h } from "../base/dom.js";
import { late } from "../base/late.js";
import { debounce } from "../base/util.js";
import { Hist } from "../doc/history.js";
import { Fmt } from "./editing.js";
import { Book } from "../layout/book.js";
import { Heads } from "../parts/heads.js";
import { S } from "../parts/themes.js";

const Find = (() => {
  const F = { bar: null, hits: [], i: -1, q: "" };
  const HL = "grim-find", HLC = "grim-find-cur";

  function textNodes(){
    const out = [];
    const w = document.createTreeWalker(Book.flow, NodeFilter.SHOW_TEXT, { acceptNode: n => n.parentElement && n.parentElement.closest("rt, .dropcap") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
    for(let n = w.nextNode(); n; n = w.nextNode()) out.push(n);
    return out;
  }
  /* 欄と判：書き換えられる文字の一覧 */
  function otherHits(q){
    const out = [];
    for(const which of ["head", "foot"]){
      const st = S[which]; if(!st || !st.id) continue;
      const def = (which === "foot" ? Heads.FOOT : Heads.HEAD)[st.id]; if(!def) continue;
      const Fx = Heads.fieldsAPI(def, st);
      for(const f of def.fields){
        if(f.kind === "grid") continue;
        const v = Fx.v(f.name);
        if(v && v.includes(q)) out.push({ kind: "field", which, name: f.name, label: (which === "head" ? "頭書き" : "脚") + "「" + (Fx.label(f.name) || f.label) + "」", text: v });
      }
    }
    for(const o of late.Objs.list()){
      if(o.kind !== "stamp") continue;
      const t = (late.Objs.resolved(o.params.spec).t || []).join("\n");
      if(t.includes(q)) out.push({ kind: "stamp", id: o.id, label: late.Objs.labelOf(o), text: t });
    }
    return out;
  }
  function search(q){
    F.q = q; F.hits = []; F.i = -1;
    if(CSS.highlights){ CSS.highlights.delete(HL); CSS.highlights.delete(HLC); }
    if(!q){ paint(); return; }
    const ranges = [];
    for(const n of textNodes()){
      const t = n.nodeValue;
      let k = t.indexOf(q);
      while(k >= 0){
        const r = document.createRange(); r.setStart(n, k); r.setEnd(n, k + q.length);
        ranges.push(r); F.hits.push({ kind: "text", range: r });
        k = t.indexOf(q, k + q.length);
      }
    }
    for(const x of otherHits(q)) F.hits.push(x);
    if(CSS.highlights && window.Highlight && ranges.length) CSS.highlights.set(HL, new Highlight(...ranges));
    paint();
  }
  function go(d){
    if(!F.hits.length) return;
    F.i = (F.i + d + F.hits.length) % F.hits.length;
    const x = F.hits[F.i];
    if(CSS.highlights) CSS.highlights.delete(HLC);
    if(x.kind === "text"){
      if(CSS.highlights && window.Highlight) CSS.highlights.set(HLC, new Highlight(x.range));
      const rc = x.range.getBoundingClientRect(), dk = Book.desk.getBoundingClientRect();
      if(rc.top < dk.top + 60 || rc.bottom > dk.bottom - 60) Book.desk.scrollBy({ top: rc.top - dk.top - dk.height / 3, behavior: "smooth" });
    } else if(x.kind === "field"){ Book.scrollToPage(x.which === "head" ? 0 : Book.n - 1); }
    else if(x.kind === "stamp"){ const o = late.Objs.byId(x.id); if(o) Book.scrollToPage(late.Objs.pagesOf(o, Book.n)[0]); }
    paint();
  }
  function replaceOne(x, q, rep){
    if(x.kind === "text"){
      const r = x.range;
      if(r.toString() !== q) return false;
      r.deleteContents(); r.insertNode(document.createTextNode(rep));
      return true;
    }
    if(x.kind === "field"){
      const st = S[x.which];
      st.fields = Object.assign({}, st.fields, { [x.name]: x.text.split(q).join(rep) });
      return true;
    }
    if(x.kind === "stamp"){
      const o = late.Objs.byId(x.id); if(!o) return false;
      const t = (late.Objs.resolved(o.params.spec).t || []).map(s => s.split(q).join(rep));
      o.params.spec.t = t; delete o.params.spec.tpl; o.params.spec.fit = true; o.touched = true;
      return true;
    }
    return false;
  }
  function replace(all){
    const q = F.q, rep = F.bar.querySelector(".fdrep").value;
    if(!q || !F.hits.length) return;
    Hist.commit();
    let n = 0;
    if(all){ for(const x of F.hits.slice().reverse()) if(replaceOne(x, q, rep)) n++; }
    else { const x = F.hits[Math.max(0, F.i)]; if(x && replaceOne(x, q, rep)) n++; }
    Book.flow.normalize();
    Book.applyStyle({ textures: false }); late.Objs.sync();
    Hist.note(); Bus.emit("dirty");
    late.UI.toast(n + " か所を置き換えました　Ctrl+Z で戻せます");
    search(q);
  }
  function paint(){
    if(!F.bar) return;
    const c = F.bar.querySelector(".fdcount");
    const others = F.hits.filter(x => x.kind !== "text").length;
    c.textContent = F.q ? (F.hits.length ? (F.i >= 0 ? (F.i + 1) + " / " : "") + F.hits.length + " 件" + (others ? "（欄・判 " + others + "）" : "") : "見つかりません") : "";
    const cur = F.hits[F.i];
    F.bar.querySelector(".fdwhere").textContent = cur && cur.kind !== "text" ? cur.label + "：" + cur.text.replace(/\n/g, " ") : "";
  }
  function open(withReplace){
    if(!F.bar){
      const q = h("input", { type: "search", class: "fdq", placeholder: "探す" });
      const rep = h("input", { type: "text", class: "fdrep", placeholder: "置き換える文字" });
      q.addEventListener("input", debounce(() => search(q.value), 120));
      q.addEventListener("keydown", e => { if(e.isComposing) return; if(e.key === "Enter"){ e.preventDefault(); go(e.shiftKey ? -1 : 1); } else if(e.key === "Escape"){ e.preventDefault(); close(); } e.stopPropagation(); });
      rep.addEventListener("keydown", e => { if(e.isComposing) return; if(e.key === "Enter"){ e.preventDefault(); replace(e.ctrlKey); } else if(e.key === "Escape"){ e.preventDefault(); close(); } e.stopPropagation(); });
      F.bar = h("div", { class: "findbar" },
        h("div", { class: "fdrow" }, q, h("span", { class: "fdcount" }),
          h("button", { class: "pbtn icon", html: icon("chevU", 21), title: "前へ（Shift+Enter）", onclick: () => go(-1) }),
          h("button", { class: "pbtn icon", html: icon("chevD", 21), title: "次へ（Enter）", onclick: () => go(1) }),
          h("button", { class: "shx", title: "閉じる", html: icon("close", 21), onclick: () => close() })),
        h("div", { class: "fdrow" }, rep,
          h("button", { class: "pbtn", text: "ここを置き換える", title: "いまの 1 か所を置き換えて、次へ（Enter）", onclick: () => replace(false) }),
          h("button", { class: "pbtn", text: "すべて置き換える", title: "全部を置き換える（Ctrl+Enter）", onclick: () => replace(true) })),
        h("div", { class: "fdwhere phint" }));
      document.body.appendChild(F.bar);
      Bus.on("layout", () => { if(F.bar.classList.contains("show") && F.q) search(F.q); });
    }
    F.bar.classList.add("show");
    const sel = getSelection().toString();
    const q = F.bar.querySelector(".fdq");
    if(sel && sel.length < 40 && !sel.includes("\n")){ q.value = sel; search(sel); }
    if(withReplace && q.value) F.bar.querySelector(".fdrep").focus(); else { q.focus(); q.select(); }
  }
  function close(){
    if(!F.bar) return;
    F.bar.classList.remove("show");
    if(CSS.highlights){ CSS.highlights.delete(HL); CSS.highlights.delete(HLC); }
    F.hits = []; F.q = "";
    Fmt.focusFlow();
  }
  function init(){
    document.addEventListener("keydown", e => {
      if((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === "f" || e.key === "F" || e.key === "h" || e.key === "H")){
        e.preventDefault(); open(e.key.toLowerCase() === "h");
      }
    });
  }
  return { init, open, close, search, go, replace };
})();

Object.assign(late, { Find });

export { Find };
