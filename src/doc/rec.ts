/* 紙の上の姿（本文の DOM と設定 S）と、記録（kiroku.ts）をつなぐ。
   触った段落だけを見張っておき、手が止まるたびに、前の姿との違いを 1 手にする */
import { S } from "../parts/themes.js";
import { Book } from "../layout/book.js";
import { type Caret, type Line, type Op, type Reg, type Yomi, REGS, Sugata, build, diff, flat, stepsBack, yomu } from "./kiroku.js";

const B = Book as any, SS = S as any as Record<string, unknown>;
export const KEEP_STEPS = 300;
/* 画面だけの印。記録には残さない */
const MARKS = ["wet", "is-dragging", "lifted"], HAS_MARK = /class="[^"]*\b(wet|is-dragging|lifted)\b/, STRIP = / (data-gap|data-b|data-bh|data-i[crxy]|data-tk)="[^"]*"/g;
const box = (r: Reg): HTMLElement => r === "f" ? B.flow : r === "b" ? B.freeBack : B.freeFront;

export class Rec {
  private sg = new Sugata(); private ids = new WeakMap<Element, string>(); private nextId = 1;
  ops: Op[] = []; pos = 0; private touched = new Set<Element>(); private mo: MutationObserver; private runN = 0;
  private imgs = new Map<string, string>(); private imgKey = new Map<string, string>(); private imgN = 1; private newImgs: Line[] = [];
  constructor(){ this.mo = new MutationObserver(l => this.see(l)); }

  /* ---------- 見張り ---------- */
  private see(l: MutationRecord[]){ for(const m of l){ let n: Node | null = m.target; while(n && n.parentNode && n.parentNode !== B.flow && n.parentNode !== B.freeBack && n.parentNode !== B.freeFront) n = n.parentNode; if(n && n.parentNode && n.nodeType === 1) this.touched.add(n as Element); } }
  private watch(){ for(const r of REGS) this.mo.observe(box(r), { childList: true, subtree: true, characterData: true, attributes: true }); }
  private idOf(e: Element): string { let v = this.ids.get(e); if(!v){ v = (this.nextId++).toString(36); this.ids.set(e, v); } return v; }

  /* ---------- 段落 ↔ 文 ---------- */
  private pack(h: string): string { return h.includes("data:") ? h.replace(/src="(data:[^"]+)"/g, (_, u: string) => { let k = this.imgKey.get(u); if(!k){ k = "a" + (this.imgN++).toString(36); this.imgKey.set(u, k); this.imgs.set(k, u); this.newImgs.push({ k: "img", id: k, src: u }); } return 'src="#' + k + '"'; }) : h; }
  private unpack(h: string): string { return h.includes('src="#a') ? h.replace(/src="#(a[0-9a-z]+)"/g, (m, k: string) => this.imgs.has(k) ? 'src="' + this.imgs.get(k) + '"' : m) : h; }
  private textOf(e: Element, r: Reg): string {
    let h = e.outerHTML;
    if(HAS_MARK.test(h) || r !== "f"){ const c = e.cloneNode(true) as HTMLElement; for(const x of [c, ...c.querySelectorAll<HTMLElement>("." + MARKS.join(",."))]){ x.classList.remove(...MARKS); if(!x.className) x.removeAttribute("class"); } if(r !== "f"){ c.style.left = c.style.top = c.style.width = c.style.transform = ""; if(!c.getAttribute("style")) c.removeAttribute("style"); } h = c.outerHTML; }   // 自由配置の図の style は data-* から作り直せる
    return this.pack(h.replace(STRIP, ""));
  }
  private make(h: string): Element { const t = document.createElement("template"); t.innerHTML = this.unpack(h); return t.content.firstElementChild || document.createElement("p"); }

  /* ---------- 始める ---------- */
  /** いまの紙を土台にして、記録を始める（新しい原稿、前の版の原稿を開いた、文例から始めた） */
  start(){
    this.mo.disconnect(); this.touched.clear(); this.sg = new Sugata(); this.ops = []; this.pos = 0; this.ids = new WeakMap(); this.nextId = 1; this.imgs.clear(); this.imgKey.clear(); this.imgN = 1; this.newImgs = [];
    for(const r of REGS) for(const e of box(r).children){ const id = this.idOf(e); this.sg.order[r].push(id); this.sg.html.set(id, this.textOf(e, r)); }
    this.sg.s = flat(SS); this.watch();
  }
  /** 土台の行（と画像）。新しいファイルの初めに書く */
  head(app: string): Line[] { const l: Line[] = [this.sg.base(undefined, app), ...[...this.imgs].map(([id, src]): Line => ({ k: "img", id, src }))]; this.newImgs = []; return l; }
  newRun(){ return ++this.runN; }

  /* ---------- 1 手 ---------- */
  /** 前に書いた姿との違いを 1 手にする。同じなら null。画像の行が先に付くことがある */
  tick(run: number, before: Caret, after: Caret): Line[] | null {
    this.see(this.mo.takeRecords());
    const els = new Map<string, Element>(), order = { f: [], b: [], t: [] } as Record<Reg, string[]>; for(const r of REGS) for(const e of box(r).children){ const id = this.idOf(e); order[r].push(id); els.set(id, e); }
    const touched: [Reg, string][] = []; for(const e of this.touched){ const p = e.parentNode, r: Reg | "" = p === B.flow ? "f" : p === B.freeBack ? "b" : p === B.freeFront ? "t" : ""; if(r) touched.push([r, this.idOf(e)]); } this.touched.clear();
    const op = diff(this.sg, { order, touched, htmlOf: (r, id) => this.textOf(els.get(id)!, r), s: flat(SS) }); if(!op) return null;
    op.run = run; if(before || after) op.c = [before, after];
    this.ops.length = this.pos; this.ops.push(op); this.pos++; const cut = this.pos - stepsBack(this.ops, this.pos, KEEP_STEPS); if(cut > 0){ this.ops.splice(0, cut); this.pos -= cut; }
    const l = [...this.newImgs, op]; this.newImgs = []; return l;
  }
  /** 見張りの取りこぼしが無いか、全部の段落を比べる。違っていれば、その段落を「触った」ことにする */
  check(): boolean { this.see(this.mo.takeRecords()); let bad = false; for(const r of REGS) for(const e of box(r).children){ const id = this.ids.get(e); if(!id || this.touched.has(e)) continue; if(this.sg.html.get(id) !== this.textOf(e, r)){ this.touched.add(e); bad = true; } } return bad; }

  /* ---------- 戻す・やり直す ---------- */
  get canUndo(){ return this.pos > 0; } get canRedo(){ return this.pos < this.ops.length; }
  /** ひと続きの手（同じ run）をまとめて戻す。返りは書く行と、入力位置 */
  undo(): { line: Line; caret: Caret; styled: boolean } | null {
    if(!this.pos) return null; const run = this.ops[this.pos - 1]!.run; let c = 0, caret: Caret = null, styled = false; const hit = new Set<string>();
    while(this.pos && (c === 0 || (run != null && this.ops[this.pos - 1]!.run === run))){ const o = this.ops[--this.pos]!; for(const x of this.sg.apply(o, -1)) hit.add(x); c++; if(o.c?.[0]) caret = o.c[0]; styled = styled || !!(o.s || o["s+"] || o["s-"]); }
    this.show(hit, styled); return { line: { k: "undo", c }, caret, styled };
  }
  redo(): { line: Line; caret: Caret; styled: boolean } | null {
    if(this.pos >= this.ops.length) return null; const run = this.ops[this.pos]!.run; let c = 0, caret: Caret = null, styled = false; const hit = new Set<string>();
    while(this.pos < this.ops.length && (c === 0 || (run != null && this.ops[this.pos]!.run === run))){ const o = this.ops[this.pos++]!; for(const x of this.sg.apply(o, 1)) hit.add(x); c++; if(o.c?.[1]) caret = o.c[1]; styled = styled || !!(o.s || o["s+"] || o["s-"]); }
    this.show(hit, styled); return { line: { k: "redo", c }, caret, styled };
  }
  /* 記録の姿を紙に出す。変わった段落だけを差し替える */
  private show(hit: Set<string> | null, styled: boolean){
    this.mo.disconnect(); this.touched.clear();
    for(const r of REGS){
      const p = box(r), old = new Map<string, Element>(); if(hit) for(const e of p.children){ const id = this.ids.get(e); if(id && !hit.has(id) && this.sg.html.has(id)) old.set(id, e); }
      let at: Element | null = hit ? p.firstElementChild : null; if(!hit) p.replaceChildren();
      for(const id of this.sg.order[r]){ let e = old.get(id); if(!e){ e = this.make(this.sg.html.get(id)!); this.ids.set(e, id); } if(at === e) at = at.nextElementSibling; else p.insertBefore(e, at); }
      while(at){ const n: Element | null = at.nextElementSibling; at.remove(); at = n; }
    }
    if(styled || !hit){ const n = build(this.sg.s); for(const k of Object.keys(SS)) if(!(k in n)) delete SS[k]; Object.assign(SS, n); }
    this.watch();
  }

  /* ---------- 開く ---------- */
  static read(text: string): Yomi { return yomu(text); }
  /** 読んだ原稿を紙に出す。戻れる手も、そのまま引き継ぐ */
  open(y: Yomi){
    this.sg = y.now; const drop = y.pos - stepsBack(y.ops, y.pos, KEEP_STEPS); this.ops = y.ops.slice(drop); this.pos = y.pos - drop; this.ids = new WeakMap(); this.imgs = new Map(y.imgs); this.imgKey = new Map([...y.imgs].map(([k, v]) => [v, k])); this.newImgs = [];
    let id = 0, im = 0, run = 0; const seen = (s: string) => { const v = parseInt(s, 36); if(v > id) id = v; }; for(const k of y.now.html.keys()) seen(k); for(const o of y.ops){ for(const r of REGS){ o.add?.[r]?.forEach(x => seen(x[0])); o.rm?.[r]?.forEach(x => seen(x[0])); } run = Math.max(run, o.run || 0); } for(const k of y.imgs.keys()) im = Math.max(im, parseInt(k.slice(1), 36));
    this.nextId = id + 1; this.imgN = im + 1; this.runN = run; this.show(null, true);
  }
  /** 試験用：いまの姿を 1 つの文にする */
  state(): string { return JSON.stringify([[...flat(SS)].sort((a, b) => a[0] < b[0] ? -1 : 1), REGS.map(r => Array.from(box(r).children).map(e => this.textOf(e, r)))]); }
  now(): Sugata { return this.sg; }
}
