// 組み立て：src/ から dist/grimoire_writer.html を作る
//   node tools/build.js           ふつうに組む
//   node tools/build.js --out x   出力先を変える
"use strict";
const fs = require("fs");
const path = require("path");
const os = require("os");
const { execFileSync } = require("child_process");
const { ROOT, joinJS, where, html } = require("./bundle");

function main(){
  const args = process.argv.slice(2);
  const oi = args.indexOf("--out");
  const out = oi >= 0 ? path.resolve(args[oi + 1]) : path.join(ROOT, "dist", "grimoire_writer.html");
  const { js, map, files } = joinJS();
  // 構文の検査（node --check）
  const tmp = path.join(os.tmpdir(), "shahon-bundle-" + process.pid + ".js");
  fs.writeFileSync(tmp, js);
  try{ execFileSync(process.execPath, ["--check", tmp], { stdio: "pipe" }); }
  catch(e){
    const msg = String(e.stderr || e.message);
    const m = msg.match(/:(\d+)\n/);
    console.error("JS の構文エラー" + (m ? "（" + where(map, +m[1]) + "）" : "") + ":\n" + msg.split("\n").slice(0, 6).join("\n"));
    process.exit(1);
  } finally { fs.rmSync(tmp, { force: true }); }
  const doc = html(js);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, doc);
  console.log(`built ${path.relative(ROOT, out)}: ${Math.round(Buffer.byteLength(doc) / 1024)} KB, js ${Math.round(js.length / 1024)} KB, ${files.length} modules`);
}
main();
