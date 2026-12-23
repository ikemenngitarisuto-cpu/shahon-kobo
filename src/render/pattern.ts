/* 線で描く地模様と傷み。4.2 の描き手を 1 つずつ呼び、色の面と、高さの面（盛り上がり・くぼみ・穴）に分けて描く。
   式で描くもの（肌理・まだら・簀の目・折り目・焼け・しみなど）はここでは描かない */
import { hashStr, mix, rng } from "../base/util.js";
import { Paper } from "../parts/paper.js";
import { isGold, GOLD } from "./svgmap.js";
import type { G2 } from "./kami.js";

export type Recipe = Record<string, any>;
interface Ctx { W: number; H: number; k: number; rand: () => number; R: Recipe; base: string; tint: string; geo: any; objInPaper?: boolean; }
type Draw = (g: G2, X: Ctx, v: any) => void;
const P = Paper as any, T = P.PART as Record<string, (...a: any[]) => void>;
const extra = (key: string): Draw => (g, X, v) => { P.runExtra(key, g, X, v); };

/* 名前 → 描き方、高さ（正は盛り上がり、負はくぼみ。1 で紙の単位 7 ぶん） */
const COLOR: Record<string, { draw: Draw; h?: number; matte?: number }> = {
  ledger: { draw: extra("ledger") }, palimpsest: { draw: extra("palimpsest") }, guilloche: { draw: extra("guilloche") },
  ripples: { draw: extra("ripples"), h: .16 }, seaweed: { draw: extra("seaweed"), h: .14 },
  leaf: { draw: (g, X, v) => T["leafVeins"]!(g, X.W, X.H, X.k, X.rand, v, mix(X.tint, "#2e4a1a", .5)), h: .45 },
  grid: { draw: (g, X, v) => T["grid"]!(g, X.W, X.H, X.k, X.rand, v, X.R["gridC"] || X.tint, X.R["gridStep"]) },
  ruled: { draw: (g, X, v) => T["ruled"]!(g, X.W, X.H, X.k, v, X.R["ruledC"] || "#6f8aa6", X.geo, X.R["ruledStyle"] === "plain") },
  watermark: { draw: (g, X, v) => T["watermark"]!(g, X.W, X.H, X.k, v, X.base), h: -.10 },
  stars: { draw: (g, X, v) => T["stars"]!(g, X.W, X.H, X.k, X.rand, v) },
  nebula: { draw: (g, X, v) => T["nebula"]!(g, X.W, X.H, X.k, X.rand, v, X.R["nebulaC"]) },
  ghost: { draw: (g, X, v) => T["ghost"]!(g, X.W, X.H, X.k, X.rand, v, X.R["ghostC"] || "#2a241d", X.geo) },
  frost: { draw: (g, X, v) => T["frost"]!(g, X.W, X.H, X.k, X.rand, v), h: .22 },
  mildew: { draw: (g, X, v) => T["mildew"]!(g, X.W, X.H, X.k, X.rand, v, X.base), h: .10 },
  wedges: { draw: extra("wedges"), h: -.62 }, cracks: { draw: extra("cracks"), h: -.55 }, moss: { draw: extra("moss"), h: .42 },
  petals: { draw: extra("petals"), h: .20 }, pressed: { draw: extra("pressed"), h: .26 }, raindrops: { draw: extra("raindrops"), h: -.12 },
  patches: { draw: extra("patches"), h: .30, matte: .6 }, cobweb: { draw: extra("cobweb"), h: .10 }, soot: { draw: extra("soot") },
  woodRim: { draw: extra("woodRim"), h: .95, matte: .7 }, nail: { draw: (g, X) => { T["nailHole"]!(g, X.W, X.H, X.k, X.rand); } }
};
/* 金属の粒と雲。色が金なら金として、ほかの色なら絵具として描く */
const DUST: Record<string, { color: string; def: string; draw: (g: G2, X: Ctx, v: any, c: string) => void }> = {
  speckle: { color: "speckleC", def: "#d8b766", draw: (g, X, v, c) => T["speckle"]!(g, X.W, X.H, X.k, X.rand, v, c) },
  flakes: { color: "speckleC", def: "#d8b766", draw: (g, X, v, c) => T["flakes"]!(g, X.W, X.H, X.k, X.rand, v, c) },
  kasumi: { color: "kasumiC", def: "#c9a14a", draw: (g, X, v, c) => { P.runExtra("kasumi", g, { ...X, R: { ...X.R, kasumiC: c } }, v); } }
};
export const PATTERN_KEYS = [...Object.keys(COLOR), ...Object.keys(DUST), "wormholes"];

/* 虫食い：食べ進んだ浅い溝と、抜けた穴 */
function worm(X: Ctx, s: number){
  const { W, H, rand } = X, tracks: { pts: [number, number][]; w: number }[] = [], holes: [number, number, number, number, number][] = [];
  const n = Math.round(2 + 5 * s);
  for(let i = 0; i < n; i++){
    const side = Math.floor(rand() * 4), t = rand(), d = rand() * .05;
    let x = side < 2 ? t * W : side === 2 ? d * W : (1 - d) * W, y = side < 2 ? (side ? (1 - d) * H : d * H) : t * H;
    let a = Math.atan2(H / 2 - y, W / 2 - x) + (rand() - .5) * 1.4; const L = 80 + rand() * 300, pts: [number, number][] = [[x, y]];
    for(let q = 0; q < L; q += 3){ a += (rand() - .5) * .55; x += Math.cos(a) * 3; y += Math.sin(a) * 3; pts.push([x, y]); }
    tracks.push({ pts, w: 2.2 + rand() * 2 });
    for(let j = 8; j < pts.length; j += 10 + Math.floor(rand() * 20)){ const r = 1.6 + rand() * 2.6; holes.push([pts[j]![0], pts[j]![1], r, r * (.7 + rand() * .3), rand() * 3]); }
  }
  for(let i = 0; i < 10 * s; i++){ const r = .8 + rand() * 1.4; holes.push([rand() * W, rand() * H, r, r, 0]); }
  return { tracks, holes };
}
const line = (g: G2, pts: [number, number][]) => { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.stroke(); };

/** この紙に、線で描く地模様があれば返す */
export function patternOf(R: Recipe, W: number, H: number, seed: number, geo: any, skip: Set<string>){
  const names = Object.keys(COLOR).filter(n => R[n] && !skip.has(n)), dust = Object.keys(DUST).filter(n => R[n] && !isGold(R[DUST[n]!.color] || DUST[n]!.def)), wh = R["wormholes"] ? +R["wormholes"] : 0;
  if(!names.length && !dust.length && !wh) return null;
  const base = R["base"] || "#e7dab9", tint = R["tint"] || mix(base, "#7a5a2a", .35);
  const X = (n: string): Ctx => ({ W, H, k: 1, rand: rng((seed ^ hashStr(n)) >>> 0), R, base, tint, geo, objInPaper: true });
  const key = JSON.stringify([names.map(n => [n, R[n]]), dust.map(n => [n, R[n], R[DUST[n]!.color]]), wh, W, H, seed, geo, base, tint, ...["ledgerC", "palimC", "palimRot", "guiC", "rippleC", "weedC", "gridC", "gridStep", "ruledC", "ruledStyle", "nebulaC", "ghostC", "crackC", "crackGlow", "petalC", "rainC", "patchC", "threadC", "woodC", "woodHoles"].map(k => R[k])]);
  return {
    key,
    color(g: G2){
      for(const n of names){ g.save(); COLOR[n]!.draw(g, X(n), R[n]); g.restore(); }
      for(const n of dust){ const d = DUST[n]!; g.save(); d.draw(g, X(n), R[n], R[d.color] || d.def); g.restore(); }
      if(wh){ const w = worm(X("worm"), wh); g.lineCap = g.lineJoin = "round"; for(const t of w.tracks){ g.strokeStyle = mix(base, "#fff8e8", .4); g.globalAlpha = .34; g.lineWidth = t.w; line(g, t.pts); } g.globalAlpha = 1; }
    },
    height(g: G2, K: number){
      const mark = (h: number, matte: number, draw: (q: G2) => void) => {
        // 描いた所の濃さを、そのまま高さにする
        const c = document.createElement("canvas"); c.width = g.canvas.width; c.height = g.canvas.height; const q = c.getContext("2d")!;
        q.setTransform(g.getTransform()); q.save(); draw(q); q.restore();
        q.setTransform(1, 0, 0, 1, 0, 0); q.globalCompositeOperation = "source-in"; q.globalAlpha = 1; q.fillStyle = `rgb(${Math.round(128 + 127 * h)},0,${Math.round(255 * matte)})`; q.fillRect(0, 0, c.width, c.height);
        g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.filter = K > 1.2 ? `blur(${(.28 * K).toFixed(2)}px)` : "none"; g.drawImage(c, 0, 0); g.restore();
      };
      for(const n of names){ const d = COLOR[n]!; if(d.h) mark(d.h, d.matte || 0, q => d.draw(q, X(n), R[n])); }
      if(R["nail"]){ const r = X("nail").rand, x = W / 2 + (r() - .5) * 20; g.fillStyle = "rgb(60,255,0)"; g.beginPath(); g.arc(x, 34, 2.5, 0, 7); g.fill(); }
      if(wh){ const w = worm(X("worm"), wh); g.lineCap = g.lineJoin = "round"; g.strokeStyle = "rgb(84,0,0)"; for(const t of w.tracks){ g.lineWidth = t.w; line(g, t.pts); } g.fillStyle = "rgb(60,255,0)"; for(const h of w.holes){ g.beginPath(); g.ellipse(h[0], h[1], h[2], h[3], h[4], 0, 7); g.fill(); } }
    }
  };
}
/** 金の砂子・箔・霞（字と同じ面に、金の色で描く） */
export function goldDust(R: Recipe, W: number, H: number, seed: number): { key: string; draw(g: G2): void } | null {
  const names = Object.keys(DUST).filter(n => R[n] && isGold(R[DUST[n]!.color] || DUST[n]!.def)); if(!names.length) return null;
  const base = R["base"] || "#e7dab9", tint = R["tint"] || base;
  return {
    key: JSON.stringify([names.map(n => [n, R[n], R["kasumiY"]]), W, H, seed]),
    draw(g){
      // ふつうの金の色で描いてから、濃さだけを残して約束の色に塗り替える
      const c = document.createElement("canvas"); c.width = g.canvas.width; c.height = g.canvas.height; const q = c.getContext("2d")!; q.setTransform(g.getTransform());
      for(const n of names){ q.save(); DUST[n]!.draw(q, { W, H, k: 1, rand: rng((seed ^ hashStr(n)) >>> 0), R, base, tint, geo: null }, R[n], "#d8b766"); q.restore(); }
      q.setTransform(1, 0, 0, 1, 0, 0); q.globalAlpha = 1; q.globalCompositeOperation = "source-in"; q.fillStyle = GOLD; q.fillRect(0, 0, c.width, c.height);
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(c, 0, 0); g.restore();
    }
  };
}
