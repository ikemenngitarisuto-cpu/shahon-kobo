// 記録の部品（src/doc/kiroku.ts）を Node から使う：ファイルを読んで、いまの姿の文にする
"use strict";
const path = require("path"), fs = require("fs"), esbuild = require("esbuild");
const js = esbuild.buildSync({ entryPoints: [path.join(__dirname, "../../src/doc/kiroku.ts")], bundle: true, format: "cjs", platform: "node", write: false, logLevel: "silent" }).outputFiles[0].text;
const m = { exports: {} }; new Function("module", "exports", "require", js)(m, m.exports, require);
const K = m.exports;
/* 原稿ファイルの本文（字だけ） */
K.plain = file => { const y = K.yomu(fs.readFileSync(file, "utf8")); return y.now.order.f.map(id => y.now.html.get(id).replace(/<[^>]+>/g, "")).join("\n"); };
module.exports = K;
