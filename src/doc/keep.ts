/* 残す。
   1 手ごとの行を裏方へ送り、ディスクに書き終わった返事を待つ。返事が無い間はためて、届くまで何度も送る。
   原稿ごとに 1 つの「帳」を持つ。原稿を替えても、前の帳は書き終わるまで送り続ける */
import { Bus, IDB } from "../base/dom.js";
import type { Line } from "./kiroku.js";
import { Ura, UraError } from "./ura.js";

const bus = Bus as any, idb = IDB as any;
export type KeepState = "none" | "new" | "kept" | "sending" | "bad";
interface Row { n: number; text: string; }
const LAST_MAX = 58000, BATCH = 6_000_000;

export class Cho {
  doc = 0; name = ""; place = ""; n = 0; rows: Row[] = []; at: Date | null = null; failFrom = 0; why = ""; stuck = ""; want = "";
  readonly key = Math.random().toString(36).slice(2) + Date.now().toString(36);
  private busy = false; private timer = 0; private wait = 400; private waiters: ((ok: boolean) => void)[] = []; private stored = false;
  /** 新しい原稿の土台。初めの 1 手が来るまで、ファイルは作らない */
  constructor(readonly keep: KeepImpl, private first: Line[] | null){}
  get isNew(){ return !this.doc && !this.rows.length; }
  get state(): KeepState { if(!Ura.on) return "none"; if(this.stuck || (this.failFrom && Date.now() - this.failFrom > 3000)) return "bad"; if(this.rows.length || this.busy) return "sending"; return this.doc ? "kept" : "new"; }
  push(lines: Line[]){ if(this.first){ const f = this.first; this.first = null; this.put(f); } this.put(lines); void this.flush(); }
  private put(l: Line[]){ for(const x of l){ x.n = ++this.n; const { k, n, ...rest } = x as any; this.rows.push({ n: this.n, text: JSON.stringify({ k, n, ...rest }) }); } }
  /** ファイルが無くても作らせる（名前を付けた、控えを取った など） */
  make(){ if(!this.doc && this.first){ this.push([]); } }
  async flush(){
    if(this.busy || !this.rows.length || !Ura.on || this.stuck) return; this.busy = true; clearTimeout(this.timer); this.keep.tell(this);
    let k = 0, size = 0; while(k < this.rows.length && (k === 0 || size + this.rows[k]!.text.length < BATCH)) size += this.rows[k++]!.text.length + 1;
    const body = this.rows.slice(0, k).map(r => r.text).join("\n") + "\n", upto = this.rows[k - 1]!.n;
    try{
      if(!this.doc){ const r = await Ura.call("create", { name: this.want, key: this.key }, body); this.doc = r.doc; this.name = r.name; this.place = r.place; this.keep.named(this); }
      else await Ura.call("append", { doc: this.doc }, body);
      this.rows = this.rows.filter(r => r.n > upto); this.at = new Date(); this.failFrom = 0; this.wait = 400; this.why = "";
      if(this.stored){ this.stored = false; void idb.set("nokori", null).catch(() => {}); }
    }catch(e){
      const c = (e as UraError).code; this.why = String((e as Error).message || e); if(!this.failFrom) this.failFrom = Date.now();
      if(c === "changed" || c === "taken" || c === "gone"){ this.stuck = c; this.keep.stuck(this); }
      else { this.wait = Math.min(8000, this.wait * 1.8); this.timer = window.setTimeout(() => { void this.flush(); }, this.wait); window.setTimeout(() => this.keep.tell(this), 3100); if(this.doc) void this.stash(); }
    }
    this.busy = false; if(!this.failFrom && this.rows.length) void this.flush(); else { this.keep.tell(this); if(!this.rows.length || this.stuck){ const w = this.waiters; this.waiters = []; for(const f of w) f(!this.rows.length); } }
  }
  /* 裏方が止まったまま窓を閉じても、次に開いたときに書き足せるように、この窓の中にも置いておく */
  private async stash(){ this.stored = true; try{ await idb.set("nokori", { name: this.name, from: this.rows[0]!.n, text: this.rows.map(r => r.text).join("\n") + "\n" }); }catch(e){ /* 置けなければ、送り直しだけで頑張る */ } }
  /** 全部書き終わるのを待つ。ms を過ぎても終わらなければ false */
  settled(ms = 6000): Promise<boolean> { if(!Ura.on || (!this.rows.length && !this.busy)) return Promise.resolve(true); void this.flush(); return new Promise(res => { const t = setTimeout(() => { this.waiters = this.waiters.filter(f => f !== done); res(false); }, ms); const done = (ok: boolean) => { clearTimeout(t); res(ok); }; this.waiters.push(done); }); }
  /** 窓を閉じる瞬間。送りきれたら true */
  last(): boolean { if(!Ura.on || !this.rows.length || this.stuck) return true; const lines = this.rows.map(r => r.text).join("\n") + "\n"; if(new Blob([lines]).size < LAST_MAX && Ura.last({ doc: this.doc, name: this.want, key: this.key }, lines)) return true; void this.flush(); return false; }
}

class KeepImpl {
  cur = new Cho(this, null); private old: Cho[] = [];
  /** 新しい帳に替える */
  begin(first: Line[], name = ""){ const c = new Cho(this, first); c.want = name; this.swap(c); }
  /** 開いた原稿の帳に替える */
  attach(info: { doc: number; name: string; place: string; at?: string }, last: number){ const c = new Cho(this, null); c.doc = info.doc; if(info.at) c.at = new Date(info.at.replace(" ", "T")); c.name = info.name; c.place = info.place; c.n = last; this.swap(c); }
  private swap(c: Cho){ if(this.cur.rows.length) this.old.push(this.cur); this.cur = c; this.tell(c); bus.emit("name", this.title); }
  /** 画面に出す名前。まだ名前を付けていなければ空 */
  get title(){ const n = this.cur.name || this.cur.want; return n.startsWith("名前のない原稿") ? "" : n; }
  get state(){ return this.cur.state; }
  push(l: Line[]){ this.cur.push(l); }
  tell(c: Cho){ this.old = this.old.filter(x => x.rows.length && !x.stuck); if(c === this.cur) bus.emit("keep", c.state); }
  named(c: Cho){ if(c === this.cur){ bus.emit("name", this.title); bus.emit("place", c.place); } }
  stuck(c: Cho){ if(c === this.cur) bus.emit("keepstuck", c); }
  settled(ms?: number){ return this.cur.settled(ms); }
  /** 窓を閉じる瞬間。残りがあれば送り、送りきれなければ false */
  last(){ let ok = true; for(const c of [...this.old, this.cur]) if(!c.last()) ok = false; return ok; }
  /** 前に残せなかった分が、この窓の中に置いてあれば、ファイルへ書き足す */
  async recover(): Promise<string> {
    if(!Ura.on) return ""; let r: { name: string; from: number; text: string } | null = null; try{ r = await idb.get("nokori"); }catch(e){ return ""; } if(!r || !r.name) return "";
    try{ const o = await Ura.raw("open", { name: r.name }); const ls = new TextDecoder().decode(o.body).trimEnd().split("\n"), last = Number(JSON.parse(ls[ls.length - 1] || "{}").n) || 0; if(last === r.from - 1) await Ura.call("append", { doc: o.info.doc }, r.text); else if(last < r.from) return ""; await idb.set("nokori", null); return last === r.from - 1 ? r.name : ""; }catch(e){ return ""; }
  }
}
export const Keep = new KeepImpl();
