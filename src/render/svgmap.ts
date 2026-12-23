/* 4.2 の線画（枠・頭書き・飾り罫・頭文字の地）を、写し取りの約束の色に直す。
   金は #00ff00、紙の色で抜いた所は #ff00ff。ほかの色はそのまま（その色の墨や絵具になる） */
import { hexRgb } from "../base/util.js";

export const GOLD = "#00ff00", KNOCK = "#ff00ff";

export function hsv(hex: string): [number, number, number] {
  const [r, g, b] = (hexRgb(hex) as number[]).map(v => v / 255) as [number, number, number];
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0; if(d) h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, mx ? d / mx : 0, mx];
}
/** 金として描く色か */
export function isGold(hex: string | undefined | null): boolean {
  if(!hex || !/^#/.test(hex)) return false;
  const [h, s, v] = hsv(hex); return h >= 35 && h <= 52 && s >= .5 && v >= .64;
}
/** 金の濃淡（枠の金に明るい所・暗い所を付けた色）か */
function goldShade(hex: string): boolean { const [h, s, v] = hsv(hex); return h >= 33 && h <= 54 && s >= .3 && v >= .46; }

const cache = new Map<string, string>();
/** 線画の色を直す。gold：この装丁の金の色を金として扱うか */
export function mapSVG(svg: string, opt: { paper: string; gold: boolean; metal?: boolean }): string {
  if(!svg) return "";
  const key = opt.paper + "|" + (opt.gold ? 1 : 0) + "|" + (opt.metal ? 1 : 0) + "|" + svg, hit = cache.get(key); if(hit) return hit;
  const paper = opt.paper.toLowerCase();
  // 段階のある塗り（金の照り）は、中の色が金なら金に
  const grads = new Map<string, boolean>();
  for(const m of svg.matchAll(/<(?:linear|radial)Gradient[^>]*id="([^"]+)"[\s\S]*?<\/(?:linear|radial)Gradient>/g)){
    const cs = [...m[0].matchAll(/stop-color="(#[0-9a-fA-F]{3,6})"/g)].map(x => x[1]!);
    grads.set(m[1]!, !!opt.metal || cs.some(c => goldShade(c)));
  }
  const one = (c: string): string => {
    const l = c.toLowerCase();
    if(l === "none" || l.startsWith("rgba") || l === "transparent") return c;
    const u = l.match(/^url\(#(.+)\)$/); if(u) return grads.get(u[1]!) ? GOLD : c;
    if(l === paper) return KNOCK;
    if(opt.gold && (isGold(l) || goldShade(l))) return GOLD;
    return c;
  };
  const out = svg.replace(/\b(fill|stroke)="([^"]+)"/g, (_, a: string, c: string) => `${a}="${one(c)}"`);
  cache.set(key, out); if(cache.size > 80) cache.delete(cache.keys().next().value!);
  return out;
}
