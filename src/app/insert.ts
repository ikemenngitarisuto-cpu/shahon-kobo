/* 入れる：挿絵・表・判・封蝋や印・添え物・書き込み・記号・日付や国の名・飾り罫・改丁を、1 つの窓から。
   見本の絵で選べて、名前でも探せる */
import { DIV_CHOICES } from "./choices.js";
import { icon } from "./icons.js";
import { Shelf } from "./shelf.js";
import { UI, el, type El } from "./ui.js";
import { Prefs } from "../base/dom.js";
import { late } from "../base/late.js";
import { Ura } from "../doc/ura.js";
import { World } from "../doc/world.js";
import { Fmt } from "../edit/editing.js";
import { Figures } from "../edit/figures.js";
import { Objs } from "../edit/objects.js";
import { Tables } from "../edit/tables.js";
import { Book } from "../layout/book.js";
import { Orn, svgURL } from "../parts/ornaments.js";
import { S } from "../parts/themes.js";
import { CRESTS } from "../render/crest.js";
import { thingPicture } from "../render/live.js";

const O = Objs as any, F = Fmt as any, Fig = Figures as any, T = Tables as any, W = World as any, SS = S as any, B = Book as any, prefs = Prefs as any, L = late as any;
interface Thing { label: string; group: string; words?: string; note?: string; pic?: () => Promise<string> | string | Node | null; glyph?: string; ic?: string; run: () => void; }
const SYMS: [string, string][] = [["約物", "※†‡§¶⁂‥…―〃々〆〇「」『』【】〔〕《》〈〉〝〟"], ["花形", "❦❧☙✠✢✣✤✥✦✧✩✪✫✬✭✮✯✱✲✳✴✵✶✷✸✹✺❀❁❂❃❄❅❆"], ["図形", "◆◇◈○●◎◉□■△▲▽▼☆★♠♡♢♣♤♥♦♧"], ["天と地", "☀☁☂☃☄☽☾♁♃♄♅♆♇☿♀♂♈♉♊♋♌♍♎♏♐♑♒♓"], ["錬金と紋", "⚗⚖⚔⚜⚚⚕☤☥☩✝☦☨☧⚘⚛∞∴∵⌘⚶⚷⚸"], ["刻み文字", "ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ"]];
const close = (fn: () => void) => () => { UI.closeSheet(); fn(); };
/* 見本だけのための置きもの（紙には置かない） */
const DEF: Record<string, object> = { waxseal: { waxseal: "red", ribbon: "#7a1a14" }, emboss: { emboss: 1 }, revenue: { revenue: "tr" }, clip: { clip: "tl" }, staple: { staple: "corner" }, binder: { binder: "holes", binderCord: "#6a4a2a" }, pins: { pins: "top" }, tape: { tape: .3 } };
function sample(key: string, R?: object){ const r = { base: "#ece2c8", ...(R || DEF[key] || { [key]: 1 }) }, geo = B.recipeNeedsGeo(r) ? B.geoFor(SS) : null, b = O.extraBoxes(key, r, SS.w, SS.h, geo, 7)[0]; return b ? { id: "m", kind: "draw", part: key, size: b.w, seed: 7, params: { R: r, box: b, W: SS.w, H: SS.h, geo } } : null; }
const drawPic = (key: string, R?: object, wax?: object) => () => { const o = sample(key, R) as any; if(!o) return null; if(wax) o.params.wax = wax; return thingPicture(o, 176, "draw:" + key + JSON.stringify([R, wax])).catch(() => O.drawThumb(key) as string); };
const WAXC: [string, string][] = [["red", "赤"], ["green", "緑"], ["black", "黒"], ["blue", "青"], ["purple", "紫"], ["gold", "金"], ["brown", "茶"], ["red", "赤"]];

function things(): Thing[] {
  const L2: Thing[] = [], add = (t: Thing) => L2.push(t);
  for(const t of O.templates()) add({ label: t.label, group: "判", words: "はんこ スタンプ " + O.stampGroup(t), pic: () => O.tplThumb(t), run: close(() => O.addStampFrom(t)) });
  CRESTS.forEach(([c, l], i) => { const [w, wl] = WAXC[i % WAXC.length]!, R = { waxseal: w, ribbon: i % 3 === 1 ? "" : ["#7a1a14", "", "#1f3f8f", "#2a5a34"][i % 4]! || undefined }; add({ label: "封蝋（" + l + "・" + wl + "）", group: "封蝋と印", words: "シーリング ワックス 蝋", pic: drawPic("waxseal", R, { crest: c }), run: close(() => { const o = O.addDraw("waxseal"); if(o) O.tweak(o, (x: any) => { x.params.R = { ...x.params.R, ...R }; if(!R.ribbon) delete x.params.R.ribbon; x.params.wax = { crest: c }; x.touched = true; }); L.Panel.render(); }) }); });
  add({ label: "朱印", group: "封蝋と印", words: "落款 角印", pic: () => svgURL((Orn as any).stamp("seal", { text: prefs.get("sealText", "写本工房") })) as string, run: close(() => { void UI.prompt("朱印の文字（4 字まで）", prefs.get("sealText", "写本工房")).then(v => { if(v == null) return; const t = v.slice(0, 4) || "写本工房"; prefs.set("sealText", t); O.addSvg("seal", { text: t }); }); }) });
  for(const [k, l, w] of [["magic", "魔法陣", "魔術 円"], ["compass", "羅針図", "地図 方位"], ["crest", "紋章", "盾 家紋"], ["fleuron", "花形の飾り", "唐草"]] as [string, string, string][]) add({ label: l, group: "封蝋と印", words: w, pic: () => svgURL((Orn as any).stamp(k, {})) as string, run: close(() => O.addSvg(k)) });
  for(const k of Object.keys(O.DRAW)) if(k !== "waxseal") add({ label: O.DRAW[k].label, group: "添え物", words: "留める 切手 " + k, pic: drawPic(k), run: close(() => O.addDraw(k)) });
  for(const [p, l] of [["red", "朱のペン"], ["pencil", "鉛筆"], ["ink", "墨"]] as [string, string][]) add({ label: "書き込み（" + l + "）", group: "書き込み", words: "手書き メモ 一言 添削", glyph: "一言", note: "手書きの一言を、紙の上のどこにでも", run: close(() => O.addNote(null, p)) });
  add({ label: "飾り罫", group: "飾り罫と改丁", words: "罫線 区切り 線", note: "字を打っている所に、この原稿の飾り罫を入れます", pic: () => { const s = (Orn as any).divider(SS.divider, SS.accent) as string; return s ? svgURL(s) as string : null; }, run: close(() => F.insertDivider()) });
  add({ label: "飾り罫の形を選ぶ", group: "飾り罫と改丁", words: "罫線 " + DIV_CHOICES.map(d => d[1]).join(" "), ic: "divider", note: "いまは「" + (DIV_CHOICES.find(d => d[0] === SS.divider) || ["", "なし"])[1] + "」。原稿の中の飾り罫が、まとめて替わります", run: close(() => (Shelf as any).divider(null)) });
  add({ label: "改丁", group: "飾り罫と改丁", words: "改ページ 次の丁", ic: "brk", note: "ここから次の丁（Ctrl+Enter）", run: close(() => F.insertBreak()) });
  add({ label: "挿絵を選ぶ", group: "挿絵", words: "画像 写真 絵 ファイル", ic: "image", note: "画像ファイルから。紙へ落とす・Ctrl+V で貼るのでも入ります", run: close(() => Fig.pickFiles((fs: File[]) => Fig.insertFiles(fs, {}), true)) });
  if(Ura.on) add({ label: "挿絵棚を出す", group: "挿絵", words: "ComfyUI フォルダ", ic: "shelf", note: "決めたフォルダの絵を並べておき、紙へ引いて入れます", run: close(() => L.Link.toggleShelf(true)) });
  add({ label: "ルビを振る", group: "記号", words: "ふりがな 読み", ic: "ruby", run: close(() => F.ruby()) });
  return L2;
}
const NAV: [string, string][] = [["挿絵", "image"], ["表", "table"], ["判", "stamp"], ["封蝋と印", "seal"], ["添え物", "frame"], ["書き込み", "edit"], ["記号", "symbol"], ["日付や国の名", "register"], ["飾り罫と改丁", "divider"]];
function card(t: Thing): El {
  const pc = el("div", { class: "pc" + (t.pic || t.glyph ? "" : " free") }), c = el("button", { class: "card", title: t.note || t.label, onclick: t.run }, pc, el("span", { text: t.label }), t.note ? el("small", { text: t.note }) : null) as El; if(t.glyph) pc.textContent = t.glyph; else if(t.ic) pc.innerHTML = icon(t.ic, 44); (c as any)._pic = t.pic; return c;
}
/* 見えた所から順に、見本の絵を描く */
function lazy(root: El){ const io = new IntersectionObserver(l => { for(const e of l) if(e.isIntersecting){ io.unobserve(e.target); const c = e.target as any, r = c._pic && c._pic(), box = c.querySelector(".pc"); if(!r) continue; const set = (u: string) => { box.replaceChildren(el("img", { src: u, alt: "" })); }; if(typeof r === "string") set(r); else if(r instanceof Promise) void r.then(set, () => {}); } }, { root, rootMargin: "120px" }); root.querySelectorAll(".card").forEach(c => io.observe(c)); }

function tablePane(): El {
  const g = el("div", { class: "tgrid" }), lab = el("p", { class: "hint", text: "升目を押して、大きさを決めます。" }), hd = el("input", { type: "checkbox", checked: true }) as HTMLInputElement;
  for(let r = 1; r <= 8; r++) for(let c = 1; c <= 10; c++) g.append(el("i", { "data-r": r, "data-c": c }));
  g.addEventListener("mouseover", (e: Event) => { const i = (e.target as El).closest("i") as El | null; if(!i) return; const R = +i.dataset["r"]!, C = +i.dataset["c"]!; g.querySelectorAll("i").forEach((x: El) => x.classList.toggle("on", +x.dataset["r"]! <= R && +x.dataset["c"]! <= C)); lab.textContent = R + " 行 × " + C + " 列"; });
  g.addEventListener("click", (e: Event) => { const i = (e.target as El).closest("i") as El | null; if(!i) return; UI.closeSheet(); T.insert(+i.dataset["r"]! + (hd.checked ? 1 : 0), +i.dataset["c"]!, hd.checked); }); return el("div", {}, g, lab, el("label", { class: "rchk" }, hd, "1 行目を見出しにする（上の数に 1 行足します）"));
}
const symPane = (w = ""): El => el("div", {}, ...SYMS.filter(([g]) => !w || g.includes(w)).map(([g, s]) => el("div", {}, el("div", { class: "sub", text: g }), el("div", { class: "symg" }, ...Array.from(s).map(c => el("button", { text: c, title: c, onclick: () => { F.insertText(c); UI.toast("「" + c + "」を入れました"); } }))))), el("p", { class: "hint", text: "続けて入れられます。字体によっては出ない記号もあります。" }));
const varPane = (w = ""): El => { const v = W.vars(); return el("div", {}, el("div", { class: "wvg" }, ...(["日付", "国", "君主", "宰相", "暦", "年", "月", "日", "通貨", ...W.OFFICES] as string[]).filter(k => v[k] != null && v[k] !== "" && (!w || (k + v[k]).includes(w))).map(k => el("button", { onclick: close(() => W.insertVar(k)) }, el("b", { text: k }), el("span", { text: v[k] })))), el("div", { class: "btns", style: { marginTop: "14px" } }, el("button", { class: "b", text: "世界設定を開く…", onclick: close(() => W.dialog()) })), el("p", { class: "hint", text: "世界設定を変えると、差し込んだ所も一緒に変わります。" })); };

export const Insert = {
  open(at?: string){
    F.remember(); (Shelf as any).close(); let cur = at || prefs.get("insTab", "挿絵"); if(!NAV.some(n => n[0] === cur)) cur = "挿絵"; const nav = el("div", { class: "nav" }), pane = el("div", { class: "pane" }) as El, inp = el("input", { type: "search", placeholder: "名前で探す（例：極秘、薔薇、クリップ、日付）" }) as HTMLInputElement;
    const fill = () => {
      const w = inp.value.trim(); nav.replaceChildren(...NAV.map(([n, ic]) => el("button", { class: "b" + (!w && n === cur ? " on" : ""), html: icon(ic, 21), onclick: () => { cur = n; prefs.set("insTab", n); inp.value = ""; fill(); } }, el("span", { text: n })))); pane.scrollTop = 0;
      if(w){ const hit = things().filter(t => (t.label + " " + t.group + " " + (t.words || "")).includes(w)), kids: El[] = []; for(const g of NAV.map(n => n[0])){ const x = hit.filter(t => t.group === g); if(x.length) kids.push(el("div", { class: "sub", text: g }), el("div", { class: "cards" }, ...x.map(card))); } if("表".includes(w)) kids.push(el("div", { class: "sub", text: "表" }), tablePane()); if(SYMS.some(s => s[0].includes(w)) || "記号".includes(w)) kids.push(symPane("記号".includes(w) ? "" : w)); const v = varPane(w); if(v.querySelector(".wvg button")) kids.push(el("div", { class: "sub", text: "日付や国の名" }), v); pane.replaceChildren(...(kids.length ? kids : [el("p", { class: "hint", text: "見つかりません。ほかのことばで探してみてください。" })])); }
      else pane.replaceChildren(...(cur === "表" ? [tablePane()] : cur === "日付や国の名" ? [varPane()] : cur === "記号" ? [el("div", { class: "cards" }, ...things().filter(t => t.group === "記号").map(card)), symPane()] : [el("div", { class: "cards" }, ...things().filter(t => t.group === cur).map(card)), el("p", { class: "hint", text: cur === "挿絵" ? "本文の上へ落とすと本文の中に、余白へ落とすか Shift を押しながらだと紙の上の自由な場所に入ります。図の左右の端へ落とすと、並べて 1 枚の図になります。" : cur === "飾り罫と改丁" ? "本文の中の、いま字を打っている所に入ります。" : "いま見ている丁に置きます。置いたあと、つかんで動かし、四隅で大きさ、上の丸で向きを変えられます。" })]));
      lazy(pane);
    };
    inp.addEventListener("input", fill); UI.sheet(el("div", { class: "ins" }, nav, el("div", { class: "body" }, el("div", { class: "top2" }, inp, el("button", { class: "shx", title: "閉じる", html: icon("close", 21), onclick: () => UI.closeSheet() })), pane)), { width: "auto", onClose: () => F.focusFlow() }); fill();
  }
};
Object.assign(late, { Insert });
