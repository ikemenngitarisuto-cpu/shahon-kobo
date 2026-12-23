/* 裏方（server/shahon_server.py）との話し方。
   ・合言葉は、開いたときにアドレスから消して sessionStorage に置く（F5 で読み直しても動くように）
   ・頼みにはいつもヘッダーで合言葉を付ける。PC の場所（パス）は送らない */
export class UraError extends Error { constructor(msg: string, readonly code: string, readonly offline = false){ super(msg); this.name = "UraError"; } }
type Q = Record<string, string | number | boolean>;

class UraImpl {
  private t = ""; info: { [k: string]: any } = {}; openFirst = false;
  constructor(){
    if(!/^https?:$/.test(location.protocol)) return;
    const h = new URLSearchParams(location.hash.slice(1)), t = h.get("t"); this.openFirst = h.has("open");
    try{ if(t){ sessionStorage.setItem("aikotoba", t); history.replaceState(null, "", location.pathname); } this.t = t || sessionStorage.getItem("aikotoba") || ""; }catch(e){ this.t = t || ""; }
  }
  /** 裏方につながっているか（起動.bat から開いたか） */
  get on(){ return !!this.t; }
  private url(name: string, q?: Q){ const p = new URLSearchParams(); for(const k in q || {}) p.set(k, String(q![k])); const s = p.toString(); return name + (s ? "?" + s : ""); }
  private async go(url: string, init: RequestInit): Promise<Response> {
    let r: Response; try{ r = await fetch(url, { ...init, headers: { "X-Aikotoba": this.t }, cache: "no-store" }); }catch(e){ throw new UraError("裏方が応答しません", "offline", true); }
    const ct = r.headers.get("content-type") || ""; if(ct.startsWith("application/json")){ const j = await r.clone().json(); if(!j.ok) throw new UraError(j.error || "うまくいきませんでした", j.code || ""); }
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
  /** 窓を閉じる瞬間の分。64KB まで */
  last(what: { doc: number; name?: string; key?: string }, lines: string): boolean { try{ return navigator.sendBeacon("/last", new Blob([JSON.stringify({ t: this.t, ...what, lines })], { type: "application/json" })); }catch(e){ return false; } }
  /** 裏方からの知らせ（起動.bat へ落とされたファイル）を聞き続ける */
  listen(fn: (ev: any) => void){
    if(!this.on) return; let wait = 500;
    const run = async () => {
      for(;;){
        try{
          const r = await this.get("/events"), rd = r.body!.getReader(), dec = new TextDecoder(); let buf = ""; wait = 500;
          for(;;){ const { done, value } = await rd.read(); if(done) break; buf += dec.decode(value, { stream: true }); let k; while((k = buf.indexOf("\n")) >= 0){ const l = buf.slice(0, k).trim(); buf = buf.slice(k + 1); if(l) try{ fn(JSON.parse(l)); }catch(e){ console.error(e); } } }
        }catch(e){ /* つなぎ直す */ }
        await new Promise(r => setTimeout(r, wait)); wait = Math.min(8000, wait * 2);
      }
    };
    void run();
  }
}
export const Ura = new UraImpl();
