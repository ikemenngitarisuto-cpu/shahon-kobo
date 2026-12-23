/* 上から 2 本目の帯：「入れる」と、いましている作業の道具。
   字を書いているとき・置きものを選んだとき・挿絵を選んだとき・表の中・頭書きの欄で、中身が入れ替わる */
import { icon } from "./icons.js";
import { Cmd, UI, el, type El, type Item } from "./ui.js";
import { $, Bus } from "../base/dom.js";
import { rafOnce } from "../base/util.js";
import { Hist, Sel } from "../doc/history.js";
import { Fmt } from "../edit/editing.js";
import { Figures } from "../edit/figures.js";
import { HeadEdit } from "../edit/headedit.js";
import { Objs } from "../edit/objects.js";
import { Tables } from "../edit/tables.js";
import { Book } from "../layout/book.js";
import { S } from "../parts/themes.js";
import { late } from "../base/late.js";

const q = $ as unknown as (s: string, r?: ParentNode) => any, B = Book as any, F = Fmt as any, Fig = Figures as any, O = Objs as any, T = Tables as any, H = Hist as any, HE = HeadEdit as any, Sl = Sel as any, SS = S as any, bus = Bus as any, L = late as any;

/* 帯のボタン。can：入りきらないときに名前をしまえるもの（アイコンがある） */
function btn(label: string, run: () => void, o: { ic?: string; cls?: string; title?: string; html?: string; key?: string } = {}): any {
  const b = el("button", { class: "b" + (o.ic ? " can" : "") + (o.cls ? " " + o.cls : ""), title: (o.title || label) + (o.key ? "（" + o.key + "）" : ""), html: o.ic ? icon(o.ic, 21) : "" }); b.append(o.html ? el("span", { html: o.html }) : el("span", { text: label })); b.addEventListener("click", () => { run(); sync(); }); return b;
}
const sep = () => el("i", { class: "sep" }), lbl = (t: string) => el("span", { class: "lbl", text: t }), grow = () => el("span", { class: "grow" });
const leave = () => btn("選ぶのをやめる", () => Fig.deselect(), { ic: "check" });

/* ---------- 字を書いているとき ---------- */
const BLOCKS: [string, string, string?][] = [["p", "本文", "Ctrl+Shift+N"], ["h1", "章題", "Ctrl+Alt+1"], ["h2", "節題", "Ctrl+Alt+2"], ["h3", "小見出し", "Ctrl+Alt+3"], ["quote", "引用"], ["ul", "箇条書き"], ["ol", "番号つき"]];
const SPACE = ["詰めて", "やや詰め", "標準", "やや広く", "広く", "とても広く"], ALIGN: [string, string, string][] = [["l", "左揃え", "alignL"], ["c", "中央揃え", "alignC"], ["r", "右揃え", "alignR"], ["j", "両端揃え", "alignJ"]];
let text: { box: El; sync: () => void } | null = null;
function textTools(){
  if(text) return text; const box = el("div", { style: { display: "contents" } }), need = (ok: unknown, m: string) => { if(!ok) UI.toast(m); };
  const block = UI.drop("本文", () => BLOCKS.map(([v, l, k]): Item => ({ label: l, on: tag() === v, ...(k ? { key: k } : {}), run: () => { if(v === "quote") F.toggleQuote(); else if(v === "ul" || v === "ol") F.toggleList(v); else F.setBlock(v); sync(); } })), { title: "段落の型" }); (block as El).style.minWidth = "128px"; (block as El).style.justifyContent = "space-between";
  const mark = (v: string, l: string, html?: string, t?: string) => { const b = btn(l, () => need(F.toggleSpan(v), "先に文字を選んでください"), { ...(html ? { html } : {}), title: t || l }); b.dataset["m"] = v; return b; };
  const bold = btn("太字", () => F.inline("bold"), { html: "<b>太字</b>", key: "Ctrl+B" }), ital = btn("斜体", () => F.inline("italic"), { html: "<i>斜体</i>", key: "Ctrl+I" }), und = btn("下線", () => F.inline("underline"), { html: "<u>下線</u>", key: "Ctrl+U" });
  const size = UI.drop("大きさ 100%", () => [{ label: "大きく", key: "Ctrl+]", keep: true, run: () => { need(F.stepSize(1), "大きさを変える文字を選んでください"); sync(); } }, { label: "小さく", key: "Ctrl+[", keep: true, run: () => { need(F.stepSize(-1), "大きさを変える文字を選んでください"); sync(); } }, { line: true }, ...(F.STEPS as number[]).map((z): Item => ({ label: Math.round(z * 100) + "%", on: Math.abs(F.currentRatio() - z) < .03, run: () => { need(F.setSize(z), "大きさを変える文字を選んでください"); sync(); } }))], { title: "選んだ文字の大きさ（段落に対する割合）" });
  const more = UI.drop("ほかの字", () => [{ label: "字間を広げる", on: marked("spaced"), run: () => need(F.toggleSpan("spaced"), "先に文字を選んでください") }, { label: "縦中横（縦書きのとき）", on: marked("tcy"), run: () => need(F.toggleSpan("tcy"), "先に文字を選んでください") }, { label: "黒塗り（検閲の墨消し）", on: marked("redact"), run: () => need(F.toggleSpan("redact"), "先に文字を選んでください") }, { line: true }, { label: "書式を消す", run: () => F.clearFormat() }], {});
  const al = UI.drop("両端", () => [...ALIGN.map(([v, l, ic]): Item => ({ label: l, ic, on: F.alignOf() === v, run: () => { F.align(v); sync(); } })), { line: true }, { head: "この段落の後ろの間" }, ...SPACE.map((l, i): Item => ({ label: l, on: F.spacingOf() === i - 2, run: () => { F.spacing(0, i - 2); sync(); } }))], { ic: "alignJ", title: "揃えと、段落の後ろの間" }); (al as El).classList.add("can");
  const ind = btn("一字下げ", () => F.indent(), { ic: "indent", title: "この段落の一字下げの有無" }), cap = btn("頭文字", () => F.dropcap(), { ic: "dropcap", title: "段落の最初の一字を大きく飾る" });
  box.append(block, sep(), bold, ital, und, mark("rubric", "朱", '<span class="sw-r">朱</span>', "朱の文字"), mark("gold", "金", '<span class="sw-g">金</span>', "金の文字"), mark("bouten", "傍点", '<span class="sw-b">傍点</span>'), btn("ルビ", () => F.ruby(), { ic: "ruby" }), size, more, sep(), al, ind, cap);
  const set = (b: any, on: boolean) => b.classList.toggle("on", on);
  text = { box, sync(){
    const inF = Sl.inFlow() as boolean, t = inF ? tag() : "p"; block.querySelector("span").textContent = (BLOCKS.find(x => x[0] === t) || BLOCKS[0]!)[1];
    let st = { b: false, i: false, u: false }; try{ st = { b: document.queryCommandState("bold"), i: document.queryCommandState("italic"), u: document.queryCommandState("underline") }; }catch(e){ /* 選択が無いとき */ } set(bold, inF && st.b); set(ital, inF && st.i); set(und, inF && st.u);
    for(const b of box.querySelectorAll("[data-m]") as NodeListOf<El>) set(b, inF && marked(b.dataset["m"]!));
    if(inF){ const z = F.currentRatio() as number, near = (F.STEPS as number[]).reduce((a, b) => Math.abs(b - z) < Math.abs(a - z) ? b : a, 1); size.querySelector("span").textContent = "大きさ " + Math.round(near * 100) + "%"; const a = ALIGN.find(x => x[0] === F.alignOf()); al.querySelector("span").textContent = a ? a[1].replace("揃え", "") : "揃え"; al.querySelector(".ic").outerHTML = icon(a ? a[2] : "alignJ", 21); }
    const b0 = Sl.blocks()[0]; set(ind, !!(b0 && b0.tagName === "P" && !b0.classList.contains("noindent") && SS.indent !== false));
  } }; return text;
}
function tag(): string { const b = Sl.blocks()[0]; if(!b) return "p"; return b.tagName === "BLOCKQUOTE" ? "quote" : b.tagName.toLowerCase(); }
function marked(cls: string){ const r = Sl.range() as Range | null; if(!r) return false; const e = (r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentElement) as El | null; return !!(e && e.closest && e.closest("span." + cls) && B.flow.contains(e)); }

/* ---------- 置きもの・挿絵・表・頭書きの欄 ---------- */
const PAGES: [string, string][] = [["this", "この丁だけ"], ["all", "すべての丁"], ["first", "最初の丁"], ["last", "最後の丁"]];
function objTools(f: El){
  const o = O.byId(f.dataset["oid"]); if(!o) return [];
  const pg = UI.drop((PAGES.find(p => p[0] === (o.pages || "this")) || PAGES[0]!)[1], () => PAGES.map(([v, l]): Item => ({ label: l, on: (o.pages || "this") === v, run: () => { O.change(o, (x: any) => { x.pages = v; if(v === "this") x.page = +(f.dataset["p"] || 0); }); sync(true); } })), { title: "どの丁に出すか" });
  return [el("b", { class: "what", text: O.labelOf(o) }), btn("複製", () => O.duplicate(o.id), { ic: "copy", key: "Ctrl+D" }), btn("削除", () => O.remove(o.id), { ic: "trash", cls: "danger", key: "Delete" }),
    btn(o.layer === "back" ? "文字の前へ" : "文字の後ろへ", () => { O.change(o, (x: any) => { x.layer = x.layer === "back" ? "front" : "back"; }); sync(true); }, { ic: o.layer === "back" ? "front" : "back" }), o.kind === "stamp" || o.kind === "draw" ? btn("押し直す", () => O.restamp(o.id), { ic: "reseed", title: "傾きとかすれだけを引き直す" }) : null, sep(), lbl("出す丁"), pg, grow(), leave()];
}
const PLACE: [string, string, string][] = [["wrap-s", "左に置いて回り込む", "wrapL"], ["wrap-e", "右に置いて回り込む", "wrapR"], ["al-l", "左寄せ", "figL"], ["", "中央", "figC"], ["al-r", "右寄せ", "figR"], ["free", "自由に置く", "free"]];
function figTools(f: El){
  const cur = PLACE.find(p => p[0] === Fig.placeOf(f)) || PLACE[3]!, multi = Fig.cells(f).length > 1, cap = !!f.querySelector("figcaption"), free = Fig.isFree(f) as boolean;
  const pl = UI.drop(cur[1], () => PLACE.map(([v, l, ic]): Item => ({ label: l, ic, on: v === cur[0], run: () => { Fig.setPlace(f, v); sync(true); } })), { ic: cur[2], title: "置き方" });
  return [el("b", { class: "what", text: multi ? "挿絵（" + Fig.cells(f).length + " 枚組）" : "挿絵" }), btn("複製", () => Fig.duplicate(f), { ic: "copy" }), btn("削除", () => Fig.remove(f), { ic: "trash", cls: "danger", key: "Delete" }), btn("差し替え", () => Fig.pickFiles((fs: File[]) => Fig.replaceImage(f, fs[0], Fig.selectedCell())), { ic: "replace", title: multi ? "選んだ一枚を差し替える" : "画像を差し替える" }), btn("隣に並べる", () => Fig.pickFiles((fs: File[]) => Fig.addPanels(f, fs), true), { ic: "addPanel" }), sep(), lbl("置き方"), pl,
    free ? btn(f.parentNode === B.freeBack ? "文字の前へ" : "文字の後ろへ", () => { Fig.setLayer(f, f.parentNode !== B.freeBack); sync(true); }, { ic: f.parentNode === B.freeBack ? "front" : "back" }) : null, sep(),
    btn("説明文", () => { Fig.toggleCaption(f); sync(true); }, { ic: "caption", cls: cap ? "on" : "" }), btn("図番号", () => { Fig.toggleNumber(f); sync(true); }, { ic: "number", cls: cap && f.dataset["no"] !== "off" ? "on" : "" }), grow(), leave()];
}
const TAL: [string, string, string][] = [["", "左", "alignL"], ["c", "中央", "alignC"], ["r", "右", "alignR"]];
function tableTools(t: HTMLTableElement){
  const st = T.styleOf(t), sd = UI.drop((T.STYLES.find((x: [string, string]) => x[0] === st) || T.STYLES[0])[1], () => T.STYLES.map(([v, l]: [string, string]): Item => ({ label: l, on: v === st, run: () => { T.setStyle(v); sync(true); } })), { title: "罫の形" });
  const ad = UI.drop("揃え", () => TAL.map(([v, l, ic]): Item => ({ label: l, ic, run: () => T.setAlign(v) })), { ic: "alignL", title: "この列の揃え" });
  return [el("b", { class: "what", text: "表" }), btn("上に行", () => T.addRow(false)), btn("下に行", () => T.addRow(true)), btn("左に列", () => T.addCol(false)), btn("右に列", () => T.addCol(true)), sep(), btn("行を消す", () => T.delRow(), { ic: "trash", cls: "danger" }), btn("列を消す", () => T.delCol(), { ic: "trash", cls: "danger" }), sep(), lbl("罫"), sd, lbl("この列"), ad];
}
function headTools(c: { which: string }){
  const foot = c.which === "foot", st = (foot ? SS.foot : SS.head) || {}, list: [string, string][] = foot ? [["last", "最後の丁"], ["all", "すべての丁"], ["none", "出さない"]] : [["first", "最初の丁"], ["all", "すべての丁"], ["none", "出さない"]], cur = st.pages || list[0]![0];
  const pg = UI.drop((list.find(x => x[0] === cur) || list[0]!)[1], () => list.map(([v, l]): Item => ({ label: l, on: v === cur, run: () => { HE.close(true); H.commit(); st.pages = v; B.applyStyle({ textures: false }); H.note(); bus.emit("head"); bus.emit("style"); sync(true); } })), {});
  return [el("b", { class: "what", text: foot ? "脚の欄" : "頭書きの欄" }), btn("種類を選ぶ", () => { HE.close(true); L.Shelf.head(null, c.which); }, { ic: "frame" }), btn("欄の出し入れ", () => { HE.close(true); L.Panel.focus("frame", true); }, { ic: "listUl" }), sep(), lbl("出す丁"), pg, grow(), lbl("Enter で決まり、Tab で次の欄へ"), btn("決める", () => HE.close(true), { ic: "check" }), btn("やめる", () => HE.close(false), { ic: "close" })];
}

/* ---------- 入れ替える ---------- */
let mode = "", box: El, bar: El;
function sync(force = false){
  if(!bar) return; const f = Fig.selected() as El | null, hd = HE.current && HE.current(), t = f || hd ? null : T.current();
  const o = f && f.dataset["oid"] ? O.byId(f.dataset["oid"]) : null, key = f ? (o ? "obj:" + o.id + o.layer + o.pages + O.labelOf(o) : "fig:" + f.className + (f.dataset["no"] || "") + !!f.querySelector("figcaption") + (f.parentNode as El)?.id) : hd ? "head:" + hd.which + JSON.stringify([SS.head && SS.head.pages, SS.foot && SS.foot.pages]) : t ? "table:" + T.styleOf(t) : "text";
  if(key !== mode || force || (f && box.dataset["for"] !== "el" + (f as any)._k)){
    mode = key; if(f && !(f as any)._k) (f as any)._k = Math.random().toString(36).slice(2); box.dataset["for"] = f ? "el" + (f as any)._k : "";
    const kids = f ? (o ? objTools(f) : figTools(f)) : hd ? headTools(hd) : t ? tableTools(t) : [textTools().box]; box.replaceChildren(...kids.filter(Boolean) as El[]); Cmd.fit(bar);
  }
  if(mode === "text") textTools().sync();
}
export const Strip = {
  init(){
    bar = q("#strip"); box = el("div", { id: "tools" }); const add = el("button", { class: "b ctl addb", "data-cmd": "insert", title: "挿絵・表・判・封蝋・記号など、何でもここから", html: icon("plus", 21) }, el("span", { text: "入れる" })); bar.append(add, sep(), box);
    const again = rafOnce(() => sync()) as () => void; document.addEventListener("selectionchange", again); for(const ev of ["figure", "format", "hist", "objs", "restored", "loaded", "headedit", "style"]) bus.on(ev, again);
    bus.on("uiscale", rafOnce(() => Cmd.fit(bar))); new ResizeObserver(rafOnce(() => Cmd.fit(bar)) as () => void).observe(bar); sync(true);
  }, sync, get mode(){ return mode.split(":")[0]; }
};
Object.assign(late, { Strip });
