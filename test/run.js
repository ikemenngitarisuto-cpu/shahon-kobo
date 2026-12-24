// 試験を走らせる：node test/run.js [unit|ui|accept] [名前の一部]
//   test/unit/*.js と test/ui/*.js はどれも module.exports = { name, run: async (app, t) => {...} } の形。
//   server: true を付けると、一時フォルダで裏方を立ててつないだ状態で開く（app.srv）。kami: true で新しい描き方も使う（遅い）
//   ブラウザ（Chromium 148。CHROME=… で別のもの）を 1 つだけ起こし、試験ごとに新しい頁で本体を開く。
"use strict";
const fs = require("fs");
const path = require("path");
const { launch, openApp, close, serve, ROOT, sleep } = require("./lib/browser");

class Fail extends Error {}
function makeT(name, log){
  let n = 0;
  const t = {
    ok(cond, msg){ n++; if(!cond) throw new Fail(msg || "ok が偽"); },
    eq(a, b, msg){ n++; const A = JSON.stringify(a), B = JSON.stringify(b); if(A !== B) throw new Fail((msg || "eq") + "\n    得た値: " + A + "\n    期待値: " + B); },
    near(a, b, eps, msg){ n++; if(!(Math.abs(a - b) <= eps)) throw new Fail((msg || "near") + ": " + a + " ≠ " + b + " (±" + eps + ")"); },
    log: (...a) => log.push(a.join(" ")),
    sleep,
    get count(){ return n; }
  };
  return t;
}

(async () => {
  const [kind, filter] = process.argv.slice(2);
  const dirs = ["unit", "ui", "accept"].includes(kind) ? [kind] : ["unit", "ui", "accept"];
  const files = [];
  for(const d of dirs){
    const dir = path.join(__dirname, d);
    if(!fs.existsSync(dir)) continue;
    for(const f of fs.readdirSync(dir).filter(f => f.endsWith(".js")).sort()) if(!filter || f.includes(filter)) files.push(path.join(dir, f));
  }
  const html = path.join(ROOT, "dist", "shahon.html");
  if(!fs.existsSync(html)){ console.error("先に npm run build を"); process.exit(2); }
  const br = await launch();
  let pass = 0, fail = 0;
  const t0 = Date.now();
  for(const file of files){
    const mod = require(file);
    const cases = Array.isArray(mod) ? mod : [mod];
    for(const c of cases){
      const log = [];
      const t = makeT(c.name, log);
      const srv = c.server ? await serve() : null; if(srv && c.before) await c.before(srv);
      const app = await openApp(Object.assign({ browser: br, wait: c.wait }, srv ? { server: srv } : {}, c.kami ? { kami: true } : {}, c.opt || {})); app.srv = srv;
      const s = Date.now();
      try{
        await c.run(app, t);
        const errs = app.errs.filter(e => !/ERR_FILE_NOT_FOUND/.test(e));
        if(errs.length && !c.allowErrors) throw new Fail("頁のエラー:\n    " + errs.join("\n    "));
        pass++;
        console.log("  ✓ " + path.basename(file, ".js") + " › " + c.name + "  (" + t.count + " 件, " + (Date.now() - s) + "ms)");
      }catch(e){
        fail++;
        console.log("  ✗ " + path.basename(file, ".js") + " › " + c.name + "\n    " + (e instanceof Fail ? e.message : (e.stack || e)));
        if(log.length) console.log("    " + log.join("\n    "));
      }
      await close(app).catch(() => {}); if(app.srv) app.srv.clean();
    }
  }
  await br.close();
  console.log("\n合格 " + pass + "、不合格 " + fail + "（" + Math.round((Date.now() - t0) / 1000) + " 秒）");
  process.exitCode = fail ? 1 : 0;
})();
