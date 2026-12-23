/* =========================================================
   棚：小さな見本の絵を並べて選ぶ（枠・頭書き・脚・飾り罫・頭文字・地模様・傷み・判）
   ・見本は、いまの紙の色と墨の色で描く
   ・ポインタを乗せると紙の上で仮に当てて見せ、クリックで決まる
   ・分類のタブと「最近使った 8 個」
   ・閉じるのは「×」か、棚の外をクリック（Esc に頼らない）
   紙を覆わないよう、右の欄の上に重ねて開く（暗い幕は掛けない）
========================================================= */
import { icon } from "./icons.js";
import { Bus, Prefs, h } from "../base/dom.js";
import { late } from "../base/late.js";
import { Hist } from "../doc/history.js";
import { Figures } from "../edit/figures.js";
import { Objs } from "../edit/objects.js";
import { Book } from "../layout/book.js";
import { Heads } from "../parts/heads.js";
import { Orn, svgURL } from "../parts/ornaments.js";
import { Paper } from "../parts/paper.js";
import { PaperParts } from "../parts/paper_parts.js";
import { S } from "../parts/themes.js";
import { Export } from "../render/export.js";

const Shelf = (() => {
  const SH = { el: null, opt: null, preview: null, picked: false };

  function close(){
    if(!SH.el) return;
    const opt = SH.opt;
    SH.el.remove(); SH.el = null; SH.opt = null;
    if(!SH.picked && opt && opt.onHover) opt.onHover(null);
    document.removeEventListener("mousedown", outside, true);
  }
  function outside(e){
    if(!SH.el) return;
    if(SH.el.contains(e.target)) return;
    if(SH.opt && SH.opt.anchor && SH.opt.anchor.contains && SH.opt.anchor.contains(e.target)) return;
    close();
  }
  /* opt：{ key, title, items:[{ id, label, group, thumb() }], current, onPick(id), onHover(id|null), note, wide } */
  function open(opt){
    close();
    SH.opt = opt; SH.picked = false;
    const recentKey = "shelfRecent:" + opt.key;
    const recent = Prefs.get(recentKey, []).filter(id => opt.items.some(i => i.id === id)).slice(0, 8);
    const groups = [];
    for(const it of opt.items){ const g = it.group || "その他"; if(!groups.includes(g)) groups.push(g); }
    const tabs = (recent.length ? [["recent", "最近"]] : []).concat([["all", "すべて"]], groups.length > 1 ? groups.map(g => [g, g]) : []);
    let tab = recent.length && opt.preferRecent ? "recent" : "all";
    const tabEl = h("div", { class: "shtabs" });
    const grid = h("div", { class: "shgrid" + (opt.wide ? " wide" : "") });
    const search = h("input", { type: "text", class: "shsearch", placeholder: "名前で探す" });
    const paintTabs = () => {
      tabEl.innerHTML = "";
      for(const [k, l] of tabs){
        const b = h("button", { class: k === tab ? "on" : "", text: l });
        b.addEventListener("mousedown", e => e.preventDefault());
        b.onclick = () => { tab = k; paintTabs(); paintGrid(); };
        tabEl.appendChild(b);
      }
    };
    let hoverT = null;
    const hover = id => {
      clearTimeout(hoverT);
      if(!opt.onHover) return;
      hoverT = setTimeout(() => { SH.preview = id; opt.onHover(id); }, id ? 90 : 160);
    };
    const pick = id => {
      clearTimeout(hoverT);
      SH.picked = true;
      Prefs.set(recentKey, [id].concat(recent.filter(x => x !== id)).slice(0, 8));
      close();
      opt.onPick(id);
    };
    const paintGrid = () => {
      grid.innerHTML = "";
      const q = search.value.trim();
      let list = tab === "recent" ? recent.map(id => opt.items.find(i => i.id === id)).filter(Boolean)
        : tab === "all" ? opt.items : opt.items.filter(i => (i.group || "その他") === tab);
      if(q) list = opt.items.filter(i => (i.label + " " + (i.tags || "") + " " + i.id).includes(q));
      const cards = [];
      for(const it of list){
        const c = h("button", { class: "shcard" + (it.id === opt.current ? " cur" : ""), title: it.label },
          h("div", { class: "shthumb" }), h("span", { text: it.label }));
        c.addEventListener("mouseenter", () => hover(it.id));
        c.addEventListener("mousedown", e => e.preventDefault());
        c.addEventListener("click", () => pick(it.id));
        grid.appendChild(c);
        cards.push([c, it]);
      }
      // 見本は少しずつ描く（開くのを待たせない）
      let i = 0;
      const step = () => {
        if(!SH.el) return;
        const t0 = performance.now();
        while(i < cards.length && performance.now() - t0 < 24){
          const [c, it] = cards[i++];
          let th = null;
          try{ th = it.thumb ? it.thumb() : null; }catch(e){ th = null; }
          const box = c.firstChild;
          if(typeof th === "string" && th) box.appendChild(h("img", { src: th, alt: "" }));
          else if(th && th.nodeType) box.appendChild(th);
          else box.appendChild(h("i", { text: "—" }));
        }
        if(i < cards.length) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    };
    grid.addEventListener("mouseleave", () => hover(null));
    search.addEventListener("input", paintGrid);
    const x = h("button", { class: "shx", title: "閉じる", html: icon("close", 14), onclick: () => close() });
    SH.el = h("div", { class: "shelf" + (opt.wide ? " wide" : "") },
      h("div", { class: "shhead" }, h("b", { text: opt.title }), search, x),
      tabEl, grid,
      opt.note ? h("p", { class: "phint shnote", text: opt.note }) : null);
    document.body.appendChild(SH.el);
    paintTabs(); paintGrid();
    setTimeout(() => document.addEventListener("mousedown", outside, true), 0);
  }

  /* ---------- 見本の絵 ---------- */
  const paperC = () => (S.paper || {}).base || "#e7dab9";
  function svgThumb(svg, w, hh, bg){
    const d = h("div", { class: "shsvg", style: { width: w + "px", height: hh + "px", background: bg || paperC() } });
    if(svg) d.appendChild(h("img", { src: svgURL(svg), alt: "", style: { width: "100%", height: "100%" } }));
    return d;
  }
  const FRAME_GROUP = {
    罫: "none rule double thick band bracket news kanseki carved mourning form blueprint map",
    飾り枠: "corner vine gilded ornate hours herbal knot letter nouveau deco plate celestial radiant",
    証書: "guilloche decree charter certificate bond notice court heraldic medal treaty",
    役所: "ringi memo minutes lords intel mage military treasury binder telegram",
    異種族と魔: "runes stars leaf crystal iron wanted thorn bones chain fu gears"
  };
  const groupOf = (table, id) => { for(const g in table) if(table[g].split(" ").includes(id)) return g; return "その他"; };

  /* 仮に当てる：S を書き換えて飾りだけ描き直し、外れたら戻す */
  function previewer(apply){
    let saved = null;
    return id => {
      if(id == null){ if(saved){ Object.assign(S, saved.s); saved = null; Book.applyStyle({ textures: false }); } return; }
      if(!saved) saved = { s: JSON.parse(JSON.stringify({ frame: S.frame, head: S.head, foot: S.foot, divider: S.divider, dropcap: S.dropcap, framePages: S.framePages, mt: S.mt })) };
      Object.assign(S, JSON.parse(JSON.stringify(saved.s)));
      apply(id);
      Hist.suspend(() => Book.applyStyle({ textures: false }));
    };
  }
  function commit(fn){
    Hist.commit();
    fn();
    Book.applyStyle({ textures: false });
    Figures.relayoutFree();
    Hist.note();
    Bus.emit("style"); Bus.emit("dirty");
  }

  function frame(anchor){
    const items = late.FRAME_CHOICES.map(([id, label]) => ({ id, label, group: groupOf(FRAME_GROUP, id),
      thumb: () => {
        const X = Object.assign({}, S, { w: 120, h: 168, mx: 14, mt: 14, mb: 16 });
        const sp = Heads.split(id);
        const parts = [Orn.frame(sp.frame, 120, 168, S.frameC, { mx: 14, mt: 14, mb: 16 }, { paper: paperC(), accent: S.accent, rubric: S.rubric, seed: S.seed })];
        if(sp.head){ const r = Heads.head(Object.assign(X, { head: { id: sp.head } })); if(r) parts.push(r.svg); }
        if(sp.foot){ const r = Heads.foot(Object.assign(X, { foot: { id: sp.foot } })); if(r) parts.push(r.svg); }
        const d = svgThumb("", 84, 118);
        for(const svg of parts) if(svg) d.appendChild(h("img", { src: svgURL(svg), alt: "", style: { position: "absolute", inset: 0, width: "100%", height: "100%" } }));
        return d;
      } }));
    open({ key: "frame", title: "枠を選ぶ", items, current: S.frame, anchor,
      note: "用箋・稟議書・電信などは、枠と一緒に頭書きと脚も替わります（頭書きは「枠と頭書き」で別に選べます）。",
      onHover: previewer(id => Heads.choose(S, id)),
      onPick: id => commit(() => Heads.choose(S, id)) });
  }
  function head(anchor, which){
    const foot = which === "foot";
    const items = [{ id: "", label: "なし", group: "なし", thumb: () => svgThumb("", 84, 60) }].concat(Heads.list(foot ? "foot" : "head").map(d => ({ id: d.id, label: d.label, group: d.group,
      thumb: () => {
        const X = Object.assign({}, S, { w: 300, h: 420, mx: 32, mt: 32, mb: 36 }, foot ? { foot: { id: d.id } } : { head: { id: d.id } });
        const r = foot ? Heads.foot(X) : Heads.head(X);
        // 頭書きは上の帯、脚は下の帯だけを見せる
        const d2 = h("div", { class: "shsvg", style: { width: "100px", height: "52px", background: paperC(), overflow: "hidden", position: "relative" } });
        if(r) d2.appendChild(h("img", { src: svgURL(r.svg), alt: "", style: { position: "absolute", left: 0, width: "100px", height: "140px", top: foot ? "-88px" : "0" } }));
        return d2;
      } })));
    const st = foot ? S.foot : S.head;
    open({ key: foot ? "foot" : "head", title: foot ? "脚を選ぶ" : "頭書きを選ぶ", items, current: (st && st.id) || "", anchor,
      onHover: previewer(id => { if(foot) S.foot = id ? { id, pages: "last", fields: {} } : null; else S.head = id ? { id, pages: "first", fields: {} } : null; }),
      onPick: id => commit(() => {
        if(foot) S.foot = id ? Object.assign({ pages: "last", fields: {} }, S.foot && S.foot.id === id ? S.foot : {}, { id }) : null;
        else S.head = id ? Object.assign({ pages: "first", cont: false, fields: {} }, S.head && S.head.id === id ? S.head : {}, { id }) : null;
      }) });
  }
  const DIV_GROUP = {
    罫: "linedot line rule3 cut wave diamond asterism none",
    花と葉: "floral fleur leaf petals nouveau laurel thorn",
    天と魔: "stars runes moon snow cloud seiman fret",
    道具と紋: "sword chain knot gear feather bubbles bones scales crown deco"
  };
  function divider(anchor){
    const items = late.DIV_CHOICES.map(([id, label]) => ({ id, label, group: groupOf(DIV_GROUP, id),
      thumb: () => { const svg = Orn.divider(id, S.accent); const d = svgThumb("", 120, 30); if(svg) d.appendChild(h("img", { src: svgURL(svg), alt: "", style: { width: "100%", height: "100%" } })); return d; } }));
    open({ key: "divider", title: "飾り罫を選ぶ", items, current: S.divider, anchor, wide: true,
      onHover: previewer(id => { S.divider = id; }), onPick: id => commit(() => { S.divider = id; }) });
  }
  function dropcap(anchor){
    const items = late.DROPCAP_CHOICES.map(([id, label]) => ({ id, label, group: "",
      thumb: () => {
        const X = Object.assign({}, S, { dropcap: id });
        const book = h("div", { class: Book.classesFor(X, "printing") + " shdc", style: { position: "relative", width: "84px", height: "64px", overflow: "hidden", background: paperC() } });
        Book.applyVars(book, X);
        const ov = Book.ornamentVars(X); for(const k in ov) book.style.setProperty(k, ov[k]);
        book.appendChild(h("div", { class: "flow", style: { position: "absolute", left: "6px", top: "6px", width: "200px", transform: "scale(.36)", transformOrigin: "0 0", columnCount: 1, minHeight: 0 } },
          h("p", { class: "noindent" }, h("span", { class: "dropcap", text: "A" }), "第七の月、塩の港に霧が降りた。港の者はそれを息と呼んだ。")));
        return book;
      } }));
    open({ key: "dropcap", title: "頭文字を選ぶ", items, current: S.dropcap, anchor,
      onHover: previewer(id => { S.dropcap = id; }), onPick: id => commit(() => { S.dropcap = id; }) });
  }
  /* 地模様・傷み：選ぶと紙に足す（つまみは右の欄の札に出る） */
  const paperThumbs = new Map();
  function paperThumb(kind, id){
    const base = paperC(), key = kind + ":" + id + ":" + base;
    if(paperThumbs.has(key)) return paperThumbs.get(key);
    const tbl = kind === "damage" ? PaperParts.DAMAGE : PaperParts.PATTERN;
    const R = { base, tint: (S.paper || {}).tint, mottle: .2, grain: .2, [id]: id === "watermark" ? "crest" : .85 };
    const d = tbl[id];
    if(d && d.color && (S.paper || {})[d.color]) R[d.color] = S.paper[d.color];
    let url = "";
    try{ url = Paper.render(R, 120, 160, 1, 7, 0, Book.geoFor(Object.assign({}, S, { w: 120, h: 160, mx: 12, mt: 14, mb: 14, fs: 6, lh: 1.6 }))).toDataURL("image/jpeg", .82); }catch(e){ url = ""; }
    paperThumbs.set(key, url);
    return url;
  }
  function paperPart(anchor, kind){
    const items = PaperParts.entries(kind).map(e => ({ id: e.id, label: e.label, group: e.group, thumb: () => paperThumb(kind, e.id) }));
    open({ key: kind, title: kind === "damage" ? "傷みを足す" : "地模様を足す", items, current: null, anchor,
      note: "選ぶと紙に足します。濃さは右の欄の札で変えられます。",
      onPick: id => {
        Hist.commit();
        S.paper = Object.assign({}, S.paper, { [id]: (S.paper || {})[id] || .6 });
        Export.clearCache();
        Book.applyStyle();
        Hist.note(); Bus.emit("style"); Bus.emit("dirty");
      } });
  }
  function stamp(anchor){
    const items = Objs.templates().map(t => ({ id: t.id, label: t.label, group: Objs.stampGroup(t), thumb: () => Objs.tplThumb(t) }));
    open({ key: "stamp", title: "判を選ぶ", items, current: null, anchor, wide: true,
      note: "選んだ判を、いま見ている丁に置きます。文字・色・かすれは置いたあとで変えられます。",
      onPick: id => { const t = Objs.templates().find(x => x.id === id); if(t) Objs.addStampFrom(t); } });
  }
  return { open, close, frame, head, divider, dropcap, paperPart, stamp, isOpen: () => !!SH.el };
})();

Object.assign(late, { Shelf });

export { Shelf };
