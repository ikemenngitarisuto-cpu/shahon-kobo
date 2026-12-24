/* 本文の写し。
   紙の上の本物の本文は、4.2 と同じふつうの DOM のまま打てるようにしておく（日本語の変換の下線や選択を、
   ブラウザがそのまま出せるように）。描く仕組みへ渡す字は、同じ組みの写しを見えない所に作って、そこから写し取る。
     Chrome・Edge 157 以降：画布の中に置いた写しを drawElementImage で写す（速い）
     それより前　　　　　　：写しを SVG にして絵として読む（遅いが、絵は同じ） */
import { S } from "../parts/themes.js";
import { Book } from "../layout/book.js";
import { Heads } from "../parts/heads.js";
import { Orn, svgURL } from "../parts/ornaments.js";
import { dropcapArt } from "./dropcap.js";
import { GOLD, isGold, mapSVG } from "./svgmap.js";
import type { G2 } from "./kami.js";

const B = Book as any, H = Heads as any, O = Orn as any;
const BLANK = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
export interface Golds { ink: boolean; head: boolean; frame: boolean; accent: boolean; rubric: boolean; }
type PaintCanvas = HTMLCanvasElement & { content?: string; requestPaint?: () => void; onpaint?: ((e: Event) => void) | null };
type DrawEl = G2 & { drawElementImage?: (el: Element, sx: number, sy: number, sw: number, sh: number, dx: number, dy: number, dw: number, dh: number, o?: object) => void };

/** 画布の中の DOM を写せるブラウザか */
export const HIC = (() => { try{ const c = document.createElement("canvas") as PaintCanvas; c.setAttribute("content", "drawable"); return c.content === "drawable" && "drawElementImage" in CanvasRenderingContext2D.prototype && typeof c.requestPaint === "function"; }catch(e){ return false; } })();

export class Mirror {
  readonly canvas: PaintCanvas; readonly book: HTMLElement;
  private sheets: HTMLElement; private back: HTMLElement; private front: HTMLElement; readonly flow: HTMLElement;
  private clones = new WeakMap<Element, { el: HTMLElement; rev: number; gone: boolean }>();
  private revs = new WeakMap<Element, number>(); private ids = new WeakMap<Element, number>(); private nId = 0; private tick = 1;
  private mo: MutationObserver; private styleKey = ""; private sheetKeys = new Map<number, string>();
  /** 使えない（写す合図が来ない）と分かったら false になる */
  hic = HIC;
  /** 変換中・書いている最中の段落。写しでは場所だけ取って、字は出さない */
  wet = new Set<Element>();
  onDirty: () => void = () => {};

  constructor(){
    const c = this.canvas = document.createElement("canvas") as PaintCanvas; c.id = "utsushi"; c.setAttribute("aria-hidden", "true"); c.width = c.height = 8;
    if(HIC) c.setAttribute("content", "drawable");
    this.book = document.createElement("div"); if(HIC) this.book.setAttribute("drawable", "");
    const d = (cl: string) => { const e = document.createElement("div"); e.className = cl; return e; };
    this.sheets = d(""); this.back = d("pg-free back"); this.flow = d("flow"); this.front = d("pg-free front"); this.book.append(this.sheets, this.back, this.flow, this.front);
    if(HIC) c.append(this.book); else { const w = d("utsushi-out"); w.append(this.book); document.body.append(w); }
    document.body.append(c);
    this.mo = new MutationObserver(l => { this.note(l); });
    for(const t of [B.flow, B.freeBack, B.freeFront] as HTMLElement[]) this.mo.observe(t, { childList: true, characterData: true, attributes: true, attributeOldValue: true, subtree: true });
  }
  private top(n: Node | null): Element | null { while(n && n.parentNode && n.parentNode !== B.flow && n.parentNode !== B.freeBack && n.parentNode !== B.freeFront) n = n.parentNode; return n && n.parentNode && n.nodeType === 1 ? n as Element : null; }
  private note(l: MutationRecord[]){
    let any = false; for(const m of l){ if(m.type === "attributes" && m.attributeName === "class" && this.sameClass(m)) continue; any = true; const t = m.target === B.flow || m.target === B.freeBack || m.target === B.freeFront ? null : this.top(m.target); if(t) this.revs.set(t, ++this.tick); }
    if(any) this.onDirty();
  }
  /* 画面用の印の付け外しだけなら、中身は変わっていない */
  private sameClass(m: MutationRecord){ const f = (s: string | null) => (s || "").split(/\s+/).filter(x => x && x !== "wet" && x !== "is-dragging" && x !== "lifted").join(" "); return f(m.oldValue) === f((m.target as Element).className); }
  flush(){ const l = this.mo.takeRecords(); if(l.length) this.note(l); }
  rev(b: Element){ return this.revs.get(b) || 0; }
  id(b: Element){ let v = this.ids.get(b); if(!v){ v = ++this.nId; this.ids.set(b, v); } return v; }

  /* ---------- 装い ---------- */
  /** 色と字体と枠の線画を、写し取りの約束の色（金だけ特別な色）にして当てる */
  style(gold: Golds): string {
    const v = B.varsFor(S) as Record<string, string>, cls = B.classesFor(S, "printing cap") as string, paper = (S.paper && S.paper.base) || "#e7dab9";
    const o: Record<string, string> = { ...v, "--gold-c": GOLD, "--gold": `linear-gradient(${GOLD},${GOLD})`, "--ink-halo": "transparent", "--glow": "transparent", "--glow-soft": "transparent" };
    if(gold.ink) o["--ink"] = o["--ink-soft"] = GOLD; if(gold.rubric) o["--rubric"] = o["--rubric-soft"] = GOLD; if(gold.frame) o["--frame"] = GOLD; if(gold.accent) o["--accent"] = GOLD;
    o["--bt-g"] = B.boutenURL(GOLD); if(gold.ink) o["--bt"] = o["--bt-g"]!; if(gold.rubric) o["--bt-r"] = o["--bt-g"]!;
    const dv = O.divider(S.divider, S.accent) as string, dvv = O.dividerV(S.divider, S.accent) as string, dc = O.hasDropBG(S.dropcap) ? dropcapArt(S.dropcap, S.rubric, S.accent, paper) || (O.dropcapBG(S.dropcap, S.rubric, S.accent, paper) as string) : "";
    const U = (s: string, g: boolean) => s ? `url("${svgURL(mapSVG(s, { paper, gold: g }))}")` : "none";
    o["--div-url"] = U(dv, gold.accent); o["--div-url-v"] = U(dvv, gold.accent); o["--dc-url"] = U(dc, true);
    const key = cls + JSON.stringify(o); if(key === this.styleKey) return key;
    this.styleKey = key; this.book.className = cls; this.book.removeAttribute("style"); for(const k in o) this.book.style.setProperty(k, o[k]!);
    this.sheetKeys.clear(); this.sheets.textContent = "";
    return key;
  }
  /** 丁 1 枚ぶんの、枠・頭書き・脚・柱・丁付 */
  sheet(i: number, gold: Golds, n: number): string {
    const live = B.sheets.children[i] as HTMLElement | undefined; if(!live) return "";
    const paper = (S.paper && S.paper.base) || "#e7dab9", first = i === 0, last = i === n - 1, hp = S.head && S.head.id ? S.head.pages || "first" : "none", fp = S.foot && S.foot.id ? S.foot.pages || "last" : "none";
    const frame = S.framePages === "first" && !first || S.framePages === "notfirst" && first ? "" : O.frame(S.frame, S.w, S.h, S.frameC, { mx: S.mx, mt: S.mt, mb: S.mb }, { paper, accent: S.accent, rubric: S.rubric, seed: S.seed }) as string || "";
    const hd = hp === "all" || hp === "first" && first ? H.head(S) : hp === "first" && S.head.cont ? H.head(S, true) : null, ft = fp === "all" || fp === "last" && last ? H.foot(S) : null;
    const hi = (B._hidden || "") as string;      // いま打っている欄（字が二重に出ないように）
    const metal = isGold(S.frameC) || S.frame === "radiant", m = (s: string) => mapSVG(s, { paper, gold: gold.frame || gold.accent, metal });
    const key = [frame.length, frame && S.frameC, S.accent, S.rubric, hd && hd.svg, ft && ft.svg, live.children[2]!.textContent, live.lastElementChild!.textContent, live.className, hi].join("|");
    if(this.sheetKeys.get(i) !== key){
      this.sheetKeys.set(i, key); let e = this.sheets.querySelector<HTMLElement>(`:scope > [data-i="${i}"]`); if(!e){ e = document.createElement("div"); e.dataset["i"] = String(i); this.sheets.append(e); }
      e.className = live.className.replace(/\bfx\b/, ""); e.style.top = i * B.pitch + "px";
      e.innerHTML = `<div class="pg-frame">${frame ? m(frame) : ""}</div><div class="pg-hd">${hd ? m(hd.svg) : ""}</div><div class="pg-ft">${ft ? m(ft.svg) : ""}</div><div class="pg-head"></div><div class="pg-folio"></div>`;
      for(const s of e.querySelectorAll("svg")){ s.setAttribute("width", S.w); s.setAttribute("height", S.h); (s as SVGElement).style.display = "block"; }
      e.children[3]!.textContent = live.children[2]!.textContent; e.lastElementChild!.textContent = live.lastElementChild!.textContent;
    } else { const e = this.sheets.querySelector<HTMLElement>(`:scope > [data-i="${i}"]`); if(e) e.style.top = i * B.pitch + "px"; }
    return key;
  }
  dropSheets(keep: Set<number>){ for(const e of [...this.sheets.children] as HTMLElement[]) if(!keep.has(+e.dataset["i"]!)){ this.sheetKeys.delete(+e.dataset["i"]!); e.remove(); } }

  /* ---------- 本文 ---------- */
  private clean(c: HTMLElement){ for(const e of [c, ...c.querySelectorAll<HTMLElement>("*")]){ for(const a of ["contenteditable", "spellcheck", "id", "tabindex"]) if(e.hasAttribute(a)) e.removeAttribute(a); if(e.classList.contains("wet")) e.classList.remove("wet"); if(e.tagName === "IMG"){ const im = e as HTMLImageElement, w = +(im.getAttribute("width") || 0), h = +(im.getAttribute("height") || 0); if(w && h) im.style.aspectRatio = w + " / " + h; im.setAttribute("src", BLANK); im.removeAttribute("srcset"); } } return c; }
  private match(src: Element, dst: HTMLElement, upto: number){
    const kids = src.children; let at: Element | null = dst.firstElementChild; const n = Math.min(kids.length, upto);
    for(let i = 0; i < n; i++){
      const b = kids[i]!, r = this.rev(b), gone = this.wet.has(b); let c = this.clones.get(b);
      if(!c || c.rev !== r){ const el = this.clean(b.cloneNode(true) as HTMLElement); if(gone) el.style.visibility = "hidden"; if(c && c.el.parentNode === dst){ if(at === c.el) at = el; c.el.replaceWith(el); } c = { el, rev: r, gone }; this.clones.set(b, c); }
      else if(c.gone !== gone){ c.gone = gone; if(gone) c.el.style.visibility = "hidden"; else c.el.style.removeProperty("visibility"); }
      if(at === c.el) at = at.nextElementSibling; else dst.insertBefore(c.el, at);
    }
    while(at){ const x: Element | null = at.nextElementSibling; at.remove(); at = x; }
  }
  private need = 0;
  /** これから何丁か続けて写す、という区切り。いちばん先の丁まで足りるように写しを残す */
  begin(){ this.need = 0; }
  /** 本文の写しを、いまの本文に合わせる。upto はここまでの塊で足りる、という数（長い原稿で、先の丁を作らないため） */
  sync(upto: number){ this.flush(); this.need = Math.max(this.need, upto); this.match(B.flow, this.flow, this.need); this.match(B.freeBack, this.back, 1e9); this.match(B.freeFront, this.front, 1e9); }

  /* ---------- 写す ---------- */
  private queue: (() => void)[] = []; private missed = 0;
  /** 画布の描き直しの合図に合わせて fn を動かす（同じ画面の更新の中で終わる） */
  inPaint<T>(fn: () => T, wait = 6000): Promise<T> {
    if(!this.hic) return Promise.resolve().then(fn);
    return new Promise<T>((res, rej) => {
      let done = false; const fire = () => { if(done) return; done = true; clearTimeout(t); this.missed = 0; try{ res(fn()); }catch(e){ rej(e); } };
      // 合図が続けて来ないブラウザでは、あきらめて SVG で写す（窓が隠れているときは、来ないのがふつう）
      const t = setTimeout(() => { if(done) return; done = true; if(document.visibilityState === "visible" && ++this.missed >= 2) this.hic = false; rej(new Error("写す合図が来ません")); }, wait);
      this.queue.push(fire); this.canvas.onpaint = () => { const q = this.queue; this.queue = []; for(const f of q) f(); }; this.canvas.requestPaint!();
    });
  }
  /** i 丁目の字を、紙の座標に合わせた画布へ写す（inPaint の中で呼ぶ） */
  draw(g: G2, i: number){ (g as DrawEl).drawElementImage!(this.book, 0, i * B.pitch, S.w, S.h, 0, 0, S.w, S.h, { preserveElementGeometry: true }); }

  /** drawElementImage が無いとき：その丁の字を SVG の絵にする */
  async still(i: number, K: number, blocks: number, css: (xml: string) => Promise<string>): Promise<HTMLImageElement> {
    const b = this.book.cloneNode(false) as HTMLElement, sh = document.createElement("div"), e = this.sheets.querySelector(`:scope > [data-i="${i}"]`); b.removeAttribute("drawable"); if(e) sh.append(e.cloneNode(true));
    const fl = this.flow.cloneNode(false) as HTMLElement; for(let k = 0; k < Math.min(blocks, this.flow.children.length); k++) fl.append(this.flow.children[k]!.cloneNode(true));
    b.append(sh, this.back.cloneNode(true), fl, this.front.cloneNode(true));
    let xml = new XMLSerializer().serializeToString(b); if(xml.includes("blob:")) xml = xml.replace(/url\(&quot;blob:[^)]*\)/g, "none");
    const st = document.getElementById("pagecss")!.textContent! + "*{box-sizing:border-box}" + await css(xml);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${S.w * K}" height="${S.h * K}" viewBox="0 0 ${S.w} ${S.h}"><foreignObject x="0" y="0" width="${S.w}" height="${S.h}"><div xmlns="http://www.w3.org/1999/xhtml" lang="ja" xml:lang="ja" style="width:${S.w}px;height:${S.h}px;overflow:hidden;position:relative;margin:0;padding:0"><style><![CDATA[${st}]]></style><div style="position:absolute;left:0;top:${-i * B.pitch}px;width:${S.w}px">${xml}</div></div></foreignObject></svg>`;
    const im = new Image(); im.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg); await im.decode(); return im;
  }
}
