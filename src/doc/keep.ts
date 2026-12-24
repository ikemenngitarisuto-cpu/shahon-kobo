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
const lines = (b: ArrayBuffer) => new TextDecoder().decode(b).trimEnd().split("\n"), num = (l: string) => { try{ return Number(JSON.parse(l).n) || 0; }catch(e){ return 0; } };

export class Cho {
  doc = 0; name = ""; place = ""; n = 0; rows: Row[] = []; at: Date | null = null; failFrom = 0; why = ""; off = false; stuck = ""; want = "";
  /** ファイルに書けたと分かっている、最後の行の文 */
  tail = "";
  readonly key = Math.random().toString(36).slice(2) + Date.now().toString(36);
  private busy = false; private timer = 0; private wait = 400; private waiters: ((ok: boolean) => void)[] = []; private stored = false; private re: Promise<string> | null = null;
  /** 新しい原稿の土台。初めの 1 手が来るまで、ファイルは作らない */
  constructor(readonly keep: KeepImpl, private first: Line[] | null){}
  get isNew(){ return !this.doc && !this.rows.length; }
  get state(): KeepState { if(!Ura.on) return "none"; if(this.stuck || Ura.down || (this.failFrom && Date.now() - this.failFrom > 3000)) return "bad"; if(this.rows.length || this.busy) return "sending"; return this.doc ? "kept" : "new"; }
  push(lines: Line[]){ if(this.first){ const f = this.first; this.first = null; this.put(f); } this.put(lines); void this.flush(); }
  private put(l: Line[]){ for(const x of l){ x.n = ++this.n; const { k, n, ...rest } = x as any; this.rows.push({ n: this.n, text: JSON.stringify({ k, n, ...rest }) }); } }
  /** ファイルが無くても作らせる（名前を付けた、控えを取った など） */
  make(){ if(!this.doc && this.first){ this.push([]); } }
  async flush(){
    if(this.busy || !this.rows.length || !Ura.on || this.stuck) return; this.busy = true; clearTimeout(this.timer); this.keep.tell(this);
    let k = 0, size = 0; while(k < this.rows.length && (k === 0 || size + this.rows[k]!.text.length < BATCH)) size += this.rows[k++]!.text.length + 1;
    const body = this.rows.slice(0, k).map(r => r.text).join("\n") + "\n", upto = this.rows[k - 1]!.n, tail = this.rows[k - 1]!.text, d = this.doc;
    try{
      if(!this.doc){ const r = await Ura.call("create", { name: this.want, key: this.key }, body); this.doc = r.doc; this.name = r.name; this.place = r.place; this.keep.named(this); }
      else await Ura.call("append", { doc: this.doc }, body);
      this.rows = this.rows.filter(r => r.n > upto); this.tail = tail; this.at = new Date(); this.off = false; this.failFrom = 0; this.wait = 400; this.why = "";
      if(this.stored){ this.stored = false; void idb.set("nokori", null).catch(() => {}); }
    }catch(e){
      let c = (e as UraError).code;
      if(c === "gone" && d){ const r = this.doc === d ? await this.again() : "ok"; if(r === "ok"){ this.busy = false; void this.flush(); return; } c = r; }
      this.why = String((e as Error).message || e); this.off = !!(e as UraError).offline; if(!this.failFrom) this.failFrom = Date.now();
      if(c === "changed" || c === "taken" || c === "gone"){ this.stuck = c; this.keep.stuck(this); }
      else { this.wait = Math.min(8000, this.wait * 1.8); this.timer = window.setTimeout(() => { void this.flush(); }, this.wait); window.setTimeout(() => this.keep.tell(this), 3100); if(this.doc) void this.stash(); }
    }
    this.busy = false; if(!this.failFrom && this.rows.length) void this.flush(); else { this.keep.tell(this); if(!this.rows.length || this.stuck){ const w = this.waiters; this.waiters = []; for(const f of w) f(!this.rows.length); } }
  }
  /** 裏方が入れ替わった：同じ原稿を開き直して、続きから書けるようにする。ファイルの終わりが、この窓の知っている姿と違えば、上書きしない */
  again(): Promise<string> {
    return this.re ||= (async () => {
      try{
        const o = await Ura.raw("open", { name: this.name }), l = lines(o.body), tail = l[l.length - 1]!, n = num(tail), wrote = this.n - this.rows.length;
        // 書けていたのに返事だけが届かなかった分があれば、それも同じ文かどうかを見る
        if(n === wrote ? this.tail && this.tail !== tail : !this.rows.some(r => r.n === n && r.text === tail)) return "changed";
        this.doc = o.info.doc; this.place = o.info.place; this.tail = tail; this.rows = this.rows.filter(r => r.n > n); return "ok";
      }catch(e){ return (e as UraError).offline ? "offline" : "gone"; }
      finally{ this.re = null; }
    })();
  }
  /* 裏方が止まったまま窓を閉じても、次に開いたときに書き足せるように、この窓の中にも置いておく */
  private async stash(){ this.stored = true; try{ await idb.set("nokori", { name: this.name, from: this.rows[0]!.n, prev: this.tail, text: this.rows.map(r => r.text).join("\n") + "\n" }); }catch(e){ /* 置けなければ、送り直しだけで頑張る */ } }
  /** 全部書き終わるのを待つ。ms を過ぎても終わらなければ false */
  settled(ms = 6000): Promise<boolean> { if(!Ura.on || (!this.rows.length && !this.busy)) return Promise.resolve(true); void this.flush(); return new Promise(res => { const t = setTimeout(() => { this.waiters = this.waiters.filter(f => f !== done); res(false); }, ms); const done = (ok: boolean) => { clearTimeout(t); res(ok); }; this.waiters.push(done); }); }
  /** 窓を閉じる瞬間。送りきれたら true。残せない状態が続いているときは、送れたことにしない（閉じてよいか、ブラウザが聞く） */
  last(): boolean {
    if(!Ura.on || !this.rows.length) return true; if(this.stuck) return false;
    const t = this.rows.map(r => r.text).join("\n") + "\n", sent = new Blob([t]).size < LAST_MAX && Ura.last({ doc: this.doc, name: this.want, key: this.key }, t);
    if(sent && !this.failFrom) return true; void this.flush(); return false;
  }
}

class KeepImpl {
  cur = new Cho(this, null); private old: Cho[] = [];
  /** 新しい帳に替える */
  begin(first: Line[], name = ""){ const c = new Cho(this, first); c.want = name; this.swap(c); }
  /** 開いた原稿の帳に替える */
  attach(info: { doc: number; name: string; place: string; at?: string }, last: number, tail = ""){ const c = new Cho(this, null); c.doc = info.doc; c.tail = tail; if(info.at) c.at = new Date(info.at.replace(" ", "T")); c.name = info.name; c.place = info.place; c.n = last; this.swap(c); }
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
  /** まとめ直したので、最後の行の文が変わった */
  packed(last: number, tail: string){ const c = this.cur; if(c.n - c.rows.length === last) c.tail = tail; }
  /** 裏方が入れ替わった：開いている原稿を、新しい裏方でも開き直す */
  async relink(): Promise<boolean> {
    let ok = true; for(const c of [...this.old, this.cur]){ if(!c.doc || c.stuck) continue; const r = await c.again(); if(r === "ok") void c.flush(); else { ok = false; if(r === "changed"){ c.stuck = r; this.stuck(c); this.tell(c); } } } return ok;
  }
  /** 前に残せなかった分が、この窓の中に置いてあれば、ファイルへ書き足す。返りは、書き足した原稿の名前 */
  async recover(): Promise<string> {
    if(!Ura.on) return ""; let r: { name: string; from: number; prev?: string; text: string } | null = null; try{ r = await idb.get("nokori"); }catch(e){ return ""; } if(!r || !r.name) return "";
    try{
      const o = await Ura.raw("open", { name: r.name }), file = lines(o.body), tail = file[file.length - 1]!, last = num(tail), mine = r.text.trimEnd().split("\n"), k = mine.findIndex(l => num(l) === last); let to = "";
      if(last === r.from - 1 ? !r.prev || r.prev === tail : k >= 0 && mine[k] === tail){      // ファイルの続きが、そのまま置いてあった
        const rest = mine.slice(k + 1); if(rest.length){ await Ura.call("append", { doc: o.info.doc }, rest.join("\n") + "\n"); to = r.name; }
      }else{      // そのあと、ファイルに別の続きが書かれていた：上書きせずに、置いてあった分を別の原稿にする
        const head = file.filter(l => num(l) < r!.from), h = head[head.length - 1]; if(!h || num(h) !== r.from - 1 || (r.prev && r.prev !== h)) return "";
        to = (await Ura.call("create", { name: r.name + "（残せなかった続き）", key: "nokori" + r.from + r.text.length }, head.concat(mine).join("\n") + "\n")).name;
      }
      await idb.set("nokori", null); return to;
    }catch(e){ return ""; }
  }
}
export const Keep = new KeepImpl();
