/* 書き出す：先に使い道を選ぶ。丁・倍率・背景・形式は、使い道に合った値から始まり、その場で変えられる */
import { icon } from "./icons.js";
import { UI, el, type El } from "./ui.js";
import { Prefs } from "../base/dom.js";
import { late } from "../base/late.js";
import { clamp } from "../base/util.js";
import { Hist } from "../doc/history.js";
import { Book } from "../layout/book.js";
import { S } from "../parts/themes.js";
import { Export } from "../render/export.js";

const B = Book as any, X = Export as any, SS = S as any, prefs = Prefs as any;
type Use = "comic" | "post" | "read";
interface Set { scope: "cur" | "all" | "range"; scale: number; bg: string; type: string; join: boolean; }
const USES: [Use, string, string, Set][] = [["comic", "絵や漫画に貼る", "今の丁・4 倍・背景は透明", { scope: "cur", scale: 4, bg: "none", type: "image/png", join: false }], ["post", "そのまま投稿する", "今の丁・2 倍・机の上", { scope: "cur", scale: 2, bg: "desk", type: "image/png", join: false }], ["read", "読み物にする", "全部の丁を縦につなぐ・2 倍", { scope: "all", scale: 2, bg: "none", type: "image/png", join: true }]];
const BG: [string, string][] = [["none", "透明"], ["desk", "机"], ["white", "白"], ["black", "黒"]], TYPE: [string, string][] = [["image/png", "PNG"], ["image/jpeg", "JPEG"], ["image/webp", "WebP"]];
const MAX = 32000;

function seg<T>(list: [T, string][], cur: () => T, pick: (v: T) => void): El { const b = el("div", { class: "seg" }) as El, paint = () => { [...b.children].forEach((x, i) => x.classList.toggle("on", list[i]![0] === cur())); }; list.forEach(([v, t]) => b.append(el("button", { text: t, onclick: () => { pick(v); paint(); } }))); paint(); (b as any)._paint = paint; return b; }
const row = (l: string, c: Node) => el("div", { class: "row" }, el("span", { text: l }), c) as El;

export const Output = {
  open(){
    (Hist as any).commit(); const saved = prefs.get("outUse", {}) as Record<Use, Partial<Set>>; let use: Use = prefs.get("outLast", "comic"); const setOf = (u: Use): Set => ({ ...USES.find(x => x[0] === u)![3], ...(saved[u] || {}) }); let o = setOf(use); const n = B.n as number; let from = 1, to = n;
    const box = el("div", { class: "out" }), uses = el("div", { class: "use" }), body = el("div"), size = el("span", { class: "size" }), go = el("button", { class: "mbtn primary", text: "書き出す" }) as HTMLButtonElement;
    const pages = () => o.scope === "all" ? n : o.scope === "range" ? Math.max(1, to - from + 1) : 1;
    const paint = () => {
      const w = Math.round(SS.w * o.scale), h0 = Math.round(SS.h * o.scale), k = pages(), gap = Math.round(24 * o.scale), tall = h0 * k + gap * (k - 1), over = o.join && k > 1 && tall > MAX; size.textContent = o.join && k > 1 ? w + " × " + tall + " px を 1 枚" + (over ? "（長すぎるので、いくつかに分けます）" : "") : w + " × " + h0 + " px を " + k + " 枚";
    };
    const keep = () => { saved[use] = o.scope === "range" ? { ...o, scope: USES.find(x => x[0] === use)![3].scope } : { ...o }; prefs.set("outUse", saved); prefs.set("outLast", use); };
    const build = () => {
      uses.replaceChildren(...USES.map(([u, l, d]) => el("button", { class: "b" + (u === use ? " on" : ""), onclick: () => { use = u; o = setOf(u); build(); } }, el("span", { text: l }), el("small", { text: d }))));
      const num = (v: number, set: (v: number) => void) => { const i = el("input", { type: "number", min: 1, max: n, value: v }) as HTMLInputElement; i.addEventListener("input", () => { set(clamp(Math.round(+i.value || 1), 1, n)); paint(); }); return i; }, rng = el("span", { class: "pgs", style: { display: o.scope === "range" ? "" : "none" } }, num(from, v => { from = v; }), "〜", num(to, v => { to = v; }), "丁目");
      body.replaceChildren(row("丁", el("div", { class: "pgs" }, seg<Set["scope"]>([["cur", "今の丁（" + (B.cur + 1) + "）"], ["all", "全部（" + n + "）"], ["range", "範囲"]], () => o.scope, v => { o.scope = v; rng.style.display = v === "range" ? "" : "none"; paint(); }), rng)),
        row("つなぐ", seg<boolean>([[false, "1 丁ずつ"], [true, "縦に 1 枚へつなぐ"]], () => o.join, v => { o.join = v; paint(); })), row("倍率", el("div", { class: "pgs" }, seg<number>([[1, "1 倍"], [2, "2 倍"], [3, "3 倍"], [4, "4 倍"], [6, "6 倍"], [8, "8 倍"]], () => o.scale, v => { o.scale = v; paint(); }), size)),
        row("背景", seg(BG, () => o.bg, v => { o.bg = v; })), row("形式", seg(TYPE, () => o.type, v => { o.type = v; }))); paint();
    };
    go.addEventListener("click", () => {
      keep(); UI.closeSheet(); const a = Math.min(from, to), b = Math.max(from, to), list = o.scope === "all" ? Array.from({ length: n }, (_, i) => i) : o.scope === "range" ? Array.from({ length: b - a + 1 }, (_, i) => a - 1 + i) : [B.cur as number];
      if(o.join && list.length > 1) void X.joined(list, o); else void X.run({ scope: o.scope === "cur" ? "current" : o.scope === "all" ? "all" : "range", from: a, to: b, scale: o.scale, bg: o.bg, type: o.type });
    });
    const others = el("details", {}, el("summary", { html: icon("chevR", 18) + "ほかの出し方" }), el("div", { class: "cards" }, ...([["並べて 1 枚", "2〜4 丁を横に、または田の字に。見開きも", "tile", "spread"], ["層ごと・PSD", "紙・字・置きものを別々に", "layers", "exPage"], ["置き撮り", "机の上に、少し傾けて置いた見せ絵", "desk", "exPage"]] as [string, string, string, string][]).map(([l, d, k, ic]) => el("button", { class: "card", onclick: () => more(k) }, el("div", { class: "pc free", style: { height: "56px" }, html: icon(ic, 38) }), el("span", { text: l }), el("small", { text: d })))));
    box.append(el("div", { class: "sthead" }, el("h4", { text: "書き出す" }), el("span", { class: "phint", text: "何に使う絵ですか" }), el("button", { class: "shx", title: "閉じる", html: icon("close", 21), onclick: () => UI.closeSheet() })), uses, body, others, el("div", { class: "foot" }, el("button", { class: "mbtn", text: "やめる", onclick: () => UI.closeSheet() }), go)); build(); UI.sheet(box, { width: "auto" });
  }
};
/* 並べる・層ごと・置き撮り */
function more(kind: string){
  const n = B.n as number, cur = B.cur as number, sel = (list: [string, string][], v: string) => el("select", {}, ...list.map(([a, t]) => el("option", { value: a, text: t, selected: a === v }))) as HTMLSelectElement, num = (v: number) => el("input", { type: "number", min: 1, max: n, value: v }) as HTMLInputElement, r = (l: string, c: Node) => el("label", { class: "objrow" }, el("span", { text: l }), c); const rows: Node[] = []; let get: () => object, title = "";
  if(kind === "tile"){ title = "並べて 1 枚"; const a = num(cur + 1), c = sel([["2", "2 丁"], ["3", "3 丁"], ["4", "4 丁"]], "2"), lay = sel([["row", "横に並べる"], ["square", "田の字"]], "row"), dir = sel([["l", "左から右へ"], ["r", "右から左へ"]], SS.bind === "right" ? "r" : "l"), sc = sel([["1", "1 倍"], ["2", "2 倍"], ["3", "3 倍"]], "2"), bg = sel(BG, "desk"); rows.push(r("最初の丁", a), r("枚数", c), r("並べ方", lay), r("向き", dir), r("下地", bg), r("倍率", sc)); get = () => ({ pages: Array.from({ length: +c.value }, (_, i) => +a.value - 1 + i).filter(p => p < n), grid: lay.value, rtl: dir.value === "r", bg: bg.value, scale: +sc.value }); }
  else if(kind === "layers"){ title = "層ごと・PSD"; const p = num(cur + 1), how = sel([["layers", "PNG を 3 枚（紙・字・置きもの）"], ["psd", "PSD 1 つにまとめる"]], "layers"), sc = sel([["1", "1 倍"], ["2", "2 倍"], ["3", "3 倍"], ["4", "4 倍"]], "2"); rows.push(r("丁", p), r("形", how), r("倍率", sc), el("p", { class: "phint", text: "字と置きものは、透明な背景で書き出します。重ね直すと、1 枚で書き出した絵に戻ります。" })); get = () => ({ page: +p.value - 1, kind: how.value, scale: +sc.value }); }
  else { title = "置き撮り"; const c = sel([["1", "1 枚"], ["2", "2 枚"], ["3", "3 枚"]], "1"), li = sel([["tl", "左上から"], ["tr", "右上から"], ["bl", "左下から"], ["br", "右下から"]], "tl"), bg = sel(BG.slice(1), "desk"), sc = sel([["1", "1 倍"], ["2", "2 倍"]], "1"); rows.push(r("置く枚数", c), r("光の向き", li), r("下地", bg), r("倍率", sc), el("p", { class: "phint", text: "いま見ている丁から順に置きます。" })); get = () => ({ count: +c.value, light: li.value, bg: bg.value, scale: +sc.value, pages: Array.from({ length: Math.min(n, +c.value) }, (_, i) => (cur + i) % n) }); }
  UI.sheet(el("div", { class: "objedit", style: { width: "520px" } }, el("h4", { text: title }), ...rows, el("div", { class: "foot" }, el("button", { class: "mbtn", text: "もどる", onclick: () => Output.open() }), el("button", { class: "mbtn primary", text: "書き出す", onclick: () => { const o = get() as { kind?: string }; UI.closeSheet(); void X.extra(o.kind || kind, o); } }))));
}
Object.assign(late, { Output });
