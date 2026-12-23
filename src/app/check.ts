/* この PC で動くか調べる。結果は文で出し、写して送れる（原稿の中身は入らない） */
import { UI, el } from "./ui.js";
import { late } from "../base/late.js";
import { Ura } from "../doc/ura.js";
import { Book } from "../layout/book.js";
import { S } from "../parts/themes.js";
import { Live, paintPage } from "../render/live.js";
import { HIC } from "../render/mirror.js";

const B = Book as any, SS = S as any;
export async function report(step: (t: string) => void = () => {}): Promise<string> {
  const L: string[] = [], ua = navigator.userAgent, br = (ua.match(/(Edg|Chrome)\/([\d.]+)/g) || []).pop() || ua, ms = (v: number) => (v < 10 ? v.toFixed(1) : Math.round(v)) + " ミリ秒", mid = (a: number[]) => a.slice().sort((x, y) => x - y)[a.length >> 1]!; const ok = (t: string, b: boolean, d: string) => L.push((b ? "○ " : "× ") + t + "：" + d);
  L.push("写本工房 " + APP_VERSION + "　" + new Date().toLocaleString("ja-JP"), "ブラウザ：" + br.replace("Edg", "Edge"), "画面：" + screen.width + "×" + screen.height + "（倍率 " + Math.round((devicePixelRatio || 1) * 100) + "%、字の大きさ " + Math.round(UI.scale() * 100) + "%）、窓 " + innerWidth + "×" + innerHeight);
  if(Ura.on){ step("裏方とディスクを調べています"); try{ const r = await Ura.call("check"); L.push("裏方：Python " + r.python + "、" + r.os + "、窓 " + (r.window || "?")); ok("1 手を残す速さ", r.fsync_ms < 50, ms(r.fsync_ms)); }catch(e){ ok("裏方", false, String((e as Error).message)); } } else ok("裏方", false, "つながっていません（起動.bat から開いてください）");
  ok("組版（段の折り返し）", CSS.supports("column-wrap: wrap"), CSS.supports("column-wrap: wrap") ? "使えます" : "ブラウザの更新が要ります（Chrome・Edge 145 以降）"); ok("新しい描き方", Live.state === "on", Live.state === "on" ? "使えます" : "使えません（" + Live.why + "）。4.2 の描き方で動いています"); ok("字の写し", HIC && !!Live.pages?.mirror.hic, HIC ? "速いやり方（Chrome・Edge 157 以降）" : "遅いやり方（ブラウザを新しくすると速くなります）");
  if(Live.kami){ const X = Live.kami.X, g = X.gl; L.push("GPU：" + X.name + "、絵の上限 " + g.getParameter(g.MAX_TEXTURE_IMAGE_UNITS) + "、大きさの上限 " + g.getParameter(g.MAX_TEXTURE_SIZE)); }
  if(Live.state === "on"){
    step("紙を描く速さを測っています"); const t: number[] = []; for(let i = 0; i < 5; i++){ const a = performance.now(); await paintPage(B.cur || 0, Math.min(2, (devicePixelRatio || 1) * B.z)); t.push(performance.now() - a); } ok("画面の紙 1 丁", mid(t) < 120, ms(mid(t)));
    step("書き出しの速さを測っています"); const one = async (k: number) => { const a = performance.now(); const c = await paintPage(B.cur || 0, k); await new Promise<Blob | null>(r => c.toBlob(r)); return performance.now() - a; }; await one(2); const t2 = await one(2); ok("2 倍の書き出し", t2 < 1000, ms(t2)); if(t2 < 1500) L.push("・ 4 倍の書き出し：" + ms(await one(4))); else L.push("・ 4 倍の書き出し：時間がかかりそうなので測っていません");
    const w = SS.w; void w; L.push("・ 書いている間の描き方：" + (Live.slow ? "ブラウザの字を見せて、手が止まったら紙の墨にする" : "いつも紙の墨"));
  }
  const fonts = [["BIZ UDPGothic", "画面の字"], ["Yu Mincho", "游明朝"], ["Meiryo", "メイリオ"]].map(([f, l]) => l + (document.fonts.check("16px '" + f + "'") ? "" : "（未確認）")).join("、"); L.push("字体：" + fonts + "、fonts フォルダ " + ((window as any).__launcherFonts || []).length + " 個");
  return L.join("\n");
}
export const Check = { report, async open(){
  const pre = el("div", { class: "report", text: "調べています…" }), copy = el("button", { class: "mbtn", text: "結果を写す", disabled: true }); let txt = ""; copy.addEventListener("click", () => { void navigator.clipboard.writeText(txt).then(() => UI.toast("写しました。Claude との会話に貼り付けてください")); });
  UI.sheet(el("div", { style: { width: "680px" } }, el("h4", { text: "この PC で動くか調べる" }), pre, el("p", { class: "phint", text: "原稿の中身や名前は入りません。「結果を写す」で写して、Claude に渡せます。" }), el("div", { class: "foot" }, copy, el("button", { class: "mbtn primary", text: "閉じる", onclick: () => UI.closeSheet() })))); await new Promise(r => setTimeout(r, 60)); try{ txt = await report(t => { pre.textContent = t + "…"; }); }catch(e){ txt = "途中で止まりました：" + String((e as Error).message || e); } pre.textContent = txt; copy.disabled = false;
} };
Object.assign(late, { Check });
