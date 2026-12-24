/* 画面の紙。見えている丁だけを描き、丁ごとの画布に写して置く（スクロールはブラウザに任せる）。
   変換中の段落は、乾く前の字としてブラウザの字をそのまま見せ、確定したら紙の墨に替える */
import { Bus } from "../base/dom.js";
import { hashStr } from "../base/util.js";
import { S } from "../parts/themes.js";
import { Book } from "../layout/book.js";
import { Fonts } from "../app/fonts.js";
import { Kami, type View } from "./kami.js";
import { Pages, type Built, type PageOpt } from "./page.js";
import { inkLook, paperLook } from "./looks.js";
import { moving, thingsOn } from "./things.js";
import { Objs } from "../edit/objects.js";

const B = Book as any, bus = Bus as any;
interface Pic { cv: HTMLCanvasElement; g: CanvasRenderingContext2D; sig: string; K: number; bare: HTMLCanvasElement | null; bareSig: string; showing: "ink" | "bare"; }
export type State = "off" | "waiting" | "on" | "failed";
const dpr = () => window.devicePixelRatio || 1;

class LiveImpl {
  state: State = "off"; why = ""; kami: Kami | null = null; pages!: Pages;
  private pics = new Map<number, Pic>(); private raf = 0; private busy = false; private again = false; private hold = 0; private times: number[] = [];
  /** 遅い機械か（描くのに 1 コマの何倍もかかる）。書いている間はブラウザの字を見せる */
  slow = false; private dryT = 0; private drying = new Set<Element>(); private native = false; private seen = new Set<number>();
  onState: (s: State) => void = () => {};
  /** 描いた回数（試験で見る） */
  count = 0; private firstDone: (() => void) | null = null; readonly first = new Promise<void>(r => { this.firstDone = r; });

  /** quiet：見えている丁を自分では描かない（見本を描くだけの小窓） */
  init(o: { quiet?: boolean } = {}){
    this.quiet = !!o.quiet; try{ if((window as any).__noKami) throw new Error("試験のために止めてあります"); this.kami = new Kami(); this.pages = new Pages(); }catch(e){ this.fail(e); return; }
    this.kami.X.canvas.addEventListener("webglcontextlost", e => { e.preventDefault(); this.lost(); });
    if(this.quiet){ this.state = "on"; B.v5 = true; this.firstDone?.(); return; }
    this.set("waiting"); this.pages.mirror.onDirty = () => this.request();
    for(const ev of ["layout", "pages", "style", "objs", "scroll", "page", "restored", "loaded", "world", "zoom", "heads"]) bus.on(ev, () => { if(ev === "zoom") this.hold = performance.now() + 140; this.request(); });
    bus.on("objmove", (f: HTMLElement) => this.move(f)); bus.on("objdrop", () => { moving.clear(); this.unlift = true; this.request(); });
    const fl = B.flow as HTMLElement;
    fl.addEventListener("compositionstart", () => { const b = B.caretBlock() as Element | null; if(b) this.wet(b); });
    fl.addEventListener("compositionend", () => this.dry(0)); bus.on("compositionLost", () => this.dry(0));
    fl.addEventListener("input", () => { if(this.slow && !B.composing){ this.toNative(); this.dry(380); } });
    document.addEventListener("visibilitychange", () => { if(document.visibilityState === "visible") this.request(); });
    (document as any).fonts?.addEventListener?.("loadingdone", () => this.redraw());
    this.request();
  }
  private set(s: State){ this.state = s; const on = s === "on"; B.inked = on; if(!on) B.nativeOn = false; (B.el as HTMLElement).classList.toggle("inked", on); document.body.classList.toggle("v5wait", s === "waiting"); B.v5 = s === "on" || s === "waiting"; this.onState(s); bus.emit("screen", s); }
  private fail(e: unknown){ this.why = String((e as Error)?.message || e); console.warn("v5 の描き方を使えません：", e); this.kami = null; for(const p of this.pics.values()) p.cv.remove(); this.pics.clear(); (B.el as HTMLElement).classList.remove("native"); this.set("failed"); B.applyTextures(); this.firstDone?.(); }
  /* GPU の記憶が消えた（省電力やドライバーの入れ直し）。もう一度作り直して描く */
  private lost(){ const n = (this.lostN = this.lostN + 1); if(n > 3){ this.fail(new Error("GPU の計算が何度も止まりました")); return; } setTimeout(() => { try{ this.kami = new Kami(); this.kami.X.canvas.addEventListener("webglcontextlost", e => { e.preventDefault(); this.lost(); }); for(const p of this.pics.values()) p.sig = p.bareSig = ""; this.request(); }catch(e){ this.fail(e); } }, 300 * n); }
  private lostN = 0;
  get on(){ return this.state === "on"; }

  /* ---------- 頼む・順番 ---------- */
  private quiet = false;
  request(){ if(this.quiet) return; if(!this.kami || this.raf) { this.again = true; return; } this.raf = requestAnimationFrame(() => { this.raf = 0; void this.tick(); }); }
  /** 全部描き直す（字体が届いた、設定を戻した など） */
  redraw(){ for(const p of this.pics.values()){ p.sig = ""; p.bareSig = ""; } this.request(); }
  scale(): number { const k = dpr() * (B.z || 1), mx = Math.sqrt(12e6 / (S.w * S.h)); return Math.min(4, mx, Math.max(.4, k)); }
  visible(): number[] { const d = (B.desk as HTMLElement).getBoundingClientRect(), f = (B.fit as HTMLElement).getBoundingClientRect(), p = B.pitch * B.z, a = Math.max(0, Math.floor((d.top - f.top) / p)), b = Math.min(B.n - 1, Math.floor((d.bottom - f.top) / p)); const o: number[] = []; for(let i = a; i <= b; i++) o.push(i); const c = B.cur as number; return o.sort((x, y) => Math.abs(x - c) - Math.abs(y - c)); }
  /** 画面に出ている丁の、いちばん新しい絵（左の一覧の縮小図に使う） */
  picture(i: number): { cv: HTMLCanvasElement; sig: string } | null { const p = this.pics.get(i); return p && p.showing === "ink" && p.sig && this.seen.has(i) ? { cv: p.cv, sig: hashStr(p.sig) + ":" + p.K } : null; }
  private pic(i: number): Pic | null {
    const sheet = B.sheets.children[i] as HTMLElement | undefined; if(!sheet) return null; let p = this.pics.get(i);
    if(!p){ const cv = document.createElement("canvas"); cv.className = "pg-pic"; cv.width = cv.height = 1; p = { cv, g: cv.getContext("2d")!, sig: "", K: 0, bare: null, bareSig: "", showing: "ink" }; this.pics.set(i, p); }
    if(p.cv.parentNode !== sheet) sheet.prepend(p.cv);
    return p;
  }
  private put(p: Pic, src: HTMLCanvasElement, K: number){ const w = src.width, h = src.height; if(p.cv.width !== w || p.cv.height !== h){ p.cv.width = w; p.cv.height = h; } p.cv.style.width = w / K + "px"; p.cv.style.height = h / K + "px"; p.g.globalCompositeOperation = "copy"; p.g.drawImage(src, 0, 0); p.K = K; }

  private async tick(){ if(this.busy){ this.again = true; return; } this.busy = true; try{ await alone(() => this.step()); } finally { this.busy = false; if(this.again) this.request(); } }
  private async step(){
    if(!this.kami || !B.ready || document.visibilityState !== "visible") return;
    const wait = this.hold - performance.now(); if(wait > 0){ setTimeout(() => this.request(), wait + 5); return; }
    this.again = false;
    try{
      const K = this.scale(), vis = this.visible(), n = B.n as number, todo: { i: number; p: Pic; b: ReturnType<Pages["build"]> }[] = [], keep = new Set(vis); for(const i of vis){ keep.add(i - 1); keep.add(i + 1); }
      const near = [...vis]; if(!this.slow && this.state === "on"){ const mx = Math.max(...vis), mn = Math.min(...vis); if(mx + 1 < n) near.push(mx + 1); if(mn > 0) near.push(mn - 1); }
      this.pages.mirror.begin(); for(const i of near){ const p = this.pic(i); if(!p) continue; const b = this.pages.build(i, n, this.opt()); if(b.waiting.length) void Promise.allSettled(b.waiting).then(() => this.request()); if(p.sig === b.sig && p.K === K && p.showing === "ink") continue; todo.push({ i, p, b }); if(this.slow || todo.length >= 3) break; }
      for(const [i, p] of this.pics) if(!keep.has(i) && (i >= n || this.pics.size > 12)){ p.cv.remove(); this.pics.delete(i); }
      if(todo.length){
        if(!this.kami.settled(todo[0]!.b.job)){ setTimeout(() => this.request(), 24); return; }
        const kami = this.kami, m = this.pages.mirror, v: View = { K, to: [0, 0], sz: [S.w, S.h] };
        const stills = new Map<number, HTMLImageElement>(); if(!m.hic) for(const t of todo) stills.set(t.i, await m.still(t.i, K, t.b.upto, x => (Fonts as any).embedCSS(x)));
        await m.inPaint(() => {
          const t0 = performance.now();
          for(const t of todo){
            if(!kami.settled(t.b.job)) continue;
            const b = m.hic ? t.b : this.pages.build(t.i, n, { ...this.opt(), still: stills.get(t.i)! }); if(!kami.settled(b.job)) continue; kami.draw(b.job, v, "p" + t.i); this.count++;
            if(this.times.length < 8){ kami.X.sync(); this.time(performance.now() - t0); }
            this.put(t.p, kami.canvas, K); t.p.sig = t.b.sig; t.p.showing = "ink"; this.seen.add(t.i);
            if(performance.now() - t0 > 26) break;
          }
        });
        if(this.unlift && !document.body.classList.contains("dragging")){ this.unlift = false; for(const f of this.lifted) f.classList.remove("lifted"); this.lifted.clear(); }
        if(this.drying.size){ for(const b of this.drying) b.classList.remove("wet"); this.drying.clear(); }
        if(this.state === "waiting"){ this.set("on"); this.firstDone?.(); }
        this.again = true; bus.emit("drawn");
      } else {
        if(this.native && !this.dryT && !m_composing()){ this.native = B.nativeOn = false; (B.el as HTMLElement).classList.remove("native"); }
        if(this.slow && !this.native) await this.bareOne(vis, K, n);
      }
    }catch(e){ if(this.kami && this.kami.X.lost) return; const msg = String((e as Error)?.message || e); if(/合図/.test(msg)) this.again = true; else { console.error(e); if(this.state === "waiting") this.fail(e); } }
  }
  private opt(): PageOpt { return {}; }
  private time(ms: number){ this.times.push(ms); if(this.times.length >= 4){ const a = this.times.slice(1).sort((x, y) => x - y); this.slow = a[a.length >> 1]! > 55; } }
  /** 描く速さを測り直す（ほかのソフトが GPU を使い始めたとき など） */
  remeasure(){ this.times = []; }

  /* ---------- 書いている間 ---------- */
  private wet(b: Element){ if(this.state !== "on") return; clearTimeout(this.dryT); this.dryT = 0; if(this.slow){ this.toNative(); return; } if(this.pages.mirror.wet.has(b)) return; this.pages.mirror.wet.add(b); b.classList.add("wet"); this.request(); }
  private dry(ms: number){ clearTimeout(this.dryT); const go = () => { this.dryT = 0; for(const b of this.pages.mirror.wet) this.drying.add(b); this.pages.mirror.wet.clear(); this.request(); }; if(ms) this.dryT = window.setTimeout(go, ms); else go(); }
  /* 遅い機械：字の無い絵に替えて、ブラウザの字をそのまま見せる */
  private toNative(){ if(this.native || this.state !== "on") return; let ok = true; for(const i of this.visible()){ const p = this.pics.get(i); if(!p || !p.bare) ok = false; } if(!ok) return; this.native = B.nativeOn = true; (B.el as HTMLElement).classList.add("native"); for(const i of this.visible()){ const p = this.pics.get(i)!; this.put(p, p.bare!, p.K); p.showing = "bare"; } }
  private async bareOne(vis: number[], K: number, n: number){
    for(const i of vis){ const p = this.pics.get(i); if(!p || p.showing !== "ink") continue; const b = this.pages.build(i, n, { ...this.opt(), bare: true }); if(p.bareSig === b.sig + K) continue; const m = this.pages.mirror, fl = m.flow; fl.style.visibility = "hidden";
      try{ const st = m.hic ? null : await m.still(i, K, 0, async () => ""); const bb = st ? this.pages.build(i, n, { ...this.opt(), bare: true, still: st }) : b; await m.inPaint(() => { this.kami!.draw(bb.job, { K, to: [0, 0], sz: [S.w, S.h] }, "p" + i); const c = p.bare || (p.bare = document.createElement("canvas")); c.width = this.kami!.canvas.width; c.height = this.kami!.canvas.height; c.getContext("2d")!.drawImage(this.kami!.canvas, 0, 0); p.bareSig = b.sig + K; }); } finally { fl.style.removeProperty("visibility"); }
      this.again = true; return; }
  }
  /* 置きものを動かしている間も、紙の上で光を受けて見えるように。遅い機械では、動かしている間だけ平らな絵で見せる */
  private lifted = new Set<HTMLElement>(); private unlift = false;
  private move(f: HTMLElement){ if(this.state !== "on") return; if(this.slow){ if(!this.lifted.has(f)){ this.lifted.add(f); f.classList.add("lifted"); } return; } const id = f.dataset["oid"]; if(!id){ this.request(); return; } const w = (+(f.dataset["fw"] || 10)) / 100 * S.w, asp = (+f.offsetHeight || 1) / (+f.offsetWidth || 1); moving.set(id, { size: w, cx: (+(f.dataset["fx"] || 0)) / 100 * S.w + w / 2, cy: (+(f.dataset["fy"] || 0)) / 100 * S.h + w * asp / 2, rot: (+(f.dataset["frot"] || 0)) - (+(f.dataset["rv"] || 0)) }); this.request(); }
}
const m_composing = () => !!B.composing;
/* 写しは 1 つしか無いので、画面の描き直しと書き出しが同時に触らないように、1 つずつ順に動かす */
let gate: Promise<unknown> = Promise.resolve();
function alone<T>(fn: () => Promise<T>): Promise<T> { const r = gate.then(fn, fn); gate = r.catch(() => {}); return r; }
export const Live = new LiveImpl();

/* ---------- 1 丁を好きな大きさで（書き出し・見本・一覧） ---------- */
let off: Kami | null = null;
/** 書き出しは、画面とは別の面で描く（画面の絵を持ち替えないで済むように） */
function offKami(): Kami { if(!off || off.X.lost){ off = new Kami(); off.maxSlots = 1; } return off; }
export function freeOff(){ if(off) off.release(); }
const TILE = 2048, PAD = 26;
let line: Promise<unknown> = Promise.resolve();
/** i 丁目を K 倍で描いた画布を返す。大きいときはタイルに分け、のりしろを付けて描いて真ん中だけを並べる */
export function paintPage(i: number, K: number, opt: PageOpt = {}, step?: (done: number, all: number) => void): Promise<HTMLCanvasElement> {
  const go = line.then(() => paintOne(i, K, opt, step)); line = go.catch(() => {}); return go;
}
async function paintOne(i: number, K: number, opt: PageOpt, step?: (done: number, all: number) => void): Promise<HTMLCanvasElement> {
  B.layoutNow(); const P = Live.pages, m = P.mirror, W = Math.round(S.w * K), H = Math.round(S.h * K), out = document.createElement("canvas"); out.width = W; out.height = H; const g = out.getContext("2d")!; if(!g) throw new Error("画布を作れません");
  const kami = offKami(), hide = opt.layer === "paper", one = W <= TILE && H <= TILE, pad = one ? 0 : Math.ceil(PAD * K), inner = one ? Math.max(W, H) : TILE - 2 * pad, xs = Math.ceil(W / inner), ys = Math.ceil(H / inner), all = xs * ys; let done = 0;
  const build = (still?: HTMLImageElement | null) => { m.begin(); m.book.classList.toggle("kamidake", hide); return P.build(i, B.n, still ? { ...opt, still } : opt); };
  const wait = build().waiting; if(wait.length) await Promise.allSettled(wait); await kami.ready(build().job);
  let still: HTMLImageElement | null = null; const asStill = async () => { build(); still = await m.still(i, K, P.blocksOn(i).upto, x => (Fonts as any).embedCSS(x)); };
  for(let y = 0; y < ys; y++) for(let x = 0; x < xs; x++){
    const px = x * inner, py = y * inner, w = Math.min(inner, W - px), h = Math.min(inner, H - py), v: View = one ? { K, to: [0, 0], sz: [S.w, S.h] } : { K, to: [(px - pad) / K, (py - pad) / K], sz: [TILE / K, TILE / K] };
    const draw = (c: Built) => { kami.draw(c.job, v, "x"); g.drawImage(kami.canvas, pad, pad, w, h, px, py, w, h); };
    await alone(async () => {
      try{
        // 窓が隠れていると写す合図が来ないので、そのときは SVG で写す（絵は同じ）
        if(!still && (!m.hic || document.visibilityState !== "visible")) await asStill();
        if(still){ const c = build(still); await kami.ready(c.job); draw(c); return; }
        const c = build(); await kami.ready(c.job); try{ await m.inPaint(() => draw(c), 20000); }catch(e){ if(!/合図/.test(String(e))) throw e; await asStill(); draw(build(still)); }
      } finally { m.book.classList.remove("kamidake"); }
    });
    step?.(++done, all);
  }
  Live.request(); return out;
}
/* 置きもの 1 つだけの小さな絵（入れる・右の欄の見本）。白っぽい紙に置いて描く */
const small = new Map<string, Promise<string>>();
export function thingPicture(o: any, px: number, key?: string): Promise<string> {
  const k = (key || JSON.stringify([o.kind, o.part, o.params, o.seed])) + "|" + px, hit = small.get(k); if(hit) return hit;
  const go = (async () => {
    await Live.first; if(Live.state !== "on") throw new Error("描けません");
    const Ob = Objs as any, asp = Ob.aspectOf(o) as number, W = Math.max(o.size * 1.12, o.size * asp * 1.12, 30), oo = { ...o, id: "見本:" + k, rot: 0 }, kami = offKami(), K = px / W, base = "#efe6d2", pl = paperLook({ base, mottle: .1, grain: .15 }, { w: W, h: W, seed: 3 }, 0, .5), il = inkLook({ ink: "#3a2c1c", rubric: "#a8322a", accent: "#c9a54f", frameC: "#6a4a2a", inkfx: "", hdfx: "", fs: 16, lh: 2, ls: 0 }, "wove", pl.amb, [0, 0], "l", 0);
    const th = () => { moving.set(oo.id, { cx: W / 2, cy: W / 2, size: o.size, rot: 0 }); try{ return thingsOn(0, 1, undefined, [oo]); } finally { moving.delete(oo.id); } };
    let t = th(); if(t.waiting.length){ await Promise.allSettled(t.waiting); t = th(); }
    const job = { W, H: W, kind: pl.kind, paper: { key: pl.key, U: pl.U }, pattern: null, ink: { key: "見本" + k, draw: (g: CanvasRenderingContext2D) => { t.ink?.draw(g); } }, inkU: { ...il.U, paperC: pl.U["base"]! }, light: { ts: 1 }, paste: t.paste, print: null, aux: t.aux, stamps: t.stamps, holes: t.holes, relief: t.relief, prog: null };
    await kami.ready(job); kami.draw(job, { K, to: [0, 0], sz: [W, W] }, "見本"); const c = document.createElement("canvas"); c.width = c.height = Math.round(px); c.getContext("2d")!.drawImage(kami.canvas, 0, 0); return c.toDataURL("image/webp", .9);
  })(); small.set(k, go); go.catch(() => small.delete(k)); if(small.size > 200) small.delete(small.keys().next().value!); return go;
}
/** 層ごと：紙（枠と頭書きも）・字・置きもの。重ね直すと、1 枚で描いた絵に戻る。
    紙だけ → 字まで → 全部、の 3 枚を描き、前の 1 枚との違いから、その層の色と濃さを逆算する */
export async function paintLayers(i: number, K: number): Promise<{ layer: "paper" | "text" | "objs"; canvas: HTMLCanvasElement }[]> {
  const a = await paintPage(i, K, { layer: "paper" }), b = await paintPage(i, K, { layer: "text" }), text = peel(a, b), th = thingsOn(i, B.n);
  // 判と書き込みは墨なので、紙との差から透ける 1 枚を作る。封蝋や添え物は、じかに透ける 1 枚へ描く（下の紙の枠が写らない）
  const flat = th.stamps || th.paste || th.ink || th.aux || th.holes.length ? peel(over(a, text), await paintPage(i, K, { layer: "stamps" })) : blankLike(a), objs = th.relief ? over(flat, await paintPage(i, K, { layer: "top" })) : flat;
  return [{ layer: "paper", canvas: a }, { layer: "text", canvas: text }, { layer: "objs", canvas: objs }];
}
const blankLike = (a: HTMLCanvasElement) => { const c = document.createElement("canvas"); c.width = a.width; c.height = a.height; return c; };
const px = (c: HTMLCanvasElement) => c.getContext("2d")!.getImageData(0, 0, c.width, c.height);
const sheetOf = (d: ImageData) => { const c = document.createElement("canvas"); c.width = d.width; c.height = d.height; c.getContext("2d")!.putImageData(d, 0, 0); return c; };
function over(a: HTMLCanvasElement, t: HTMLCanvasElement){ const c = document.createElement("canvas"); c.width = a.width; c.height = a.height; const g = c.getContext("2d")!; g.drawImage(a, 0, 0); g.drawImage(t, 0, 0); return c; }
/* under の上に重ねると full になる、いちばん薄い 1 枚 */
function peel(under: HTMLCanvasElement, full: HTMLCanvasElement): HTMLCanvasElement {
  const u = px(under), f = px(full), o = new ImageData(u.width, u.height), a = u.data, b = f.data, q = o.data;
  for(let i = 0; i < b.length; i += 4){
    const ua = a[i + 3]!, fa = b[i + 3]!; let A = 0, mx = Math.abs(fa - ua);
    for(let k = 0; k < 3; k++){ const x = b[i + k]! - a[i + k]!; mx = Math.max(mx, Math.abs(x)); A = Math.max(A, x > 0 ? x / Math.max(1, 255 - a[i + k]!) : x < 0 ? -x / Math.max(1, a[i + k]!) : 0); }
    if(mx < 1 || !fa) continue;
    if(ua < 250) A = Math.max(A, ua >= 255 ? 0 : Math.max(0, (fa - ua) / Math.max(1, 255 - ua))); A = Math.min(1, Math.ceil(A * 255 + .001) / 255);
    // 紙の外（透明な所）へはみ出した分は、できあがりの色をそのまま持つ
    if(ua < 8){ q[i] = b[i]!; q[i + 1] = b[i + 1]!; q[i + 2] = b[i + 2]!; q[i + 3] = fa; continue; }
    for(let k = 0; k < 3; k++) q[i + k] = Math.round(Math.min(255, Math.max(0, a[i + k]! + (b[i + k]! - a[i + k]!) / A)));
    q[i + 3] = Math.round(A * 255);
  }
  return sheetOf(o);
}
