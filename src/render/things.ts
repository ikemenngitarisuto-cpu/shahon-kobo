/* 置きもの（判・封蝋・添え物・印・書き込み）を、描く仕組みの面に振り分ける。
     判・朱印・鉛筆     → 判の面（紙のざらつきで、かすれる）
     朱ペン・墨・魔法陣 → 字と同じ面（紙にしみる）
     収入印紙           → 貼ったものの面
     浮き出し印         → 紙の高さ
     封蝋・帯・クリップ・ホチキス・鋲・紐・テープ → 厚みのある物 */
import { clamp, hashStr, hexRgb, isDark, mix, rng } from "../base/util.js";
import { S } from "../parts/themes.js";
import { Paper } from "../parts/paper.js";
import { svgURL } from "../parts/ornaments.js";
import { Objs } from "../edit/objects.js";
import { drawCrest } from "./crest.js";
import { isGold, mapSVG } from "./svgmap.js";
import type { UVal } from "./gl.js";
import type { G2, Relief, Sheet2D } from "./kami.js";

const O = Objs as any, P = Paper as any;
export interface Things { stamps: Sheet2D | null; paste: { key: string; draw(g: G2): void } | null; aux: Sheet2D | null; ink: { key: string; draw(g: G2): void } | null; holes: [number, number, number][]; relief: { key: string; list: Relief[] } | null; waiting: Promise<unknown>[]; }
export interface Moved { cx: number; cy: number; size: number; rot: number; }
/** つかんで動かしている最中の姿（置きものの番号 → 場所） */
export const moving = new Map<string, Moved>();

const rgb = (h: string): number[] => (hexRgb(h) as number[]).map(v => v / 255);
const WAX: Record<string, string> = { red: "#990e0f", green: "#1f5a2c", black: "#1c1717", blue: "#17356e", purple: "#4c1a62", gold: "#a87a1c", brown: "#5a2e14" };
export const waxColor = (v: string | undefined): string => WAX[v || "red"] || (String(v).startsWith("#") ? v! : WAX["red"]!);

/* SVG の印を、描ける絵にしておく */
const imgs = new Map<string, HTMLImageElement>();
export function imageOf(svg: string, wait?: Promise<unknown>[]): HTMLImageElement | null {
  let im = imgs.get(svg);
  if(!im){ im = new Image(); im.src = svgURL(svg); imgs.set(svg, im); if(imgs.size > 60) imgs.delete(imgs.keys().next().value!); }
  if(im.complete && im.naturalWidth) return im;
  wait?.push(im.decode().catch(() => {})); return null;
}

interface At { o: any; cx: number; cy: number; s: number; w: number; h: number; rot: number; vr: number; }
function atOf(o: any, i: number): At {
  const m = moving.get(o.id), v = O.variation(o, i), [cx, cy] = m ? [m.cx, m.cy] : O.centerOf(o), w = (m ? m.size : o.size) || 10, asp = O.aspectOf(o);
  const base = o.kind === "stamp" || o.kind === "note" ? (o.params.cw || 1) : o.kind === "draw" ? (o.params.box ? o.params.box.w : w) : w;
  return { o, cx, cy, s: w / base, w, h: w * asp, rot: ((m ? m.rot : (o.rot || 0) + v.dr)) * Math.PI / 180, vr: v.vr };
}
const spread = (a: At, pad: number): [number, number, number, number] => { const r = Math.hypot(a.w, a.h) / 2 + pad; return [a.cx - r, a.cy - r, a.cx + r, a.cy + r]; };
/* 元の紙の座標を、いまの場所へ */
function mover(a: At){ const b = a.o.params.box, bx = b.x + b.w / 2, by = b.y + b.h / 2, c = Math.cos(a.rot), s = Math.sin(a.rot); return (x: number, y: number): [number, number] => { const dx = (x - bx) * a.s, dy = (y - by) * a.s; return [a.cx + dx * c - dy * s, a.cy + dx * s + dy * c]; }; }

function wax(out: Relief[], key: string[], a: At, cx: number, cy: number, R: number, R0: Record<string, any>, seed: number){
  const p = a.o.params, look = p.wax || {}, col = waxColor(R0["waxseal"]), crest = look.crest || R0["crest"] || "crown", legend = look.legend != null ? look.legend : "SIGILLVM", letter = look.letter || "G", thick = look.thick == null ? 1 : +look.thick, gl = look.gloss == null ? 1 : +look.gloss;
  if(R0["ribbon"]){ const z = R / 46; out.push({ prog: "rib", U: { C: [cx, cy], R, rot: a.rot, seed: 1, colr: rgb(R0["ribbon"]) }, box: [cx - 96 * z, cy - 96 * z, cx + 96 * z, cy + 96 * z] }); }
  out.push({ prog: "wax", U: { C: [cx, cy], R, rot: a.rot - .10, seed: seed % 97, thick, colr: rgb(col), waxG: gl }, box: [cx - R * 1.3, cy - R * 1.3, cx + R * 1.3, cy + R * 1.3], crest: { key: [crest, legend, letter].join("|"), draw: (g, n) => drawCrest(g, n, crest, legend, letter) } });
  key.push("wax", [cx, cy, R, a.rot, seed, R0["ribbon"] || "", col, crest, legend, letter, thick, gl].join(":"));
}
const wirePts = (pts: [number, number][]) => { const f = new Float32Array(80); pts.slice(0, 40).forEach((p, i) => { f[i * 2] = p[0]; f[i * 2 + 1] = p[1]; }); return f; };
function wire(out: Relief[], pts: [number, number][], R: number, col: string, mat: number, tw = 0){
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), m = R + 2;
  out.push({ prog: "wire", U: { P: wirePts(pts), cnt: Math.min(40, pts.length), R, colr: rgb(col), mat, tw, C: [0, 0] } as Record<string, UVal>, box: [Math.min(...xs) - m, Math.min(...ys) - m, Math.max(...xs) + m, Math.max(...ys) + m] });
}
/* ゼムクリップの形（4.2 の線を、折れ線にする） */
const CLIP: [number, number][] = (() => { const p: [number, number][] = [[5, 46], [5, 12]]; const arc = (cx: number, cy: number, r: number, a0: number, a1: number, n: number) => { for(let i = 1; i <= n; i++){ const a = a0 + (a1 - a0) * i / n; p.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } }; arc(8.5, 12, 3.5, Math.PI, 0 + Math.PI * 2, 8); p.push([12, 60]); arc(6, 60, 6, 0, Math.PI, 9); p.push([0, 6]); arc(8, 6, 8, Math.PI, Math.PI * 2, 10); p.push([16, 40]); return p; })();

function emboss(g: G2, a: At, R: Record<string, any>){
  const r = (R["embossSize"] || 118) / 2, [cx, cy] = [a.cx, a.cy]; g.save(); g.translate(cx, cy); g.rotate(a.rot); g.scale(a.s, a.s); g.strokeStyle = g.fillStyle = "rgb(255,0,0)"; g.lineJoin = g.lineCap = "round"; const al = clamp(+(R["emboss"] || 1), .2, 1); g.globalAlpha = al * .28; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.globalAlpha = al;
  g.lineWidth = 2.8; g.beginPath(); g.arc(0, 0, r - 2, 0, 7); g.stroke(); g.lineWidth = 1.4; g.beginPath(); g.arc(0, 0, r * .69, 0, 7); g.stroke();
  const t = Array.from((R["embossText"] || "SIGILLVM ✦ REGNI ✦ SIGILLVM ✦ REGNI ✦ ") as string); g.font = "700 " + r * .155 + 'px Cinzel,"Palatino Linotype",Georgia,"Yu Mincho",serif'; g.textAlign = "center"; g.textBaseline = "middle"; t.forEach((c, i) => { const q = -Math.PI / 2 + i / t.length * Math.PI * 2; g.save(); g.translate(Math.cos(q) * r * .84, Math.sin(q) * r * .84); g.rotate(q + Math.PI / 2); g.fillText(c, 0, 0); g.restore(); });
  g.save(); g.translate(0, -r * .08); g.lineWidth = 2; g.stroke(P.crownPath(g, r * .34)); g.restore(); g.font = "700 " + r * .17 + 'px "Yu Mincho","Noto Serif CJK JP","Noto Serif JP",serif'; g.fillText(R["embossMid"] || "公　印", 0, r * .33); g.restore();
}
function revenue(g: G2, a: At, R: Record<string, any>, base: string){
  const w = 50, h = 62, c = R["revenueC"] || "#5a3a7a"; g.save(); g.translate(a.cx, a.cy); g.rotate(a.rot + (rng((a.o.seed >>> 0) || 1)() - .5) * .06); g.scale(a.s, a.s); g.translate(-w / 2, -h / 2);
  // 目打ちの形に切った紙
  const st = 4.17, rr = 1.25; g.beginPath(); g.rect(0, 0, w, h); for(let t = st / 2; t < w; t += st) for(const y of [0, h]){ g.moveTo(t + rr, y); g.arc(t, y, rr, 0, 7, true); } for(let t = st / 2; t < h; t += st) for(const x of [0, w]){ g.moveTo(x + rr, t); g.arc(x, t, rr, 0, 7, true); }
  g.fillStyle = mix(base, "#fbf8f0", .72); g.fill("evenodd"); g.strokeStyle = g.fillStyle = c; g.lineWidth = 1.6; g.strokeRect(4, 4, w - 8, h - 8); g.lineWidth = .6; g.strokeRect(6.5, 6.5, w - 13, h - 13);
  g.globalAlpha = .2; for(let y = 9; y < h - 9; y += 2) g.fillRect(7, y, w - 14, .5); g.globalAlpha = 1; g.save(); g.translate(w / 2, 17); g.fill(P.crownPath(g, 8)); g.restore();
  g.textAlign = "center"; g.textBaseline = "middle"; g.font = "800 17px " + P.STAMP_FONT; g.fillText(R["revenueVal"] || "拾", w / 2, 36); g.font = "700 6.5px " + P.STAMP_GO; g.fillText("王 国 印 紙", w / 2, 51); g.restore();
}
/* 書き込み。消えかけた鉛筆は判の面へ、ペンと墨は字の面へ */
function note(g: G2, a: At){
  const p = a.o.params, pen = O.PENS[p.pen] || O.PENS.red, fs = p.fs || 20, r = rng(a.o.seed >>> 0); g.save(); g.translate(a.cx, a.cy); g.rotate(a.rot); g.scale(a.s, a.s); g.translate(-p.cw / 2, -p.ch / 2); g.font = fs + "px " + O.O.handFont(p.font); g.textBaseline = "top"; g.fillStyle = pen.c; g.globalAlpha = pen.a;
  String(p.text || "").split("\n").forEach((l: string, i: number) => { g.save(); g.translate(fs * .3 + (r() - .5) * 2, fs * .2 + i * fs * 1.32); g.rotate((r() - .5) * .02); g.fillText(l, 0, 0); g.restore(); }); g.restore();
}

/** i 丁目の置きものを、面ごとに分ける */
export function thingsOn(i: number, n: number, skip?: Set<string>, only?: any[]): Things {
  const base: string = (S.paper && S.paper.base) || "#e7dab9", st: At[] = [], stSvg: [At, HTMLImageElement][] = [], aux: At[] = [], ink: At[] = [], inkSvg: [At, HTMLImageElement][] = [], paste: At[] = [], holes: Things["holes"] = [], rel: Relief[] = [], rk: string[] = [], waiting: Promise<unknown>[] = [];
  for(const o of only || O.list() as any[]){
    if(!only && (skip?.has(o.id) || !O.pagesOf(o, n).includes(i))) continue;
    const a = atOf(o, i), R0 = (o.params && o.params.R) || {};
    if(o.kind === "stamp"){ st.push(a); continue; }
    if(o.kind === "note"){ (o.params.pen === "pencil" ? st : ink).push(a); continue; }
    if(o.kind === "svg"){
      const opt = (o.params && o.params.opt) || {};
      if(/^wax/.test(o.part)){ const c: Record<string, string> = { wax: "letter", waxStar: "star", waxRose: "rose", waxCrown: "crown" }, d: Record<string, string> = { wax: "#8a1410", waxStar: "#233323", waxRose: "#6a1022", waxCrown: "#5a340c" }; const lk = o.params.wax || {}; const q = { ...a, o: { ...o, params: { ...o.params, wax: { crest: c[o.part], letter: opt.text || "G", ...lk } } } }; wax(rel, rk, q, a.cx, a.cy, a.w * .425, { waxseal: opt.color || d[o.part], ...R0 }, o.seed >>> 0); continue; }
      const svg = o.part === "seal" ? sealClean(opt) : mapSVG(O.svgOf(o), { paper: base, gold: isGold(opt.accent || "#c9a54f") }); const im = imageOf(svg, waiting); if(im) (o.part === "seal" ? stSvg : inkSvg).push([a, im]); continue;
    }
    if(o.kind !== "draw" || !o.params.box) continue;
    const mv = mover(a), W = o.params.W, H = o.params.H, sd = o.seed >>> 0;
    switch(o.part){
      case "waxseal": { const at = R0.waxAt || "bc", [x, y] = at === "bc" ? [W / 2, H - (R0.waxY || 84)] : at === "br" ? [W - 96, H - 86] : at === "bl" ? [96, H - 86] : at === "tr" ? [W - 80, 86] : [W / 2, H / 2], [cx, cy] = mv(x, y); wax(rel, rk, a, cx, cy, (R0.waxSize || 40) * a.s * 1.08, R0, sd); break; }
      case "emboss": aux.push(a); break;
      case "revenue": { const x = R0.revenue === "tl" ? 34 : W - 34 - 50, y = 30, c = mv(x + 25, y + 31), k = mv(x - 2, y + 62 * .92); paste.push({ ...a, cx: c[0], cy: c[1] }); st.push({ ...a, cx: k[0], cy: k[1], w: 84 * a.s, h: 84 * a.s, rot: a.rot - .3, o: { id: o.id + ":消印", kind: "stamp", seed: sd, params: { cw: 84, ch: 84, alpha: .66, spec: { shape: "ring", t: ["財務府", "消印", "済"], c: "#b02a22" } } } }); break; }   // 消印は、印紙にかけて押す
      case "clip": { const x = R0.clip === "tr" ? W - 74 : R0.clip === "tc" ? W * .44 : 58, c = Math.cos(-.06), s = Math.sin(-.06); wire(rel, CLIP.map(([px, py]) => mv(x + (px * c - py * s) * 1.7, -8 + (px * s + py * c) * 1.7)), 1.75 * a.s, "#c9ccd2", 2); rk.push("clip", a.cx + "," + a.cy + "," + a.s + "," + a.rot); break; }
      case "staple": { const put = (cx: number, cy: number, t: number) => { const c = Math.cos(t) * 18, s = Math.sin(t) * 18; wire(rel, [mv(cx - c, cy - s), mv(cx + c, cy + s)], 1.15 * a.s, "#d3d6da", 2); for(const e of [-1, 1]){ const [hx, hy] = mv(cx + c * e, cy + s * e); holes.push([hx, hy, .9 * a.s]); } }; if(R0.staple === "side"){ if(o.params.box.y > H / 2) put(30, H * .7, Math.PI / 2); else put(30, H * .3, Math.PI / 2); } else put(34, 34, -Math.PI / 4); rk.push("staple", a.cx + "," + a.cy + "," + a.s + "," + a.rot); break; }
      case "binder": {
        const geo = o.params.geo, mm = geo ? Math.min(geo.mx, geo.mt, geo.mb) : 64, xh = R0.binderX || (clamp(mm * .34, 12, 34) + 12 * clamp(mm / 64, .55, 1.2)), ys = [H * .36, H * .64], bx = o.params.box;
        for(const y of ys){ if(y < bx.y - 8 || y > bx.y + bx.h + 8) continue; const [hx, hy] = mv(xh, y); if(R0.binder === "eyelet"){ const ring: [number, number][] = []; for(let q = 0; q <= 26; q++){ const t = q / 26 * Math.PI * 2; ring.push([hx + Math.cos(t) * 6.4 * a.s, hy + Math.sin(t) * 6.4 * a.s]); } wire(rel, ring, 2.0 * a.s, "#d9b060", 2); } holes.push([hx, hy, 4.6 * a.s]); }
        if(R0.binderCord){ const c = R0.binderCord, ym = (ys[0]! + ys[1]!) / 2, cd = (p: [number, number][], r: number) => wire(rel, p.map(q => mv(q[0], q[1])), r * a.s, c, 4, 1); const bend = (y0: number, y1: number): [number, number][] => { const o2: [number, number][] = []; for(let q = 0; q <= 10; q++){ const t = q / 10; o2.push([xh - 1 * t + Math.sin(t * Math.PI) * -1.6, y0 + (y1 - y0) * t]); } return o2; }; cd(bend(ys[0]!, ym), 1.8); cd(bend(ys[1]!, ym), 1.8); cd([[xh - 1, ym], [xh + 3, ym + 9], [xh + 7, ym + 17], [xh + 9, ym + 27]], 1.4); cd([[xh - 1, ym], [xh + 6, ym + 6], [xh + 12, ym + 11], [xh + 15, ym + 19]], 1.4); rel.push({ prog: "knob", U: { C: mv(xh - 1, ym), R: 4.6 * a.s, colr: rgb(c), mat: 4}, box: spread({ ...a, cx: mv(xh - 1, ym)[0], cy: mv(xh - 1, ym)[1], w: 10, h: 10 }, 3) }); }
        rk.push("binder", a.cx + "," + a.cy + "," + a.s + "," + a.rot + JSON.stringify(R0)); break; }
      case "pins": { const b = o.params.box, all = R0.pins === "top" ? [[W / 2, 22]] : [[24, 24], [W - 24, 24], [24, H - 24], [W - 24, H - 24]]; for(const [x, y] of all as [number, number][]){ if(x < b.x || x > b.x + b.w || y < b.y || y > b.y + b.h) continue; const c = mv(x, y); rel.push({ prog: "knob", U: { C: c, R: 7.4 * a.s, colr: rgb("#e0b25a"), mat: 2}, box: [c[0] - 10 * a.s, c[1] - 10 * a.s, c[0] + 10 * a.s, c[1] + 10 * a.s] }); } rk.push("pins", a.cx + "," + a.cy + "," + a.s); break; }
      case "tape": { const b = o.params.box, r = rng(sd ^ 0x77), dx = b.x + b.w / 2 < W / 2 ? 1 : -1, dy = b.y + b.h / 2 < H / 2 ? 1 : -1, t = Math.atan2(dy, dx) + Math.PI / 2 + (r() - .5) * .2; rel.push({ prog: "flat", U: { C: [a.cx, a.cy], S: [(80 + r() * 26) * a.s, (24 + r() * 6) * a.s], R: 1, rot: t + a.rot, seed: r(), mat: 5, jag: .8, colr: rgb(R0.tapeC || "#efe0a6") }, box: spread(a, 14) }); rk.push("tape", a.cx + "," + a.cy + "," + a.s + "," + a.rot + (R0.tapeC || "")); break; }
    }
  }
  const mono = +((S.paper && S.paper.mono) || 0), k1 = (l: At[]) => l.map(a => [a.o.id, a.cx.toFixed(2), a.cy.toFixed(2), a.s.toFixed(4), a.rot.toFixed(4), a.vr, a.o.seed, hashStr(JSON.stringify(a.o.params)), a.o.kind === "stamp" && a.o.params.spec && a.o.params.spec.tpl ? hashStr(JSON.stringify(O.resolved(a.o.params.spec).t)) : 0].join(",")).join(";");
  const stampAll = st.length + stSvg.length;
  return {
    stamps: stampAll ? { key: k1(st) + "|" + k1(stSvg.map(x => x[0])) + mono, draw(g){ g.globalCompositeOperation = "multiply"; for(const a of st){ if(a.o.kind === "note"){ note(g, a); continue; } const p = a.o.params; g.save(); g.translate(a.cx, a.cy); g.rotate(a.rot); g.scale(a.s, a.s); g.globalAlpha = clamp((p.alpha == null ? .8 : p.alpha) * 1.24, .2, 1); O.drawShape(g, mono ? { ...p.spec, c: mix(p.spec.c || "#b02a22", "#4a4a4a", mono) } : p.spec || {}); g.restore(); } for(const [a, im] of stSvg){ g.save(); g.translate(a.cx, a.cy); g.rotate(a.rot); g.drawImage(im, -a.w / 2, -a.h / 2, a.w, a.h); g.restore(); } } } : null,
    paste: paste.length ? { key: k1(paste) + base, draw(g){ for(const a of paste) revenue(g, a, a.o.params.R || {}, base); } } : null,
    aux: aux.length || stampAll ? { key: k1(aux) + "|" + k1(st) + "|" + k1(stSvg.map(x => x[0])), draw(g){ g.globalCompositeOperation = "lighter"; for(const a of st.concat(stSvg.map(x => x[0]))){ const kv = a.o.kind === "note" ? 1.35 : a.o.params.kasure == null ? 1 : +a.o.params.kasure; g.save(); g.translate(a.cx, a.cy); g.rotate(a.rot); g.fillStyle = `rgb(0,${Math.round(clamp(kv / 2, 0, 1) * 255)},0)`; g.fillRect(-a.w / 2 - 3, -a.h / 2 - 3, a.w + 6, a.h + 6); g.restore(); } g.globalCompositeOperation = "source-over"; for(const a of aux) emboss(g, a, a.o.params.R || {}); } } : null,
    ink: ink.length + inkSvg.length ? { key: k1(ink) + "|" + k1(inkSvg.map(x => x[0])) + (isDark(base) ? 1 : 0), draw(g){ for(const a of ink) note(g, a); for(const [a, im] of inkSvg){ g.save(); g.translate(a.cx, a.cy); g.rotate(a.rot); g.drawImage(im, -a.w / 2, -a.h / 2, a.w, a.h); g.restore(); } } } : null,
    holes, relief: rel.length ? { key: rk.join("|"), list: rel } : null, waiting
  };
}
/* 朱印：4.2 は絵の中でかすれを作っていた。v5 では紙がかすれさせるので、きれいな版にする */
function sealClean(opt: any): string {
  const c = opt.color || "#b0281e", t = Array.from(String(opt.text || "写本工房").replace(/\s/g, "")).slice(0, 4), pos = [[292, 172], [292, 330], [108, 172], [108, 330]];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400"><rect x="18" y="18" width="364" height="364" rx="16" fill="none" stroke="${c}" stroke-width="18"/>` + t.map((ch, i) => `<text x="${pos[i]![0]}" y="${pos[i]![1]}" text-anchor="middle" font-family='"Yuji Syuku","Shippori Mincho B1","Yu Mincho","Noto Serif CJK JP",serif' font-size="150" font-weight="700" fill="${c}">${ch.replace(/[<&]/g, "")}</text>`).join("") + "</svg>";
}
