// 109 種を 4.2.1 と v5 で同じ文に当てて、見くらべの絵を作る： node tools/narabe.js 出す場所 [id…]
//   <id>_42.webp と <id>_v5.webp（横 640px まで・縦 920px まで）、並びと名前の一覧 list.json
//   左右とも「見本棚で選んで、この装丁にする」と同じ手順で当てる。文は、どちらも v5 の見本の文
//   SIDE=42 か SIDE=v5 を付けると、片側だけ描き直す
"use strict";
const fs = require("fs"), path = require("path"); const { launch, serve, openApp, close, ROOT } = require("../test/lib/browser");
const SIDE = process.env.SIDE || "", OLD = path.join(ROOT, "legacy/v4.2.1/grimoire_writer.html"), W = 640, H = 920;
(async () => {
  const [out, ...only] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
  const srv = await serve(), br = await launch(), old = await openApp({ browser: br, html: OLD, w: 1300, h: 900 }), now = await openApp({ browser: br, server: srv, kami: true, w: 1300, h: 900 }); await now.p.evaluate(async () => { await Live.first; Live.quiet = true; });   // 画面のほうは描かせない（遅くなるだけなので）
  const sample = await now.p.evaluate(() => SAMPLE_HTML), list = await now.p.evaluate(() => { return THEMES.map(t => ({ id: t.id, name: t.name, group: t.group || "", note: t.note || "" })); });
  /* 1 種を当てて 1 丁目を描く。両方の版で同じ中身が動く */
  const draw = async (p, id, W, H, v5) => { const b64 = await p.evaluate(async (id, W, H, v5, sample) => {
    IO.newDoc(); Gallery.apply(id, true, "", 1); Book.flow.innerHTML = sample; Edit.normalizeFlow(); Objs.retheme && Objs.retheme(); Book.applyStyle(); Book.layoutNow(); await document.fonts.ready; await new Promise(r => setTimeout(r, 60)); Book.layoutNow();
    const K = Math.min(W / S.w, H / S.h); const c = v5 ? await paintPage(0, K) : await Export.renderPage(0, { scale: K, bg: "none" }); if(!c) throw new Error("絵が無い"); const b = await new Promise(r => c.toBlob(r, "image/webp", .88)), u = new Uint8Array(await b.arrayBuffer()); let s = ""; for(let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return [btoa(s), c.width, c.height]; }, id, W, H, v5, sample); return [Buffer.from(b64[0], "base64"), b64[1], b64[2]]; };
  const t0 = Date.now(); let n = 0;
  for(const t of list){ if(only.length && !only.includes(t.id)) continue;
    try{ const r = {}; for(const [k, p, v5] of [["42", old.p, false], ["v5", now.p, true]]){ if(SIDE && SIDE !== k) continue; const [b, w, h] = r[k] = await draw(p, t.id, W, H, v5); fs.writeFileSync(path.join(out, t.id + "_" + k + ".webp"), b); t.w = w; t.h = h; } if(r["42"] && r.v5 && (r["42"][1] !== r.v5[1] || r["42"][2] !== r.v5[2])) console.log(t.id, "大きさが違う", r["42"].slice(1), r.v5.slice(1)); }catch(e){ console.log(t.id, String(e.message).slice(0, 300)); }
    if(++n % 10 === 0) console.log(n + "／" + list.length, Math.round((Date.now() - t0) / 1000) + " 秒"); }
  fs.writeFileSync(path.join(out, "list.json"), JSON.stringify(only.length ? list.filter(t => only.includes(t.id)) : list)); console.log("終わり", n, old.errs.slice(0, 3), now.errs.filter(e => !/GPU stall/.test(e)).slice(0, 3)); await close(old); await close(now); await br.close(); srv.clean();
})();
