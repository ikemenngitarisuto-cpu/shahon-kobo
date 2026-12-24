/* 頭文字の地（v5 で描き直したもの）。金の額・群青と臙脂の四つ割り・白い蔓。
   ほかの頭文字の地は、4.2 の線画をそのまま使う */
import { mix } from "../base/util.js";

const n2 = (v: number) => Math.round(v * 100) / 100;
/* 渦の蔓：渦巻きの線と、線に付く小さな葉 */
function vine(cx: number, cy: number, r: number, a0: number, dir: number, turns: number): string {
  let d = "", o = ""; const at = (t: number): [number, number, number] => { const rr = r * (1 - t * .86), a = a0 + dir * t * turns * Math.PI * 2; return [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, a]; };
  for(let i = 0; i <= 46; i++){ const [x, y] = at(i / 46); d += (i ? "L" : "M") + n2(x) + "," + n2(y); }
  for(let k = 0; k < 7; k++){ const t = .06 + k * .115, [x, y, a] = at(t), la = a + (k % 2 ? .9 : -.9) * dir + (k % 2 ? 0 : Math.PI), L = 3.4 * (1 - t * .5), ex = x + Math.cos(la) * L, ey = y + Math.sin(la) * L; o += `<ellipse cx="${n2(ex)}" cy="${n2(ey)}" rx="${n2(L)}" ry="${n2(L * .42)}" transform="rotate(${n2(la * 180 / Math.PI)} ${n2(ex)} ${n2(ey)})"/>`; }
  return `<path d="${d}" fill="none" stroke="#f6f0e0" stroke-width=".95" stroke-linecap="round"/>` + `<g fill="#f6f0e0">${o}<circle cx="${n2(cx)}" cy="${n2(cy)}" r="1.6"/></g>`;
}
export function dropcapArt(kind: string, rubric: string, accent: string, paper: string): string {
  void paper;
  if(kind !== "gilded") return "";
  const b = 6.2, i = 100 - 2 * b, h = i / 2, q = i / 4, r = q * .92, P = Math.PI, blue = "#1f3f86", red = mix("#8d2023", rubric, .25);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100"><rect width="100" height="100" fill="${accent}"/><rect x="${b}" y="${b}" width="${i}" height="${i}" fill="${blue}"/><rect x="${b}" y="${b}" width="${h}" height="${h}" fill="${red}"/><rect x="${b + h}" y="${b + h}" width="${h}" height="${h}" fill="${red}"/>`
    + vine(b + q, b + q, r, P * .25, 1, 1.6) + vine(b + 3 * q, b + q, r, P * .75, -1, 1.6) + vine(b + q, b + 3 * q, r, -P * .25, -1, 1.6) + vine(b + 3 * q, b + 3 * q, r, -P * .75, 1, 1.6) + "</svg>";
}
