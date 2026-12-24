/* 1 丁を描く。
   紙の単位（丁の幅と高さ）で計算し、倍率 K と描く範囲（to・sz）を変えても同じ絵になる。
   画面の紙も、書き出す絵も、見本の小さな絵も、ここを通る */
import { GX, type Tex, type UVal } from "./gl.js";
import { paperFS, type KindName } from "./glsl_paper.js";
import { FS_BLUR, FS_COMP, FS_FLAT, FS_GEO, FS_KNOB, FS_RIB, FS_SEP, FS_TOP, FS_WAX, FS_WIRE } from "./glsl_ink.js";

export type G2 = CanvasRenderingContext2D;
/** 2D の画布に描く面。key が同じなら描き直さない */
export interface Sheet2D { key: string; draw(g: G2, K: number): void; /** この画布に描く（画布の中の DOM を写すときは、その画布でないと写せない） */ canvas?: HTMLCanvasElement; }
export interface Relief { prog: "wax" | "rib" | "wire" | "knob" | "flat"; U: Record<string, UVal>; /** 紙の上の範囲 */ box: [number, number, number, number]; crest?: { key: string; draw(g: G2, n: number): void }; }
export interface PageJob { /** 紙を敷かず、封蝋や添え物だけを描く */ only?: boolean;
  W: number; H: number;
  kind: KindName; paper: { key: string; U: Record<string, UVal> };
  pattern?: { key: string; color(g: G2, K: number): void; height(g: G2, K: number): void } | null;
  ink: Sheet2D; inkU: Record<string, UVal>;
  paste?: Sheet2D | null;     // 紙に貼った不透明なもの（挿絵・収入印紙）
  print?: Sheet2D | null;     // 紙に刷ったもの（乗算でなじませる挿絵）
  aux?: Sheet2D | null;       // 赤：浮き出しの高さ、緑：判のかすれ（1 が中くらい）
  stamps?: Sheet2D | null;    // 判
  prog?: (Sheet2D & { amount: number; mode: number }) | null;
  holes?: [number, number, number][];
  relief?: { key: string; list: Relief[] } | null;
  light?: { ts: number };
}
export interface View { K: number; to: [number, number]; sz: [number, number]; }

const cv = (w: number, h: number): HTMLCanvasElement => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
const BASE = ["sep", "blur", "geo", "comp", "top"];
const SRC: Record<string, () => string> = { sep: () => FS_SEP, blur: () => FS_BLUR, geo: () => FS_GEO, comp: () => FS_COMP, top: () => FS_TOP, wax: () => FS_WAX, rib: () => FS_RIB, wire: () => FS_WIRE, knob: () => FS_KNOB, flat: () => FS_FLAT };

interface Kept { key: string; ts: Tex[]; }
interface Slot { view: string; use: number; paper?: Kept; paste?: Kept; print?: Kept; aux?: Kept; stamps?: Kept; prog?: Kept; relief?: Kept; }
const LAYERS = ["paper", "paste", "print", "aux", "stamps", "prog", "relief"] as const;

export class Kami {
  readonly X: GX;
  readonly canvas: HTMLCanvasElement;
  private none: Tex;
  private slots: Slot[] = [];
  private tick = 0;
  private work = new Map<string, HTMLCanvasElement>();
  private crests = new Map<string, Tex>();
  /* 直前に描いた字と仕上げの面（同じ丁を描き直すときに使い回す） */
  private last: { view: string; ink: string; TX: Tex; SP: Tex; SP1: Tex; SP2: Tex } | null = null;
  maxSlots = 3;

  constructor(){
    this.canvas = cv(16, 16);
    this.X = new GX(this.canvas);
    this.none = this.X.tex(2, 2, "rgba8"); this.X.clear([this.none]);
    for(const n of BASE) this.X.want(n, SRC[n]!);
  }
  static need(job: PageJob){ const s = new Set([...BASE, "p:" + job.kind]); for(const r of job.relief?.list || []) s.add(r.prog); return [...s]; }
  private want(names: string[]){ for(const n of names) this.X.want(n, n.startsWith("p:") ? () => paperFS(n.slice(2) as KindName) : SRC[n]!); }
  /** その丁に要る計算の用意。できていれば true（画面は止めない） */
  settled(job: PageJob){ const n = Kami.need(job); this.want(n); return this.X.settled(n); }
  async ready(job: PageJob){ const n = Kami.need(job); this.want(n); await this.X.ready(n); }

  private ctx(name: string, w: number, h: number, v: View, own?: HTMLCanvasElement): G2 {
    let c = own || this.work.get(name); if(!c){ c = cv(w, h); this.work.set(name, c); }
    const g = c.getContext("2d")!;
    if(c.width !== w || c.height !== h){ c.width = w; c.height = h; }
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = "source-over"; g.clearRect(0, 0, w, h);
    g.setTransform(v.K, 0, 0, v.K, -v.to[0] * v.K, -v.to[1] * v.K);
    return g;
  }
  private blur(src: Tex, sig: number, K: number): Tex {
    const X = this.X, big = sig * K > 6, w = big ? Math.max(1, src.w >> 1) : src.w, h = big ? Math.max(1, src.h >> 1) : src.h, sg = Math.max(.3, sig * K * (big ? .5 : 1));
    const a = X.tex(w, h), b = X.tex(w, h);
    X.run("blur", [a], { T: src, dir: [1 / w, 0], sig: sg }); X.run("blur", [b], { T: a, dir: [0, 1 / h], sig: sg });
    X.give(a); return b;
  }
  private crest(c: NonNullable<Relief["crest"]>): Tex {
    const hit = this.crests.get(c.key); if(hit) return hit;
    const n = 768, X = this.X, k = cv(n, n), g = k.getContext("2d")!; g.fillStyle = "#000"; g.fillRect(0, 0, n, n); c.draw(g, n);
    const t = X.send(X.tex(n, n, "rgba8"), k), a = X.tex(n, n), b = X.tex(n, n);
    X.run("blur", [a], { T: t, dir: [1 / n, 0], sig: 2.6 }); X.run("blur", [b], { T: a, dir: [0, 1 / n], sig: 2.6 }); X.give(a); X.give(t);
    this.crests.set(c.key, b);
    if(this.crests.size > 8){ const [k0, t0] = this.crests.entries().next().value!; this.crests.delete(k0); X.give(t0); }
    return b;
  }
  private slot(view: string): Slot {
    this.tick++;
    let s = this.slots.find(x => x.view === view);
    if(!s){
      while(this.slots.length >= this.maxSlots){ const old = this.slots.reduce((a, b) => a.use < b.use ? a : b); this.free(old); this.slots.splice(this.slots.indexOf(old), 1); }
      s = { view, use: 0 }; this.slots.push(s);
    }
    s.use = this.tick; return s;
  }
  private free(s: Slot){ for(const l of LAYERS){ const k = s[l]; if(k){ k.ts.forEach(t => this.X.give(t)); s[l] = undefined; } } }
  private keep(s: Slot, l: typeof LAYERS[number], key: string, make: () => Tex[]): Tex[] {
    const k = s[l]; if(k && k.key === key) return k.ts;
    if(k) k.ts.forEach(t => this.X.give(t));
    s[l] = undefined; const ts = make(); s[l] = { key, ts }; return ts;
  }
  /** 持っている面をすべて手放す（窓が隠れたときや、書き出しのあと） */
  release(){ this.slots.forEach(s => this.free(s)); this.slots = []; if(this.last){ const l = this.last; [l.TX, l.SP, l.SP1, l.SP2].forEach(t => this.X.give(t)); this.last = null; } this.X.trim(); }

  /** 描く。できあがりは this.canvas の左上 w×h 画素。id は面の使い回しの目印（丁の番号など） */
  draw(job: PageJob, v: View, id: string): { w: number; h: number } {
    const X = this.X, K = v.K, w = Math.max(1, Math.round(v.sz[0] * K)), h = Math.max(1, Math.round(v.sz[1] * K));
    if(X.lost) throw new Error("GPU の計算が途中で止まりました");
    if(this.canvas.width !== w || this.canvas.height !== h){ this.canvas.width = w; this.canvas.height = h; }
    const vk = id + "|" + w + "x" + h + "|" + v.to.join(",") + "|" + K, s = this.slot(vk), N = this.none, ts = job.light?.ts ?? 1;
    const PS = [w / K, h / K], B: Record<string, UVal> = { PG: [job.W, job.H], PT: PS, PS, TO: v.to, K, px: [1 / w, 1 / h], seed: job.paper.U["seed"] as number };
    const flat = (name: string, sh: Sheet2D) => { const g = this.ctx(name, w, h, v, sh.canvas); g.save(); sh.draw(g, K); g.restore(); return X.send(X.tex(w, h, "rgba8"), g.canvas); };

    // ---- 紙 ----
    const pk = job.kind + "|" + job.paper.key + "|" + (job.pattern ? job.pattern.key : "");
    const [P0, P1] = this.keep(s, "paper", pk, () => {
      let pat = N, hm = N; const p = job.pattern;
      if(p){
        const g = this.ctx("pat", w, h, v); g.save(); p.color(g, K); g.restore(); pat = X.send(X.tex(w, h, "rgba8"), g.canvas);
        // 高さは、色とは別の画布に描く。同じ画布を続けて送ると、前の絵がそのまま届くブラウザがある（Chromium 148 で確かめた）
        const q = this.ctx("patH", w, h, v); q.save(); q.setTransform(1, 0, 0, 1, 0, 0); q.fillStyle = "rgb(128,0,0)"; q.fillRect(0, 0, w, h); q.restore(); q.save(); p.height(q, K); q.restore(); hm = X.send(X.tex(w, h, "rgba8"), q.canvas);
      }
      const a = X.tex(w, h), b = X.tex(w, h, "rgba8");
      X.run("p:" + job.kind, [a, b], { ...B, ...job.paper.U, PAT: pat, HM: hm, patOn: p ? 1 : 0 });
      if(p){ X.give(pat); X.give(hm); }
      return [a, b];
    }) as [Tex, Tex];

    // ---- 動かない物 ----
    const one = (l: "paste" | "print" | "aux" | "stamps" | "prog", sh: Sheet2D | null | undefined, sig?: number): Tex[] | null => sh ? this.keep(s, l, sh.key, () => { const t = flat(l, sh); return sig ? [t, this.blur(t, sig, K)] : [t]; }) : null;
    const pt = one("paste", job.paste), fm = one("print", job.print), em = one("aux", job.aux, .7), st = one("stamps", job.stamps, .8), pr = one("prog", job.prog);
    let ob: Tex[] | null = null;
    if(job.relief && job.relief.list.length) ob = this.keep(s, "relief", job.relief.key, () => {
      const a = X.tex(w, h), b = X.tex(w, h, "rgba8"); X.clear([a, b]);
      for(const r of job.relief!.list){
        const x0 = (r.box[0] - v.to[0]) / PS[0]!, y0 = (r.box[1] - v.to[1]) / PS[1]!, x1 = (r.box[2] - v.to[0]) / PS[0]!, y1 = (r.box[3] - v.to[1]) / PS[1]!;
        if(x1 <= 0 || y1 <= 0 || x0 >= 1 || y0 >= 1) continue;
        X.run(r.prog, [a, b], { ...B, ...r.U, ...(r.crest ? { crest: this.crest(r.crest) } : {}) }, { over: true, box: [Math.max(0, x0), Math.max(0, y0), Math.min(1, x1), Math.min(1, y1)] });
      }
      return [a, b, this.blur(a, 2.2, K)];
    });

    // ---- 字 ----
    let L = this.last;
    if(L && (L.view !== vk || L.ink !== job.ink.key)){ [L.TX, L.SP, L.SP1, L.SP2].forEach(t => X.give(t)); L = this.last = null; }
    if(!L){
      const TX = flat("ink", job.ink), SP = X.tex(w, h, "rgba8"); X.run("sep", [SP], { TX, paperC: job.inkU["paperC"]! });
      L = this.last = { view: vk, ink: job.ink.key, TX, SP, SP1: this.blur(SP, .55, K), SP2: this.blur(SP, 2, K) };
    }

    // ---- 光を当てる ----
    const lx = -.5, ly = -.62, lz = .60, n1 = Math.hypot(lx, ly, lz), k1 = lx * .84, k2 = -.62, k3 = .66, n2 = Math.hypot(k1, k2, k3);
    const LL = [lx / n1, ly / n1, lz / n1], LK = [k1 / n2, k2 / n2, k3 / n2], holes = new Float32Array(32); (job.holes || []).slice(0, 8).forEach((q, i) => holes.set([q[0], q[1], q[2], 0], i * 4));
    const GE = X.tex(w, h), CO = X.tex(w, h);
    const A: Record<string, UVal> = { ...B, ...job.inkU, L: LL, LK, ts, P0, P1, TX: L.TX, SP: L.SP, SP1: L.SP1, SP2: L.SP2, PT: pt ? pt[0]! : N };
    X.run("geo", [GE], { ...A, EM: em ? em[1]! : N, emb: em ? 1 : 0 });
    X.run("comp", [CO], { ...A, GEO: GE, FM: fm ? fm[0]! : N, ST: st ? st[0]! : N, STB: st ? st[1]! : N, PRG: pr ? pr[0]! : N, AUX: em ? em[0]! : N, auxOn: em ? 1 : 0, ptOn: pt ? 1 : 0, fmOn: fm ? 1 : 0, stOn: st ? 1 : 0, prOn: job.prog ? job.prog.amount : 0, prMode: job.prog ? job.prog.mode : 0, hole: holes });
    X.run("top", null, { ...B, L: LL, LK, COL: CO, OH: ob ? ob[0]! : N, OC: ob ? ob[1]! : N, OHB: ob ? ob[2]! : N, obOn: ob ? 1 : 0, flip: 1, bare: job.only ? 1 : 0 });
    X.give(GE); X.give(CO);
    return { w, h };
  }
}
