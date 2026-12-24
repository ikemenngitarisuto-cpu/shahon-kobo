/* 1 手ごとの記録。
   原稿は「土台 + 出来事の列」。1 行に 1 つの JSON で、変わった段落と設定だけを書く。
   元に戻すのも、やり直すのも、開き直すのも、同じ行を当てるだけ。

   { "k":"base", "n":1, "v":6, "s":{ 場所: 値 }, "r":{ "f":[[番号, 中身]…], "b":[], "t":[] } }
   { "k":"img",  "n":2, "id":"a1", "src":"data:…" }                画像。1 度だけ書き、中身からは #a1 で指す
   { "k":"op",   "n":3, "run":7, "set":[[番号, 位置, 消す, 入れる]], "add":{"f":[[番号, 前の番号, 中身]]}, "rm":{…}, "s":[[場所, 前, 後]], "s+":[[場所, 後]], "s-":[[場所, 前]], "c":[前の入力位置, 後の入力位置] }
   { "k":"undo", "n":4, "c":1 }  { "k":"redo", "n":5, "c":1 }      c は何手ぶんか

   f：本文、b：文字の後ろの図、t：文字の前の図。場所は "paper/burn" のように書き、置きものは "objs/番号/…" */
export type Reg = "f" | "b" | "t";
export type Caret = [number, number, number, number] | null;
type Splice = [string, number, string, string];
type Put = [string, string, string];
export interface Op { k: "op"; n?: number; run?: number; set?: Splice[]; add?: Partial<Record<Reg, Put[]>>; rm?: Partial<Record<Reg, Put[]>>; s?: [string, unknown, unknown][]; "s+"?: [string, unknown][]; "s-"?: [string, unknown][]; c?: [Caret, Caret]; }
export type Line = Op | { k: "base"; n?: number; v: number; app?: string; s: Record<string, unknown>; r: Record<Reg, [string, string][]> } | { k: "img"; n?: number; id: string; src: string } | { k: "undo" | "redo"; n?: number; c?: number } | { k: string; n?: number; [x: string]: unknown };
export const REGS: Reg[] = ["f", "b", "t"], FORM = 6;

/* ---------- 設定を「場所 → 値」に開く・組み立て直す ---------- */
const esc = (k: string) => k.replace(/~/g, "~0").replace(/\//g, "~1"), unesc = (k: string) => k.replace(/~1/g, "/").replace(/~0/g, "~");
const plain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
export function flat(S: Record<string, unknown>): Map<string, string> {
  const m = new Map<string, string>();
  const walk = (o: Record<string, unknown>, p: string) => { for(const k of Object.keys(o)){ const v = o[k]; if(v === undefined || typeof v === "function") continue; if(plain(v) && Object.keys(v).length) walk(v, p + esc(k) + "/"); else m.set(p + esc(k), JSON.stringify(v)); } };
  for(const k of Object.keys(S)) if(k !== "objs") walk({ [k]: S[k] }, "");
  const ob = Array.isArray(S["objs"]) ? S["objs"] as Record<string, unknown>[] : []; m.set("objs", JSON.stringify(ob.map(o => o["id"])));
  for(const o of ob) walk(o, "objs/" + esc(String(o["id"])) + "/");
  return m;
}
export function build(m: Map<string, string>): Record<string, unknown> {
  const S: Record<string, unknown> = {}, ob: Record<string, Record<string, unknown>> = {}; let order: string[] = [];
  for(const [p, v] of m){
    if(p === "objs"){ order = JSON.parse(v); continue; }
    const ks = p.split("/").map(unesc); let o: Record<string, unknown> = S, i = 0; if(ks[0] === "objs"){ o = ob[ks[1]!] || (ob[ks[1]!] = {}); i = 2; }
    for(; i < ks.length - 1; i++){ const k = ks[i]!; if(!plain(o[k])) Object.defineProperty(o, k, { value: {}, enumerable: true, writable: true, configurable: true }); o = o[k] as Record<string, unknown>; }
    Object.defineProperty(o, ks[ks.length - 1]!, { value: JSON.parse(v), enumerable: true, writable: true, configurable: true });
  }
  S["objs"] = order.map(id => ob[id]).filter(Boolean); return S;
}

/* ---------- 中身だけの姿（紙に触らない） ---------- */
export class Sugata {
  order: Record<Reg, string[]> = { f: [], b: [], t: [] }; html = new Map<string, string>(); s = new Map<string, string>();
  clone(){ const c = new Sugata(); for(const r of REGS) c.order[r] = this.order[r].slice(); c.html = new Map(this.html); c.s = new Map(this.s); return c; }
  /** 1 手を当てる。dir = 1：やり直す、-1：元に戻す。触った段落の番号を返す */
  apply(op: Op, dir: 1 | -1): Set<string> {
    const hit = new Set<string>(), out = dir > 0 ? op.rm : op.add, inn = dir > 0 ? op.add : op.rm;
    const texts = () => { for(const [id, i, d, a] of dir > 0 ? op.set || [] : (op.set || []).slice().reverse()){ const h = this.html.get(id), [x, y] = dir > 0 ? [d, a] : [a, d]; if(h == null || h.substr(i, x.length) !== x) throw new Error("記録が合いません（" + id + "）"); this.html.set(id, h.slice(0, i) + y + h.slice(i + x.length)); hit.add(id); } };
    if(dir < 0) texts();
    for(const r of REGS) for(const [id] of out?.[r] || []){ const o = this.order[r], i = o.indexOf(id); if(i < 0) throw new Error("記録が合いません（" + id + "）"); o.splice(i, 1); this.html.delete(id); hit.add(id); }
    for(const r of REGS) for(const [id, prev, h] of inn?.[r] || []){ const o = this.order[r]; const i = prev === "" ? 0 : o.indexOf(prev) + 1; if(prev !== "" && i === 0) throw new Error("記録が合いません（" + prev + "）"); o.splice(i, 0, id); this.html.set(id, h); hit.add(id); }
    if(dir > 0) texts();
    const put = (p: string, v: unknown) => this.s.set(p, JSON.stringify(v)), del = (p: string) => this.s.delete(p);
    for(const [p] of (dir > 0 ? op["s-"] : op["s+"]) || []) del(p);
    for(const [p, v] of (dir > 0 ? op["s+"] : op["s-"]) || []) put(p, v);
    for(const [p, a, b] of op.s || []) put(p, dir > 0 ? b : a);
    return hit;
  }
  base(n?: number, app?: string): Line { return { k: "base", ...(n == null ? {} : { n }), v: FORM, ...(app ? { app } : {}), s: Object.fromEntries([...this.s].map(([k, v]) => [k, JSON.parse(v)])), r: Object.fromEntries(REGS.map(r => [r, this.order[r].map(id => [id, this.html.get(id)!])])) as Record<Reg, [string, string][]> }; }
  static from(b: { s: Record<string, unknown>; r: Record<Reg, [string, string][]> }){ const x = new Sugata(); for(const k in b.s) x.s.set(k, JSON.stringify(b.s[k])); for(const r of REGS) for(const [id, h] of b.r[r] || []){ x.order[r].push(id); x.html.set(id, h); } return x; }
}

/* 2 つの文の、違う所だけ：[位置, 消す, 入れる] */
export function splice(a: string, b: string): [number, string, string] { let i = 0; const n = Math.min(a.length, b.length); while(i < n && a.charCodeAt(i) === b.charCodeAt(i)) i++; let j = 0; while(j < n - i && a.charCodeAt(a.length - 1 - j) === b.charCodeAt(b.length - 1 - j)) j++; return [i, a.slice(i, a.length - j), b.slice(i, b.length - j)]; }
/* 増えていくいちばん長い並び（残っている段落の並びを、なるべく動かさないため） */
export function lis(a: number[]): number[] { const t: number[] = [], p = new Array<number>(a.length).fill(-1); for(let i = 0; i < a.length; i++){ if(a[i]! < 0) continue; let lo = 0, hi = t.length; while(lo < hi){ const m = (lo + hi) >> 1; if(a[t[m]!]! < a[i]!) lo = m + 1; else hi = m; } if(lo) p[i] = t[lo - 1]!; t[lo] = i; } const o: number[] = []; let k = t.length ? t[t.length - 1]! : -1; while(k >= 0){ o.push(k); k = p[k]!; } return o.reverse(); }

/** 前の姿と今の姿の違いを 1 手にする。同じなら null。前の姿は、今の姿に書き換わる */
export function diff(old: Sugata, now: { order: Record<Reg, string[]>; htmlOf(r: Reg, id: string): string; touched: Iterable<[Reg, string]>; s: Map<string, string> }): Op | null {
  const op: Op = { k: "op" };
  for(const r of REGS){
    const a = old.order[r], b = now.order[r]; let same = a.length === b.length; for(let i = 0; same && i < a.length; i++) if(a[i] !== b[i]) same = false; if(same) continue;
    const at = new Map(a.map((id, i) => [id, i])), stay = new Set(lis(b.map(id => at.has(id) ? at.get(id)! : -1)).map(i => b[i]!)), rm: Put[] = [], add: Put[] = [];
    // 消すほうは、その時点での前の段落を添える（元に戻すとき、頭から順に入れ直せるように、後ろから外した形で並べる）
    a.forEach((id, i) => { if(!stay.has(id)) rm.push([id, i ? a[i - 1]! : "", old.html.get(id)!]); });
    for(const [id] of rm) old.html.delete(id);
    b.forEach((id, i) => { if(!stay.has(id)){ const h = now.htmlOf(r, id); add.push([id, i ? b[i - 1]! : "", h]); old.html.set(id, h); } });
    if(rm.length) (op.rm = op.rm || {})[r] = rm; if(add.length) (op.add = op.add || {})[r] = add; old.order[r] = b.slice();
  }
  for(const [r, id] of now.touched){ const o = old.html.get(id); if(o == null) continue; const h = now.htmlOf(r, id); if(h !== o){ (op.set = op.set || []).push([id, ...splice(o, h)]); old.html.set(id, h); } }
  for(const [p, v] of now.s){ const o = old.s.get(p); if(o === v) continue; if(o === undefined) (op["s+"] = op["s+"] || []).push([p, JSON.parse(v)]); else (op.s = op.s || []).push([p, JSON.parse(o), JSON.parse(v)]); }
  for(const [p, v] of old.s) if(!now.s.has(p)) (op["s-"] = op["s-"] || []).push([p, JSON.parse(v)]);
  old.s = now.s;
  return op.rm || op.add || op.set || op.s || op["s+"] || op["s-"] ? op : null;
}

/* ---------- ファイルを読む・まとめ直す ---------- */
export interface Yomi { ok: boolean; /** 壊れていた行（0 から）。-1 なら壊れていない */ bad: number; lines: number; last: number; /** 最後の行の文 */ tail: string; now: Sugata; ops: Op[]; pos: number; imgs: Map<string, string>; rest: Line[]; form: number; why: string; }
/** 原稿の文を読んで、いまの姿と、戻れる手の列を作る。途中の行が壊れていたら、そこまでの姿を返す */
export function yomu(text: string): Yomi {
  const ls = text.split("\n"); if(ls[ls.length - 1] === "") ls.pop();
  const out: Yomi = { ok: false, bad: -1, lines: ls.length, last: 0, tail: "", now: new Sugata(), ops: [], pos: 0, imgs: new Map(), rest: [], form: 0, why: "" }; let had = false;
  for(let i = 0; i < ls.length; i++){
    try{
      const j = JSON.parse(ls[i]!) as Line;
      if(j.k === "base"){ const b = j as { v: number; s: Record<string, unknown>; r: Record<Reg, [string, string][]> }; if(b.v > FORM){ out.form = b.v; out.why = "新しい版の写本工房で作られた原稿です（形式 " + b.v + "）"; return out; } out.form = b.v; out.now = Sugata.from(b); out.ops = []; out.pos = 0; had = true; }
      else if(j.k === "img"){ const m = j as { id: string; src: string }; out.imgs.set(m.id, m.src); }
      else if(!had) throw new Error("土台がありません");
      else if(j.k === "op"){ out.now.apply(j as Op, 1); out.ops.length = out.pos; out.ops.push(j as Op); out.pos++; }
      else if(j.k === "undo"){ for(let c = (j as { c?: number }).c || 1; c > 0; c--) out.now.apply(out.ops[--out.pos]!, -1); }
      else if(j.k === "redo"){ for(let c = (j as { c?: number }).c || 1; c > 0; c--) out.now.apply(out.ops[out.pos++]!, 1); }
      else out.rest.push(j);
      out.last = Math.max(out.last, Number(j.n) || 0); out.tail = ls[i]!;
    }catch(e){ out.bad = i; out.why = String((e as Error).message || e); return out; }
  }
  out.ok = had; if(!had) out.why = "中身がありません"; return out;
}
/** pos から steps 手（続けて打った分は 1 手と数える）戻るのに要る行の数 */
export function stepsBack(ops: Op[], pos: number, steps: number): number { let i = pos, n = 0, run: number | undefined | null = null; while(i > 0){ const r = ops[i - 1]!.run; if(run === null || r == null || r !== run){ if(++n > steps) break; run = r; } i--; } return pos - i; }
const IMG = /#(a[0-9a-z]+)"/g;
/** まとめ直す：steps 手前の姿を新しい土台にして書き直す。どこからも指されていない画像は落とす */
export function matomeru(y: Yomi, steps: number, app: string): string {
  const s = y.now.clone(), from = y.pos - stepsBack(y.ops, y.pos, steps); for(let i = y.pos; i > from; i--) s.apply(y.ops[i - 1]!, -1);
  const ops = y.ops.slice(from), used = new Set<string>(), see = (h: string) => { for(const m of h.matchAll(IMG)) used.add(m[1]!); };
  for(const h of s.html.values()) see(h); for(const o of ops){ for(const r of REGS){ o.add?.[r]?.forEach(x => see(x[2])); o.rm?.[r]?.forEach(x => see(x[2])); } o.set?.forEach(x => { see(x[2]); see(x[3]); }); if(o.set) for(const [id] of o.set) { const h = y.now.html.get(id); if(h) see(h); } }
  // 差し替えの途中で切れた番号（"#a1" の一部だけが変わった、など）を取りこぼさないように、手の途中の姿も見る
  const t = s.clone(); for(const o of ops){ try{ for(const id of t.apply(o, 1)){ const h = t.html.get(id); if(h) see(h); } }catch(e){ break; } }
  const L: Line[] = [s.base(0, app)]; for(const [id, src] of y.imgs) if(used.has(id)) L.push({ k: "img", n: 0, id, src }); for(const r of y.rest) L.push({ ...r, n: 0 }); for(const o of ops) L.push({ ...o, n: 0 });
  const redo = y.ops.length - y.pos; if(redo > 0) L.push({ k: "undo", n: 0, c: redo });
  // 最後の通し番号は変えない（まとめ直している間に書いた続きが、そのまま後ろに付くように）
  let n = Math.max(1, y.last - L.length + 1); for(const l of L) l.n = n++;
  return L.map(l => JSON.stringify(l)).join("\n") + "\n";
}
