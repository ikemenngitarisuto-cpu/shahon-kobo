// 見本棚の絵を、本物の描き方で前もって描く： node tools/mihon.js [id…]
//   server/見本/<装丁の id>.webp（幅 300px）。配るときに一緒に入れる。無い装丁は、画面の中でその場で描く
//   組版や描き方を変えたら、描き直す
"use strict";
const fs = require("fs"), path = require("path"); const { launch, serve, openApp, close, ROOT } = require("../test/lib/browser");
(async () => {
  const out = path.join(ROOT, "server", "見本"), only = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
  const srv = await serve(), br = await launch(), a = await openApp({ browser: br, server: srv, kami: true, w: 1000, h: 800 }); const ids = await a.p.evaluate(() => THEMES.map(t => t.id)); let n = 0, kb = 0; const t0 = Date.now();
  for(const id of ids){ if(only.length && !only.includes(id)) continue; const b64 = await a.p.evaluate(async id => { const t = themeById(id), c = await Gallery.picture(t, 300, { live: true }); if(!(c instanceof HTMLCanvasElement)) throw new Error("本物の描き方になっていない：" + id); const b = await new Promise(r => c.toBlob(r, "image/webp", .86)), u = new Uint8Array(await b.arrayBuffer()); let s = ""; for(let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); }, id); const b = Buffer.from(b64, "base64"); fs.writeFileSync(path.join(out, id + ".webp"), b); n++; kb += b.length / 1024; if(n % 10 === 0) console.log(n + "／" + ids.length, Math.round((Date.now() - t0) / 1000) + " 秒"); }
  console.log("見本 " + n + " 枚、" + Math.round(kb) + " KB"); if(a.errs.length) console.log(a.errs.slice(0, 5)); await close(a); await br.close(); srv.clean();
})();
