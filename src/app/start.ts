/* 開く画面：続き・原稿の一覧・文例・控え・消した原稿。
   書いた分はいつもファイルにあるので、「保存していない下書き」は無い */
import { icon } from "./icons.js";
import { Gallery } from "./gallery.js";
import { UI, el, type El } from "./ui.js";
import { Bus, IDB, Prefs } from "../base/dom.js";
import { late } from "../base/late.js";
import { debounce } from "../base/util.js";
import { Hist } from "../doc/history.js";
import { IO } from "../doc/io.js";
import { Keep } from "../doc/keep.js";
import { TextIO } from "../doc/text.js";
import { Ura } from "../doc/ura.js";
import { World } from "../doc/world.js";
import { Edit } from "../edit/editing.js";
import { Book } from "../layout/book.js";
import { BUNREI } from "../parts/bunrei.js";
import { S, THEMES } from "../parts/themes.js";
import { Export } from "../render/export.js";
import { Live } from "../render/live.js";

const Io = IO as any, B = Book as any, H = Hist as any, idb = IDB as any, prefs = Prefs as any, bus = Bus as any, G = Gallery as any;
interface Doc { name: string; ext: string; at: string; kb: number; thumb: boolean; } interface Gone { file: string; name: string; at: string; }
interface Rei { id: string; label: string; note: string; theme: string; body?: string; doc?: unknown; }

/* ---------- 文例 ---------- */
function applyBunrei(b: Rei){
  void Io.replaceWith("いまの原稿を閉じて、文例「" + b.label + "」から始めます。", () => {
    if(b.doc) Io.load(JSON.parse(JSON.stringify(b.doc)), { name: "" });
    else { Io.newDoc(); G.apply(b.theme, true, "", 1); H.suspend(() => { B.flow.innerHTML = (TextIO as any).toHTML((World as any).fill(b.body)); }); (Edit as any).normalizeFlow(); B.layoutNow(); H.reset(""); }
    bus.emit("loaded", null); UI.toast("文例「" + b.label + "」から始めます。「○○」は押すと丸ごと選べます");
  }, "始める");
}
/* 自分で残した文例。裏方のファイルに置く（ブラウザの中だと、番号が変わったときに見えなくなる） */
const mine = async (): Promise<Rei[]> => { try{ return (Ura.on ? (await Ura.call("bunrei")).bunrei : await idb.get("myBunrei")) || []; }catch(e){ return []; } };
const keepMine = async (L: Rei[]) => { if(Ura.on) await Ura.call("bunrei", {}, JSON.stringify(L)); else await idb.set("myBunrei", L); };
async function saveAsBunrei(){
  const label = await UI.prompt("文例の名前", String(B.docTitle() || "わたしの文例").slice(0, 20), { hint: "いまの原稿（装丁・頭書きの欄・本文）を、文例として残します。開く画面の「文例から」に並びます。" }); if(!label) return;
  const L = (await mine()).filter(x => x.label !== label); L.push({ id: "my:" + Date.now(), label, note: "自分で残した文例", theme: "", doc: Io.serialize() }); await keepMine(L); UI.toast("文例「" + label + "」を残しました");
}

/* ---------- 縮小図 ---------- */
let thumbAt = 0;
/** いまの原稿の 1 丁目を、一覧のための小さな絵にして残す */
async function remember(){ if(!Ura.on || !Keep.cur.doc || Live.state !== "on") return; thumbAt = Date.now(); try{ const c = await (Export as any).renderPage(0, { scale: Math.min(.5, 280 / (S as any).w) }) as HTMLCanvasElement, doc = Keep.cur.doc; const b = await new Promise<Blob | null>(r => c.toBlob(r, "image/jpeg", .82)); if(b && doc === Keep.cur.doc) await Ura.call("thumb", { doc }, b); }catch(e){ /* 縮小図は無くても困らない */ } }
const thumbSoon = debounce(() => { if(Date.now() - thumbAt > 20000) void remember(); }, 6000) as () => void;

/* ---------- 一覧の札 ---------- */
function tile(title: string, note: string, pv: Node | null, go: () => void, more?: (b: El) => void): El {
  const c = el("div", { class: "stc" }, el("button", { class: "go", onclick: go }, el("span", { class: "pv" }, pv || "（絵はまだ）"), el("b", { text: title }), note ? el("small", { text: note }) : null)) as El; if(more){ const m = el("button", { class: "b more", title: "この原稿のほかの操作", html: icon("dots", 21) }) as El; m.addEventListener("click", () => more(m)); c.append(m); } return c;
}
const openIt = (d: Doc) => { UI.closeSheet(); void Io.replaceWith("いまの原稿を閉じて、「" + d.name + "」を開きます。", () => Io.openDoc(d.name, d.ext), "開く"); };
function docTile(d: Doc, again: () => void): El {
  const img = el("img", { alt: "" }) as HTMLImageElement; if(d.thumb) void Ura.blob("/thumb", { name: d.name }).then(b => { img.src = URL.createObjectURL(b); }, () => {});
  return tile(d.name, d.at.slice(5).replace("-", "/") + (d.ext === ".json" ? "・前の版の形" : ""), d.thumb ? img : null, () => openIt(d), b => UI.menu(b, [{ label: "開く", ic: "open", run: () => openIt(d) }, { label: "控えから開く…", ic: "hourglass", off: d.ext !== ".shahon", run: () => backups(d.name) }, { line: true }, { label: "消す", ic: "trash", run: () => { UI.confirm("「" + d.name + "」を消しますか？ すぐには無くならず、「消した原稿」へ移ります。", async () => { try{ await Ura.call("trash", { name: d.name, ext: d.ext }); if(d.name === Keep.cur.name){ Io.newDoc(); } UI.toast("「" + d.name + "」を、消した原稿へ移しました"); }catch(e){ UI.toast((e as Error).message); } again(); }, "消す", "やめる", again); } }]));
}
async function show(opt: { tab?: string } = {}){
  let docs: Doc[] = [], gone: Gone[] = []; const load = async () => { if(!Ura.on) return; try{ const r = await Ura.call("list"); docs = r.items; gone = r.trash; }catch(e){ UI.toast((e as Error).message); } }; await load(); const my = await mine();
  let tab = opt.tab || (docs.length ? "docs" : "rei"), word = ""; const tabs = el("div", { class: "tabs" }), pane = el("div", { class: "pane" }), inp = el("input", { type: "search", placeholder: "名前で探す", style: { width: "240px", marginLeft: "auto" } }) as HTMLInputElement, again = () => { void show({ tab }); };
  const fresh = () => { UI.closeSheet(); if(Keep.cur.isNew && !H.canUndo()){ Io.newDoc(); return; } void Io.replaceWith("いまの原稿を閉じて、新しく始めます。", () => Io.newDoc(), "新しく始める"); };
  const paint = () => {
    tabs.replaceChildren(el("button", { class: "b primary", html: icon("plus", 21), onclick: fresh }, el("span", { text: "白紙から" })), ...([["docs", "原稿（" + docs.length + "）"], ["rei", "文例から（" + (BUNREI.length + my.length) + "）"], ...(gone.length ? [["gone", "消した原稿（" + gone.length + "）"]] : [])] as [string, string][]).map(([k, l]) => el("button", { class: "b" + (k === tab ? " on" : ""), text: l, onclick: () => { tab = k; paint(); } })), inp);
    if(tab === "docs"){ const L = docs.filter(d => !word || d.name.includes(word)); pane.replaceChildren(L.length ? el("div", { class: "stg" }, ...L.map(d => docTile(d, again))) : el("p", { class: "hint", text: word ? "その名前の原稿はありません。" : !Ura.on ? "起動.bat から開くと、原稿のフォルダの中身がここに並びます。" : "まだ原稿がありません。「白紙から」か「文例から」で始めてください。前の写本工房（4.2）の原稿は、下の「前の写本工房から持ってくる」で写せます。" })); }
    else if(tab === "gone") pane.replaceChildren(el("p", { class: "hint", text: "消した原稿は、原稿フォルダの「控え\\消した原稿」にあります。" }), el("div", { class: "stg" }, ...gone.filter(d => !word || d.name.includes(word)).map(d => tile(d.name, d.at.slice(5).replace("-", "/") + " に消した", el("span", { text: "元に戻す" }), async () => { try{ const r = await Ura.call("untrash", { file: d.file }); UI.toast("「" + r.name + "」を戻しました"); tab = "docs"; again(); }catch(e){ UI.toast((e as Error).message); } }))));
    else { const g = el("div", { class: "stg" }); for(const b of (BUNREI as Rei[]).concat(my).filter(b => !word || (b.label + b.note).includes(word))){ const s = el("span"), t = THEMES.find((x: { id: string }) => x.id === b.theme); if(t) void G.picture(t, 138).then((n: Node) => s.replaceChildren(n), () => {}); else s.textContent = b.label.slice(0, 1); g.append(tile(b.label, b.note, s, () => { UI.closeSheet(); applyBunrei(b); }, b.doc ? m => UI.menu(m, [{ label: "この文例を消す", ic: "trash", run: () => UI.confirm("自分で残した文例「" + b.label + "」を消しますか？ これは元に戻せません。", async () => { try{ await keepMine((await mine()).filter(x => x.id !== b.id)); }catch(e){ UI.toast((e as Error).message); } again(); }, "消す", "やめる", again) }]) : undefined)); } pane.replaceChildren(g); }
  };
  inp.addEventListener("input", () => { word = inp.value.trim(); paint(); }); paint(); const never = el("input", { type: "checkbox", checked: prefs.get("startScreen", true) === false }) as HTMLInputElement; never.addEventListener("change", () => prefs.set("startScreen", !never.checked));
  UI.sheet(el("div", { class: "start" }, el("div", { class: "sthead" }, el("h4", { text: "写本工房" }), el("span", { class: "phint", text: "どこから始めますか" }), el("button", { class: "shx", title: "閉じる", html: icon("close", 21), onclick: () => UI.closeSheet() })), tabs, pane, el("div", { class: "foot" }, el("label", { class: "rchk" }, never, "起動したとき、この画面を出さない"), Ura.on ? el("button", { class: "mbtn", text: "前の写本工房から持ってくる…", onclick: () => bring() }) : null)), { width: "auto" });
}

/* ---------- 控え ---------- */
async function backups(name: string){
  if(!name) return; let L: { file: string; at: string; kb: number }[] = []; try{ L = (await Ura.call("backups", { name })).items; }catch(e){ UI.toast((e as Error).message); return; }
  UI.sheet(el("div", { style: { width: "520px" } }, el("h4", { text: "「" + name + "」の控え" }), el("p", { class: "phint", text: "別の原稿として開きます。今の原稿は、そのまま残ります。控えは、Ctrl+S を押したときと、その日に初めて直したときにできます（新しいほうから 20 個）。" }), el("div", { style: { maxHeight: "420px", overflowY: "auto" } }, ...(L.length ? L.map(b => el("button", { class: "mi", onclick: () => { UI.closeSheet(); void Io.replaceWith("いまの原稿を閉じて、控えを開きます。", () => Io.openBackup(name, b.file), "開く"); } }, el("span", { text: b.at.slice(5).replace("-", "/") }), el("kbd", { text: b.kb.toLocaleString("ja-JP") + " KB" }))) : [el("p", { class: "hint", text: "まだ控えはありません。" })])), el("div", { class: "foot" }, el("button", { class: "mbtn primary", text: "閉じる", onclick: () => UI.closeSheet() }))), { width: "auto" });
}
/* ---------- 前の写本工房（4.2 と、前の試し版）から持ってくる ---------- */
function bring(){
  UI.sheet(el("div", { style: { width: "560px" } }, el("h4", { text: "前の写本工房から持ってくる" }), el("p", { text: "前の写本工房のフォルダ（起動.bat のある所）を選ぶと、原稿・保存していない下書き・登録した装い・文例・字体・挿絵棚の場所を、こちらへ写します。4.2 のフォルダでも、前の試し版のフォルダでも選べます。" }), el("p", { class: "phint", text: "前のフォルダは読むだけで、何も書き換えません。同じ名前の原稿がこちらにあるときは、写しません。" }), el("div", { class: "foot" }, el("button", { class: "mbtn", text: "やめる", onclick: () => UI.closeSheet() }), el("button", { class: "mbtn primary", text: "フォルダを選ぶ", onclick: async () => { UI.closeSheet(); UI.busy(true, "フォルダを選ぶ窓が開きます…"); try{ const r = await Ura.call("bring"); UI.busy(false); if(!r.n) return; const s = Object.entries(r.n as Record<string, number>).filter(x => x[1]).map(([k, v]) => k + " " + v).join("、"); UI.toast(s ? "写しました：" + s : "新しく写すものはありませんでした", 5200); try{ const t = await Ura.call("themes"); if(t.themes?.length) (late as any).Grimoire.loadThemes(t.themes); }catch(e){ /* 装いは次に開いたときに読む */ } void show({ tab: "docs" }); }catch(e){ UI.busy(false); UI.alert("写せませんでした", (e as Error).message); } } }))));
}

/* ---------- 起動したとき ---------- */
async function boot(){ if(prefs.get("startScreen", true) !== false) await show(); }
/* 「○○」は、押すと丸ごと選ぶ */
function initPlaceholders(){
  (B.flow as El).addEventListener("click", e => { if(e.detail > 1) return; const s = getSelection(); if(!s || !s.isCollapsed || !s.anchorNode || s.anchorNode.nodeType !== 3) return; const t = s.anchorNode.nodeValue!, o = s.anchorOffset; let a = o, b = o; while(a > 0 && t[a - 1] === "○") a--; while(b < t.length && t[b] === "○") b++; if(b - a >= 2){ const r = document.createRange(); r.setStart(s.anchorNode, a); r.setEnd(s.anchorNode, b); s.removeAllRanges(); s.addRange(r); } });
  bus.on("keep", (s: string) => { if(s === "kept") thumbSoon(); }); bus.on("loaded", () => { if(Keep.cur.doc) thumbSoon(); });
}
export const Start = { show, boot, backups, bring, remember, applyBunrei, saveAsBunrei, initPlaceholders };
Object.assign(late, { Start });
