// src/manifest.txt の順に部品を読み、1 つの JS と HTML に組む（build と lint が使う）
"use strict";
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const SRC = path.join(ROOT, "src");

function read(p){ return fs.readFileSync(path.join(SRC, p), "utf8"); }

function manifest(){
  return read("manifest.txt").split(/\r?\n/).map(s => s.trim()).filter(s => s && !s.startsWith("#"));
}

/* 部品をつなぐ。どの行がどのファイルの何行目かも返す（エラーの場所を元のファイルで示すため） */
function joinJS(){
  const files = manifest();
  const parts = [], map = [];
  let line = 1;
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
  const head = `const APP_VERSION = ${JSON.stringify(pkg.version)};\n`;
  // Worker で動かす部品（src/worker/manifest.txt）は文字列として最初に埋め込む（部品より先に使えるように）
  const wdir = path.join(SRC, "worker");
  let wsrc = "";
  if(fs.existsSync(wdir)){
    const wl = path.join(wdir, "manifest.txt");
    const names = fs.existsSync(wl) ? fs.readFileSync(wl, "utf8").split(/\r?\n/).map(s => s.trim()).filter(s => s && !s.startsWith("#")) : [];
    wsrc = '"use strict";\n' + names.map(n => `/* ---- ${n} ---- */\n` + fs.readFileSync(path.join(SRC, n), "utf8")).join("\n");
  }
  parts.push(head); line += 1;
  parts.push(`const WORKER_SRC = ${JSON.stringify(wsrc)};\n`); line += 1;
  // 使い方（説明書と同じ Markdown）。</script> を含まないように
  const mdFile = path.join(ROOT, "manual", "manual.md");
  const md = fs.existsSync(mdFile) ? fs.readFileSync(mdFile, "utf8") : "";
  parts.push(`const HELP_MD = ${JSON.stringify(md).replace(/<\//g, "<\\/")};\n`); line += 1;
  for(const f of files){
    const body = read(f).replace(/\s+$/, "") + "\n";
    const mark = `/* ---- ${f} ---- */\n`;
    parts.push(mark); line += 1;
    map.push({ file: f, from: line, n: body.split("\n").length - 1 });
    parts.push(body); line += body.split("\n").length - 1;
  }
  return { js: parts.join(""), map, files, worker: wsrc };
}

function where(map, line){
  for(const m of map) if(line >= m.from && line < m.from + m.n) return m.file + ":" + (line - m.from + 1);
  return "bundle:" + line;
}

function html(js){
  const head = read("head.html"), pageCss = read("page.css"), appCss = read("app.css"), body = read("body.html");
  for(const bad of ["]]>", "</style"]){
    const i = pageCss.indexOf(bad);
    if(i >= 0) throw new Error(`page.css の ${pageCss.slice(0, i).split("\n").length} 行目に ${bad} があります（書き出しで壊れます）`);
  }
  return head
    + '<style id="pagecss">\n' + pageCss + '\n</style>\n'
    + '<style id="appcss">\n' + appCss + '\n</style>\n'
    + '</head>\n<body>\n' + body
    + '\n<script>\n"use strict";\n' + js + '\n</script>\n</body>\n</html>\n';
}

module.exports = { ROOT, SRC, manifest, joinJS, where, html };
