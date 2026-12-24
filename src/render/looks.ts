/* 装丁の値（4.2 の台帳）から、v5 の描き方の値を決める。
   台帳の値は書き換えない。v5 だけの値（素材・金か墨か・つや）は、ここと LOOK5 に置く */
import { hashStr, hexRgb, lum, mix, rng } from "../base/util.js";
import type { UVal } from "./gl.js";
import type { KindName } from "./glsl_paper.js";
import type { Recipe } from "./pattern.js";
import { isGold } from "./svgmap.js";
import { TONES } from "./tones.js";

const rgb = (hex: string): number[] => (hexRgb(hex) as number[]).map(v => v / 255);
/* 0 から始まり、だんだん頭打ちになる強さ */
const sat = (v: number, k: number, top: number) => top * (1 - Math.exp(-(v || 0) * k));

export const KIND_LABEL: Record<KindName, string> = { parch: "羊皮紙", wove: "洋紙", leather: "革", clay: "粘土", stone: "石", washi: "和紙", papyrus: "パピルス", silk: "絹", bark: "樹皮", palm: "椰子の葉", scales: "鱗", metal: "鉄板", wax: "蝋板" };

/** 上から順に見て、最初に当てはまった素材にする */
export function kindOf(R: Recipe): KindName {
  if(R["zai"]) return R["zai"] as KindName;
  if(R["clay"]) return "clay"; if(R["waxTab"]) return "wax"; if(R["metal"]) return "metal"; if(R["scales"]) return "scales";
  if(R["bark"]) return "bark"; if(R["palm"]) return "palm"; if(R["papyrus"]) return "papyrus";
  if(R["stone"] && !R["kozo"]) return "stone"; if(R["leather"]) return "leather"; if((R["silk"] || 0) >= .5) return "silk";
  if(R["kozo"]) return "washi";
  if(R["veins"] && lum(R["base"] || "#e7dab9") >= .2) return "parch";
  return "wove";
}
/** 式で描くので、線の地模様としては描かないもの */
export const BY_KIND: Partial<Record<KindName, string[]>> = {};

/* 装丁ごとの手直し（光の強さ・金属の色・つや） */
interface Look5 { amb?: number; metal?: string; polish?: number; ink?: Partial<InkLook>; gloss?: number; }
export const LOOK5: Record<string, Look5> = {
  celestialms: { metal: "#eef1f8" }, obsidian: { polish: 1, amb: .40 }, dwarven: { metal: "#d9a066" }, summon: { polish: 0 }
};
export interface Look { seed: number; kind: KindName; amb: number; U: Record<string, UVal>; key: string; }

const EDGE: Record<string, { n: number; deckle: number; inset: number }> = { clean: { n: 0, deckle: 0, inset: 0 }, deckle: { n: 1, deckle: .62, inset: 5.2 }, rounded: { n: 2, deckle: .10, inset: 5 }, torn: { n: 3, deckle: .95, inset: 8 }, burnt: { n: 4, deckle: 1.15, inset: 10 } };
const AMB: Record<KindName, number> = { parch: .45, wove: .50, leather: .40, clay: .34, stone: .36, washi: .48, papyrus: .42, silk: .50, bark: .42, palm: .44, scales: .38, metal: .42, wax: .40 };

/* 装丁の紙の色が 4.2 と離れないように、測っておいた差で寄せる（地の色を変えたときは寄せない） */
function toneOf(theme: string | undefined, base: string, R: Recipe): number[] { const t = theme ? TONES[theme] : undefined; return t && t[0] === base && !R["zai"] ? [t[1], t[2], t[3]] : [1, 1, 1]; }
/** 紙の値。page は丁の番号（丁ごとに、少しずつ違う 1 枚にする）、ts は質感の強さ */
export function paperLook(R: Recipe, X: { w: number; h: number; seed: number; theme?: string }, page: number, ts: number): Look {
  const kind = kindOf(R), W = X.w, H = X.h, base: string = R["base"] || "#e7dab9", tint: string = R["tint"] || mix(base, "#7a5a2a", .35);
  const seed = 1 + (hashStr(X.seed + ":" + page) % 397), dark = lum(base) < .2, g = Math.min(ts, 1.5), cap = (v: number) => Math.min(1.15, v * g);
  const e = EDGE[R["edge"] || "clean"] || EDGE["clean"]!, L5 = LOOK5[X.theme || ""] || {};
  const rough = kind === "wove" && !dark && !R["laid"] && /deckle|torn|burnt/.test(R["edge"] || "") ? .85 : kind === "wove" && dark ? .25 : 0;
  const soft = kind === "wove" ? .60 : kind === "washi" || kind === "silk" ? .55 : 1;     // 新しい紙ほど、焼けやしみは控えめに
  const burnT = kind === "leather" ? "#e4d8c8" : kind === "clay" || kind === "stone" ? "#b8ac9c" : mix(R["burnC"] || "#6b4a1e", "#b08040", .4);
  // 飲みものの輪じみ：しみの多い装丁の、いくつかの丁にだけ
  const rnd = rng(hashStr("ring" + X.seed + ":" + page + (X.theme || ""))), rings: number[][] = [[0, 0, 0, 0], [0, 0, 0, 0]], st = +R["stains"] || 0;
  if(st >= .14){ const n = st >= .29 ? 2 : 1; for(let i = 0; i < n; i++){ if(page > 0 && rnd() < .45) continue; const lr = rnd() < .5, r = 44 + rnd() * 26; rings[i] = [(lr ? .10 + rnd() * .26 : .64 + rnd() * .28) * W, (rnd() < .35 ? .03 + rnd() * .15 : .66 + rnd() * .32) * H, r, Math.min(1, .45 + st * 1.2) * (i ? .8 : 1) * g]; } }
  const U: Record<string, UVal> = {
    seed, tone: toneOf(X.theme, base, R), edge: e.n, deckle: e.deckle, inset: e.inset, base: rgb(base), tint: rgb(tint), burnC: rgb(burnT), foxC: rgb(R["foxC"] || "#7a5a3a"), stainC: rgb(R["stainC"] || mix(tint, "#3a2410", .5)), markC: rgb(R["barkC"] || "#2a241f"),
    mottle: cap(sat(+R["mottle"] || .12, 3.8, 1.1) * (kind === "wove" ? (dark ? 1.15 : .72) : 1)), burn: cap(sat(+R["burn"] || 0, 4.2, 1.15) * soft * (dark ? .55 : 1)), foxA: cap(sat(+R["fox"] || 0, 5.7, 1) * soft), scorch: Math.min(1, (+R["scorch"] || 0) * 1.1 * g) || (e.n === 4 ? .8 : 0),
    grain: (.62 + Math.min(1, (+R["grain"] || .2) * 1.7) * .75) * (kind === "wove" ? .9 : 1), fiber: Math.min(1, (+R["fibers"] || 0) * 2.2), laid: Math.min(1, (+R["laid"] || 0) * 2.1) * g, rough, vein: Math.min(1, (+R["veins"] || 0) * 3), kozo: Math.min(1, +R["kozo"] || 0),
    amt: Math.min(1.1, +(R["papyrus"] || R["silk"] || R["bark"] || R["palm"] || .8)), polish: L5.polish != null ? L5.polish : 0, size: +R["scaleSize"] || 30, inner: R["scaleInner"] == null ? .32 : +R["scaleInner"], rivet: R["rivets"] ? 1 : 0,
    crease: sat(+R["creases"] || 0, 6, 1.2) * g, fold: (+R["trifold"] || 0) * g, wrk: (+R["wrinkles"] || 0) * g, sunf: +R["sunfade"] || 0, ring1: rings[0]!, ring2: rings[1]!
  };
  if(R["mono"]){ const m = Math.min(1, +R["mono"]); for(const k of ["base", "tint", "burnC", "foxC", "stainC", "markC"]){ const c = U[k] as number[], y = .3 * c[0]! + .59 * c[1]! + .11 * c[2]!; U[k] = c.map(v => v + (y - v) * m); } }
  return { seed, kind, amb: L5.amb != null ? L5.amb : dark && kind === "wove" ? .46 : AMB[kind], U, key: JSON.stringify([kind, U, W, H]) };
}

/* ---------- 墨の乗り ---------- */
interface InkLook { wob: number; gain: number; fat: number; vary: number; pool: number; dryK: number; halo: number; typed: number; engr: number; press: number; glow: number; carb: number; runK: number; dots: number; grainK: number; rub: number; tool: number; }
const Z: InkLook = { wob: .4, gain: 1, fat: 0, vary: .5, pool: .55, dryK: .5, halo: .02, typed: 0, engr: 0, press: 0, glow: 0, carb: 0, runK: 0, dots: 0, grainK: 0, rub: 0, tool: 0 };
export const INK: Record<string, Partial<InkLook>> = {
  "": {}, bleed: { wob: 1, vary: 1, pool: 1, dryK: 1, halo: .085 }, heavy: { wob: 1.2, fat: .20, vary: .85, pool: .7, dryK: .8, halo: .14, gain: 1.06 }, faded: { wob: .9, gain: .74, vary: 1.35, pool: .8, dryK: 1.5, halo: .05 },
  sumi: { wob: .8, fat: .10, vary: 1.6, pool: 1.5, dryK: .9, halo: .04 }, gold: { wob: .6, vary: .8 }, glow: { wob: .5, glow: 1, vary: .4, halo: 0 }, engrave: { wob: .5, engr: 1, gain: .62, halo: 0 },
  woodblock: { wob: .7, fat: .16, vary: .8, pool: 1.1, dryK: .7, grainK: .85, press: .6, halo: .02 }, carbon: { wob: 1.1, gain: 1, vary: 1, pool: .3, dryK: 1.1, halo: .05, carb: 1 }, run: { wob: 1.2, vary: 1.1, pool: .8, dryK: .7, halo: .12, runK: 1 },
  rubbing: { wob: .9, vary: .7, pool: .2, dryK: 1.2, halo: 0, rub: .35 }, typed: { wob: .6, vary: .6, pool: .7, dryK: .8, typed: .55, press: .7, halo: .03 }, mimeo: { wob: .8, fat: .14, vary: .8, pool: .4, dryK: .6, halo: .05, dots: .75 }
};
export interface TextLook { ink: string; rubric: string; accent: string; frameC: string; inkfx: string; hdfx: string; glow?: string; fs: number; lh: number; ls: number; gutter?: number; bind?: string; wear?: number; theme?: string; }
export function inkLook(X: TextLook, kind: KindName, amb: number, org: [number, number], side: "l" | "r", gloss: number): { U: Record<string, UVal>; key: string; gold: { ink: boolean; head: boolean; frame: boolean; accent: boolean; rubric: boolean } } {
  const L5 = LOOK5[X.theme || ""] || {}, k: InkLook = { ...Z, ...(INK[X.inkfx || ""] || {}), ...(L5.ink || {}) };
  const goldInk = X.inkfx === "gold", gold = { ink: goldInk, head: X.hdfx === "gold", frame: isGold(X.frameC), accent: isGold(X.accent), rubric: goldInk && isGold(X.rubric) };
  if(kind === "leather"){ k.tool = .9; k.halo = 0; }
  if(kind === "clay" || kind === "wax"){ k.engr = 1; k.gain = Math.min(k.gain, .62); }
  if(kind === "metal" || kind === "stone") k.engr = Math.max(k.engr, X.inkfx === "engrave" ? .8 : 0);
  // 藍や深緑のように黒まで行かない墨は、にじませると薄まって読みにくい。そのぶん、わずかに太らせて濃くする（白抜きの字には掛けない）
  if(X.ink.startsWith("#") && !k.engr && !goldInk){ const l = lum(X.ink) as number, st = (a: number, b: number) => { const t = Math.min(1, Math.max(0, (l - a) / (b - a))); return t * t * (3 - 2 * t); }, w = st(.024, .045) * (1 - st(.2, .32)); k.fat += .06 * w; k.gain *= 1 + .06 * w; }
  const gut = X.gutter == null ? .3 : X.gutter, metal = L5.metal || "#ffcc66";
  const U: Record<string, UVal> = { ...k, amb, goldF: rgb(metal), glowC: rgb(X.glow || X.accent), haloC: rgb(X.inkfx === "glow" ? "#ffffff" : mix(X.ink.startsWith("#") ? X.ink : "#3a2c1c", "#7a5230", .35)), carbC: rgb("#4a5a9a"), cell: [Math.max(4, X.fs * (1 + X.ls)), Math.max(6, X.fs * X.lh)], org, gutL: side === "r" ? gut : 0, gutR: side === "l" ? gut : 0, metal: kind === "metal" ? 1 : 0, glossK: gloss, wearK: Math.min(1, (X.wear || 0) * 2) };
  return { U, gold, key: JSON.stringify(U) };
}
