/* 装丁の見本の絵。
   棚の札：配る zip に入っている、前もって描いた絵（見本\名前.webp）。無ければ、下のやり方で描く
   大きな見本・登録した装い・取り合わせ：隠した小窓で同じ HTML をもう 1 つ動かし、本物と同じ計算で 1 丁目を描く
   じかに開いた HTML（file:）では小窓をのぞけないので、4.2 の描き方の小さな組みを出す */
import { el } from "./ui.js";
import { Ura } from "../doc/ura.js";

interface Win extends Window { Grimoire: { mihon(X: object, html: string, K: number): Promise<HTMLCanvasElement>; _: any }; }
let frame: Promise<Win> | null = null, line: Promise<unknown> = Promise.resolve();
function open(): Promise<Win> {
  return frame || (frame = new Promise((res, rej) => {
    const f = document.createElement("iframe"); f.id = "mihon"; f.title = "見本を描く所"; f.setAttribute("aria-hidden", "true"); f.tabIndex = -1; Object.assign(f.style, { position: "fixed", left: "0", bottom: "0", width: "8px", height: "8px", border: "0", opacity: "0", pointerEvents: "none", zIndex: "-1" });
    f.onload = async () => { try{ const w = f.contentWindow as Win; for(let i = 0; i < 200 && !w.Grimoire?.mihon; i++) await new Promise(r => setTimeout(r, 50)); if(!w.Grimoire?.mihon) throw new Error("見本の窓が開きません"); await w.Grimoire._.Live.first; if(w.Grimoire._.Live.state !== "on") throw new Error("描けません"); res(w); }catch(e){ frame = null; f.remove(); rej(e); } };
    f.src = "/#mihon"; document.body.append(f);
  }));
}
export const Mihon = {
  /** この窓で、本物の描き方の見本が描けるか */
  get can(){ return /^https?:$/.test(location.protocol); },
  /** 設定 X・本文 html の 1 丁目を、幅 w（CSS px）で描く。頼まれた順に 1 枚ずつ。alive が false を返したら、描かずに捨てる */
  draw(X: { w: number; h: number }, html: string, w: number, alive: () => boolean = () => true): Promise<HTMLCanvasElement> {
    const go = line.then(async () => { if(!alive()) throw new Error("やめた"); const f = await open(), k = (window.devicePixelRatio || 1), c = await f.Grimoire.mihon(JSON.parse(JSON.stringify(X)), html, w * k / X.w), o = document.createElement("canvas"); o.width = c.width; o.height = c.height; o.getContext("2d")!.drawImage(c, 0, 0); o.style.width = w + "px"; o.style.height = Math.round(w * X.h / X.w) + "px"; return o; }); line = go.catch(() => {}); return go;
  },
  /** 前もって描いてある見本 */
  still(id: string, w: number): HTMLImageElement | null { return Ura.on && Ura.info["mihon"] && /^[a-z0-9]+$/.test(id) ? el("img", { src: "/mihon/" + id + ".webp", alt: "", loading: "lazy", decoding: "async", style: { width: w + "px" } }) : null; }
};
