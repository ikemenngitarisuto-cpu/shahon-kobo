/* 画面の小道具（知らせ・小窓・問い・下に開く一覧）と、命令の表、打鍵の近道 */
import { icon } from "./icons.js";
import { $, $$, Bus, Prefs, h } from "../base/dom.js";
import { late } from "../base/late.js";
import { clamp, rafOnce } from "../base/util.js";
import { Hist, Sel } from "../doc/history.js";
import { IO } from "../doc/io.js";
import { Keep } from "../doc/keep.js";
import { TextIO } from "../doc/text.js";
import { Ura } from "../doc/ura.js";
import { World } from "../doc/world.js";
import { Edit, Fmt } from "../edit/editing.js";
import { Figures } from "../edit/figures.js";
import { Book } from "../layout/book.js";
import { S } from "../parts/themes.js";
import { Export } from "../render/export.js";

const q = $ as unknown as (s: string, r?: ParentNode) => any, B = Book as any, F = Fmt as any, L = late as any, bus = Bus as any, prefs = Prefs as any, H = Hist as any, Io = IO as any, SS = S as any, Sl = Sel as any;
export type El = HTMLElement;
export const el = h as unknown as (tag: string, attrs?: Record<string, unknown> | null, ...kids: (Node | string | null | false | undefined | (Node | string | null)[])[]) => any;
export interface Item { label?: string; ic?: string; key?: string; on?: boolean; off?: boolean; title?: string; run?: () => void; head?: string; line?: boolean; check?: boolean; keep?: boolean; }

export const UI = (() => {
  let toastT = 0, onClose: (() => void) | null = null, sticky = false, popOwner: El | null = null;
  const U = {
    toast(msg: string, ms?: number){ const t = q("#toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(toastT); toastT = window.setTimeout(() => t.classList.remove("show"), ms || 2800); },
    sheet(content: Node | string, opt: { width?: string; onClose?: () => void; sticky?: boolean } = {}){
      const m = q("#modal") as El; const was = onClose; onClose = null; if(was) was(); m.innerHTML = ""; if(typeof content === "string") m.innerHTML = content; else m.appendChild(content);
      m.style.width = opt.width || ""; q("#veil").classList.add("show"); onClose = opt.onClose || null; sticky = !!opt.sticky; U.closePop();
      const f = m.querySelector<El>("[autofocus], input:not([type=checkbox]):not([type=range]):not([type=color]), button.primary"); if(f) setTimeout(() => f.focus(), 30); return m;
    },
    closeSheet(){ q("#veil").classList.remove("show"); q("#modal").innerHTML = ""; sticky = false; const cb = onClose; onClose = null; if(cb) cb(); },
    isOpen: () => q("#veil").classList.contains("show") as boolean,
    prompt(label: string, def?: string, opt?: { hint?: string; ok?: string }): Promise<string | null> {
      return new Promise(res => {
        let done = false, val: string | null = null; const inp = el("input", { type: "text", id: "askIn", value: def || "" }), ok = () => { done = true; val = inp.value; U.closeSheet(); };
        U.sheet(el("div", { style: { width: "460px" } }, el("h4", { text: label }), inp, opt?.hint ? el("p", { class: "phint", text: opt.hint }) : null, el("div", { class: "foot" }, el("button", { class: "mbtn", id: "askNo", text: "やめる", onclick: () => U.closeSheet() }), el("button", { class: "mbtn primary", id: "askOk", text: opt?.ok || "決める", onclick: ok }))), { onClose: () => res(done ? val : null) });
        inp.select(); inp.onkeydown = (e: KeyboardEvent) => { if(e.key === "Enter" && !e.isComposing){ e.preventDefault(); ok(); } };
      });
    },
    ask(label: string, def: string, cb: (v: string) => void){ const saved = Sl.save(); void U.prompt(label, def).then(v => { if(saved) Sl.restore(saved); if(v != null) cb(v); }); },
    confirm(msg: string, onYes?: () => void, yes?: string, no?: string, onNo?: () => void){
      U.sheet(el("div", { style: { maxWidth: "560px" } }, el("p", { text: msg }), el("div", { class: "foot" }, el("button", { class: "mbtn", id: "cfNo", text: no || "やめる", onclick: () => { U.closeSheet(); onNo?.(); } }), el("button", { class: "mbtn primary", id: "cfYes", text: yes || "はい", onclick: () => { U.closeSheet(); onYes?.(); } }))));
    },
    alert(title: string, msg: string){ U.sheet(el("div", { style: { maxWidth: "600px" } }, el("h4", { text: title }), el("p", { text: msg }), el("div", { class: "foot" }, el("button", { class: "mbtn primary", id: "alOk", text: "閉じる", onclick: () => U.closeSheet() })))); },
    /** 途中でやめられる仕事：「やめる」を出し、押されたら onStop を呼ぶ */
    stoppable(onStop: (() => void) | null){ const b = q("#busyStop"); b.style.display = onStop ? "" : "none"; b.disabled = false; b.textContent = "やめる"; b.onclick = onStop ? () => { b.disabled = true; b.textContent = "やめています…"; onStop(); } : null; },
    busy(on: boolean, msg?: string){ if(!on) U.stoppable(null); q("#busy").classList.toggle("show", !!on); if(msg) q("#busyMsg").textContent = msg; q(".busybox .bar").classList.remove("show"); },
    progress(done: number | null, total?: number, label?: string){ if(done == null){ U.busy(false); return; } q("#busy").classList.add("show"); q("#busyMsg").textContent = (label || "処理しています") + "　" + done + "／" + total; q(".busybox .bar").classList.add("show"); q("#busyBar").style.width = (total ? done / total * 100 : 0) + "%"; },
    /* ---------- 画面の大きさ：標準・大・特大・最大 ---------- */
    SIZES: [[1, "標準"], [1.15, "大"], [1.3, "特大"], [1.5, "最大"]] as [number, string][],
    autoScale(){ const w = screen.width || innerWidth; return w >= 3400 ? 1.5 : w >= 2800 ? 1.3 : 1; },
    scale: () => +getComputedStyle(document.documentElement).getPropertyValue("--u") || 1,
    setScale(v: number | null){ const s = v == null ? U.autoScale() : U.SIZES.reduce((a, b) => Math.abs(b[0] - +v) < Math.abs(a - +v) ? b[0] : a, 1); document.documentElement.style.setProperty("--u", String(s)); bus.emit("uiscale", s); bus.emit("resize"); },
    /* ---------- 下に開く小窓 ---------- */
    pop(anchor: El, content: Node, right = false){
      const p = q("#pop") as El; if(popOwner === anchor && p.classList.contains("show")){ U.closePop(); return null; }
      p.innerHTML = ""; p.appendChild(content); p.classList.add("show"); p.style.left = p.style.top = "0px"; p.scrollTop = 0;
      const r = anchor.getBoundingClientRect(), u = U.scale(), w = p.offsetWidth * u, hh = p.offsetHeight * u, below = r.bottom + 4 + hh <= innerHeight - 8;
      p.style.left = clamp(right ? r.right - w : r.left, 8, Math.max(8, innerWidth - w - 8)) / u + "px"; p.style.top = clamp(below ? r.bottom + 4 : r.top - hh - 4 > 8 ? r.top - hh - 4 : innerHeight - hh - 8, 8, innerHeight) / u + "px"; popOwner = anchor; return p;
    },
    closePop(){ q("#pop").classList.remove("show"); popOwner = null; },
    popOpen: () => !!popOwner,
    /** 選ぶものを縦に並べた一覧を、ボタンの下に開く */
    menu(anchor: El, items: Item[], opt: { two?: boolean; right?: boolean } = {}){
      const list = el("div", opt.two ? { class: "menu2" } : null), anyMark = items.some(i => i.on != null || i.check);
      for(const it of items){
        if(it.line){ list.append(el("div", { class: "ml" })); continue; } if(it.head){ list.append(el("div", { class: "mh", text: it.head })); continue; }
        const b = el("button", { class: "mi" + (it.on ? " on" : ""), title: it.title || null, disabled: it.off || null, html: (anyMark ? '<span class="mk">' + (it.on ? icon("check", 18) : "") + "</span>" : "") + (it.ic ? icon(it.ic, 20) : "") }, el("span", { text: it.label || "" }), it.key ? el("kbd", { text: it.key }) : null);
        b.addEventListener("mousedown", (e: Event) => e.preventDefault()); b.addEventListener("click", () => { if(!it.keep) U.closePop(); it.run?.(); }); list.append(b);
      }
      return U.pop(anchor, list, opt.right);
    },
    /** 押すと一覧が開くボタン */
    drop(label: string, items: () => Item[], opt: { ic?: string; cls?: string; title?: string; two?: boolean } = {}): any {
      const b = el("button", { class: "b ctl " + (opt.cls || ""), title: opt.title || null, html: opt.ic ? icon(opt.ic, 21) : "" }, el("span", { text: label })); b.insertAdjacentHTML("beforeend", icon("chevD", 16).replace('class="ic"', 'class="ic chev"'));
      b.addEventListener("mousedown", (e: Event) => e.preventDefault()); b.addEventListener("click", () => U.menu(b, items(), opt.two ? { two: true } : {})); return b;
    }
  };
  document.addEventListener("mousedown", e => { const t = e.target as El; if(popOwner && !t.closest("#pop") && !popOwner.contains(t)) U.closePop(); });
  document.addEventListener("keydown", e => { if(e.key === "Escape"){ if(popOwner){ U.closePop(); e.preventDefault(); } else if(U.isOpen() && !sticky){ U.closeSheet(); e.preventDefault(); } } });
  q("#veil").addEventListener("mousedown", (e: Event) => { if((e.target as El).id === "veil" && !sticky) U.closeSheet(); });
  window.addEventListener("resize", () => U.closePop());
  return U;
})();

/* =========================================================
   命令（ボタンの data-cmd と、メニューから呼ぶ）
========================================================= */
export const Cmd = (() => {
  const flip = (k: string, def: boolean, after: () => void) => { prefs.set(k, !prefs.get(k, def)); after(); };
  const view = () => { const m = q("#main"); m.classList.toggle("norail", !prefs.get("rail", true)); m.classList.toggle("nopanel", !prefs.get("panel", true)); B.el.classList.toggle("guides", prefs.get("guides", false)); B.el.classList.toggle("nomarks", !prefs.get("marks", true)); bus.emit("resize"); setTimeout(() => { if(prefs.get("zoomMode", "page") !== "manual") B.fitZoom(); }, 30); };
  const C: Record<string, (b?: El) => unknown> = {
    new: () => Io.replaceWith("いまの原稿を閉じて、新しく始めます。", () => { Io.newDoc(); UI.toast("新しい原稿です。装丁はそのまま引き継いでいます"); }, "新しく始める"),
    open: () => L.Start.show({ tab: "docs" }), start: () => L.Start.show(), save: () => Io.save(false), rename: () => Io.save(true), backups: () => L.Start.backups(Keep.title || Keep.cur.name),
    undo: () => { if(!H.undo()) UI.toast("これより前には戻れません"); }, redo: () => H.redo(),
    find: () => L.Find.open(), gallery: () => L.Gallery.open(), output: () => L.Output.open(), insert: (b?: El) => L.Insert.open(b?.dataset["v"]),
    pagebreak: () => F.insertBreak(), divider: () => F.insertDivider(), ruby: () => F.ruby(), world: () => (World as any).dialog(), fonts: () => L.Fonts.open(), help: () => L.Help.open(), check: () => L.Check.open(),
    textOpen: () => (TextIO as any).pickFile(), textSave: () => (TextIO as any).exportFile(), export42: () => Io.export42(), saveBunrei: () => L.Start.saveAsBunrei(), bring: () => L.Start.bring(),
    reseed: () => { H.commit(); SS.seed = Math.floor(Math.random() * 1e9); (Export as any).clearCache(); B.applyStyle(); H.note(); UI.toast("紙を漉き直しました（しみや焼けの出方が変わります）"); },
    registerTheme: () => L.Gallery.register(), lucky: () => L.Gallery.lucky(),
    exportCurrent: () => (Export as any).exportCurrent(), exportAll: () => (Export as any).exportAll(),
    zoomIn: () => B.setZoom(B.z * 1.1), zoomOut: () => B.setZoom(B.z / 1.1), fitWidth: () => { prefs.set("zoomMode", "width"); B.fitZoom(); }, fitPage: () => { prefs.set("zoomMode", "page"); B.fitZoom(); },
    folderDocs: () => L.Link.reveal("manuscripts"), folderOut: () => L.Link.reveal("exports"), folderFonts: () => L.Link.reveal("fonts"),
    keptInfo: () => keptInfo(), menu: (b?: El) => menu(b || q("#menuBtn"))
  };
  function keptInfo(){
    const c = Keep.cur, s = Keep.state, link = Ura.on, off = s === "bad" && (Ura.down || c.off), again = el("button", { class: "mbtn", text: "もう一度送る", onclick: () => { UI.closeSheet(); void c.flush(); } });
    UI.sheet(el("div", { style: { width: "560px" } }, el("h4", { text: s === "bad" ? (c.rows.length ? "まだファイルに残せていません" : "いまは、書いても残せない状態です") : !link ? "この開き方では残りません" : c.doc ? "書いた分は、もう残っています" : "まだファイルはありません" }),
      off ? el("p", {}, "原稿を残す黒い窓が、閉じたか止まっているようです。", el("b", { text: "写本工房のフォルダの 起動.bat を、もう一度開いてください。" }), "この窓が自動でつなぎ直し、ここまでに書いた分も残ります。それまで、この窓は閉じないでください。") :
      el("p", { text: s === "bad" ? "書いた分は、この窓の中にためてあります。届くまで何度も送り直しています。（" + (c.why || "裏方が応答しません") + "）" : !link ? "HTML をじかに開くと、ファイルに書き足せません。起動.bat か、デスクトップのアイコンから開いてください。" : c.doc ? "1 手ごとに書き足しているので、いつ閉じてもかまいません。閉じて開き直しても、Ctrl+Z で前の 300 手まで戻れます。" : "何か書くと、その時に原稿のファイルができます。" }),
      c.place ? el("p", { class: "phint", text: "置き場所：" + c.place }) : null,
      el("div", { class: "foot" }, s === "bad" ? el("button", { class: "mbtn", text: "文章だけ写しておく", onclick: () => { void navigator.clipboard.writeText((TextIO as any).fromFlow()).then(() => UI.toast("本文をクリップボードに写しました。メモ帳などへ貼っておけます")); } }) : null, s === "bad" ? again : null,
        link && s !== "bad" ? el("button", { class: "mbtn", text: "置き場所を開く", onclick: () => C["folderDocs"]!() }) : null, link && s !== "bad" ? el("button", { class: "mbtn", text: "控えを取る（Ctrl+S）", onclick: () => { UI.closeSheet(); C["save"]!(); } }) : null,
        el("button", { class: "mbtn primary", text: "閉じる", onclick: () => UI.closeSheet() }))));
  }
  function menu(b: El){
    const it = (label: string, cmd: string, ic?: string, key?: string): Item => ({ label, run: () => run(cmd), ...(ic ? { ic } : {}), ...(key ? { key } : {}) }), link = Ura.on;
    UI.menu(b, [it("新しい原稿", "new", "new"), it("開く…", "open", "open", "Ctrl+O"), { ...it("名前を付ける・控えを取る", "save", "save", "Ctrl+S"), off: !link }, { ...it("控えから開く…", "backups", "hourglass"), off: !link || !Keep.title }, { line: true },
      { label: "原稿と文章…", ic: "listUl", run: () => sub(b, [it("テキストを流し込む…", "textOpen"), it("テキストで書き出す", "textSave"), it("前の版（4.2）の形で書き出す", "export42"), it("文例として残す…", "saveBunrei"), ...(link ? [{ line: true }, it("原稿のフォルダを開く", "folderDocs"), it("書き出しのフォルダを開く", "folderOut")] : [])]) },
      { label: "装丁…", ic: "brush", run: () => sub(b, [it("いまの装いを見本棚に登録…", "registerTheme"), it("おまかせで選ぶ", "lucky"), it("紙を漉き直す", "reseed"), { line: true }, it("世界設定（国の名・君主・暦）…", "world"), it("字体の一覧と入手先…", "fonts")]) },
      { label: "画面…", ic: "gear", run: () => viewMenu(b) }, { line: true }, it("使い方", "help", "help"), it("この PC で動くか調べる", "check", "info")]);
  }
  const sub = (b: El, items: Item[]) => setTimeout(() => { UI.menu(b, items); }, 0);
  function viewMenu(b: El){
    const u = UI.scale(), again = () => sub(b, items()), items = (): Item[] => [{ head: "字とボタンの大きさ" }, ...UI.SIZES.map(([v, l]): Item => ({ label: l + "（" + Math.round(v * 100) + "%）", on: Math.abs(v - UI.scale()) < .01, run: () => { prefs.set("uiScale", v); UI.setScale(v); again(); } })), { line: true },
      { label: "左の一覧を出す", check: true, on: prefs.get("rail", true), run: () => { flip("rail", true, view); again(); } }, { label: "右の欄を出す", check: true, on: prefs.get("panel", true), run: () => { flip("panel", true, view); again(); } }, { label: "版面の枠を見せる", check: true, on: prefs.get("guides", false), run: () => { flip("guides", false, view); again(); } }, { label: "改丁の印を見せる", check: true, on: prefs.get("marks", true), run: () => { flip("marks", true, view); again(); } }, { line: true },
      { head: "紙と紙の間" }, ...[[24, "せまく"], [44, "ふつう"], [90, "ひろく"]].map(([v, l]): Item => ({ label: l as string, on: Math.abs((SS.gap || 44) - (v as number)) < 12, run: () => { H.commit(); SS.gap = v; B.applyStyle({ textures: false }); (Figures as any).relayoutFree(); H.note(); again(); } }))];
    void u; sub(b, items());
  }
  function run(name: string, b?: El){ const f = C[name]; if(f) void f(b); }
  const syncTop = rafOnce(() => { q("#qUndo").disabled = !H.canUndo(); q("#qRedo").disabled = !H.canRedo(); }) as () => void;
  function fill(root: ParentNode){ for(const b of $$("[data-ic]", root) as unknown as El[]) if(!b.querySelector(".ic")) b.insertAdjacentHTML("afterbegin", icon(b.dataset["ic"]!, 21)); }
  /* 入りきらないときは、名前をしまってアイコンだけにする。名前は、乗せると出る */
  function fit(bar: El){ bar.classList.remove("t1", "t2"); if(bar.scrollWidth > bar.clientWidth + 1){ bar.classList.add("t1"); if(bar.scrollWidth > bar.clientWidth + 1) bar.classList.add("t2"); } }
  function init(){
    fill(document); view();
    document.addEventListener("click", e => { const b = (e.target as El).closest<El>("[data-cmd]"); if(!b || !C[b.dataset["cmd"]!]) return; e.preventDefault(); run(b.dataset["cmd"]!, b); });
    // 帯や欄を押しても、本文の選択が消えないように
    document.addEventListener("mousedown", e => { const t = e.target as El; if(t.closest("#top button, #strip button")) e.preventDefault(); if(t.closest("#top, #strip, #panel")) F.remember(); }, true);
    bus.on("hist", syncTop); bus.on("format", syncTop); syncTop();
    const top = q("#top") as El; const again = rafOnce(() => fit(top)); new ResizeObserver(again as () => void).observe(top); for(const ev of ["uiscale", "keep", "name"]) bus.on(ev, again);
  }
  return { C, run, init, fill, fit, view };
})();

/* =========================================================
   打鍵の近道（画面全体）
========================================================= */
export const Keys = (() => {
  function onKey(e: KeyboardEvent){
    const ctrl = e.ctrlKey || e.metaKey, t = e.target as El, inField = !!t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName);
    if(UI.isOpen() && !inField && e.key !== "Escape") return; if(!ctrl) return;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key, stop = () => { e.preventDefault(); e.stopPropagation(); };
    if(inField && !["s", "o", "e"].includes(k)) return;
    if(k === "z" && !e.shiftKey){ stop(); Cmd.run("undo"); return; } if(k === "y" || (k === "z" && e.shiftKey)){ stop(); Cmd.run("redo"); return; }
    if(k === "s"){ stop(); Io.save(e.shiftKey); return; } if(k === "o"){ stop(); Cmd.run("open"); return; } if(k === "e" && !e.altKey){ stop(); Cmd.run(e.shiftKey ? "exportAll" : "exportCurrent"); return; }
    // 全選択：図の説明文の中ならその説明文だけ、それ以外は本文すべて
    if(k === "a" && !e.shiftKey && !e.altKey && !inField){ const a = document.activeElement as El | null, cap = a && a.tagName === "FIGCAPTION" ? a : null; if(cap){ stop(); (Edit as any).selectCaption(cap); return; } if(Sl.inFlow() || a === document.body || a === B.flow || (Figures as any).selected()){ stop(); (Edit as any).selectAll(); } return; }
    if(!Sl.inFlow()) return;
    if(k === "b" && !e.shiftKey){ stop(); F.inline("bold"); return; } if(k === "i" && !e.shiftKey){ stop(); F.inline("italic"); return; } if(k === "u" && !e.shiftKey){ stop(); F.inline("underline"); return; }
    if(e.key === "]" || (e.shiftKey && (e.key === ">" || e.key === "."))){ stop(); F.stepSize(1); return; } if(e.key === "[" || (e.shiftKey && (e.key === "<" || e.key === ","))){ stop(); F.stepSize(-1); return; }
    if(k === "l" && !e.shiftKey){ stop(); F.align("l"); return; } if(k === "r" && !e.shiftKey){ stop(); F.align("r"); return; } if(k === "j" && !e.shiftKey){ stop(); F.align("j"); return; }
    if(e.altKey && /^Digit[123]$/.test(e.code)){ stop(); F.setBlock("h" + e.code.slice(-1)); return; } if(e.shiftKey && k === "n"){ stop(); F.setBlock("p"); }
  }
  function init(){ document.addEventListener("keydown", onKey, true); q("#desk").addEventListener("wheel", (e: WheelEvent) => { if(!(e.ctrlKey || e.metaKey)) return; e.preventDefault(); B.setZoom(B.z * (e.deltaY < 0 ? 1.08 : 1 / 1.08)); }, { passive: false }); }
  return { init };
})();

Object.assign(late, { UI, Cmd });
