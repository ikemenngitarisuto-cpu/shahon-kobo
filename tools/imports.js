// 部品の頭の import を、使っている名前に合わせて並べ直す（書く人が手でそろえなくてよいように）
//   node tools/imports.js          直す
//   node tools/imports.js --check  直す所があれば知らせるだけ
"use strict";
const fs = require("fs"), path = require("path");
const espree = require("espree"), scope = require("eslint-scope"), globals = require("globals");
const { SRC } = require("./bundle");
const KNOWN = new Set([...Object.keys(globals.browser), ...Object.keys(globals.es2025 || globals.es2024), ...Object.keys(globals.worker), "APP_VERSION", "WORKER_SRC", "HELP_MD", "FontFace"]);
const list = []; (function walk(d){ for(const f of fs.readdirSync(d, { withFileTypes: true })){ const p = path.join(d, f.name); if(f.isDirectory()) walk(p); else if(/\.(js|ts)$/.test(f.name) && !/\.d\.ts$/.test(f.name)) list.push(p); } })(SRC);
const owner = {}, dup = [];
for(const p of list){ const src = fs.readFileSync(p, "utf8"); const names = [];
  for(const m of src.matchAll(/^export\s*\{([^}]*)\}\s*;/gm)) for(const n of m[1].split(",")){ const x = n.trim().split(/\s+as\s+/).pop(); if(x && !x.startsWith("type ")) names.push(x); }
  for(const m of src.matchAll(/^export\s+(?:declare\s+)?(?:async\s+)?(?:const|let|var|function\*?|class|enum)\s+([A-Za-z_$][\w$]*)/gm)) names.push(m[1]);
  for(const n of names){ if(owner[n] && owner[n] !== p) dup.push(n); owner[n] = p; } }
let bad = 0; const check = process.argv.includes("--check");
for(const p of list){ if(!p.endsWith(".js")) continue; const src = fs.readFileSync(p, "utf8");
  let ast; try{ ast = espree.parse(src, { ecmaVersion: 2024, sourceType: "module", loc: true, range: true }); }catch(e){ console.log("読めない：" + path.relative(SRC, p) + ":" + e.lineNumber + " " + e.message); bad++; continue; }
  const imps = ast.body.filter(n => n.type === "ImportDeclaration"), side = imps.filter(n => !n.specifiers.length), named = imps.filter(n => n.specifiers.length);
  const keep = named.filter(n => n.specifiers.some(s => s.type !== "ImportSpecifier" || s.imported.name !== s.local.name));   // 別名や * は触らない
  const sm = scope.analyze(ast, { ecmaVersion: 2022, sourceType: "module" }), mod = sm.globalScope.childScopes[0];
  const used = new Set(), missing = new Set(); const mine = new Set(mod.variables.filter(v => v.defs.length && v.defs[0].type !== "ImportBinding").map(v => v.name));
  const own = new Set(); for(const n of keep) n.specifiers.forEach(s => own.add(s.local.name));
  const refs = new Set(); (function all(sc){ for(const r of sc.references){ const v = r.resolved; if(!v || (v.scope === mod && v.defs[0] && v.defs[0].type === "ImportBinding")) refs.add(r.identifier.name); } sc.childScopes.forEach(all); })(mod);
  for(const n of refs){ if(own.has(n) || mine.has(n)) continue; if(owner[n] && owner[n] !== p) used.add(n); else if(!KNOWN.has(n)) missing.add(n); }
  if(missing.size){ console.log(path.relative(SRC, p) + "：どこにもない名前 " + [...missing].join(" ")); bad++; }
  const by = {}; for(const n of used) (by[owner[n]] || (by[owner[n]] = [])).push(n);
  const rel = to => { let r = path.relative(path.dirname(p), to).split(path.sep).join("/").replace(/\.ts$/, ".js"); return r.startsWith(".") ? r : "./" + r; };
  const order = list.slice().sort((a, b) => a < b ? -1 : 1), lines = side.concat(keep).map(n => src.slice(...n.range)); for(const q of order) if(by[q]) lines.push(`import { ${by[q].sort((a, b) => a < b ? -1 : 1).join(", ")} } from "${rel(q)}";`);
  let body = src; for(const n of imps.slice().reverse()){ let e = n.range[1]; if(body[e] === "\n") e++; body = body.slice(0, n.range[0]) + body.slice(e); }
  const at = imps.length ? imps[0].range[0] : (src.match(/^\s*(\/\*[\s\S]*?\*\/\s*\n)?/) || [""])[0].length;
  const out = body.slice(0, at) + (lines.length ? lines.join("\n") + "\n" : "") + (imps.length || !lines.length ? "" : "\n") + body.slice(at);
  if(out !== src){ if(check){ console.log("import を直す所がある：" + path.relative(SRC, p)); bad++; } else fs.writeFileSync(p, out); } }
if(dup.length) console.log("同じ名前を 2 か所が出している：" + [...new Set(dup)].join(" "));
process.exitCode = bad ? 1 : 0;
