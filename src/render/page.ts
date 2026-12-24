/* いまの原稿の i 丁目を、描く仕組みへの注文（PageJob）にする */
import { S } from "../parts/themes.js";
import { Book } from "../layout/book.js";
import { Paper } from "../parts/paper.js";
import { figsOn, drawFig, drawFigFrame, drawFigShadow, eraseUnder, type Fig } from "./figs.js";
import type { G2, PageJob, Relief, Sheet2D } from "./kami.js";
import { inkLook, kindOf, paperLook } from "./looks.js";
import { Mirror } from "./mirror.js";
import { goldDust, patternOf, type Recipe } from "./pattern.js";
import { thingsOn, type Things } from "./things.js";

const B = Book as any, P = Paper as any;
/** 貼り付ける絵の代わりに置く色（つかんでいる図は、紙からいったん離す） */
export interface PageOpt { ts?: number; bare?: boolean; skip?: Set<string>; still?: HTMLImageElement | null; /** paper：紙と枠と頭書きまで。text：字と挿絵まで（置きものは無し）。stamps：そこへ判と書き込みまで。top：封蝋や添え物だけを、何も無い所に */ layer?: "paper" | "text" | "stamps" | "top"; }
const NOTHING = { stamps: null, paste: null, aux: null, ink: null, holes: [], relief: null, waiting: [] } as ReturnType<typeof thingsOn>;
export interface Built { job: PageJob; sig: string; blocks: Element[]; upto: number; waiting: Promise<unknown>[]; figs: Fig[]; }

export class Pages {
  readonly mirror = new Mirror();
  /** その丁に掛かる本文の塊（前から順に並んでいるので、半分ずつ絞って探す） */
  blocksOn(i: number): { list: Element[]; upto: number } {
    const kids = (B.flow as HTMLElement).children, fr = B.flowRect() as DOMRect, page = (k: number): number => { const e = kids[k]!; if(e.hasAttribute("data-gap")) return -1; return (B.posOf(e, fr) as { page: number }).page; };
    let lo = 0, hi = kids.length; const at = (k: number) => { let j = k, p = page(j); while(p < 0 && j > lo){ p = page(--j); } return p < 0 ? 0 : p; };
    while(lo < hi){ const m = (lo + hi) >> 1; if(at(m) < i) lo = m + 1; else hi = m; }
    const list: Element[] = [], z = B.z || 1; let k = lo;
    // 前の丁から続いてきた塊
    for(let j = lo - 1, c = 0; j >= 0 && c < 3; j--, c++){ const q = kids[j]!.getBoundingClientRect(); if((q.bottom - fr.top) / z > i * B.pitch - .5 && q.height > 0) list.unshift(kids[j]!); }
    for(; k < kids.length; k++){ const p = page(k); if(p > i) break; if(p === i || p < 0) list.push(kids[k]!); }
    return { list, upto: Math.min(kids.length, k + 3) };
  }
  /** 装いの値（丁によらない所） */
  private look(ts: number){
    const R = B.paperFor(S) as Recipe, kind = kindOf(R); return { R, kind, ts };
  }
  build(i: number, n: number, opt: PageOpt = {}): Built {
    const ts = opt.ts == null ? (S.tsuyosa == null ? 1 : +S.tsuyosa) : opt.ts, { R, kind } = this.look(ts), M = B.M || B.insetsFor(S), pl = paperLook(R, S as any, i, ts), side = (B.sideOf(i) as string) === "side-r" ? "r" : "l";
    const gloss = (kind === "wove" || kind === "silk" || kind === "parch" ? (+R["gloss"] || 0) * .9 : 0), il = inkLook({ ...(S as any), wear: +R["wear"] || 0 }, kind, pl.amb, [M.mx, M.mt], side, gloss), gold = il.gold, m = this.mirror, bare = !!opt.bare || opt.layer === "paper" || opt.layer === "top";
    const style = m.style(gold), sheet = m.sheet(i, gold, n), { list, upto } = this.blocksOn(i); if(!bare) m.sync(upto);
    const fr = B.flowRect() as DOMRect, z = B.z || 1, sig = bare ? "bare" : list.map(b => { const q = (b.getClientRects()[0] || b.getBoundingClientRect()); return m.id(b) + ":" + m.rev(b) + ":" + Math.round((q.top - fr.top) / z * 50 - i * B.pitch * 50) + (m.wet.has(b) ? "w" : ""); }).join(",") + "|" + freeSig(m, i);
    const figs = opt.layer === "paper" || opt.layer === "top" ? [] : figsOn(i, bare ? [] : list), paste = figs.filter(f => !f.blend), print = figs.filter(f => f.blend), sh = figs.filter(f => f.look === "shadow"), fr2 = figs.filter(f => f.look === "framed"), front = figs.filter(f => f.front && !f.blend);
    const every = opt.layer === "paper" || opt.layer === "text" ? NOTHING : thingsOn(i, n, opt.skip), th: Things = opt.layer === "stamps" ? { ...every, relief: null } : opt.layer === "top" ? { ...NOTHING, relief: every.relief, waiting: every.waiting } : every, dust = goldDust(R, S.w, S.h, pl.seed), geo = B.recipeNeedsGeo(R) || R["ledger"] ? B.geoFor(S) : null, pat = patternOf(R, S.w, S.h, pl.seed, geo, new Set());
    const pv = S.prog && S.prog.kind ? (B.progAlpha(S, i, n) as number) : 0, relief: Relief[] = th.relief ? th.relief.list.slice() : []; let rkey = th.relief ? th.relief.key : ""; const holes = th.holes.slice();
    // 貝葉の紐穴と紐
    if(R["palm"] && R["holes"] !== 0 && opt.layer !== "top"){ const fx = R["holeX"] || .07; for(const x of [S.w * fx, S.w * (1 - fx)]) holes.push([x, S.h / 2, 7.5]); if(R["cordC"]){ const x = S.w * fx, y = S.h / 2, p: [number, number][] = []; for(let k = 0; k <= 24; k++){ const t = k / 24, a = 1 - t; p.push([a * a * a * x + 3 * a * a * t * (x - 6) + 3 * a * t * t * (x + 10) + t * t * t * (x - 4), a * a * a * y + 3 * a * a * t * (y - S.h * .2) + 3 * a * t * t * (y - S.h * .35) + t * t * t * -6]); } const f = new Float32Array(80); p.forEach((q, k) => { f[k * 2] = q[0]; f[k * 2 + 1] = q[1]; }); const c = R["cordC"] as string; relief.push({ prog: "wire", U: { P: f, cnt: p.length, R: 1.7, colr: [1, 3, 5].map(q => parseInt(c.slice(q, q + 2), 16) / 255), mat: 4, tw: 1, C: [0, 0] }, box: [x - 20, -10, x + 20, y + 4] }); rkey += "|cord" + c + x; } }
    const still = opt.still;
    const ink: Sheet2D = {
      ...(m.hic && !still ? { canvas: m.canvas } : {}),
      key: [style, sheet, sig, dust ? dust.key : "", th.ink ? th.ink.key : "", fr2.map(f => f.key).join(), front.map(f => f.key).join(), still ? still.src.length : "", bare ? 1 : 0, opt.layer || "", S.frameC].join("§"),
      draw: (g: G2) => { if(dust) dust.draw(g); if(still) g.drawImage(still, 0, 0, S.w, S.h); else m.draw(g, i); for(const f of fr2) drawFigFrame(g, f); for(const f of front) eraseUnder(g, f); if(th.ink) th.ink.draw(g); }
    };
    const job: PageJob = {
      W: S.w, H: S.h, kind, only: opt.layer === "top", paper: { key: pl.key, U: pl.U }, pattern: pat, ink, inkU: { ...il.U, paperC: pl.U["base"]! }, light: { ts },
      paste: paste.length || th.paste ? { key: paste.map(f => f.key).join() + "|" + (th.paste ? th.paste.key : ""), draw: g => { if(th.paste) th.paste.draw(g); for(const f of paste) drawFig(g, f); } } : null,
      print: print.length || sh.length ? { key: print.concat(sh).map(f => f.key).join(), draw: g => { for(const f of sh) drawFigShadow(g, f); g.globalCompositeOperation = "multiply"; for(const f of print) drawFig(g, f); } } : null,
      aux: th.aux, stamps: th.stamps, holes, relief: relief.length ? { key: rkey, list: relief } : null,
      prog: pv > 0 ? { key: [S.prog.kind, S.w, S.h, pl.seed].join(), amount: pv, mode: S.prog.kind === "frost" ? 1 : 0, draw: g => { const c = P.progCanvas(S.prog.kind, S.w, S.h, pl.seed, 0) as HTMLCanvasElement; g.imageSmoothingQuality = "high"; g.drawImage(c, 0, 0, S.w, S.h); } } : null
    };
    const all = [job.paper.key, pat ? pat.key : "", ink.key, il.key, job.paste?.key, job.print?.key, job.aux?.key, job.stamps?.key, holes.join(), rkey, job.prog ? job.prog.key + pv.toFixed(3) : "", ts].join("¶");
    return { job, sig: all, blocks: list, upto, waiting: th.waiting.concat(figs.filter(f => !f.img.complete).map(f => f.img.decode().catch(() => {}))), figs };
  }
}
function freeSig(m: Mirror, i: number): string { let s = ""; for(const l of [B.freeBack, B.freeFront] as HTMLElement[]) for(const f of l.children) if(Math.abs((+((f as HTMLElement).dataset["p"] || 0)) - i) <= 1) s += m.id(f) + ":" + m.rev(f) + ";"; return s; }
