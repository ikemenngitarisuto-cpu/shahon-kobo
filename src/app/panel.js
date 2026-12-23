/* =========================================================
   右の設定欄
   上：いま触っているもの（段落・挿絵・表）　下：版面・紙質・筆跡・装飾
========================================================= */
import { icon } from "./icons.js";
import { Shelf } from "./shelf.js";
import { Ribbon, UI } from "./ui.js";
import { $, Bus, Prefs, firstFont, fontAvail, h } from "../base/dom.js";
import { late } from "../base/late.js";
import { clamp, debounce, esc, hexRgb, mix, rgbHex } from "../base/util.js";
import { Hist, Sel } from "../doc/history.js";
import { World } from "../doc/world.js";
import { Fmt } from "../edit/editing.js";
import { Figures } from "../edit/figures.js";
import { Objs } from "../edit/objects.js";
import { Tables } from "../edit/tables.js";
import { Book } from "../layout/book.js";
import { Heads } from "../parts/heads.js";
import { PaperParts } from "../parts/paper_parts.js";
import { DEF, FONT_CHOICES_JP, FONT_CHOICES_LT, JP_TAIL, PAGE_SIZES, S } from "../parts/themes.js";
import { Export } from "../render/export.js";

const FRAME_CHOICES = [["none", "なし"], ["rule", "一本罫"], ["double", "二重罫"], ["thick", "太罫（四周単辺）"], ["band", "双辺（四周双辺）"], ["bracket", "かぎ括弧"],
  ["corner", "四隅の唐草"], ["vine", "二重罫と唐草"], ["gilded", "金の飾り枠"], ["ornate", "王冠と唐草"], ["runes", "ルーンの帯"], ["stars", "星図の目盛り"],
  ["leaf", "蔓と葉"], ["crystal", "氷の結晶"], ["iron", "鉄の縁"], ["wanted", "手配書の太枠"], ["map", "地図の図郭"], ["thorn", "茨"], ["news", "新聞の罫"],
  ["knot", "ケルトの組紐"], ["hours", "時祷書の蔦と小花"], ["herbal", "薬草の小枝"], ["bones", "骨と髑髏"], ["chain", "鎖と錠前"], ["celestial", "日・月・星"],
  ["kanseki", "版本（四周双辺と魚尾）"], ["fu", "符（雷文と晴明紋）"], ["nouveau", "アール・ヌーヴォー"], ["deco", "アール・デコ"], ["plate", "博物誌の図版"],
  ["gears", "歯車と計器"], ["radiant", "天上の光"], ["guilloche", "証書の地紋"], ["mourning", "喪の黒縁"], ["form", "書式（番号と押印欄）"],
  ["letter", "便箋（薔薇とリボン）"], ["blueprint", "設計図の図枠"], ["carved", "刻んだ溝"],
  ["decree", "布告（王冠と盾の紋）"], ["charter", "勅許状（金の太枠と王冠）"], ["certificate", "証書（番号つき）"], ["bond", "証券（地紋と額面）"],
  ["notice", "告示（黒い帯）"], ["court", "法廷（天秤）"], ["heraldic", "紋章色の縁取り"], ["medal", "勲章の綬と星"],
  ["treaty", "条約（両国の紋と署名欄）"], ["ringi", "稟議書（決裁欄）"], ["memo", "用箋：宰相府"], ["minutes", "用箋：枢密院の議事録"],
  ["lords", "用箋：貴族院"], ["intel", "用箋：諜報部（極秘の帯）"], ["mage", "用箋：宮廷魔導院"], ["military", "用箋：騎士団参謀部"],
  ["treasury", "用箋：財務府"], ["binder", "綴り（綴じ代と札）"], ["telegram", "魔導電信の用紙"]];
const DROPCAP_CHOICES = [["plain", "大きな朱文字"], ["boxed", "朱の地に白抜き"], ["gilded", "金地の彩飾"], ["ornate", "唐草の枠"], ["outline", "中抜き"], ["glow", "光る"],
  ["knot", "組紐の枠"], ["floral", "小花の枠"], ["deco", "デコの枠"], ["nouveau", "ヌーヴォーの枠"], ["carved", "石に刻む"], ["seal", "朱の角印"], ["none", "飾らない"]];
const H1_CHOICES = [["center", "中央"], ["rules", "上下に二重罫"], ["left", "左寄せと下線"], ["banner", "飾り罫を添える"], ["boxed", "枠で囲む"], ["big", "大見出し（新聞）"],
  ["inverse", "白抜きの帯"], ["cartouche", "丸い札"], ["flank", "左右に飾り罫"], ["stamp", "判のような枠"], ["band", "色の帯（報告書）"], ["official", "朱の柱（公用文）"]];
const H2_CHOICES = [["", "印だけ"], ["rubric", "朱の文字"], ["rule", "下に細い罫"], ["num", "番号（1. 2. 3.）"], ["kanji", "番号（一、二、三、）"], ["article", "条文（第一条）"]];
const DIV_CHOICES = [["floral", "唐草"], ["fleur", "百合の紋"], ["stars", "星"], ["runes", "ルーン"], ["linedot", "罫と点"], ["line", "細い罫"], ["wave", "波"],
  ["diamond", "菱"], ["asterism", "三つ星（⁂）"], ["thorn", "茨"], ["leaf", "若葉"], ["snow", "雪の結晶"],
  ["sword", "剣"], ["moon", "月の満ち欠け"], ["chain", "鎖"], ["knot", "組紐"], ["gear", "歯車"], ["feather", "羽根ペン"], ["bubbles", "泡"],
  ["petals", "花びら"], ["deco", "デコの菱"], ["nouveau", "ヌーヴォーの蕾"], ["cloud", "瑞雲"], ["bones", "交差した骨"], ["seiman", "晴明紋"], ["fret", "雷文"],
  ["crown", "王冠"], ["laurel", "月桂樹"], ["rule3", "三重罫"], ["scales", "天秤"], ["cut", "切り取り線"], ["none", "なし"]];
const MARK_PRESETS = ["❦", "❧", "✠", "⚜", "✦", "✧", "◆", "◇", "†", "§", "■", "▸", "〇", "※", "✶", "❄", "∿", "—", "☽", "☩", "✿", "⚙", "❖", ""];
const INKFX_CHOICES = [["", "くっきり"], ["bleed", "にじみ"], ["heavy", "濃くにじむ"], ["faded", "褪せた墨"], ["sumi", "墨の筆"], ["gold", "金泥"], ["glow", "光る文字"], ["engrave", "刻み込む"],
  ["woodblock", "木版の刷り"], ["carbon", "複写（カーボン）"], ["run", "濡れて流れる"], ["rubbing", "拓本の白い字"], ["typed", "タイプ打ち"], ["mimeo", "謄写版（ガリ版）"]];
const STAMP_CHOICES = [["", "なし"], ["secret", "極秘"], ["received", "受付（冒険者組合）"], ["guild", "依頼承認"], ["visa", "入国・通過の判（いくつも）"], ["goshuin", "朱印（巡礼）"],
  ["decree", "王令・公布"], ["royal", "国王之璽（角印）"], ["minister", "宰相之印（角印）"], ["taxpaid", "納付済"], ["urgent", "至急・親展"], ["urgentL", "至急（左上）"], ["urgentB", "至急（右下）"], ["copy", "証明・写"],
  ["court", "王立裁判所の召喚"], ["land", "土地局の登記"], ["censor", "検閲済"], ["internal", "部外秘・控"], ["archive", "永年保存・収蔵"], ["audit", "監査済"],
  ["lab", "魔導院の受理"], ["inspected", "査察済"], ["draft", "草案・取扱注意"], ["received2", "受信の日付印"], ["royalpass", "王宮の参内許可"], ["lords", "議事記録"], ["confirmed", "確定（枢密院）"],
  ["circulate", "回覧の升目"], ["censor,internal", "検閲済＋部外秘"], ["urgent,secret", "至急＋極秘"], ["decree,royal", "王令＋国王之璽"], ["internal,circulate", "部外秘＋回覧"]];
const EDGE_CHOICES = [["clean", "まっすぐ"], ["deckle", "耳付き（手漉き）"], ["torn", "破れ"], ["burnt", "焼け焦げ"], ["rounded", "角を丸く"]];

const Panel = (() => {
  const P = {};
  const get = k => { const [a, b] = k.split("."); return b ? (S[a] || {})[b] : S[a]; };
  function set(k, v, opt){
    const [a, b] = k.split(".");
    if(b){ S[a] = Object.assign({}, S[a] || {}); if(v === "" || v == null || v === 0) { if(typeof v === "number" || v === "") delete S[a][b]; else S[a][b] = v; } else S[a][b] = v; }
    else S[a] = v;
    if(k === "w" || k === "h"){ S.size = "custom"; }
    if(k === "prog.kind"){
      if(v){ if(S.prog.max == null) S.prog.max = .85; if(S.prog.from == null) S.prog.from = 1; }
      else S.prog = null;
      setTimeout(paint, 0);
    }
    restyle(opt);
  }
  P.set = set;
  const restyle = debounce(function(){
    Book.applyStyle({ soon: true });
    Figures.relayoutFree();
    Hist.note();
    Bus.emit("style");
  }, 30);
  P.setSize = key => {
    if(key === "custom"){
      UI.prompt("紙の大きさ（幅×高さ、px）", S.w + "×" + S.h, { hint: "例：620×877。書き出しはこの大きさに倍率を掛けた画素数になります。" }).then(v => {
        if(!v) { paint(); return; }
        const m = v.match(/(\d+)\D+(\d+)/); if(!m){ paint(); return; }
        Hist.commit();
        S.w = clamp(+m[1], 280, 2400); S.h = clamp(+m[2], 280, 3000); S.size = "custom";
        restyle(); Export.clearCache();
      });
      return;
    }
    const p = PAGE_SIZES.find(x => x[0] === key); if(!p) return;
    Hist.commit();
    S.size = key; S.w = p[2]; S.h = p[3];
    Export.clearCache();
    restyle();
  };

  /* ---------- 欄の部品 ---------- */
  function row(label, ctl, title){
    return h("div", { class: "prow", title: title || null }, h("label", { text: label }), h("div", { class: "ctl" }, ctl));
  }
  function range(k, label, min, max, step, fmt, opt){
    const v0 = +get(k) || 0;
    const inp = h("input", { type: "range", min, max, step, value: v0 });
    const out = h("span", { class: "pval", text: fmt ? fmt(v0) : String(v0) });
    let started = false;
    inp.addEventListener("input", () => { if(!started){ Hist.commit(); started = true; } const v = +inp.value; out.textContent = fmt ? fmt(v) : String(v); set(k, v, opt); });
    inp.addEventListener("change", () => { started = false; });
    const r = row(label, [inp, out]);
    r._paint = () => { const v = +get(k) || 0; inp.value = v; out.textContent = fmt ? fmt(v) : String(v); };
    return r;
  }
  /* 指定のない色は、紙を漉くときに実際に使う色を見せる */
  const COLOR_DEF = {
    "paper.tint": () => mix((S.paper || {}).base || "#e7dab9", "#7a5a2a", .35),
    "paper.burnC": () => "#6b4a1e",
    "paper.stainC": () => mix((S.paper || {}).tint || mix((S.paper || {}).base || "#e7dab9", "#7a5a2a", .35), "#3a2410", .5),
    "paper.speckleC": () => "#d8b766",
    "glow": () => S.accent || "#b48cff",
    "paper.ribbon": () => "",
    "paper.binderCord": () => ""
  };
  function color(k, label){
    const val = () => get(k) || (COLOR_DEF[k] ? COLOR_DEF[k]() : "#000000");
    const inp = h("input", { type: "color", value: rgbHex(hexRgb(val())) });
    const txt = h("input", { type: "text", value: val(), spellcheck: "false", style: "font-family:var(--serif)" });
    inp.addEventListener("input", () => { txt.value = inp.value; set(k, inp.value); });
    txt.addEventListener("change", () => { set(k, txt.value.trim()); try{ inp.value = rgbHex(hexRgb(txt.value)); }catch(e){} });
    const r = row(label, [inp, txt]);
    r._paint = () => { const v = val(); inp.value = rgbHex(hexRgb(v)); txt.value = v; };
    return r;
  }
  function select(k, label, choices, cast){
    const s = h("select", {});
    choices.forEach(([v, t]) => s.appendChild(h("option", { value: String(v), text: t })));
    s.value = String(get(k) == null ? "" : get(k));
    s.addEventListener("change", () => { Hist.commit(); set(k, cast ? cast(s.value) : s.value); });
    const r = row(label, s);
    r._paint = () => { s.value = String(get(k) == null ? "" : get(k)); };
    return r;
  }
  function segs(k, label, choices, cast){
    const box = h("div", { class: "segs" });
    choices.forEach(([v, t]) => {
      const b = h("button", { "data-v": String(v), text: t });
      b.addEventListener("mousedown", e => e.preventDefault());
      b.addEventListener("click", () => { Hist.commit(); set(k, cast ? cast(b.dataset.v) : b.dataset.v); paintSegs(); });
      box.appendChild(b);
    });
    const paintSegs = () => box.querySelectorAll("button").forEach(b => b.classList.toggle("on", b.dataset.v === String(get(k))));
    paintSegs();
    const r = row(label, box); r._paint = paintSegs;
    return r;
  }
  function toggle(k, label, invert){
    const inp = h("input", { type: "checkbox" });
    const val = () => { const v = get(k); if(k === "indent") return v !== false; return invert ? v === false : !!v; };
    inp.checked = val();
    inp.addEventListener("change", () => { Hist.commit(); set(k, invert ? !inp.checked : inp.checked); });
    const r = row(label, h("label", { class: "rchk" }, inp, h("span", { text: " " })));
    r._paint = () => { inp.checked = val(); };
    return r;
  }
  function text(k, label, ph){
    const inp = h("input", { type: "text", value: get(k) || "", placeholder: ph || "" });
    inp.addEventListener("change", () => { Hist.commit(); set(k, inp.value); });
    const r = row(label, inp); r._paint = () => { inp.value = get(k) || ""; };
    return r;
  }
  function fontSel(k, label, choices, allowSame){
    const s = h("select", {});
    const list = allowSame ? [["本文と同じ", ""]].concat(choices) : choices;
    list.forEach(([t, stack]) => {
      const fam = stack ? stack.split(",")[0].replace(/"/g, "") : "";
      const ok = !stack || fontAvail(fam) || /Yu Mincho|Palatino/.test(fam);
      s.appendChild(h("option", { value: stack, text: (stack ? (ok ? "✓ " : "　 ") : "") + t + (ok ? "" : "（未導入）") }));
    });
    const cur = get(k) || "";
    if(cur && !list.some(x => x[1] === cur)) s.appendChild(h("option", { value: cur, text: "（この原稿の字体）" + cur.split(",")[0].replace(/"/g, "") }));
    s.value = cur;
    s.addEventListener("change", () => { Hist.commit(); set(k, s.value); paintNote(); });
    const note = h("div", { class: "phint" });
    const paintNote = () => {
      const st = get(k) || (allowSame ? S.jp : "");
      const want = (st || "").split(",")[0].replace(/"/g, "");
      const used = firstFont(st);
      note.innerHTML = want && want !== used ? '<span class="fontno">「' + esc(want) + "」は入っていないので「" + esc(used) + "」で表示しています</span>" : (used ? '<span class="fontok">表示中：' + esc(used) + "</span>" : "");
    };
    paintNote();
    const box = h("div", { class: "prow stack" }, h("label", { text: label }), s, note);
    box._paint = () => { s.value = get(k) || ""; paintNote(); };
    return box;
  }
  function num(k, label, min, max, hint){
    const inp = h("input", { type: "number", min, max, step: 1, value: get(k) == null ? DEF[k] : get(k), style: "width:80px" });
    inp.addEventListener("change", () => { Hist.commit(); const v = clamp(Math.round(+inp.value || 0), min, max); inp.value = v; S[k] = v; restyle(); });
    const r = row(label, [inp, h("span", { class: "pval", text: hint || "" })]);
    r._paint = () => { inp.value = get(k) == null ? DEF[k] : get(k); };
    return r;
  }
  function sub(t){ return h("div", { class: "psub", text: t }); }
  function section(id, title, body, shut){
    const sec = h("div", { class: "psec" + (shut ? " shut" : ""), "data-sec": id },
      h("h3", { html: esc(title) + '<span class="chev">' + icon("chevD", 12) + "</span>" }), h("div", { class: "pbody" }, body));
    sec.firstChild.addEventListener("click", () => { sec.classList.toggle("shut"); const st = Prefs.get("panelShut", {}); st[id] = sec.classList.contains("shut"); Prefs.set("panelShut", st); });
    return sec;
  }
  const pct = v => Math.round(v * 100) + "%";
  const fx2 = v => (+v).toFixed(2);
  const px = v => Math.round(v) + "px";

  /* ---------- 欄の部品（v4）：折りたたみ・棚を開く行・紙の札 ---------- */
  function details(title, body){
    const st = Prefs.get("panelDetails", {});
    const d = h("div", { class: "pdetails" + (st[title] ? " open" : "") },
      h("button", { class: "pdtoggle", html: esc(title) + ' <span class="chev">' + icon("chevD", 11) + "</span>" }), h("div", { class: "pdbody" }, body));
    d.firstChild.addEventListener("click", () => { d.classList.toggle("open"); const s2 = Prefs.get("panelDetails", {}); s2[title] = d.classList.contains("open"); Prefs.set("panelDetails", s2); });
    return d;
  }
  const labelOf = (list, v) => { const x = list.find(c => String(c[0]) === String(v == null ? "" : v)); return x ? x[1] : String(v || "なし"); };
  function shelfRow(label, cur, openFn){
    const b = h("button", { class: "pbtn shelfpick", onclick: openFn });
    const r = row(label, b);
    r._paint = () => { b.innerHTML = '<span>' + esc(cur()) + '</span>' + icon("chevR", 11); };
    r._paint();
    return r;
  }
  /* 紙に入っている地模様と傷みを札で並べる。札を押すと、その濃さ（と色）のつまみが開く */
  function paperChips(){
    const box = h("div", { class: "pchips" });
    let openId = null;
    box._paint = () => {
      box.innerHTML = "";
      const R = S.paper || {};
      const ents = PaperParts.entries("pattern").concat(PaperParts.entries("damage")).filter(e => R[e.id] != null && R[e.id] !== 0 && R[e.id] !== "");
      if(!ents.length){ box.appendChild(h("p", { class: "phint", text: "地模様と傷みはまだありません。上のボタンから足せます。" })); return; }
      const chips = h("div", { class: "chiprow" });
      for(const e of ents){
        const c = h("button", { class: "chip" + (e.kind === "damage" ? " dmg" : "") + (openId === e.id ? " on" : ""), text: e.label });
        c.onclick = () => { openId = openId === e.id ? null : e.id; box._paint(); };
        chips.appendChild(c);
      }
      box.appendChild(chips);
      const e = ents.find(x => x.id === openId);
      if(e){
        const v = R[e.id];
        const ctl = [];
        if(typeof v === "number"){
          const inp = h("input", { type: "range", min: 0, max: 1, step: .01, value: v });
          const out = h("span", { class: "pval", text: pct(v) });
          let st2 = false;
          inp.oninput = () => { if(!st2){ Hist.commit(); st2 = true; } out.textContent = pct(+inp.value); S.paper = Object.assign({}, S.paper, { [e.id]: +inp.value }); Book.applyStyle({ soon: true }); };
          inp.onchange = () => { st2 = false; Hist.note(); Bus.emit("style"); };
          ctl.push(row("濃さ", [inp, out]));
        }
        if(e.color){
          const cv = (S.paper || {})[e.color] || "#808080";
          const ci = h("input", { type: "color", value: rgbHex(hexRgb(cv)) });
          ci.oninput = () => { S.paper = Object.assign({}, S.paper, { [e.color]: ci.value }); Book.applyStyle({ soon: true }); };
          ci.onchange = () => { Hist.note(); };
          ci.onfocus = () => Hist.commit();
          ctl.push(row("色", ci));
        }
        ctl.push(h("div", { class: "pbtns" }, h("button", { class: "pbtn danger", text: "「" + e.label + "」を外す", onclick: () => { Hist.commit(); const P0 = Object.assign({}, S.paper); delete P0[e.id]; S.paper = P0; openId = null; Export.clearCache(); Book.applyStyle(); Hist.note(); Bus.emit("style"); box._paint(); } })));
        box.appendChild(h("div", { class: "chipbody" }, ctl));
      }
    };
    box._paint();
    return box;
  }
  /* 欄の上の検索窓：「焼け」「透かし」と打つと、その項目だけが出る */
  function searchBox(panel){
    const inp = h("input", { type: "search", class: "psearch", placeholder: "設定を探す（例：焼け、透かし、余白）" });
    inp.addEventListener("input", () => {
      const q = inp.value.trim();
      panel.classList.toggle("searching", !!q);
      for(const sec of panel.querySelectorAll(".psec:not(.ctx)")){
        let any = false;
        for(const r of sec.querySelectorAll(".prow, .shelfbtns button, .pchips .chip")){
          const t = (r.textContent || "") + " " + (r.title || "");
          const hit = !q || t.includes(q);
          r.classList.toggle("nohit", !hit);
          if(hit && q) any = true;
        }
        sec.classList.toggle("hit", any);
        if(q && any){ sec.querySelectorAll(".pdetails").forEach(d => { if(d.querySelector(".prow:not(.nohit)")) d.classList.add("open"); }); }
        sec.classList.toggle("nohitsec", !!q && !any);
      }
    });
    return h("div", { class: "psearchbox" }, inp);
  }

  /* ---------- 枠と頭書き：枠・頭書き・脚と、それぞれを出す丁、欄の文字、余白の内訳 ---------- */
  function frameHeadSection(){
    const box = h("div", { class: "fhsec" });
    const segRow = (label, cur, choices, onPick) => {
      const sg = h("div", { class: "segs" });
      choices.forEach(([v, t]) => { const b = h("button", { text: t, class: String(cur) === String(v) ? "on" : "" }); b.addEventListener("mousedown", e => e.preventDefault()); b.onclick = () => onPick(v); sg.appendChild(b); });
      return row(label, sg);
    };
    const commit = fn => { Hist.commit(); fn(); Book.applyStyle({ textures: false }); Hist.note(); Bus.emit("style"); Bus.emit("dirty"); box._paint(); };
    const pickPart = (kind, cur, onPick) => {
      const list = Heads.list(kind);
      const sel = h("select", { onchange: e => onPick(e.target.value) },
        h("option", { value: "", text: "なし" }), ...list.map(d => h("option", { value: d.id, text: d.label, selected: d.id === cur })));
      return sel;
    };
    const fieldsEditor = (which) => {
      const st = which === "foot" ? S.foot : S.head;
      const def = st && (which === "foot" ? Heads.FOOT : Heads.HEAD)[st.id];
      if(!def) return null;
      const F = Heads.fieldsAPI(def, st);
      const wrap = h("div", { class: "fhfields" });
      for(const f of def.fields){
        if(f.kind === "grid"){
          const cells = (st.grid || f.cells).map(c => Object.assign({}, c));
          const n = h("select", { onchange: e => commit(() => { const k = +e.target.value; const base = (st.grid || f.cells).map(c => Object.assign({}, c)); while(base.length < k) base.splice(Math.max(0, base.length - 1), 0, { t: "係", m: "" }); st.grid = base.slice(0, k); }) },
            ...[3, 4, 5, 6, 7, 8].map(k => h("option", { value: k, text: k + " 升", selected: k === cells.length })));
          const on = h("input", { type: "checkbox", checked: F.on(f.name), onchange: e => commit(() => { st.off = Object.assign({}, st.off, { [f.name]: !e.target.checked }); }) });
          wrap.appendChild(row(f.label, [on, n]));
          wrap.appendChild(h("p", { class: "phint", text: "役職と印の字は、紙の上の升目をクリックして書き換えられます。" }));
          continue;
        }
        const on = h("input", { type: "checkbox", checked: F.on(f.name), title: "この欄を出す", onchange: e => commit(() => { st.off = Object.assign({}, st.off, { [f.name]: !e.target.checked }); }) });
        const inp = h("input", { type: "text", value: F.raw(f.name) != null ? F.raw(f.name) : "", placeholder: World.fill(f.def || "") || "（空）" });
        inp.addEventListener("change", () => commit(() => { const v = inp.value; st.fields = Object.assign({}, st.fields); if(v === "") delete st.fields[f.name]; else st.fields[f.name] = v; }));
        wrap.appendChild(row(F.label(f.name) || f.label, [on, inp]));
      }
      return wrap;
    };
    box._paint = () => {
      box.innerHTML = "";
      const M = Book.insetsFor(S);
      // 枠
      const fsel = h("button", { class: "pbtn shelfpick", html: "<span>" + esc(labelOf(FRAME_CHOICES.concat([["ringiRule", "稟議の罫"], ["noticeFrame", "告示の枠"], ["treatyFrame", "条約の枠"]]), S.frame)) + "</span>" + icon("chevR", 11), onclick: e => Shelf.frame(e.currentTarget) });
      box.append(row("枠", fsel), segRow("枠を出す丁", S.framePages || "all", [["all", "すべて"], ["first", "最初だけ"], ["notfirst", "最初以外"]], v => commit(() => { S.framePages = v; })));
      // 頭書き
      box.appendChild(h("div", { class: "psub", text: "頭書き（紋・役所の名・欄）" }));
      box.appendChild(row("種類", h("button", { class: "pbtn shelfpick", html: "<span>" + esc(S.head && S.head.id && Heads.HEAD[S.head.id] ? Heads.HEAD[S.head.id].label : "なし") + "</span>" + icon("chevR", 11), onclick: e => Shelf.head(e.currentTarget, "head") })));
      if(S.head && S.head.id){
        box.appendChild(segRow("出す丁", S.head.pages || "first", [["first", "最初だけ"], ["all", "すべて"], ["none", "出さない"]], v => commit(() => { S.head = Object.assign({}, S.head, { pages: v }); })));
        if((S.head.pages || "first") === "first") box.appendChild(segRow("2 丁目から", S.head.cont ? 1 : 0, [[0, "頭なし"], [1, "続きの頭"]], v => commit(() => { S.head = Object.assign({}, S.head, { cont: !!+v }); })));
        const fe = fieldsEditor("head"); if(fe) box.appendChild(fe);
      }
      // 脚
      box.appendChild(h("div", { class: "psub", text: "脚（署名欄・切取線）" }));
      box.appendChild(row("種類", h("button", { class: "pbtn shelfpick", html: "<span>" + esc(S.foot && S.foot.id && Heads.FOOT[S.foot.id] ? Heads.FOOT[S.foot.id].label : "なし") + "</span>" + icon("chevR", 11), onclick: e => Shelf.head(e.currentTarget, "foot") })));
      if(S.foot && S.foot.id){
        box.appendChild(segRow("出す丁", S.foot.pages || "last", [["last", "最後だけ"], ["all", "すべて"], ["none", "出さない"]], v => commit(() => { S.foot = Object.assign({}, S.foot, { pages: v }); })));
        const fe = fieldsEditor("foot"); if(fe) box.appendChild(fe);
        if(S.foot.id === "sign" || S.foot.id === "treaty"){
          const hf = h("select", { onchange: e => commit(() => { S.handFont = e.target.value; }) },
            ...[["", "ふつうの字"], ['"Yuji Syuku","Yuji Boku","HG正楷書体-PRO","HGS行書体",cursive', "筆の字"], ['"Zen Kurenaido","Klee One","UD デジタル 教科書体 N-R",cursive', "ペンの字"]].map(([v, t]) => h("option", { value: v, text: t, selected: (S.handFont || "") === v })));
          box.appendChild(row("名前の字", hf));
        }
      }
      // 余白の内訳
      box.appendChild(h("div", { class: "psub", text: "余白の内訳" }));
      const parts = [];
      if(M.frameT || M.frameB || M.frameX) parts.push("枠の分 " + ["上 +" + M.frameT, "下 +" + M.frameB, "左右 +" + M.frameX].filter(x => !/\+0$/.test(x)).join("・"));
      if(M.headH) parts.push("頭書き +" + M.headH + ((S.head && S.head.pages) === "all" ? "（すべての丁）" : "（1 丁目）"));
      if(M.footH) parts.push("脚 +" + M.footH + ((S.foot && S.foot.pages) === "all" ? "（すべての丁）" : "（最後の丁）"));
      box.appendChild(h("p", { class: "phint", text: "決めた余白：上 " + S.mt + "・下 " + S.mb + "・左右 " + S.mx + "px。" + (S.autoInset === false ? "（v3.2 の原稿のため、保存された余白のままです）" : parts.length ? parts.join("、") + "。" : "枠と頭書きの分は要りません。") }));
      if(S.autoInset === false || S.legacy){
        box.appendChild(h("div", { class: "pbtns" }, h("button", { class: "pbtn gold", text: "新しい組み方に直す", title: "頭書きは最初の丁だけ・判は種類ごとの丁・余白は自動に（Ctrl+Z で戻せます）", onclick: () => modernize() })));
      }
    };
    Bus.on("style", () => box._paint()); Bus.on("loaded", () => box._paint()); Bus.on("restored", () => box._paint()); Bus.on("head", () => box._paint());
    box._paint();
    return box;
  }
  /* 版面の余白の下に、枠・頭書き・脚の分を足した実際の余白を出す（仕様 5.2） */
  function insetHint(){
    const el = h("p", { class: "phint insethint" });
    const paint = () => {
      let M; try{ M = Book.insetsFor(S); }catch(e){ return; }
      if(S.autoInset === false){ el.textContent = "v3.2 の原稿のため、決めた余白のままです（「枠と頭書き」の欄で新しい組み方に直せます）。"; return; }
      const plus = [];
      if(M.frameT || M.frameB || M.frameX) plus.push("枠の分 " + ["上 +" + M.frameT, "下 +" + M.frameB, "左右 +" + M.frameX].filter(x => !/\+0$/.test(x)).join("・"));
      if(M.headH) plus.push("頭書き +" + M.headH);
      if(M.footH) plus.push("脚 +" + M.footH);
      el.textContent = plus.length ? "実際の余白は、決めた値に " + plus.join("、") + "（大きい方を使います）" : "枠と頭書きの分は要りません。決めた値のままです。";
    };
    for(const ev of ["style", "loaded", "restored", "head"]) Bus.on(ev, paint);
    setTimeout(paint, 0);
    return el;
  }
  /* v3.2 から移した原稿を、v4 の組み方に直す（1 手で戻せる） */
  function modernize(){
    Hist.commit();
    delete S.legacy;
    S.autoInset = true;
    if(S.head && S.head.id){
      S.head = Object.assign({}, S.head, { pages: "first" });
      const r = Heads.head(S);
      if(r && r.bottom != null && !Book.recipeNeedsGeo(S.paper || {})){ S.head.gap = Math.round((S.mt - r.bottom) * 100) / 100; S.mt = Math.min(S.mt, Math.min(S.mx, S.mb)); }
    }
    if(S.foot && S.foot.id) S.foot = Object.assign({}, S.foot, { pages: "last" });
    Objs.modernize();
    Book.applyStyle({ textures: false });
    Objs.sync();
    Hist.note();
    Bus.emit("style"); Bus.emit("dirty");
    UI.toast("新しい組み方に直しました　Ctrl+Z で戻せます");
  }

  /* ---------- 置きもの：この原稿に置いてあるものの一覧と、足すボタン ---------- */
  function objSection(){
    const listEl = h("div", { class: "objlist" });
    const addBtn = (label, fn) => h("button", { class: "pbtn", text: label, onclick: fn });
    const adds = h("div", { class: "pbtns objadd" },
      addBtn("判…", () => Objs.pickStamp()),
      ...Object.keys(Objs.DRAW).map(k => addBtn(Objs.DRAW[k].label, () => Objs.addDraw(k))),
      ...["magic", "compass", "crest", "fleuron", "seal"].map(k => addBtn(Objs.SVG_LABEL[k], () => Objs.addSvg(k))));
    const box = h("div", { class: "objsec" }, listEl, h("div", { class: "psub", text: "足す（いま見ている丁に置きます）" }), adds,
      h("p", { class: "phint", text: "紙の上でつかんで動かせます。四隅で大きさ、上の丸で回転。「どの丁に出すか」は一覧か手元バーで選びます。" }));
    box._paint = () => {
      const L = Objs.list();
      listEl.innerHTML = "";
      if(!L.length){ listEl.appendChild(h("p", { class: "phint", text: "まだ何も置いていません。" })); return; }
      for(const o of L){
        const pages = h("select", { title: "どの丁に出すか", onchange: e => Objs.change(o, x => { x.pages = e.target.value; if(x.pages === "this") x.page = Book.cur || 0; }) },
          ...Objs.PAGES_LABEL.map(([v, l]) => h("option", { value: v, text: l, selected: (o.pages || "this") === v })));
        const pick = () => {
          const pg = Objs.pagesOf(o, Book.n)[0];
          Book.scrollToPage(pg);
          const el = Objs.O.inst.get(o.id + ":" + pg);
          if(el) Figures.select(el, { keepCaret: true });
        };
        listEl.appendChild(h("div", { class: "objitem" + (o.from === "theme" && !o.touched ? " fromtheme" : "") },
          h("img", { src: Objs.thumbOf(o, 40), alt: "", onclick: pick }),
          h("button", { class: "objlabel", text: Objs.labelOf(o), title: o.from === "theme" ? "装丁が置いたもの" : "自分で置いたもの", onclick: pick }),
          pages,
          h("button", { class: "pbtn objdel", title: "削除", html: icon("trash", 14), onclick: () => Objs.remove(o.id) })));
      }
    };
    Bus.on("objs", box._paint); Bus.on("restored", box._paint); Bus.on("loaded", box._paint);
    return box;
  }

  /* ---------- 版面・紙質・筆跡・装飾 ---------- */
  let rows = [];
  function build(){
    const panel = $("#panel");
    panel.innerHTML = "";
    rows = [];
    const add = r => { rows.push(r); return r; };
    panel.appendChild(searchBox(panel));
    panel.appendChild(h("div", { id: "ctxSec" }));
    const shut = Prefs.get("panelShut", { page: true, paper: true, type: true, deco: true });
    // 版面
    const sizes = PAGE_SIZES.map(([k, n, w, hh]) => [k, n + "（" + w + "×" + hh + "）"]).concat([["custom", "自由な大きさ…"]]);
    const sizeRow = select("size", "判型", sizes);
    sizeRow.querySelector("select").onchange = e => P.setSize(e.target.value);
    panel.appendChild(section("page", "版面", [
      add(sizeRow),
      add(segs("dir", "組方向", [["h", "横書き"], ["v", "縦書き"]])),
      add(segs("cols", "段組", [[1, "1段"], [2, "2段"]], v => +v)),
      add(range("colgap", "段の間", .8, 4, .1, v => (+v).toFixed(1) + "字")),
      add(toggle("colrule", "段の間の罫")),
      sub("余白"),
      add(range("mx", "左右", 20, 150, 1, px)),
      add(range("mt", "上", 20, 160, 1, px)),
      add(range("mb", "下", 20, 160, 1, px)),
      insetHint(),
      sub("丁付・柱・綴じ"),
      add(select("folio", "丁付の数字", [["roman", "ローマ数字（iv）"], ["arabic", "算用数字（4）"], ["kanji", "漢数字（四）"], ["none", "つけない"]])),
      add(select("folioDeco", "丁付の飾り", [["plain", "なし"], ["dots", "· 4 ·"], ["dashes", "— 4 —"], ["brackets", "[ 4 ]"], ["kakko", "〔四〕"], ["stars", "✦ 4 ✦"], ["leaves", "❧ 4 ☙"]])),
      add(num("folioStart", "1丁目の数", 0, 9999, "から数える")),
      add(num("folioSkip", "付けない丁", 0, 99, "最初の何丁")),
      add(select("folioPos", "丁付の位置", [["bc", "下の中央"], ["bo", "下の小口側"], ["tc", "上の中央"], ["to", "上の小口側"]])),
      add(select("runhead", "柱", [["none", "なし"], ["title", "書名"], ["chapter", "章題（その丁の章）"]])),
      add(text("title", "書名", "柱に出す書名（空なら最初の章題）")),
      add(segs("bind", "綴じ", [["left", "左綴じ"], ["right", "右綴じ"]])),
      add(range("gutter", "綴じの影", 0, 1, .05, pct)),
      add(range("gap", "紙の間（画面）", 12, 120, 2, px))
    ], shut.page));
    // 紙：棚（地模様・傷み）→ よく使う項目 → 入っている地模様と傷みの札 → 細かい設定
    const P2 = (k, l, mx) => add(range("paper." + k, l, 0, mx || 1, .01, pct));
    panel.appendChild(section("paper", "紙", [
      h("div", { class: "pbtns shelfbtns" },
        h("button", { class: "pbtn gold", text: "地模様を足す…", onclick: e => Shelf.paperPart(e.currentTarget, "pattern") }),
        h("button", { class: "pbtn gold", text: "傷みを足す…", onclick: e => Shelf.paperPart(e.currentTarget, "damage") })),
      add(color("paper.base", "地の色")),
      P2("mottle", "まだら"), P2("grain", "肌理"),
      add(select("paper.edge", "縁の形", EDGE_CHOICES)),
      add(range("age", "経年", 0, 2, .05, v => v < .25 ? "新品" : v < .75 ? "新しめ" : v < 1.25 ? "そのまま" : v < 1.75 ? "古びた" : "朽ちかけ")),
      add(paperChips()),
      details("紙の細かい設定", [
        add(color("paper.tint", "まだらの色")), P2("fibers", "繊維"), P2("laid", "簀の目"), P2("gloss", "艶"),
        add(range("paper.wear", "擦れ（文字も）", 0, .5, .01, pct)),
        add(select("paper.watermark", "透かし", [["", "なし"], ["crest", "紋章"], ["crown", "王冠と月桂樹"], ["compass", "羅針図"], ["rune", "魔紋"]])),
        sub("丁ごとに進む演出"),
        add(select("prog.kind", "演出", [["", "なし"], ["ink", "黒い染みが広がっていく"], ["water", "水に濡れていく"], ["burn", "焼け焦げていく"], ["frost", "凍りついていく"]])),
        add(range("prog.max", "最後の濃さ", .1, 1, .05, pct)),
        add(range("prog.from", "始まる丁", 1, 40, 1, v => v + " 丁目")),
        h("div", { class: "pbtns", style: "margin-top:8px" }, h("button", { class: "pbtn gold", text: "紙を漉き直す", onclick: () => Ribbon.run("reseed") })),
        h("p", { class: "phint", text: "紙はその場で漉きます。「漉き直す」と、しみや焼けの出方が変わります。経年は焼け・しみ・傷みの量だけを動かします。" })
      ])
    ], shut.paper));
    // 枠と頭書き
    panel.appendChild(section("frame", "枠と頭書き", [add(frameHeadSection())], shut.frame == null ? true : shut.frame));
    // 字
    panel.appendChild(section("type", "字", [
      add(fontSel("jp", "和文の字", FONT_CHOICES_JP)),
      add(range("fs", "文字の大きさ", 10, 30, .5, v => (+v).toFixed(1) + "px")),
      add(range("lh", "行の高さ", 1.3, 3, .05, fx2)),
      add(color("ink", "墨の色")),
      add(select("inkfx", "墨の乗り", INKFX_CHOICES)),
      details("字の細かい設定", [
        add(fontSel("lt", "欧文・頭文字の字", FONT_CHOICES_LT)),
        add(fontSel("fh", "見出しの字", FONT_CHOICES_JP.concat(FONT_CHOICES_LT), true)),
        h("div", { class: "prow" }, h("label", { text: "字体名で指定" }), h("div", { class: "ctl" },
          h("input", { type: "text", id: "fontByName", placeholder: "入れた字体の名前" }),
          h("button", { class: "pbtn", text: "使う", onclick: () => { const n = $("#fontByName").value.trim(); if(!n) return; Hist.commit(); set("jp", '"' + n.replace(/"/g, "") + '",' + JP_TAIL); UI.toast(fontAvail(n) ? "「" + n + "」を使います" : "「" + n + "」が見つかりません（名前を確かめてください）"); paint(); } }))),
        add(range("ls", "字間", -.05, .3, .01, fx2)),
        add(range("pgap", "段落の間", 0, 1.5, .05, v => (+v).toFixed(2) + "字")),
        add(toggle("indent", "一字下げ")),
        add(color("rubric", "朱の色")), add(color("accent", "飾りの色")), add(color("frameC", "枠の色")),
        add(select("hdfx", "見出しの効果", [["", "なし"], ["gold", "金箔"], ["glow", "光"]])),
        add(color("glow", "光の色"))
      ])
    ], shut.type));
    // 飾り：棚（飾り罫・頭文字）→ 章題・節題 → 細かい設定
    const markRow = text("h2mark", "節題の印");
    const pre = h("div", { class: "pbtns", style: "margin:-2px 0 8px 82px" });
    MARK_PRESETS.forEach(m => pre.appendChild(h("button", { class: "pbtn", style: "padding:0 6px;min-width:26px", text: m || "なし", onclick: () => { Hist.commit(); set("h2mark", m); markRow._paint(); } })));
    panel.appendChild(section("deco", "飾り", [
      add(shelfRow("飾り罫", () => labelOf(DIV_CHOICES, S.divider), e => Shelf.divider(e.currentTarget))),
      add(shelfRow("頭文字", () => labelOf(DROPCAP_CHOICES, S.dropcap), e => Shelf.dropcap(e.currentTarget))),
      add(select("h1s", "章題の形", H1_CHOICES)),
      add(select("h2s", "節題の形", H2_CHOICES)),
      add(select("h3num", "小見出しの番号", [["", "なし"], ["paren", "(1) (2) (3)"], ["kana", "ア イ ウ"]])),
      details("飾りの細かい設定", [
        add(markRow), pre,
        add(text("bullet", "箇条の印")),
        add(text("figPrefix", "図番号の頭", "図")),
        h("p", { class: "phint", text: "頭文字は「ホーム → 頭文字」で段落の最初の一字に付けます。" })
      ])
    ], shut.deco));
    // 置きもの
    panel.appendChild(section("objs", "置きもの（判・封蝋・添え物）", [add(objSection())], shut.objs == null ? false : shut.objs));
    paint();
  }
  P.build = build;
  function paint(){
    rows.forEach(r => r._paint && r._paint());
    const cols2 = S.cols > 1 && S.dir !== "v";
    rows.forEach(r => {
      const lab = r.querySelector("label"); if(!lab) return;
      const t = lab.textContent;
      if(t === "段の間" || t === "段の間の罫") r.style.display = cols2 ? "" : "none";
      if(t === "書名") r.style.display = S.runhead === "title" ? "" : "none";
      if(t === "光の色") r.style.display = (S.inkfx === "glow" || S.hdfx === "glow" || S.dropcap === "glow") ? "" : "none";
      if(t === "最後の濃さ" || t === "始まる丁") r.style.display = (S.prog && S.prog.kind) ? "" : "none";
    });
    if(Ribbon.paintDir) Ribbon.paintDir();
    if(Ribbon.paintCols) Ribbon.paintCols();
    const rs = $("#rbSize"); if(rs) rs.value = PAGE_SIZES.some(p => p[0] === S.size && p[2] === S.w && p[3] === S.h) ? S.size : "custom";
  }
  P.paint = paint;
  P.focus = id => {
    if(!Prefs.get("panel", true)){ Prefs.set("panel", true); $("#vPanel").checked = true; $("#main").classList.remove("nopanel"); }
    const sec = $('#panel [data-sec="' + id + '"]'); if(!sec) return;
    sec.classList.remove("shut");
    sec.scrollIntoView({ block: "start", behavior: "smooth" });
  };

  /* ---------- いま触っているもの ---------- */
  function ctxPara(){
    const b = Sel.blocks()[0];
    const tag = b ? (b.tagName === "BLOCKQUOTE" ? "quote" : b.tagName.toLowerCase()) : "p";
    const types = [["p", "本文"], ["h1", "章題"], ["h2", "節題"], ["h3", "小見出し"], ["quote", "引用"], ["ul", "箇条"], ["ol", "番号"]];
    const sel = h("select", {});
    types.forEach(([v, t]) => sel.appendChild(h("option", { value: v, text: t })));
    sel.value = types.some(t => t[0] === tag) ? tag : "p";
    sel.addEventListener("mousedown", () => Fmt.remember());
    sel.onchange = () => { const v = sel.value; Fmt.focusFlow(); if(v === "quote") Fmt.toggleQuote(); else if(v === "ul" || v === "ol") Fmt.toggleList(v); else Fmt.setBlock(v); };
    const al = Fmt.alignOf();
    const alb = h("div", { class: "segs" });
    [["", "標準"], ["l", "左"], ["c", "中央"], ["r", "右"], ["j", "両端"]].forEach(([v, t]) => {
      const x = h("button", { text: t, class: al === v ? "on" : "" });
      x.onmousedown = e => e.preventDefault(); x.onclick = () => { Fmt.align(v); refresh(); };
      alb.appendChild(x);
    });
    const sp = Fmt.spacingOf();
    const spb = h("div", { class: "segs" });
    [[-2, "詰"], [-1, "−"], [0, "標準"], [1, "＋"], [2, "広"], [3, "特大"]].forEach(([v, t]) => {
      const x = h("button", { text: t, class: sp === v ? "on" : "", title: "この段落の後ろの間" });
      x.onmousedown = e => e.preventDefault(); x.onclick = () => { Fmt.spacing(0, v); refresh(); };
      spb.appendChild(x);
    });
    return section("ctx-para", "この段落", [
      row("段落の型", sel),
      row("揃え", alb),
      row("後ろの間", spb),
      h("div", { class: "pbtns" },
        h("button", { class: "pbtn", text: "一字下げの有無", onmousedown: e => e.preventDefault(), onclick: () => Fmt.indent() }),
        h("button", { class: "pbtn", text: "頭文字", onmousedown: e => e.preventDefault(), onclick: () => Fmt.dropcap() }),
        h("button", { class: "pbtn gold", text: "ここで改丁", onmousedown: e => e.preventDefault(), onclick: () => Fmt.insertBreak() })),
      h("p", { class: "phint", html: "扉や章の頭は <b>改丁</b>（Ctrl+Enter）で始めると、前の丁で行が増えても押し出されません。丁の頭に押し出された空行は自動で畳みます。" })
    ]);
  }
  function ctxFig(f){
    const free = Figures.isFree(f), cs = Figures.cells(f), multi = cs.length > 1;
    const pl = Figures.placeOf(f);
    const plb = h("div", { class: "segs" });
    [["wrap-s", "左回込"], ["wrap-e", "右回込"], ["al-l", "左"], ["", "中央"], ["al-r", "右"], ["free", "自由"]].forEach(([v, t]) => {
      const x = h("button", { text: t, class: pl === v ? "on" : "" }); x.onmousedown = e => e.preventDefault();
      x.onclick = () => { Figures.setPlace(f, v); refresh(); }; plb.appendChild(x);
    });
    const w = h("input", { type: "range", min: 8, max: 100, step: 1, value: Math.round(Figures.widthOf(f)) });
    const wv = h("span", { class: "pval", text: Math.round(Figures.widthOf(f)) + "%" });
    let st = false;
    w.oninput = () => { if(!st){ Hist.commit(); st = true; } wv.textContent = w.value + "%"; Figures.setWidth(f, +w.value); };
    w.onchange = () => { st = false; Figures.checkPushed(f); };
    const look = h("select", {}); Figures.LOOKS.forEach(([v, t]) => look.appendChild(h("option", { value: v, text: t })));
    look.value = Figures.lookOf(f); look.onchange = () => Figures.setLook(f, look.value);
    const opa = h("input", { type: "range", min: .2, max: 1, step: .02, value: parseFloat(f.style.getPropertyValue("--fopa")) || 1 });
    opa.oninput = () => { f.style.setProperty("--fopa", opa.value); Hist.note(); };
    const cap = f.querySelector("figcaption");
    const capSize = h("div", { class: "segs" });
    [["fig--cap-s", "小"], ["", "中"], ["fig--cap-l", "大"]].forEach(([v, t]) => {
      const on = v ? f.classList.contains(v) : !(f.classList.contains("fig--cap-s") || f.classList.contains("fig--cap-l"));
      const x = h("button", { text: t, class: on ? "on" : "" }); x.onmousedown = e => e.preventDefault();
      x.onclick = () => { Hist.commit(); f.classList.remove("fig--cap-s", "fig--cap-l"); if(v) f.classList.add(v); Hist.note(); refresh(); Book.requestLayout(); };
      capSize.appendChild(x);
    });
    const capAl = h("div", { class: "segs" });
    [["", "中央"], ["cap-start", "行頭から"]].forEach(([v, t]) => {
      const on = v ? f.classList.contains(v) : !f.classList.contains("cap-start");
      const x = h("button", { text: t, class: on ? "on" : "" }); x.onmousedown = e => e.preventDefault();
      x.onclick = () => { Hist.commit(); f.classList.toggle("cap-start", !!v); Hist.note(); refresh(); };
      capAl.appendChild(x);
    });
    const items = [
      row("置き方", plb),
      row("幅", [w, wv]),
      row("見え方", look),
      row("濃さ", opa),
      sub("説明文"),
      h("div", { class: "pbtns" },
        h("button", { class: "pbtn" + (cap ? " gold" : ""), text: cap ? "説明文を外す" : "説明文をつける", onclick: () => { Figures.toggleCaption(f); refresh(); } }),
        h("button", { class: "pbtn" + (cap && f.dataset.no !== "off" ? " gold" : ""), text: (cap && f.dataset.no !== "off") ? "図番号を外す" : "図番号をつける", onclick: () => { Figures.toggleNumber(f); refresh(); } }))
    ];
    if(cap){ items.push(row("文字の大きさ", capSize), row("揃え", capAl)); }
    if(multi){
      items.push(sub("並べた " + cs.length + " 枚"),
        h("div", { class: "pbtns" },
          h("button", { class: "pbtn" + (f.classList.contains("fs-col") ? "" : " gold"), text: "横に並べる", onclick: () => { Hist.commit(); f.classList.remove("fs-col"); Hist.note(); Book.requestLayout(); refresh(); } }),
          h("button", { class: "pbtn" + (f.classList.contains("fs-col") ? " gold" : ""), text: "縦に積む", onclick: () => { Hist.commit(); f.classList.add("fs-col"); Hist.note(); Book.requestLayout(); refresh(); } }),
          h("button", { class: "pbtn" + (f.classList.contains("fs-lab") ? " gold" : ""), text: "(a)(b) を振る", onclick: () => { Hist.commit(); f.classList.toggle("fs-lab"); Figures.labelFig(f); Hist.note(); Book.requestLayout(); refresh(); } }),
          h("button", { class: "pbtn danger", text: "選んだ一枚を外す", onclick: () => { Figures.removePanel(f, Figures.selectedCell ? Figures.selectedCell() : 0); refresh(); } })));
    }
    if(free){
      const rot = h("input", { type: "range", min: -180, max: 180, step: 1, value: +f.dataset.frot || 0 });
      const rv = h("span", { class: "pval", text: (+f.dataset.frot || 0) + "°" });
      let rs = false;
      rot.oninput = () => { if(!rs){ Hist.commit(); rs = true; } rv.textContent = rot.value + "°"; Figures.setRot(f, +rot.value); Hist.note(); };
      rot.onchange = () => { rs = false; };
      items.push(sub("自由配置"), row("回転", [rot, rv]),
        h("div", { class: "pbtns" },
          h("button", { class: "pbtn", text: f.parentNode === Book.freeBack ? "文字より前へ" : "文字の後ろへ", onclick: () => { Figures.setLayer(f, f.parentNode !== Book.freeBack); refresh(); } }),
          h("button", { class: "pbtn", text: "本文の流れへ戻す", onclick: () => { Figures.setPlace(f, ""); refresh(); } })),
        h("p", { class: "phint", text: "矢印キーで 1px、Shift＋矢印で 10px 動きます。背面の図は Alt＋クリックで選べます。" }));
    }
    items.push(sub("画像"), h("div", { class: "pbtns" },
      h("button", { class: "pbtn", text: "差し替える", onclick: () => Figures.pickFiles(fs => Figures.replaceImage(f, fs[0], 0)) }),
      h("button", { class: "pbtn", text: "隣に並べる", onclick: () => Figures.pickFiles(fs => Figures.addPanels(f, fs), true) }),
      h("button", { class: "pbtn danger", text: "削除", onclick: () => Figures.remove(f) })));
    return section("ctx-fig", multi ? "挿絵（" + cs.length + " 枚組）" : "挿絵", items);
  }
  function ctxTable(t){
    const styleSel = h("select", {}); Tables.STYLES.forEach(([v, n]) => styleSel.appendChild(h("option", { value: v, text: n })));
    styleSel.value = Tables.styleOf(t); styleSel.onchange = () => Tables.setStyle(styleSel.value);
    const b = (t_, fn, cls) => h("button", { class: "pbtn" + (cls ? " " + cls : ""), text: t_, onmousedown: e => e.preventDefault(), onclick: () => { fn(); setTimeout(refresh, 0); } });
    return section("ctx-tbl", "表", [
      h("div", { class: "pbtns" }, b("上に行", () => Tables.addRow(false)), b("下に行", () => Tables.addRow(true)), b("行を消す", Tables.delRow, "danger")),
      h("div", { class: "pbtns", style: "margin-top:5px" }, b("左に列", () => Tables.addCol(false)), b("右に列", () => Tables.addCol(true)), b("列を消す", Tables.delCol, "danger")),
      sub("形"),
      row("罫", styleSel),
      h("div", { class: "pbtns" },
        b(t.tHead ? "見出し行をやめる" : "1行目を見出しに", () => Tables.setHead(!t.tHead)),
        b("小さな字", () => Tables.toggle("tbl--sm"), t.classList.contains("tbl--sm") ? "gold" : ""),
        b("幅を中身に合わせる", () => Tables.toggle("tbl--auto"), t.classList.contains("tbl--auto") ? "gold" : "")),
      sub("この列の揃え"),
      h("div", { class: "pbtns" }, b("左", () => Tables.setAlign("")), b("中央", () => Tables.setAlign("c")), b("右", () => Tables.setAlign("r"))),
      h("div", { class: "pbtns", style: "margin-top:8px" }, b("表を削除", Tables.remove, "danger")),
      h("p", { class: "phint", text: "Tab で次の升目、最後の升目で Tab を押すと行が増えます。Ctrl+Enter で表の外へ。丁をまたぐ表は、見出し行が次の丁にも出ます。" })
    ]);
  }
  /* 置きものを選んでいるとき：その設定を欄の先頭に */
  function ctxObj(f){
    const o = Objs.byId(f.dataset.oid); if(!o) return null;
    const slider = (min, max, step, val, fmt, apply) => {
      const inp = h("input", { type: "range", min, max, step, value: val });
      const v = h("span", { class: "pval", text: fmt(val) });
      let st = false;
      inp.oninput = () => { if(!st){ Hist.commit(); st = true; } v.textContent = fmt(+inp.value); Objs.tweak(o, x => apply(x, +inp.value)); };
      inp.onchange = () => { st = false; Hist.note(); Bus.emit("objs"); };
      return [inp, v];
    };
    const pages = h("div", { class: "segs" });
    Objs.PAGES_LABEL.forEach(([v, t]) => {
      const x = h("button", { text: t.replace("の丁", "").replace("この丁だけ", "この丁"), class: (o.pages || "this") === v ? "on" : "" });
      x.onclick = () => { Objs.change(o, y => { y.pages = v; if(v === "this") y.page = +f.dataset.p || 0; }); refresh(); };
      pages.appendChild(x);
    });
    const layer = h("div", { class: "segs" });
    [["back", "文字の後ろ"], ["front", "文字の前"]].forEach(([v, t]) => {
      const x = h("button", { text: t, class: (o.layer || "front") === v ? "on" : "" });
      x.onclick = () => { Objs.change(o, y => { y.layer = v; }); refresh(); };
      layer.appendChild(x);
    });
    const items = [row("出す丁", pages)];
    if(o.kind === "note") items.push(row("文字", h("button", { class: "pbtn wide", text: String(o.params.text || "").slice(0, 24), onclick: () => Objs.editNote(o) })));
    if(o.kind === "stamp"){
      const q = Objs.resolved(o.params.spec || {});
      items.push(row("文字", h("button", { class: "pbtn wide", text: (q.t || []).join(" ").replace(/\s+/g, " ") || "（なし）", onclick: () => Objs.editText(o) })),
        row("色", h("button", { class: "pbtn", text: "選ぶ…", style: { borderColor: q.c, color: q.c }, onclick: () => Objs.editColor(o) })),
        row("かすれ", slider(0, 2.5, .05, o.params.kasure == null ? 1 : o.params.kasure, v => Math.round(v * 100) + "%", (x, v) => { x.params.kasure = v; })),
        row("濃さ", slider(.2, 1, .02, o.params.alpha == null ? .8 : o.params.alpha, v => Math.round(v * 100) + "%", (x, v) => { x.params.alpha = v; })));
    }
    items.push(
      row("大きさ", slider(16, Math.max(400, Math.round(S.w)), 1, Math.round(o.size || 100), v => Math.round(v) + "px", (x, v) => { x.size = v; })),
      row("回転", slider(-180, 180, 1, Math.round(o.rot || 0), v => Math.round(v) + "°", (x, v) => { x.rot = v; })),
      row("重なり", layer),
      h("div", { class: "pbtns" },
        o.kind !== "svg" ? h("button", { class: "pbtn", text: "押し直す", title: "傾きとかすれだけを引き直す", onclick: () => { Objs.restamp(o.id); refresh(); } }) : null,
        h("button", { class: "pbtn", text: "複製", onclick: () => Objs.duplicate(o.id) }),
        h("button", { class: "pbtn danger", text: "削除", onclick: () => Objs.remove(o.id) })),
      h("p", { class: "phint", text: o.from === "theme" ? (o.touched ? "装丁が置いたものに手を入れました。装丁を替えても残ります。" : "装丁が置いたもの。装丁を替えると入れ替わります（動かしたり書き換えたりすると残ります）。") : "自分で置いたもの。装丁を替えても残ります。" }));
    return section("ctx-obj", Objs.labelOf(o), items);
  }
  function refresh(){
    const box = $("#ctxSec"); if(!box) return;
    const f = Figures.selected();
    let sec = null, key = "";
    if(f && f.dataset.oid){ sec = ctxObj(f); key = "obj"; }
    else if(f){ sec = ctxFig(f); key = "fig"; }
    else if(Tables.current()){ sec = ctxTable(Tables.current()); key = "tbl"; }
    else if(Sel.inFlow()){ sec = ctxPara(); key = "para"; }
    box.innerHTML = "";
    if(sec){ sec.classList.add("ctx"); box.appendChild(sec); }
    box.dataset.k = key;
  }
  P.refresh = debounce(refresh, 60);
  /* 欄のひとつを開いて見せる（手元バーの「欄…」など） */
  P.openSection = id => {
    const sec = document.querySelector('#panel .psec[data-sec="' + id + '"]'); if(!sec) return;
    sec.classList.remove("shut");
    if(document.querySelector("#main.nopanel")) Ribbon.run && Ribbon.run("togglePanel");
    sec.scrollIntoView({ block: "start", behavior: "smooth" });
  };
  P.refreshNow = refresh;
  function init(){
    build();
    Bus.on("style", paint);
    Bus.on("figure", P.refresh);
    Bus.on("format", P.refresh);
    Bus.on("loaded", () => { build(); refresh(); });
    let lastBlock = null, lastKind = "";
    document.addEventListener("selectionchange", () => {
      const b = Sel.inFlow() ? Sel.blocks()[0] : null;
      const kind = Figures.selected() ? "fig" : (Tables.current() ? "tbl" : (b ? "para" : ""));
      if(b !== lastBlock || kind !== lastKind){ lastBlock = b; lastKind = kind; P.refresh(); }
    });
  }
  P.init = init;
  return P;
})();

Object.assign(late, { FRAME_CHOICES, DROPCAP_CHOICES, DIV_CHOICES, Panel });

export { FRAME_CHOICES, DROPCAP_CHOICES, H1_CHOICES, H2_CHOICES, DIV_CHOICES, MARK_PRESETS, INKFX_CHOICES, STAMP_CHOICES, EDGE_CHOICES, Panel };
