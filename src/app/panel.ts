/* 右の欄。
   上：選んだものの設定。下：この原稿の装い（7 行。閉じていても、いまの値が 1 行で分かる）。
   行を押すと、その欄だけが開く。どの欄も 1 画面に収める */
import { icon } from "./icons.js";
import { DIV_CHOICES, DROPCAP_CHOICES, EDGE_CHOICES, FRAME_CHOICES, H1_CHOICES, H2_CHOICES, INKFX_CHOICES, MARK_PRESETS } from "./choices.js";
import { Shelf } from "./shelf.js";
import { Cmd, UI, el, type El } from "./ui.js";
import { $, Bus, Prefs, firstFont, fontAvail } from "../base/dom.js";
import { late } from "../base/late.js";
import { clamp, debounce, hexRgb, mix, rafOnce, rgbHex } from "../base/util.js";
import { Hist } from "../doc/history.js";
import { World } from "../doc/world.js";
import { Figures } from "../edit/figures.js";
import { Objs } from "../edit/objects.js";
import { Tables } from "../edit/tables.js";
import { Book } from "../layout/book.js";
import { Heads } from "../parts/heads.js";
import { PaperParts } from "../parts/paper_parts.js";
import { FONT_CHOICES_JP, FONT_CHOICES_LT, JP_TAIL, PAGE_SIZES, S, themeById, waysOf } from "../parts/themes.js";
import { Export } from "../render/export.js";
import { thingPicture } from "../render/live.js";
import { KIND_LABEL, kindOf } from "../render/looks.js";
import { CRESTS } from "../render/crest.js";

const q = $ as unknown as (s: string, r?: ParentNode) => any, B = Book as any, H = Hist as any, Fig = Figures as any, O = Objs as any, T = Tables as any, HD = Heads as any, PP = PaperParts as any, W = World as any, SH = Shelf as any, SS = S as any, bus = Bus as any, prefs = Prefs as any;
type V = string | number | boolean | null | undefined;
interface Row { label: string; el: El; paint(): void; show?: () => boolean; }
interface Page { id: string; title: string; now(): string; rows: Row[]; fine?: { title: string; rows: Row[] }; extra?: () => El | null; head?: () => El | null; }

/* ---------- 値を読む・書く ---------- */
const get = (k: string): any => { const [a, b] = k.split("."); return b ? (SS[a!] || {})[b] : SS[a!]; };
const restyle = debounce(() => { B.applyStyle({ soon: true }); Fig.relayoutFree(); H.note(); bus.emit("style"); }, 30) as () => void;
export function set(k: string, v: V){
  const [a, b] = k.split("."); if(b){ const o = Object.assign({}, SS[a!] || {}); if(v === "" || v == null || v === 0) delete o[b]; else o[b] = v; SS[a!] = o; } else SS[a!] = v;
  if(k === "prog.kind"){ if(v){ if(SS.prog.max == null) SS.prog.max = .85; if(SS.prog.from == null) SS.prog.from = 1; } else SS.prog = null; }
  restyle(); soon();
}
const nm = (list: readonly (readonly [V, string])[], v: V) => { const x = list.find(c => String(c[0]) === String(v == null ? "" : v)); return x ? x[1] : ""; };
const pct = (v: number) => Math.round(v * 100) + "%", px = (v: number) => Math.round(v) + "px";

/* ---------- 行の部品 ---------- */
const rowEl = (label: string, ctl: Node | Node[], cls = "", title?: string) => el("div", { class: "row " + cls, title: title || null }, el("span", { text: label }), Array.isArray(ctl) ? el("div", {}, ...ctl) : ctl) as El;
const row = (label: string, ctl: Node | Node[], paint: () => void, show?: () => boolean, title?: string, cls?: string): Row => { const r: Row = { label, el: rowEl(label, ctl, cls, title), paint }; if(show) r.show = show; return r; };
export function slider(min: number, max: number, step: number, val: number, fmt: (v: number) => string, move: (v: number) => void, done?: () => void): { el: El; set(v: number): void } {
  const inp = el("input", { type: "range", min, max, step }), out = el("output"); let on = false; const show = (v: number) => { inp.value = String(v); inp.style.setProperty("--v", (clamp((v - min) / (max - min), 0, 1) * 100).toFixed(1) + "%"); out.textContent = fmt(v); };
  inp.addEventListener("input", () => { if(!on){ on = true; H.commit(); } const v = +inp.value; show(v); move(v); }); inp.addEventListener("change", () => { on = false; done?.(); }); show(val); return { el: el("div", { class: "sl" }, inp, out), set: show };
}
function range(k: string, label: string, min: number, max: number, step: number, fmt: (v: number) => string, def = 0, show?: () => boolean, title?: string): Row { const s = slider(min, max, step, get(k) == null ? def : +get(k), fmt, v => set(k, v)); return row(label, s.el, () => s.set(get(k) == null ? def : +get(k)), show, title); }
function select(label: string, list: () => [V, string][], cur: () => V, pick: (v: string) => void, show?: () => boolean, title?: string): Row {
  const s = el("select", { class: "sel" }) as HTMLSelectElement; let sig = ""; const paint = () => { const L = list(), k = JSON.stringify(L), v = String(cur() == null ? "" : cur()); if(k !== sig){ sig = k; s.replaceChildren(...L.map(([a, t]) => el("option", { value: String(a == null ? "" : a), text: t }))); } s.value = v; };
  s.addEventListener("change", () => { H.commit(); pick(s.value); }); paint(); return row(label, s, paint, show, title);
}
const choose = (k: string, label: string, list: [V, string][], cast?: (v: string) => V, show?: () => boolean, title?: string) => select(label, () => list, () => get(k), v => set(k, cast ? cast(v) : v), show, title);
function seg(label: string, list: [V, string][], cur: () => V, pick: (v: any) => void, show?: () => boolean): Row { const b = el("div", { class: "seg" }), paint = () => { const v = String(cur()); for(const x of b.children as any) x.classList.toggle("on", x.dataset.v === v); }; list.forEach(([v, t]) => b.append(el("button", { "data-v": String(v), text: t, onclick: () => { H.commit(); pick(v); paint(); } }))); paint(); return row(label, b, paint, show); }
function toggle(label: string, cur: () => boolean, pick: (v: boolean) => void, show?: () => boolean, words: [string, string] = ["する", "しない"]): Row { const i = el("input", { type: "checkbox" }) as HTMLInputElement, t = el("span"), paint = () => { i.checked = cur(); t.textContent = i.checked ? words[0] : words[1]; }; i.addEventListener("change", () => { H.commit(); pick(i.checked); paint(); }); paint(); return row(label, el("label", { class: "tog" }, i, t), paint, show); }
function text(label: string, cur: () => string, pick: (v: string) => void, ph = "", show?: () => boolean): Row { const i = el("input", { type: "text", class: "inp", placeholder: ph, spellcheck: "false" }) as HTMLInputElement, paint = () => { if(document.activeElement !== i) i.value = cur(); }; i.addEventListener("change", () => { H.commit(); pick(i.value); }); paint(); return row(label, i, paint, show); }
function number(k: string, label: string, min: number, max: number, def: number, after: string): Row { const i = el("input", { type: "number", class: "inp", min, max, step: 1 }) as HTMLInputElement, paint = () => { i.value = String(get(k) == null ? def : get(k)); }; i.addEventListener("change", () => { H.commit(); set(k, clamp(Math.round(+i.value || 0), min, max)); paint(); }); paint(); return row(label, [i, el("span", { class: "lbl", text: after })], paint); }
function colorRow(label: string, cur: () => string, pick: (v: string) => void, show?: () => boolean): Row { const c = el("input", { type: "color", title: label }) as HTMLInputElement, t = el("input", { type: "text", class: "inp", spellcheck: "false", maxlength: 24, title: "色の番号（#rrggbb）" }) as HTMLInputElement; let on = false; const paint = () => { const v = cur(); c.value = (rgbHex as any)(hexRgb(v)); if(document.activeElement !== t) t.value = v; }; c.addEventListener("input", () => { if(!on){ on = true; H.commit(); } t.value = c.value; pick(c.value); }); c.addEventListener("change", () => { on = false; }); t.addEventListener("change", () => { H.commit(); pick(t.value.trim()); paint(); }); paint(); return row(label, el("div", { class: "colr" }, c, t), paint, show); }
const COLOR_DEF: Record<string, () => string> = { "paper.tint": () => mix((SS.paper || {}).base || "#e7dab9", "#7a5a2a", .35), glow: () => SS.accent || "#b48cff" };
const color = (k: string, label: string, show?: () => boolean) => colorRow(label, () => get(k) || (COLOR_DEF[k] ? COLOR_DEF[k]!() : "#000000"), v => set(k, v), show);
function pick(label: string, cur: () => string, open: (b: El) => void, show?: () => boolean): Row { const s = el("span"), b = el("button", { class: "pick" }, s) as El; b.insertAdjacentHTML("beforeend", icon("chevR", 16)); b.addEventListener("click", () => open(b)); const paint = () => { s.textContent = cur() || "なし"; }; paint(); return row(label, b, paint, show); }
const famOf = (stack: string) => (stack || "").split(",")[0]!.replace(/"/g, "").trim();
function font(k: string, label: string, list: [string, string][], same: boolean): Row {
  const has = (f: string) => fontAvail(f) || /Yu Mincho|Palatino/.test(f), s = el("select", { class: "sel" }) as HTMLSelectElement, note = el("div", { class: "hint", style: { margin: "4px 0 0" } }); let sig = "";
  const paint = () => { const cur = get(k) || "", L = (same ? [["本文と同じ", ""] as [string, string]] : []).concat(list), x = L.map(([t, st]): [string, string] => [st, t + (st && !has(famOf(st)) ? "（入っていない）" : "")]); if(cur && !L.some(y => y[1] === cur)) x.push([cur, famOf(cur)]); const g = JSON.stringify(x); if(g !== sig){ sig = g; s.replaceChildren(...x.map(([v, t]) => el("option", { value: v, text: t }))); } s.value = cur; const want = famOf(cur || (same ? SS.jp : "")), used = firstFont(cur || (same ? SS.jp : "")); note.className = "hint bad"; note.textContent = want && want !== used ? "入っていないので「" + used + "」で出ています" : ""; note.style.display = note.textContent ? "" : "none"; };
  s.addEventListener("change", () => { H.commit(); set(k, s.value); paint(); }); paint(); return row(label, [s, note], paint);
}

/* ---------- 紙 ---------- */
const P01 = (k: string, l: string, title?: string) => range("paper." + k, l, 0, 1, .01, pct, 0, undefined, title), zai = () => kindOf(SS.paper || {}), isDone = (id: string) => { const v = (SS.paper || {})[id]; return v != null && v !== 0 && v !== ""; };
const partsOn = () => (PP.entries("pattern") as any[]).concat(PP.entries("damage")).filter(e => isDone(e.id) && !["mottle", "burn", "fox", "grain", "fibers", "laid", "gloss", "wear", "watermark"].includes(e.id));
const AGE = (v: number) => v < .25 ? "新品" : v < .75 ? "新しめ" : v < 1.25 ? "そのまま" : v < 1.75 ? "古びた" : "朽ちかけ";
const paperPage: Page = { id: "paper", title: "紙", now: () => [KIND_LABEL[zai()], (SS.paper || {}).burn ? "焼け " + pct(SS.paper.burn) : "", nm(EDGE_CHOICES, (SS.paper || {}).edge || "clean").replace(/（.*/, "")].filter(Boolean).join("、"),
  head: () => el("button", { class: "b", text: "漉き直す", title: "同じ紙質のまま、しみや焼けの出方を変える", style: { marginLeft: "auto" }, onclick: () => Cmd.run("reseed") }),
  rows: [
    select("素材", () => [["", "装丁どおり（" + KIND_LABEL[kindOf({ ...(SS.paper || {}), zai: undefined })] + "）"], ...Object.entries(KIND_LABEL)], () => (SS.paper || {}).zai || "", v => set("paper.zai", v)), color("paper.base", "地の色"),
    range("tsuyosa", "質感の強さ", 0, 1.5, .05, pct, 1, undefined, "紙のでこぼこ・金や墨の照り・影の強さを、まとめて変える"), P01("burn", "焼け"), P01("fox", "しみ"), P01("mottle", "まだら"), choose("paper.edge", "ふちの形", EDGE_CHOICES),
    pick("模様と傷み", () => partsOn().map(e => e.label).join("、"), () => go("parts"))
  ], fine: { title: "紙の細かい設定", rows: [
    P01("grain", "肌理"), range("age", "経年", 0, 2, .05, AGE, 1), color("paper.tint", "まだらの色"), P01("fibers", "繊維"), P01("laid", "簀の目"), P01("gloss", "艶"), range("paper.wear", "擦れ（字も）", 0, .5, .01, pct), choose("paper.watermark", "透かし", [["", "なし"], ["crest", "紋章"], ["crown", "王冠と月桂樹"], ["compass", "羅針図"], ["rune", "魔紋"]]),
    choose("prog.kind", "丁ごとの演出", [["", "なし"], ["ink", "黒い染みが広がる"], ["water", "水に濡れていく"], ["burn", "焼け焦げていく"], ["frost", "凍りついていく"]]), range("prog.max", "最後の濃さ", .1, 1, .05, pct, .85, () => !!(SS.prog && SS.prog.kind)), range("prog.from", "始まる丁", 1, 40, 1, v => v + " 丁目", 1, () => !!(SS.prog && SS.prog.kind))
  ] } };
/* 模様と傷み：入っているものを札で並べ、押すと濃さと色のつまみが出る */
let partId = "";
const partsPage: Page = { id: "parts", title: "模様と傷み", now: () => "", rows: [], extra(){
  const L = partsOn(), box = el("div"), e = L.find(x => x.id === partId) || L[0]; partId = e ? e.id : "";
  box.append(el("div", { class: "btns" }, el("button", { class: "b", onclick: (ev: Event) => SH.paperPart(ev.currentTarget, "pattern") }, "模様を足す"), el("button", { class: "b", onclick: (ev: Event) => SH.paperPart(ev.currentTarget, "damage") }, "傷みを足す")));
  if(!L.length){ box.append(el("p", { class: "hint", text: "模様と傷みは、まだ入っていません。" })); return box; }
  box.append(el("div", { class: "chips" }, ...L.map(x => el("button", { class: "chip" + (x.id === partId ? " on" : ""), text: x.label, onclick: () => { partId = x.id; render(); } }))));
  if(e){ const v = SS.paper[e.id]; if(typeof v === "number") box.append(rowEl("濃さ", slider(0, 1, .01, v, pct, n => set("paper." + e.id, n || .01)).el)); if(e.color) box.append(colorRow("色", () => (SS.paper || {})[e.color] || "#808080", c => set("paper." + e.color, c)).el); box.append(el("div", { class: "btns" }, el("button", { class: "b danger", text: "「" + e.label + "」を外す", onclick: () => { H.commit(); const p = { ...SS.paper }; delete p[e.id]; SS.paper = p; partId = ""; (Export as any).clearCache(); restyle(); render(); } }))); }
  return box;
} };

/* ---------- 枠と頭書き ---------- */
const FR = FRAME_CHOICES.concat([["ringiRule", "稟議の罫"], ["noticeFrame", "告示の枠"], ["treatyFrame", "条約の枠"]]);
const headNow = (w: "head" | "foot") => { const st = SS[w], d = st && st.id && (w === "foot" ? HD.FOOT : HD.HEAD)[st.id]; return d ? d.label as string : ""; };
const change = (fn: () => void) => { H.commit(); fn(); B.applyStyle({ textures: false }); H.note(); bus.emit("style"); bus.emit("head"); soon(); };
const hasH = () => !!(SS.head && SS.head.id), hasF = () => !!(SS.foot && SS.foot.id);
const framePage: Page = { id: "frame", title: "枠と頭書き", now: () => [nm(FR, SS.frame) || "枠なし", headNow("head") ? "頭 " + headNow("head") : "", headNow("foot") ? "脚 " + headNow("foot") : ""].filter(Boolean).join("、"), rows: [
  pick("枠", () => nm(FR, SS.frame), b => SH.frame(b)), seg("枠を出す丁", [["all", "すべて"], ["first", "最初"], ["notfirst", "最初以外"]], () => SS.framePages || "all", v => change(() => { SS.framePages = v; })),
  pick("頭書き", () => headNow("head"), b => SH.head(b, "head")), seg("出す丁", [["first", "最初"], ["all", "すべて"], ["none", "出さない"]], () => (SS.head && SS.head.pages) || "first", v => change(() => { SS.head = { ...SS.head, pages: v }; }), hasH), seg("2 丁目から", [["0", "頭なし"], ["1", "続きの頭"]], () => SS.head && SS.head.cont ? "1" : "0", v => change(() => { SS.head = { ...SS.head, cont: v === "1" }; }), () => hasH() && (SS.head.pages || "first") === "first"),
  pick("脚", () => headNow("foot"), b => SH.head(b, "foot")), seg("脚を出す丁", [["last", "最後"], ["all", "すべて"], ["none", "出さない"]], () => (SS.foot && SS.foot.pages) || "last", v => change(() => { SS.foot = { ...SS.foot, pages: v }; }), hasF),
  select("名前の字", () => [["", "ふつうの字"], ['"Yuji Syuku","Yuji Boku","HG正楷書体-PRO","HGS行書体",cursive', "筆の字"], ['"Zen Kurenaido","Klee One","UD デジタル 教科書体 N-R",cursive', "ペンの字"]], () => SS.handFont || "", v => change(() => { SS.handFont = v; }), () => hasF() && /^(sign|treaty)$/.test(SS.foot.id))
], extra: () => (hasH() || hasF() ? el("button", { class: "shut one", html: "欄の中身<span>" + "紙の上の欄を押しても書けます" + "</span>" + icon("chevR", 18), onclick: () => go("fields") }) : null) || legacyBtn() };
const legacyBtn = () => SS.autoInset === false || SS.legacy ? el("div", {}, el("p", { class: "hint", text: "前の版の原稿なので、余白は保存された値のままです。" }), el("div", { class: "btns" }, el("button", { class: "b gold", text: "新しい組み方に直す", title: "頭書きは最初の丁だけ、判は種類ごとの丁、余白は自動に（Ctrl+Z で戻せます）", onclick: modernize }))) : null;
const fieldsPage: Page = { id: "fields", title: "欄の中身", now: () => "", rows: [], extra(){
  const box = el("div");
  for(const w of ["head", "foot"] as const){ const st = SS[w], def = st && st.id && (w === "foot" ? HD.FOOT : HD.HEAD)[st.id]; if(!def) continue; const A = HD.fieldsAPI(def, st); box.append(el("div", { class: "sub", text: (w === "foot" ? "脚：" : "頭書き：") + def.label }));
    for(const f of def.fields){ const on = el("input", { type: "checkbox", title: "この欄を出す" }) as HTMLInputElement; on.checked = A.on(f.name); on.addEventListener("change", () => change(() => { st.off = { ...st.off, [f.name]: !on.checked }; })); const tg = el("label", { class: "tog", style: { minHeight: "44px" } }, on);
      if(f.kind === "grid"){ const cells = st.grid || f.cells, s = el("select", { class: "sel" }, ...[3, 4, 5, 6, 7, 8].map(k => el("option", { value: k, text: k + " 升", selected: k === cells.length }))) as HTMLSelectElement; s.addEventListener("change", () => change(() => { const base = cells.map((c: object) => ({ ...c })), k = +s.value; while(base.length < k) base.splice(Math.max(0, base.length - 1), 0, { t: "係", m: "" }); st.grid = base.slice(0, k); })); box.append(rowEl(f.label, el("div", { style: { display: "grid", gridTemplateColumns: "50px 1fr", gap: "8px" } }, tg, s))); continue; }
      const i = el("input", { type: "text", class: "inp", placeholder: W.fill(f.def || "") || "（空）" }) as HTMLInputElement; i.value = A.raw(f.name) != null ? A.raw(f.name) : ""; i.addEventListener("change", () => change(() => { st.fields = { ...st.fields }; if(i.value === "") delete st.fields[f.name]; else st.fields[f.name] = i.value; })); box.append(rowEl(String(A.label(f.name) || f.label).replace(/\s+/g, ""), el("div", { style: { display: "grid", gridTemplateColumns: "50px 1fr", gap: "8px" } }, tg, i))); } }
  if(!box.childElementCount) box.append(el("p", { class: "hint", text: "頭書きも脚も付いていません。「枠と頭書き」で選ぶと、文書番号・宛名・署名などの欄がここに並びます。" }));
  return box;
} };
/* 前の版から移した原稿を、いまの組み方に直す（1 手で戻せる） */
function modernize(){
  H.commit(); delete SS.legacy; SS.autoInset = true;
  if(hasH()){ SS.head = { ...SS.head, pages: "first" }; const r = HD.head(SS); if(r && r.bottom != null && !B.recipeNeedsGeo(SS.paper || {})){ SS.head.gap = Math.round((SS.mt - r.bottom) * 100) / 100; SS.mt = Math.min(SS.mt, Math.min(SS.mx, SS.mb)); } }
  if(hasF()) SS.foot = { ...SS.foot, pages: "last" }; O.modernize(); B.applyStyle({ textures: false }); O.sync(); H.note(); bus.emit("style"); UI.toast("新しい組み方に直しました　Ctrl+Z で戻せます");
}

/* ---------- 字 ---------- */
const typePage: Page = { id: "type", title: "字", now: () => [String((FONT_CHOICES_JP as [string, string][]).find(x => x[1] === SS.jp)?.[0] || famOf(SS.jp)).replace(/（.*/, ""), SS.fs, "行 " + (+SS.lh).toFixed(1)].join(" "), rows: [
  font("jp", "和文の字", FONT_CHOICES_JP as [string, string][], false), range("fs", "大きさ", 10, 30, .5, v => v.toFixed(1)), range("lh", "行の高さ", 1.3, 3, .05, v => v.toFixed(2)), range("ls", "字間", -.05, .3, .01, v => v.toFixed(2)), range("pgap", "段落の間", 0, 1.5, .05, v => v.toFixed(2) + "字", .35), toggle("一字下げ", () => SS.indent !== false, v => set("indent", v)), color("ink", "墨の色"), choose("inkfx", "墨の乗り", INKFX_CHOICES)
], fine: { title: "字の細かい設定", rows: [
  font("lt", "欧文と頭文字", FONT_CHOICES_LT as [string, string][], false), font("fh", "見出しの字", (FONT_CHOICES_JP as [string, string][]).concat(FONT_CHOICES_LT as [string, string][]), true), text("名前で指定", () => "", n => { n = n.trim().replace(/"/g, ""); if(!n) return; set("jp", '"' + n + '",' + JP_TAIL); UI.toast(fontAvail(n) ? "「" + n + "」を使います" : "「" + n + "」が見つかりません（名前を確かめてください）"); }, "入れた字体の名前"),
  color("rubric", "朱の色"), color("accent", "飾りの色"), color("frameC", "枠の色"), choose("hdfx", "見出しの効果", [["", "なし"], ["gold", "金箔"], ["glow", "光"]]), color("glow", "光の色", () => SS.inkfx === "glow" || SS.hdfx === "glow" || SS.dropcap === "glow")
] } };

/* ---------- 飾り・版面・丁付と柱 ---------- */
const marks: Row = (() => { const b = el("div", { class: "prev8" }), paint = () => { for(const x of b.children as any) x.classList.toggle("on", (SS.h2mark || "") === x.dataset.v); }; for(const m of MARK_PRESETS) b.append(el("button", { "data-v": m, text: m || "無", title: m || "なし", onclick: () => { H.commit(); set("h2mark", m); paint(); } })); return row("節題の印", b, paint, undefined, undefined, "tall"); })();
const decoPage: Page = { id: "deco", title: "飾り", now: () => ["章題 " + nm(H1_CHOICES, SS.h1s).replace(/（.*/, ""), "罫 " + nm(DIV_CHOICES, SS.divider), "頭文字 " + nm(DROPCAP_CHOICES, SS.dropcap)].join("、"), rows: [
  pick("飾り罫", () => nm(DIV_CHOICES, SS.divider), b => SH.divider(b)), pick("頭文字", () => nm(DROPCAP_CHOICES, SS.dropcap), b => SH.dropcap(b)), choose("h1s", "章題の形", H1_CHOICES), choose("h2s", "節題の形", H2_CHOICES), choose("h3num", "小見出し番号", [["", "なし"], ["paren", "(1) (2) (3)"], ["kana", "ア イ ウ"]]), marks, text("箇条の印", () => SS.bullet || "", v => set("bullet", v), "◆"), text("図番号の頭", () => SS.figPrefix || "", v => set("figPrefix", v), "図")
] };
export function setSize(key: string){
  if(key === "custom"){ void UI.prompt("紙の大きさ（幅×高さ、px）", SS.w + "×" + SS.h, { hint: "例：620×877。書き出しは、この大きさに倍率を掛けた画素数になります。" }).then(v => { const m = v && v.match(/(\d+)\D+(\d+)/); if(!m){ render(); return; } H.commit(); SS.w = clamp(+m[1]!, 280, 2400); SS.h = clamp(+m[2]!, 280, 3000); SS.size = "custom"; restyle(); }); return; }
  const p = (PAGE_SIZES as [string, string, number, number][]).find(x => x[0] === key); if(!p) return; H.commit(); SS.size = key; SS.w = p[2]; SS.h = p[3]; restyle();
}
const sizeNow = () => (PAGE_SIZES as [string, string, number, number][]).some(p => p[0] === SS.size && p[2] === SS.w && p[3] === SS.h) ? SS.size : "custom", two = () => SS.cols > 1 && SS.dir !== "v";
const insets = () => { try{ const M = B.insetsFor(SS), p: string[] = []; if(SS.autoInset === false) return "前の版の原稿なので、決めた余白のままです。"; if(M.frameT || M.frameB || M.frameX) p.push("枠の分"); if(M.headH) p.push("頭書きの分"); if(M.footH) p.push("脚の分"); return p.length ? "いまの装いでは、" + p.join("と") + "を足した大きいほうが使われます（上 " + Math.round(M.mt) + "・下 " + Math.round(M.mb) + "・左右 " + Math.round(M.mx) + "）。" : ""; }catch(e){ return ""; } };
const pagePage: Page = { id: "page", title: "版面", now: () => [(PAGE_SIZES as [string, string][]).find(p => p[0] === sizeNow())?.[1] || SS.w + "×" + SS.h, SS.dir === "v" ? "縦書き" : (SS.cols || 1) + "段"].join("、"), rows: [
  select("判型", () => (PAGE_SIZES as [string, string, number, number][]).map(([k, n, w, h]): [string, string] => [k, n + "（" + w + "×" + h + "）"]).concat([["custom", "自由な大きさ…"]]), sizeNow, setSize), seg("組方向", [["h", "横書き"], ["v", "縦書き"]], () => SS.dir || "h", v => set("dir", v)), seg("段組", [[1, "1 段"], [2, "2 段"]], () => SS.cols || 1, v => set("cols", +v), () => SS.dir !== "v"), range("colgap", "段の間", .8, 4, .1, v => v.toFixed(1) + "字", 1.8, two), toggle("段の間の罫", () => !!SS.colrule, v => set("colrule", v), two, ["引く", "引かない"]),
  range("mx", "余白 左右", 20, 150, 1, px), range("mt", "余白 上", 20, 160, 1, px), range("mb", "余白 下", 20, 160, 1, px), seg("綴じ", [["left", "左綴じ"], ["right", "右綴じ"]], () => SS.bind || "left", v => set("bind", v)), range("gutter", "綴じの影", 0, 1, .05, pct, .3)
], extra: () => { const t = insets(); return t ? el("p", { class: "hint", text: t }) : null; } };
const FOL: [string, string][] = [["roman", "ローマ数字（iv）"], ["arabic", "算用数字（4）"], ["kanji", "漢数字（四）"], ["none", "付けない"]], RUN: [string, string][] = [["none", "なし"], ["title", "書名"], ["chapter", "章題（その丁の章）"]];
const folioPage: Page = { id: "folio", title: "丁付と柱", now: () => [SS.folio === "none" ? "付けない" : nm(FOL, SS.folio).replace(/（.*/, ""), SS.runhead && SS.runhead !== "none" ? "柱 " + nm(RUN, SS.runhead).replace(/（.*/, "") : ""].filter(Boolean).join("、"), rows: [
  choose("folio", "丁付の数字", FOL), choose("folioDeco", "飾り", [["plain", "なし"], ["dots", "· 4 ·"], ["dashes", "— 4 —"], ["brackets", "[ 4 ]"], ["kakko", "〔四〕"], ["stars", "✦ 4 ✦"], ["leaves", "❧ 4 ☙"]]), number("folioStart", "1 丁目の数", 0, 9999, 1, "から数える"), number("folioSkip", "付けない丁", 0, 99, 0, "最初の何丁"), choose("folioPos", "位置", [["bc", "下の中央"], ["bo", "下の小口側"], ["tc", "上の中央"], ["to", "上の小口側"]]), choose("runhead", "柱", RUN), text("書名", () => SS.title || "", v => set("title", v), "空なら最初の章題", () => SS.runhead === "title")
] };

/* ---------- 置きもの ---------- */
const pic = (o: any, size: number) => { const i = el("img", { alt: "", class: "pic" }) as HTMLImageElement; thingPicture(o, size).then(u => { i.src = u; }, () => { i.src = O.thumbOf(o, size); }); return i; };
const PAGES: [string, string][] = [["this", "この丁"], ["all", "すべて"], ["first", "最初"], ["last", "最後"]];
const objsPage: Page = { id: "objs", title: "置きもの", now: () => { const m = new Map<string, number>(); for(const o of O.list()){ const n = o.kind === "stamp" ? "判" : String(O.labelOf(o)).replace(/「.*/, ""); m.set(n, (m.get(n) || 0) + 1); } return [...m].map(([k, v]) => k + " " + v).join("、") || "なし"; }, rows: [], extra(){
  const L = O.list() as any[]; if(!L.length) return el("p", { class: "hint", text: "まだ何も置いていません。上の「入れる」から、判・封蝋・印などを置けます。" });
  return el("div", { class: "olist" }, ...L.map(o => { const show = () => { const pg = O.pagesOf(o, B.n)[0]; B.scrollToPage(pg); const e = O.O.inst.get(o.id + ":" + pg); if(e){ view = null; Fig.select(e, { keepCaret: true }); } }, s = el("select", { class: "sel", title: "どの丁に出すか" }, ...PAGES.map(([v, t]) => el("option", { value: v, text: t, selected: (o.pages || "this") === v }))) as HTMLSelectElement; s.addEventListener("change", () => O.change(o, (x: any) => { x.pages = s.value; if(x.pages === "this") x.page = B.cur || 0; })); const im = pic(o, 88); im.className = ""; im.addEventListener("click", show); return el("div", { class: "oitem" }, im, el("button", { class: "on", text: O.labelOf(o), title: o.from === "theme" ? "装丁が置いたもの" : "自分で置いたもの", onclick: show }), s, el("button", { class: "b danger", title: "削除", html: icon("trash", 20), onclick: () => O.remove(o.id) })); }));
} };
const PAGESET: Page[] = [paperPage, framePage, typePage, decoPage, pagePage, folioPage, objsPage], HIDDEN: Page[] = [partsPage, fieldsPage], PARENT: Record<string, string> = { parts: "paper", fields: "frame" };

/* ---------- 選んだものの設定 ---------- */
const WAXC: [string, string, string][] = [["red", "#990e0f", "赤"], ["brown", "#5a2e14", "茶"], ["black", "#1c1717", "黒"], ["green", "#1f5a2c", "緑"], ["blue", "#17356e", "青"], ["purple", "#4c1a62", "紫"], ["gold", "#a87a1c", "金"]], RIBBON: [string, string][] = [["", "付けない"], ["#7a1a14", "赤の絹"], ["#1f3f8f", "藍の絹"], ["#2a5a34", "緑の絹"], ["#5a2a6a", "紫の絹"], ["#b8902e", "金の絹"], ["#d8a8b4", "桃の絹"], ["#2a2522", "黒の絹"], ["#e8dfc8", "生成りの絹"]];
let waxFine = false;
const isWax = (o: any) => (o.kind === "draw" && o.part === "waxseal") || (o.kind === "svg" && /^wax/.test(o.part));
function objSettings(f: El): El | null {
  const o = O.byId(f.dataset["oid"]); if(!o) return null; const tw = (min: number, max: number, step: number, val: number, fmt: (v: number) => string, fn: (x: any, v: number) => void) => slider(min, max, step, val, fmt, v => O.tweak(o, (x: any) => fn(x, v)), () => { H.note(); bus.emit("objs"); }).el, P = o.params, box = el("div"), im = pic(o, 72), add = (l: string, c: Node | Node[]) => box.append(rowEl(l, c)), ch = (fn: (x: any) => void) => { O.change(o, fn); render(); };
  const plain = isWax(o) ? "封蝋" : o.kind === "stamp" ? "判" : o.kind === "note" ? "書き込み" : O.labelOf(o); box.append(el("h2", {}, im, el("span", { class: "nm", text: plain }), el("small", { text: o.from === "theme" && !o.touched ? "装丁が置いたもの" : "" })));
  if(o.kind === "stamp"){ const t = (O.resolved(P.spec || {}).t || []) as string[]; add("文字", el("button", { class: "pick", html: "<span></span>" + icon("edit", 18), onclick: () => O.editText(o) })); box.querySelector(".row:last-child .pick span")!.textContent = t.join(" ").replace(/\s+/g, " ") || "（なし）"; const cur = String((P.spec || {}).c || "").toLowerCase(); add("色", el("div", { class: "sws" }, ...(O.INKS as [string, string][]).map(([c, l]) => el("button", { class: "sw" + (c.toLowerCase() === cur ? " on" : ""), title: l, style: { background: c }, onclick: () => ch(x => { x.params.spec.c = c; }) })))); add("かすれ", tw(0, 2.5, .05, P.kasure == null ? 1 : P.kasure, pct, (x, v) => { x.params.kasure = v; })); add("濃さ", tw(.2, 1, .02, P.alpha == null ? .8 : P.alpha, pct, (x, v) => { x.params.alpha = v; })); }
  else if(o.kind === "note"){ add("文字", el("button", { class: "pick", html: "<span></span>" + icon("edit", 18), onclick: () => O.editNote(o) })); box.querySelector(".row:last-child .pick span")!.textContent = String(P.text || "").replace(/\s+/g, " "); }
  else if(isWax(o)){
    const w = P.wax || {}, R = P.R || {}, d: Record<string, string> = { wax: "letter", waxStar: "star", waxRose: "rose", waxCrown: "crown" }, crest = w.crest || (o.kind === "svg" ? d[o.part] : R.crest) || "crown", set1 = (k: string, v: any) => ch(x => { x.params.wax = { ...(x.params.wax || {}), [k]: v }; });
    add("彫り", (() => { const s = el("select", { class: "sel" }, ...CRESTS.map(([v, t]) => el("option", { value: v, text: t, selected: v === crest }))) as HTMLSelectElement; s.addEventListener("change", () => set1("crest", s.value)); return s; })());
    if(crest === "letter") add("彫る字", (() => { const i = el("input", { type: "text", class: "inp", maxlength: 2 }) as HTMLInputElement; i.value = w.letter || (P.opt || {}).text || "G"; i.addEventListener("change", () => set1("letter", i.value || "G")); return i; })());
    add("銘", (() => { const i = el("input", { type: "text", class: "inp", placeholder: "（なし）", spellcheck: "false" }) as HTMLInputElement; i.value = w.legend != null ? w.legend : "SIGILLVM"; i.addEventListener("change", () => set1("legend", i.value)); return i; })());
    const cur = R.waxseal || (P.opt || {}).color || "red"; add("色", el("div", { class: "sws" }, ...WAXC.map(([v, c, t]) => el("button", { class: "sw" + (v === cur ? " on" : ""), title: t, style: { background: c }, onclick: () => ch(x => { x.params.R = { ...(x.params.R || {}), waxseal: v }; }) }))));
    add("大きさ", tw(24, 260, 1, Math.round(o.size || 100), v => String(Math.round(v)), (x, v) => { x.size = v; })); add("向き", tw(-180, 180, 1, Math.round(o.rot || 0), v => Math.round(v) + "°", (x, v) => { x.rot = v; }));
    add("リボン", (() => { const c = R.ribbon || "", L = c && !RIBBON.some(r => r[0].toLowerCase() === String(c).toLowerCase()) ? RIBBON.concat([[c, "いまの色"]]) : RIBBON, s = el("select", { class: "sel" }, ...L.map(([v, t]) => el("option", { value: v, text: t, selected: v.toLowerCase() === String(c).toLowerCase() }))) as HTMLSelectElement; s.addEventListener("change", () => ch(x => { const r = { ...(x.params.R || {}) }; if(s.value) r.ribbon = s.value; else delete r.ribbon; x.params.R = r; })); return s; })());
    const th = w.thick == null ? 1 : +w.thick, gl = w.gloss == null ? 1 : +w.gloss, word = (v: number) => v < .75 ? "ひかえめ" : v > 1.25 ? "つよい" : "ふつう";
    if(!waxFine) box.append(el("button", { class: "shut", html: "厚みとつや<span>" + (word(th) === word(gl) ? word(th) : "厚み " + word(th) + "、つや " + word(gl)) + "</span>" + icon("chevD", 18), onclick: () => { waxFine = true; render(); } })); else { add("厚み", tw(.3, 1.8, .05, th, pct, (x, v) => { x.params.wax = { ...(x.params.wax || {}), thick: v }; })); add("つや", tw(0, 1.8, .05, gl, pct, (x, v) => { x.params.wax = { ...(x.params.wax || {}), gloss: v }; })); }
    return box;
  } else { const ck = o.kind === "draw" ? O.DRAW_COLOR[o.part] : null; if(ck){ const cur = (P.R || {})[ck.key] || ck.def; add("色", (() => { const s = el("select", { class: "sel" }, ...ck.list.map(([v, l]: [string, string]) => el("option", { value: v, text: l, selected: v === cur }))) as HTMLSelectElement; s.addEventListener("change", () => ch(x => { x.params.R = { ...x.params.R, [ck.key]: s.value }; })); return s; })()); } }
  add("大きさ", tw(16, Math.max(400, Math.round(SS.w)), 1, Math.round(o.size || 100), v => String(Math.round(v)), (x, v) => { x.size = v; })); add("向き", tw(-180, 180, 1, Math.round(o.rot || 0), v => Math.round(v) + "°", (x, v) => { x.rot = v; })); return box;
}
function figSettings(f: El): El {
  const box = el("div"), add = (l: string, c: Node | Node[]) => box.append(rowEl(l, c)), cap = f.querySelector("figcaption"), cs = Fig.cells(f) as El[], cls = (c: string, on: boolean) => { H.commit(); f.classList.toggle(c, on); H.note(); B.requestLayout(); render(); }, segs = (L: [string, string, boolean, () => void][]) => el("div", { class: "seg" }, ...L.map(([, t, on, fn]) => el("button", { text: t, class: on ? "on" : "", onclick: fn })));
  box.append(el("h2", {}, el("span", { class: "nm", text: cs.length > 1 ? "挿絵（" + cs.length + " 枚組）" : "挿絵" }))); add("幅", slider(6, 100, 1, Math.round(Fig.widthOf(f)), v => Math.round(v) + "%", v => { Fig.setWidth(f, v); H.note(); }, () => Fig.checkPushed(f)).el);
  add("見え方", (() => { const s = el("select", { class: "sel" }, ...(Fig.LOOKS as [string, string][]).map(([v, t]) => el("option", { value: v, text: t, selected: v === Fig.lookOf(f) }))) as HTMLSelectElement; s.addEventListener("change", () => Fig.setLook(f, s.value)); return s; })()); add("濃さ", slider(.2, 1, .02, parseFloat(f.style.getPropertyValue("--fopa")) || 1, pct, v => { f.style.setProperty("--fopa", String(v)); H.note(); }).el);
  if(Fig.isFree(f)) add("向き", slider(-180, 180, 1, +(f.dataset["frot"] || 0), v => Math.round(v) + "°", v => { Fig.setRot(f, v); H.note(); }).el);
  if(cap){ const c = f.classList; add("説明文の字", segs([["s", "小", c.contains("fig--cap-s"), () => { H.commit(); c.remove("fig--cap-l"); cls("fig--cap-s", true); }], ["m", "中", !c.contains("fig--cap-s") && !c.contains("fig--cap-l"), () => { H.commit(); c.remove("fig--cap-l"); cls("fig--cap-s", false); }], ["l", "大", c.contains("fig--cap-l"), () => { H.commit(); c.remove("fig--cap-s"); cls("fig--cap-l", true); }]])); add("説明文の揃え", segs([["c", "中央", !c.contains("cap-start"), () => cls("cap-start", false)], ["s", "行の頭から", c.contains("cap-start"), () => cls("cap-start", true)]])); }
  if(cs.length > 1){ const c = f.classList; add("並べ方", segs([["h", "横に並べる", !c.contains("fs-col"), () => cls("fs-col", false)], ["v", "縦に積む", c.contains("fs-col"), () => cls("fs-col", true)]])); box.append(el("div", { class: "btns" }, el("button", { class: "b" + (c.contains("fs-lab") ? " gold" : ""), text: "(a)(b) を振る", onclick: () => { H.commit(); c.toggle("fs-lab"); Fig.labelFig(f); H.note(); B.requestLayout(); render(); } }), el("button", { class: "b danger", text: "選んだ一枚を外す", onclick: () => { Fig.removePanel(f, Fig.selectedCell()); render(); } }))); }
  return box;
}
function tableSettings(t: HTMLTableElement): El {
  const box = el("div"), sw = (l: string, on: boolean, fn: () => void, w: [string, string]) => box.append(toggle(l, () => on, () => { fn(); setTimeout(render, 0); }, undefined, w).el); box.append(el("h2", {}, el("span", { class: "nm", text: "表" })));
  sw("見出し行", !!t.tHead, () => T.setHead(!t.tHead), ["1 行目を見出しに", "なし"]); sw("字の大きさ", t.classList.contains("tbl--sm"), () => T.toggle("tbl--sm"), ["小さな字", "ふつう"]); sw("表の幅", t.classList.contains("tbl--auto"), () => T.toggle("tbl--auto"), ["中身に合わせる", "本文の幅いっぱい"]); box.append(el("div", { class: "btns" }, el("button", { class: "b danger", text: "表を削除", onclick: () => T.remove() })), el("p", { class: "hint", text: "Tab で次の升目へ。最後の升目で Tab を押すと行が増えます。Ctrl+Enter で表の外へ出ます。" })); return box;
}

/* ---------- 出す ---------- */
let view: { id: string; fine: boolean } | null = null, sig = "", hitLabel = "";
const all = () => PAGESET.concat(HIDDEN), pageOf = (id: string) => all().find(p => p.id === id)!;
export function go(id: string, fine = false, label = ""){ view = { id, fine }; hitLabel = label; if(!prefs.get("panel", true)){ prefs.set("panel", true); Cmd.view(); } render(); const p = q("#panel") as El; p.scrollTop = 0; if(label) p.querySelector(".row.hit")?.scrollIntoView({ block: "center" }); }
const selected = () => { const f = Fig.selected() as El | null; if(f) return f; return null; };
function put(rows: Row[], into: El){ for(const r of rows){ r.paint(); r.el.style.display = r.show && !r.show() ? "none" : ""; r.el.classList.toggle("hit", !!hitLabel && r.label === hitLabel); into.append(r.el); } }
export function render(){
  const p = q("#panel") as El | null; if(!p || !prefs.get("panel", true)) return; const f = selected(), t = f ? null : T.current() as HTMLTableElement | null, keep = p.scrollTop; sig = key(f, t); const out = el("div");
  if(view){
    const pg = pageOf(view.id), fine = view.fine && pg.fine, up = () => { hitLabel = ""; if(fine) view = { id: pg.id, fine: false }; else if(PARENT[pg.id]) view = { id: PARENT[pg.id]!, fine: false }; else view = null; render(); };
    out.append(el("h2", {}, el("button", { class: "b back", title: "戻る", html: icon("chevL", 21), onclick: up }, el("span", { text: fine ? pg.fine!.title : pg.title })), !fine && pg.head ? pg.head() : null)); put(fine ? pg.fine!.rows : pg.rows, out); const x = !fine && pg.extra ? pg.extra() : null; if(x) out.append(x);
    if(!fine && pg.fine) out.append(el("button", { class: "shut", style: { marginTop: "8px" }, html: "細かい設定<span>" + pg.fine.rows.length + " 個</span>" + icon("chevR", 18), onclick: () => { view = { id: pg.id, fine: true }; render(); (q("#panel") as El).scrollTop = 0; } }));
  } else {
    const s = f ? (f.dataset["oid"] ? objSettings(f) : figSettings(f)) : t ? tableSettings(t) : null; if(s) out.append(s);
    const th = themeById(SS.theme), way = SS.way && th ? ((waysOf as any)(th).find((w: [string, string]) => w[0] === SS.way) || [])[1] : "", name = th ? (th.group === "mix" ? "取り合わせ" : th.name) + (way ? "（" + way + "）" : "") : "自分で整えた装い", look = el("div", { class: "look" + (s ? "" : " first") }), h2 = el("h2", {}, el("span", { class: "nm", text: "この原稿の装い" }), el("small", { text: name, title: name }), el("button", { class: "b ic-only", title: "設定を名前で探す", html: icon("search", 21), style: { margin: "0 -8px 0 -4px" }, onclick: () => find() }));
    const rows = PAGESET.map(g => { const v = g.now(); return el("button", { class: "shut", html: g.title + "<span></span>" + icon("chevR", 18), title: v, onclick: () => go(g.id) }, null); }); rows.forEach((r, i) => { r.querySelector("span").textContent = PAGESET[i]!.now(); });
    // 窓の背が足りないときは、7 行を 1 行に畳む（字と押す所は縮めない）
    const room = p.clientHeight, tight = !!s && room > 0 && room < 46 + 48 * 8 + 24 + (s.childElementCount * 49); look.append(h2, ...(tight ? [el("button", { class: "shut", html: "欄を開く<span>紙、枠、字、飾り、版面、丁付、置きもの</span>" + icon("chevR", 18), onclick: (e: Event) => { UI.menu(e.currentTarget as El, PAGESET.map(g => ({ label: g.title, run: () => go(g.id) }))); } })] : rows)); out.append(look);
  }
  p.replaceChildren(...[...out.childNodes]); p.scrollTop = keep;
}
const key = (f: El | null, t: HTMLTableElement | null) => (view ? view.id + view.fine : "") + "|" + (f ? (f.dataset["oid"] || "fig" + f.className + !!f.querySelector("figcaption")) : t ? "t" + t.className + !!t.tHead : "");
/* 選んだものが変わったら、その設定を出す。同じなら、値だけ塗り直す */
function follow(){
  const f = selected(), t = f ? null : T.current() as HTMLTableElement | null, k = key(f, t); if(k === sig) return; const now = k.split("|")[1], was = sig.split("|")[1]; if(now && now !== was) view = null; render();
}
const busy = () => { const a = document.activeElement as El | null, p = q("#panel") as El; return !!a && p.contains(a) && /^(INPUT|SELECT)$/.test(a.tagName) && (a as HTMLInputElement).type !== "checkbox"; };
/* つまみや字を触っている最中は作り直さない（指の下から部品が消えないように） */
const soon = debounce(() => { if(busy()){ if(view){ const pg = pageOf(view.id), L = view.fine && pg.fine ? pg.fine.rows : pg.rows; for(const r of L){ if(!r.el.contains(document.activeElement)) r.paint(); r.el.style.display = r.show && !r.show() ? "none" : ""; } } return; } render(); }, 90) as () => void;

/* ---------- 設定を名前で探す ---------- */
const WORDS: Record<string, string> = { 素材: "羊皮紙 和紙 洋紙 革 石", しみ: "汚れ 狐色", 焼け: "日焼け ふち", 経年: "古さ", "余白 左右": "マージン", "丁付の数字": "ページ番号 ノンブル", 柱: "ヘッダー", 段組: "2段", 判型: "用紙 サイズ A5 A4", "墨の乗り": "にじみ 金泥 刻み", "一字下げ": "字下げ インデント", 和文の字: "フォント 字体 書体", 質感の強さ: "光 でこぼこ" };
function find(){
  const list = el("div", { style: { maxHeight: "420px", overflowY: "auto", width: "340px" } }), inp = el("input", { type: "text", class: "inp", placeholder: "例：焼け、余白、フォント" }) as HTMLInputElement, items = PAGESET.flatMap(p => [...p.rows.map(r => ({ p, r, fine: false })), ...(p.fine?.rows || []).map(r => ({ p, r, fine: true }))]).filter(x => x.r.label);
  const fill = () => { const w = inp.value.trim(); list.replaceChildren(...items.filter(x => !w || (x.r.label + " " + x.p.title + " " + (WORDS[x.r.label] || "")).includes(w)).slice(0, 60).map(x => el("button", { class: "mi", onclick: () => { UI.closePop(); go(x.p.id, x.fine, x.r.label); } }, el("span", { text: x.r.label }), el("kbd", { text: x.p.title })))); if(!list.childElementCount) list.append(el("p", { class: "hint", style: { padding: "0 12px" }, text: "見つかりません。" })); };
  inp.addEventListener("input", fill); fill(); UI.pop(q("#panel .look h2 .b, #panel h2 .b") || q("#panel"), el("div", { style: { padding: "4px" } }, inp, list), true); inp.focus();
}
export const Panel = {
  init(){ for(const ev of ["style", "loaded", "restored", "objs", "head", "world", "fonts"]) bus.on(ev, soon); bus.on("figure", rafOnce(follow)); document.addEventListener("selectionchange", rafOnce(follow)); bus.on("uiscale", soon); window.addEventListener("resize", soon); render(); }, focus: (id: string, sub = false) => go(id === "frame" && sub ? "fields" : id), openSection: (id: string) => go(id), set, setSize, render, pages: PAGESET, hidden: HIDDEN, close(){ view = null; render(); }, get view(){ return view; }
};
Object.assign(late, { Panel });
