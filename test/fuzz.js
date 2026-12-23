// でたらめな操作を続けて、記録（1 手ごとにファイルへ書く仕組み）を確かめる。
//   node test/fuzz.js [手数] [種]
//   (1) 元に戻す・やり直すで、その時の姿にぴったり戻る
//   (2) 途中で裏方を殺して立て直し、開き直しても、最後に「残しました」になった姿と、戻れる手が同じ
//   (3) ファイルの最後の行が途中で切れていても開ける
"use strict";
const fs = require("fs"), path = require("path"); const { launch, serve, openApp, close, sleep } = require("./lib/browser");
async function fuzz({ N = 300, seed = 1, browser, log = () => {} }){
  let sd = seed; const rnd = () => { sd = (sd * 1103515245 + 12345) & 0x7fffffff; return sd / 0x7fffffff; }, ri = n => Math.floor(rnd() * n), pick = a => a[ri(a.length)];
  const br = browser || await launch(); let srv = await serve(), app = null, p = null; const bad = [], stat = { 手: 0, 変わらず: 0, 戻す: 0, やり直す: 0, 開き直し: 0, 途中で切れた行: 0 }, kinds = {};
  const start = async name => { app = await openApp({ browser: br, server: srv, w: 1100, h: 640 }); p = app.p; await p.addStyleTag({ content: "#rail,#panel{visibility:hidden!important}" }); await p.evaluate(() => { const c = document.createElement("canvas"); c.width = 60; c.height = 40; const g = c.getContext("2d"); window.__pic = n => { g.fillStyle = "hsl(" + n * 37 % 360 + ",60%,50%)"; g.fillRect(0, 0, 60, 40); return c.toDataURL("image/png"); }; }); if(name) await p.evaluate(n => IO.openDoc(n, ".shahon"), name); };
  await start(); await p.evaluate(() => { IO.newDoc(); });
  /* 姿と、戻れる区切りの数 */
  const look = () => p.evaluate(() => { Hist.commit(); const r = Hist.rec, runs = l => { let n = 0, q; for(const o of l){ if(o.run == null || o.run !== q) n++; q = o.run; } return n; }; return { st: r.state(), back: runs(r.ops.slice(0, r.pos)), fwd: runs(r.ops.slice(r.pos)) }; });
  const hist = []; let at = 0; { const l = await look(); hist[0] = l.st; }
  const caret = sel => p.evaluate((a, b, c, sel) => { const w = document.createTreeWalker(Book.flow, NodeFilter.SHOW_TEXT), t = []; let x; while((x = w.nextNode())) if(!x.parentElement.closest("[contenteditable=false]")) t.push(x); Book.flow.focus(); if(!t.length){ Sel.set(Book.flow.firstElementChild, 0); return; } const n = t[Math.floor(a * t.length)], o = Math.floor(b * (n.length + 1)), r = document.createRange(); r.setStart(n, o); if(sel){ const m = t[Math.min(t.length - 1, Math.floor(a * t.length) + Math.floor(c * 3))]; r.setEnd(m, m === n ? Math.max(o, Math.floor(c * (n.length + 1))) : Math.floor(c * (m.length + 1))); } const s = getSelection(); s.removeAllRanges(); s.addRange(r); }, rnd(), rnd(), rnd(), sel);
  const acts = {
    async 打つ(){ await caret(false); await p.keyboard.type(pick(["霧が降りた。", "王の命により、", "abc", "三つ目の鐘", "、"])); },
    async 改行(){ await caret(false); await p.keyboard.press("Enter"); if(rnd() < .5) await p.keyboard.type("新しい段。"); },
    async 消す(){ await caret(false); const n = 1 + ri(5); for(let i = 0; i < n; i++) await p.keyboard.press(rnd() < .5 ? "Backspace" : "Delete"); },
    async 範囲を消す(){ await caret(true); await p.keyboard.press("Backspace"); },
    async 頭で消す(){ await caret(false); await p.keyboard.press("Home"); await p.keyboard.press("Backspace"); },
    async 型(){ await caret(false); await p.evaluate(t => { t === "quote" ? Fmt.toggleQuote() : /l$/.test(t) ? Fmt.toggleList(t) : Fmt.setBlock(t); }, pick(["h1", "h2", "h3", "p", "quote", "ul", "ol"])); },
    async 字の飾り(){ await caret(true); await p.evaluate(t => { /^(bold|italic|underline)$/.test(t) ? Fmt.inline(t) : Fmt.toggleSpan(t); }, pick(["bold", "italic", "underline", "rub", "bouten", "gold"])); },
    async 揃え(){ await caret(false); await p.evaluate(v => Fmt.align(v), pick(["left", "center", "right"])); },
    async 飾り罫(){ await caret(false); await p.evaluate(d => { d ? Fmt.insertDivider() : Fmt.insertBreak(); }, rnd() < .7); },
    async 頭文字(){ await caret(false); await p.evaluate(() => { Fmt.dropcap && Fmt.dropcap(); }); },
    async 表(){ await caret(false); await p.evaluate(() => { Tables.insert(2, 3, true); }); },
    async 挿絵(){ await caret(false); await p.evaluate(async n => { await Grimoire.insertImage(__pic(n), {}); }, ri(6)); },
    async 貼る(){ await caret(false); await p.evaluate(t => { const dt = new DataTransfer(); dt.setData("text/plain", t); Book.flow.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true })); }, pick(["貼った文。\n二行目。\n三行目。", "短い", "# 見出し\n\n本文"])); await sleep(40); },
    async 判を置く(){ await p.evaluate(k => { k ? Objs.addNote(null, "red") : Objs.addDraw("waxseal"); UI.closeSheet(); Figures.select(null); }, rnd() < .5); await sleep(20); },
    async 判を動かす(){ await p.evaluate((a, x, y) => { const l = S.objs || []; if(!l.length) return; Objs.change(l[Math.floor(a * l.length)], q => { q.x = Math.round(x * 400); q.y = Math.round(y * 600); q.rot = Math.round(x * 30); }); }, rnd(), rnd(), rnd()); },
    async 判を消す(){ await p.evaluate(a => { const l = S.objs || []; if(l.length > 2) Objs.remove(l[Math.floor(a * l.length)].id); }, rnd()); },
    async 設定(){ await p.evaluate((k, v) => { Hist.commit(); if(k === "burn") S.paper.burn = v; else if(k === "fields") S.head = Object.assign({}, S.head || {}, { fields: Object.assign({}, (S.head || {}).fields, { r1: "件" + v }) }); else S[k] = v; Book.applyStyle({ textures: false }); Hist.note(); }, ...pick([["fs", 14 + ri(8)], ["ink", "#" + (100000 + ri(800000))], ["burn", ri(10) / 10], ["fields", ri(99)], ["lh", 1.5 + ri(8) / 10], ["title", "題" + ri(9)], ["tsuyosa", ri(15) / 10]])); },
    async 装丁(){ await p.evaluate(id => Gallery.apply(id, true, "", 1), pick(["privy", "proclaim", "intel", "parchment", "ringi", "warorder"])); },
    async 段を動かす(){ await p.evaluate((a, b) => { const k = Book.flow.children; if(k.length < 3) return; const e = k[Math.floor(a * k.length)], q = k[Math.floor(b * k.length)]; if(e !== q) q.before(e); }, rnd(), rnd()); },
    async 絵を消す(){ await p.evaluate(() => { const f = Book.flow.querySelector("figure"); if(f){ Hist.commit(); f.remove(); Hist.note(); } }); }
  };
  const w = { 打つ: 30, 改行: 10, 消す: 10, 範囲を消す: 6, 頭で消す: 5, 型: 7, 字の飾り: 10, 揃え: 4, 飾り罫: 3, 頭文字: 2, 表: 2, 挿絵: 3, 絵を消す: 1, 貼る: 4, 判を置く: 3, 判を動かす: 6, 判を消す: 2, 設定: 10, 装丁: 1, 段を動かす: 4 }, bag = Object.entries(w).flatMap(([k, n]) => Array(n).fill(k));
  const near = (a, b) => { a = a || ""; b = b || ""; let i = 0; while(i < a.length && a[i] === b[i]) i++; return "…" + a.slice(Math.max(0, i - 70), i + 90) + " ≠ " + b.slice(Math.max(0, i - 10), i + 90); };
  const settle = () => p.evaluate(() => { Book.layoutNow(); Hist.commit(); return new Promise(r => setTimeout(r, 0)); });
  let big = 0; const T0 = Date.now();
  for(let i = 0; i < N && bad.length < 6; i++){
    if(i % 50 === 0) log(i, Math.round((Date.now() - T0) / 1000) + "秒", JSON.stringify(stat), bad.length ? "食い違い " + bad.length : "");
    const q = rnd();
    try{
      if(q < .8){ const k = pick(bag); await acts[k](); await settle(); const l = await look(); if(l.st === hist[at]){ stat.変わらず++; if(l.back !== at) bad.push([i, k, "姿は同じなのに手が増えた " + at + "→" + l.back]); at = l.back; hist.length = at + 1; hist[at] = l.st; continue; } stat.手++; kinds[k] = (kinds[k] || 0) + 1; hist.length = Math.min(hist.length, l.back); while(hist.length < l.back) hist.push(null); hist[l.back] = l.st; at = l.back; }
      else if(q < .93){ const n = 1 + ri(8), back = rnd() < .6; for(let j = 0; j < n; j++){ const ok = await p.evaluate(b => { const c = b ? Hist.canUndo() : Hist.canRedo(); if(c) b ? Hist.undo() : Hist.redo(); return c; }, back); if(!ok) break; at += back ? -1 : 1; stat[back ? "戻す" : "やり直す"]++; const l = await look(); if(hist[at] && l.st !== hist[at]) bad.push([i, back ? "戻す" : "やり直す", near(l.st, hist[at])]); hist[at] = l.st; } await settle(); const l = await look(); if(l.st !== hist[at] || l.back !== at){ bad.push([i, "戻したあとに姿が変わった", near(l.st, hist[at])]); at = l.back; hist[at] = l.st; } }
      else { const l = await look(); const ok = await p.evaluate(() => Keep.settled(8000)); if(!ok) bad.push([i, "書き終わらない"]); const name = await p.evaluate(() => Keep.cur.name); if(!name) continue; await srv.kill(); await close(app); const file = path.join(srv.docs, name + ".shahon"); big = Math.max(big, fs.statSync(file).size); if(rnd() < .4){ fs.appendFileSync(file, '{"k":"op","n":99999,"set":[["1",3,"","途中で切'); stat.途中で切れた行++; } srv = await serve(srv.dir); await start(name); await settle(); const m = await look(); stat.開き直し++; if(m.st !== l.st) bad.push([i, "開き直し", near(m.st, l.st)]); const lim = Math.min(l.back, m.back); if(m.back < Math.min(l.back, 60)) bad.push([i, "戻れる手が減った " + l.back + "→" + m.back]); if(m.back !== l.back){ hist.splice(0, l.back - lim); } at = m.back; hist.length = at + 1 + (m.fwd ? hist.length - at - 1 : 0); }
    }catch(e){ bad.push([i, "例外", String(e.message).slice(0, 300)]); }
    if(app.errs.length){ bad.push([i, "頁のエラー", app.errs.splice(0).slice(0, 3).join(" / ")]); }
  }
  let n = 0; while(bad.length < 8 && await p.evaluate(() => Hist.canUndo())){ await p.evaluate(() => Hist.undo()); at--; n++; const l = await look(); if(hist[at] && l.st !== hist[at]) bad.push(["全部戻す", at, near(l.st, hist[at])]); } stat.全部戻す = n; n = 0; while(bad.length < 8 && await p.evaluate(() => Hist.canRedo())){ await p.evaluate(() => Hist.redo()); at++; n++; const l = await look(); if(hist[at] && l.st !== hist[at]) bad.push(["全部やり直す", at, near(l.st, hist[at])]); } stat.全部やり直す = n;
  await close(app); srv.clean(); if(!browser) await br.close(); return { stat, kinds, bad, KB: Math.round(big / 1024), 秒: Math.round((Date.now() - T0) / 1000) };
}
module.exports = { fuzz };
if(require.main === module) fuzz({ N: +process.argv[2] || 300, seed: +process.argv[3] || 1, log: (...a) => console.error(...a) }).then(r => { console.log(JSON.stringify(r, null, 1)); process.exitCode = r.bad.length ? 1 : 0; });
