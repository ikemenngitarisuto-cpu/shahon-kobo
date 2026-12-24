/* 裏方（server/shahon_server.py）との話し方。
   ・合言葉は、開いたときにアドレスから消して sessionStorage に置く（F5 で読み直しても動くように）
   ・頼みにはいつもヘッダーで合言葉を付ける。PC の場所（パス）は送らない
   ・裏方（黒い窓）だけが止まって、もう一度起動されたら、前の合言葉と引き換えに新しい合言葉をもらって、つなぎ直す */
export class UraError extends Error { constructor(msg: string, readonly code: string, readonly offline = false){ super(msg); this.name = "UraError"; } }
type Q = Record<string, string | number | boolean>;

class UraImpl {
  private t = ""; private me = 0; private sent = 0; info: { [k: string]: any } = {}; openFirst = false;
  /** 裏方（黒い窓）が止まっているか。変わったら turned を呼ぶ */
  down = false; turned: (down: boolean) => void = () => {};
  /** 新しい裏方につなぎ直したときに呼ぶ */
  relinked: () => void = () => {};
  constructor(){
    if(!/^https?:$/.test(location.protocol)) return;
    const h = new URLSearchParams(location.hash.slice(1)), t = h.get("t"); this.openFirst = h.has("open");
    try{ if(t){ sessionStorage.setItem("aikotoba", t); history.replaceState(null, "", location.pathname); } this.t = t || sessionStorage.getItem("aikotoba") || ""; }catch(e){ this.t = t || ""; }
  }
  /** 裏方につながっているか（起動.bat から開いたか） */
  get on(){ return !!this.t; }
  private url(name: string, q?: Q){ const p = new URLSearchParams(); for(const k in q || {}) p.set(k, String(q![k])); const s = p.toString(); return name + (s ? "?" + s : ""); }
  private async go(url: string, init: RequestInit, again = false): Promise<Response> {
    let r: Response; try{ r = await fetch(url, { ...init, headers: { "X-Aikotoba": this.t }, cache: "no-store" }); }catch(e){ throw new UraError("裏方が応答しません", "offline", true); }
    const ct = r.headers.get("content-type") || ""; if(ct.startsWith("application/json")){ const j = await r.clone().json(); if(!j.ok){ if(j.code === "old" && j.t && !again){ if(this.t !== j.t){ this.t = j.t; try{ sessionStorage.setItem("aikotoba", j.t); }catch(e){ /* 置けなくても、この窓では使える */ } setTimeout(() => this.relinked(), 0); } return this.go(url, init, true); } throw new UraError(j.error || "うまくいきませんでした", j.code || ""); } }
    else if(!r.ok) throw new UraError("ありません", "none");
    return r;
  }
  /** 頼む。返りは JSON */
  async call<T = any>(name: string, q?: Q, body?: BodyInit): Promise<T> { return await (await this.go(this.url("/api/" + name, q), { method: "POST", body: body ?? "" })).json(); }
  /** 頼む。返りは中身（原稿の文や絵）と、その添え書き */
  async raw(name: string, q?: Q): Promise<{ info: any; body: ArrayBuffer }> { const r = await this.go(this.url("/api/" + name, q), { method: "POST", body: "" }); return { info: JSON.parse(decodeURIComponent(r.headers.get("X-Info") || "%7B%7D")), body: await r.arrayBuffer() }; }
  async get(path: string, q?: Q): Promise<Response> { return this.go(this.url(path, q), { method: "GET" }); }
  /** 絵や字体を受け取って、紙に置ける参照にする */
  async blob(path: string, q?: Q): Promise<Blob> { return (await this.get(path, q)).blob(); }
  private beacon(o: object): boolean { try{ return navigator.sendBeacon("/last", new Blob([JSON.stringify({ t: this.t, ...o })], { type: "application/json" })); }catch(e){ return false; } }
  /** 窓を閉じる瞬間の分。64KB まで */
  last(what: { doc: number; name?: string; key?: string }, lines: string): boolean { const ok = this.beacon({ w: this.me, ...what, lines }); if(ok) this.sent++; return ok; }
  /** この窓を閉じる（読み直す）と知らせる。裏方は、これで窓が無くなったとすぐに分かる。sent は、閉じる瞬間に送った数（全部届くまで、裏方が待つため） */
  bye(){ if(this.on && this.me) this.beacon({ bye: this.me, sent: this.sent }); }
  /** 裏方からの知らせ（起動.bat へ落とされたファイル）を聞き続ける */
  listen(fn: (ev: any) => void){
    if(!this.on) return; let wait = 500, miss = 0; const turn = (v: boolean) => { if(this.down !== v){ this.down = v; this.turned(v); } };
    const run = async () => {
      for(;;){
        try{
          const r = await this.get("/events"), rd = r.body!.getReader(), dec = new TextDecoder(); let buf = ""; wait = 500; miss = 0; turn(false);
          for(;;){ const { done, value } = await rd.read(); if(done) break; buf += dec.decode(value, { stream: true }); let k; while((k = buf.indexOf("\n")) >= 0){ const l = buf.slice(0, k).trim(); buf = buf.slice(k + 1); if(l) try{ const ev = JSON.parse(l); if(ev.type === "you"){ this.me = ev.id; this.sent = 0; } else fn(ev); }catch(e){ console.error(e); } } }
        }catch(e){ if(++miss >= 2) turn(true); /* つなぎ直す */ }
        await new Promise(r => setTimeout(r, wait)); wait = Math.min(2000, wait * 2);
      }
    };
    void run();
  }
}
export const Ura = new UraImpl();
