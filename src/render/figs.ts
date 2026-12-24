/* 挿絵。本文の中では場所だけを取り、絵は自分で描く（紙に刷る／貼るの 2 通り） */
import { S } from "../parts/themes.js";
import { Book } from "../layout/book.js";
import { hexRgb } from "../base/util.js";
import { GOLD, isGold } from "./svgmap.js";
import type { G2 } from "./kami.js";

export interface Fig { img: HTMLImageElement; cx: number; cy: number; w: number; h: number; rot: number; look: string; blend: boolean; opa: number; front: boolean; key: string; page: number; }
const B = Book as any;
let n = 0; const ids = new WeakMap<HTMLImageElement, number>(); const idOf = (e: HTMLImageElement) => { let v = ids.get(e); if(!v){ v = ++n; ids.set(e, v); } return v; };
const LOOKS = ["plate", "etch", "ink", "framed", "vignette", "soft", "arch", "round", "shadow"];

/** その丁に掛かる挿絵。blocks はその丁の本文の塊 */
export function figsOn(i: number, blocks: Element[]): Fig[] {
  const out: Fig[] = [], z = B.z || 1, br = (B.el as HTMLElement).getBoundingClientRect(), dark = (B.el as HTMLElement).classList.contains("dark");
  const put = (fig: HTMLElement, front: boolean) => {
    for(const img of fig.querySelectorAll("img")){
      const q = img.getBoundingClientRect(); if(!q.width || !q.height) continue;
      const cx = (q.left + q.width / 2 - br.left) / z, cy = (q.top + q.height / 2 - br.top) / z - i * B.pitch;
      if(cy + q.height / z < 0 || cy - q.height / z > S.h) continue;
      const cs = getComputedStyle(img), w = parseFloat(cs.width) || q.width / z, h = parseFloat(cs.height) || q.height / z, look = LOOKS.find(l => fig.classList.contains("fig--" + l)) || "";
      const free = fig.classList.contains("free"), rot = free ? (+(fig.dataset["frot"] || 0)) * Math.PI / 180 : 0;
      const blend = !dark && (fig.classList.contains("fx-blend") || look === "plate" || look === "etch" || look === "ink");
      const opa = parseFloat(getComputedStyle(fig).getPropertyValue("--fopa")) || 1;
      out.push({ img, cx, cy, w, h, rot, look, blend, opa, front, page: i, key: [idOf(img), img.src.length, img.complete ? 1 : 0, cx.toFixed(2), cy.toFixed(2), w.toFixed(2), h.toFixed(2), rot.toFixed(4), look, blend ? 1 : 0, opa, front ? 1 : 0, dark ? 1 : 0].join(":") });
    }
  };
  for(const b of blocks) for(const f of (b.matches("figure.fig") ? [b] : Array.from(b.querySelectorAll("figure.fig"))) as HTMLElement[]) put(f, false);
  for(const [l, front] of [[B.freeBack, false], [B.freeFront, true]] as [HTMLElement, boolean][]) for(const f of l.children) if(!f.classList.contains("lifted") && Math.abs((+((f as HTMLElement).dataset["p"] || 0)) - i) <= 1) put(f as HTMLElement, front);
  return out;
}
export const isPrint = (f: Fig) => f.blend;

const inner = (f: Fig) => f.look === "framed" ? 6 : 0;
/* 形に切る（丸窓・アーチ） */
function clip(g: G2, f: Fig){ const w = f.w, h = f.h; g.beginPath(); if(f.look === "round") g.ellipse(0, 0, w / 2, h / 2, 0, 0, 7); else if(f.look === "arch") g.roundRect(-w / 2, -h / 2, w, h, [{ x: w / 2, y: h * .32 }, { x: w / 2, y: h * .32 }, { x: 4, y: 4 }, { x: 4, y: 4 }]); else g.rect(-w / 2, -h / 2, w, h); g.clip(); }
const FILTER: Record<string, string> = { plate: "sepia(.55) saturate(.75) contrast(1.06) brightness(1.03)", etch: "grayscale(1) contrast(1.55) brightness(1.12)", ink: "grayscale(1) contrast(2.1) brightness(1.18)" };
const FILTER_DARK: Record<string, string> = { ...FILTER, etch: "grayscale(1) contrast(1.3) brightness(.92)", ink: "grayscale(1) contrast(1.3) brightness(.92)" };

export function drawFig(g: G2, f: Fig){
  if(!f.img.complete || !f.img.naturalWidth) return;
  const p = inner(f), w = f.w - p * 2, h = f.h - p * 2, op = f.opa * (f.look === "plate" ? .95 : f.look === "etch" ? .9 : 1);
  g.save(); g.translate(f.cx, f.cy); if(f.rot) g.rotate(f.rot);
  if(f.look === "vignette" || f.look === "soft"){
    // ふちを紙に溶かす：別の画布で消してから置く
    const m = g.getTransform(), k = Math.hypot(m.a, m.b), c = document.createElement("canvas"); c.width = Math.max(1, Math.ceil(w * k)); c.height = Math.max(1, Math.ceil(h * k)); const q = c.getContext("2d")!; q.imageSmoothingQuality = "high"; q.drawImage(f.img, 0, 0, c.width, c.height); q.globalCompositeOperation = "destination-in";
    if(f.look === "vignette"){ q.save(); q.translate(c.width / 2, c.height / 2); q.scale(c.width * .72, c.height * .70); const r = q.createRadialGradient(0, 0, .58, 0, 0, 1); r.addColorStop(0, "#000"); r.addColorStop(1, "transparent"); q.fillStyle = r; q.fillRect(-1, -1, 2, 2); q.restore(); }
    else for(const [x1, y1] of [[c.width, 0], [0, c.height]] as const){ const r = q.createLinearGradient(0, 0, x1, y1); r.addColorStop(0, "transparent"); r.addColorStop(.09, "#000"); r.addColorStop(.91, "#000"); r.addColorStop(1, "transparent"); q.fillStyle = r; q.fillRect(0, 0, c.width, c.height); }
    g.globalAlpha = op; g.drawImage(c, -w / 2, -h / 2, w, h);
  } else {
    clip(g, f); g.globalAlpha = op; g.imageSmoothingQuality = "high"; const fl = (f.blend ? FILTER : FILTER_DARK)[f.look]; if(fl) g.filter = fl; g.drawImage(f.img, -w / 2, -h / 2, w, h);
  }
  g.restore();
}
/** 貼った絵が落とす影（影つきの見え方） */
export function drawFigShadow(g: G2, f: Fig){ if(f.look !== "shadow") return; g.save(); g.translate(f.cx, f.cy); if(f.rot) g.rotate(f.rot); const m = g.getTransform(), k = Math.hypot(m.a, m.b); g.shadowColor = "rgba(30,18,8,.55)"; g.shadowBlur = 10 * k; g.shadowOffsetY = 3 * k; g.fillStyle = "rgba(60,44,30,.4)"; g.fillRect(-f.w / 2, -f.h / 2, f.w, f.h); g.restore(); }
/** 額の線（字と同じ面に描く） */
export function drawFigFrame(g: G2, f: Fig){ if(f.look !== "framed") return; const c = S.frameC as string, gold = isGold(c); g.save(); g.translate(f.cx, f.cy); if(f.rot) g.rotate(f.rot); g.strokeStyle = gold ? GOLD : c; g.lineWidth = 1; g.strokeRect(-f.w / 2 + .5, -f.h / 2 + .5, f.w - 1, f.h - 1); const [r, gg, b] = hexRgb(c) as [number, number, number]; g.strokeStyle = gold ? GOLD : `rgba(${r},${gg},${b},.35)`; g.lineWidth = gold ? 1.2 : 3; const o = gold ? 3 : 1.5; g.strokeRect(-f.w / 2 - o, -f.h / 2 - o, f.w + o * 2, f.h + o * 2); g.restore(); }
/** 字の前に置いた絵の下の字を消す */
export function eraseUnder(g: G2, f: Fig){ if(!f.front || f.blend) return; g.save(); g.globalCompositeOperation = "destination-out"; g.translate(f.cx, f.cy); if(f.rot) g.rotate(f.rot); clip(g, f); g.globalAlpha = f.look === "vignette" || f.look === "soft" ? .9 * f.opa : f.opa; g.fillStyle = "#000"; g.fillRect(-f.w / 2, -f.h / 2, f.w, f.h); g.restore(); }
