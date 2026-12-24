/* 左の一覧（本物の縮小図か、見出し）と、上と下の帯に出す数 */
import { icon } from "./icons.js";
import { UI, el, type El } from "./ui.js";
import { $, Bus, Prefs } from "../base/dom.js";
import { debounce, rafOnce } from "../base/util.js";
import { IO } from "../doc/io.js";
import { Keep } from "../doc/keep.js";
import { Book } from "../layout/book.js";
import { S } from "../parts/themes.js";
import { Live, paintPage } from "../render/live.js";

const q = $ as unknown as (s: string, r?: ParentNode) => any, B = Book as any, SS = S as any, bus = Bus as any, prefs = Prefs as any;

export const Rail = (() => {
  let mode: "pages" | "heads" = "pages", busy = false, seen: IntersectionObserver; const inView = new Set<El>(); const W = 128;
  const list = () => q("#pagelist") as El, dpr = () => (window.devicePixelRatio || 1) * UI.scale();
  function render(){
    const L = list(); if(!prefs.get("rail", true)) return; L.classList.toggle("heads", mode === "heads"); for(const b of q("#railSeg").children as any) b.classList.toggle("on", b.dataset.v === mode);
    if(mode === "heads"){ const hs = [...(B.flow as El).querySelectorAll<El>(":scope > h1, :scope > h2, :scope > h3")], fr = B.flowRect() as DOMRect; inView.clear(); L.replaceChildren(...(hs.length ? hs.map(x => el("button", { class: "hrow " + x.tagName.toLowerCase(), onclick: () => { B.scrollToPage(B.posOf(x, B.flowRect()).page, true); x.scrollIntoView({ block: "center" }); } }, el("span", { text: x.textContent!.trim() || "（空）" }), el("i", { text: String(B.posOf(x, fr).page + 1) }))) : [el("p", { class: "none", text: "章題・節題・小見出しを付けると、ここに並びます。" })])); return; }
    if(L.querySelector(".hrow, .none")) L.replaceChildren();
    while(L.childElementCount < B.n){ const c = el("canvas", { class: "pv blank" }) as HTMLCanvasElement, b = el("button", { class: "leaf" }, c, el("span")) as El; b.addEventListener("click", () => B.scrollToPage(+b.dataset["i"]!, true)); L.append(b); seen.observe(b); } while(L.childElementCount > B.n){ const x = L.lastElementChild as El; seen.unobserve(x); inView.delete(x); x.remove(); }
    const hh = Math.round(W * SS.h / SS.w); [...L.children].forEach((e, i) => { const b = e as El; b.dataset["i"] = String(i); b.lastElementChild!.textContent = String(i + 1); const c = b.firstElementChild as HTMLCanvasElement; c.style.height = hh + "px"; }); mark(); draw();
  }
  function mark(){ if(mode !== "pages") return; const L = list(); [...L.children].forEach((e, i) => e.classList.toggle("cur", i === B.cur)); const c = L.children[B.cur] as El | undefined; if(c){ const a = L.getBoundingClientRect(), r = c.getBoundingClientRect(); if(r.top < a.top || r.bottom > a.bottom) c.scrollIntoView({ block: "nearest" }); } }
  const sigOf = (i: number) => { try{ return Live.pages.build(i, B.n).sig + "|" + SS.w + "x" + SS.h; }catch(e){ return ""; } };
  /* 見えている縮小図だけを、手の空いたときに 1 枚ずつ描く。画面に出ている丁は、その絵を縮めて使う */
  async function step(){
    if(busy || mode !== "pages" || Live.state !== "on" || document.visibilityState !== "visible" || B.composing) return; busy = true;
    try{
      for(const b of [...inView].sort((a, c) => Math.abs(+a.dataset["i"]! - B.cur) - Math.abs(+c.dataset["i"]! - B.cur))){
        const i = +b.dataset["i"]!, c = b.firstElementChild as HTMLCanvasElement; if(!(i < B.n)) continue; const w = Math.round(W * dpr()), h = Math.round(w * SS.h / SS.w), live = Live.picture(i); let src: HTMLCanvasElement | null = null, sig = "";
        if(live){ sig = live.sig; if(c.dataset["s"] === sig && c.width === w) continue; src = live.cv; } else { sig = sigOf(i); if(!sig || (c.dataset["s"] === sig && c.width === w)) continue; if(Live.slow && c.dataset["s"]) await new Promise(r => setTimeout(r, 400)); src = await paintPage(i, w / SS.w); }
        if(!b.isConnected || +b.dataset["i"]! !== i) continue; c.width = w; c.height = h; const g = c.getContext("2d")!; g.imageSmoothingQuality = "high"; g.drawImage(src, 0, 0, w, h); c.dataset["s"] = sig; c.classList.remove("blank"); await new Promise(r => setTimeout(r, 16));
      }
    }catch(e){ /* 次の機会に描き直す */ } busy = false;
  }
  const draw = debounce(() => { void step(); }, 420) as () => void, soon = debounce(render, 260) as () => void;
  return { render: soon, init(){
    seen = new IntersectionObserver(l => { for(const e of l) if(e.isIntersecting) inView.add(e.target as El); else inView.delete(e.target as El); draw(); }, { root: list(), rootMargin: "160px 0px" }); mode = prefs.get("railMode", "pages");
    q("#railSeg").addEventListener("click", (e: Event) => { const b = (e.target as El).closest<El>("button"); if(!b) return; mode = b.dataset["v"] as "pages"; prefs.set("railMode", mode); render(); });
    for(const ev of ["layout", "pages", "loaded", "restored", "style"]) bus.on(ev, soon); for(const ev of ["objs", "drawn", "screen", "uiscale"]) bus.on(ev, draw); bus.on("page", mark); render();
  } };
})();

export const Status = (() => {
  const set = (id: string, html: string) => { const e = q(id); if(e.innerHTML !== html) e.innerHTML = html; }, page = () => set("#stPage", "<b>" + (B.cur + 1) + "／" + B.n + "</b> 丁"), chars = debounce(() => set("#stChars", "<b>" + (B.flow as El).textContent!.replace(/[\s　]/g, "").length.toLocaleString("ja-JP") + "</b> 字"), 600) as () => void;
  const place = () => { const p = Keep.cur.place, e = q("#stPlace"); e.textContent = p ? "原稿\\" + p.split(/[\\/]/).pop() : ""; e.title = p || ""; };
  const when = (d: Date | null) => d ? (d.toDateString() === new Date().toDateString() ? "" : (d.getMonth() + 1) + "/" + d.getDate() + " ") + d.toTimeString().slice(0, 5) + " " : "";
  let late1 = 0;
  /* 残した時刻。残している最中は、長引いたときだけ出す（1 手ごとにちらつかないように） */
  function kept(){
    const s = Keep.state, b = q("#kept") as El, put = (ic: string, t: string, bad = false) => { const h = (ic ? icon(ic, 19) : "") + "<span>" + t + "</span>"; if(b.innerHTML !== h) b.innerHTML = h; b.classList.toggle("bad", bad); }; clearTimeout(late1);
    if(s === "bad") put("warn", Keep.cur.rows.length ? "残せていません" : "残せない状態です", true); else if(s === "none") put("warn", "この開き方では残りません", true); else if(s === "sending") late1 = window.setTimeout(() => { if(Keep.state === "sending") put("", "残しています…"); else kept(); }, 700); else if(s === "new") put("", Keep.cur.want ? "書くと残ります" : "まだ書いていません"); else put("check", when(Keep.cur.at) + "残しました");
  }
  return { init(){
    for(const ev of ["page", "pages", "layout"]) bus.on(ev, rafOnce(page)); for(const ev of ["dirty", "loaded", "restored"]) bus.on(ev, chars); for(const ev of ["keep", "loaded", "name", "linked"]) bus.on(ev, kept); setInterval(() => { if(Keep.state === "bad") kept(); }, 2000); for(const ev of ["place", "name", "loaded"]) bus.on(ev, place); bus.on("zoom", () => { q("#zoomPct").textContent = Math.round(B.z * 100) + "%"; });
    const dn = q("#docName") as HTMLInputElement, name = () => { if(document.activeElement !== dn) dn.value = Keep.title; document.title = (Keep.title || "名前のない原稿") + " — 写本工房"; }; dn.addEventListener("change", async () => { const v = dn.value.trim(); if(v && v !== Keep.title) await (IO as any).rename(v); dn.value = Keep.title; }); dn.addEventListener("keydown", e => { if(e.key === "Enter" && !e.isComposing){ e.preventDefault(); dn.blur(); } }); for(const ev of ["name", "loaded"]) bus.on(ev, name);
    page(); chars(); kept(); place(); name(); q("#zoomPct").textContent = Math.round(B.z * 100) + "%";
  }, kept };
})();
