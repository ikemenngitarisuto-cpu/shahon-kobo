// 組み立て：src/ から dist/shahon.html を作る（--out で出力先を変える）
"use strict";
const fs = require("fs");
const path = require("path");
const { ROOT, bundle, html } = require("./bundle");

const oi = process.argv.indexOf("--out");
const out = oi >= 0 ? path.resolve(process.argv[oi + 1]) : path.join(ROOT, "dist", "shahon.html");
const { js, meta } = bundle({ min: process.argv.includes("--min") });
const doc = html(js);
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, doc);
console.log(`組み立て：${path.relative(ROOT, out)}（${Math.round(Buffer.byteLength(doc) / 1024)} KB、部品 ${Object.keys(meta.inputs).length} 個）`);
