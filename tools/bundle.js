// 部品（ES モジュール）を esbuild でまとめ、1 つの HTML にする
"use strict";
const fs = require("fs");
const path = require("path");
const esbuild = require("esbuild");

const ROOT = path.resolve(__dirname, "..");
const SRC = path.join(ROOT, "src");
const read = p => fs.readFileSync(path.join(SRC, p), "utf8");
const pkg = () => JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
const TARGET = "chrome145";       // 段を丁ごとに折り返す組み方（column-wrap）が要る

/* Worker で動かす部品。文字列にして本体へ埋め込む */
function worker(){
  return esbuild.buildSync({ entryPoints: [path.join(SRC, "render/worker_main.js")], bundle: true, write: false, format: "iife", target: TARGET, charset: "utf8", legalComments: "none", logLevel: "silent" }).outputFiles[0].text;
}
function bundle(opt = {}){
  const md = path.join(ROOT, "manual", "manual.md");
  const r = esbuild.buildSync({
    entryPoints: [path.join(SRC, "app/main.js")], bundle: true, write: false, format: "iife", target: TARGET, charset: "utf8", legalComments: "none",
    logLevel: "warning", metafile: true, minifyWhitespace: !!opt.min, loader: { ".glsl": "text", ".svg": "text" },
    define: { APP_VERSION: JSON.stringify(pkg().version), WORKER_SRC: JSON.stringify(worker()), HELP_MD: JSON.stringify(fs.existsSync(md) ? fs.readFileSync(md, "utf8") : "") }
  });
  return { js: r.outputFiles[0].text, meta: r.metafile };
}
function html(js){
  const pageCss = read("app/page.css"), appCss = read("app/app.css");
  for(const bad of ["]]>", "</style"]){
    const i = pageCss.indexOf(bad);
    if(i >= 0) throw new Error(`page.css の ${pageCss.slice(0, i).split("\n").length} 行目に ${bad} があります（書き出しで壊れます）`);
  }
  return read("app/head.html")
    + '<style id="pagecss">\n' + pageCss + '\n</style>\n<style id="appcss">\n' + appCss + '\n</style>\n</head>\n<body>\n' + read("app/body.html")
    + '\n<script>\n' + js.replace(/<\/(script)/gi, "<\\/$1") + '\n</script>\n</body>\n</html>\n';
}
module.exports = { ROOT, SRC, bundle, html, pkg };
