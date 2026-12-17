// 打ち間違いの検査：つないだ JS を ESLint で見る（定義していない名前、同じ名前の二重定義など）
// 部品はひとつの <script> につながって同じ場所で動くので、つないだ後の形で検査する
"use strict";
const { ESLint } = require("eslint");
const globals = require("globals");
const { joinJS, where } = require("./bundle");

(async () => {
  const { js, map, worker } = joinJS();
  const eslint = new ESLint({
    overrideConfigFile: true,
    overrideConfig: [{
      languageOptions: {
        ecmaVersion: 2024, sourceType: "script",
        globals: globals.browser
      },
      rules: {
        "no-undef": "error", "no-redeclare": "error", "no-dupe-keys": "error", "no-dupe-args": "error",
        "no-unreachable": "warn", "no-const-assign": "error", "no-func-assign": "error", "no-self-assign": "warn",
        "no-unsafe-finally": "error", "use-isnan": "error", "valid-typeof": "error", "no-dupe-else-if": "warn",
        "no-shadow-restricted-names": "error", "no-import-assign": "error"
      }
    }]
  });
  const res = await eslint.lintText(js, { filePath: "bundle.js" });
  let errors = 0, warns = 0;
  for(const r of res) for(const m of r.messages){
    const lvl = m.severity === 2 ? "エラー" : "注意";
    if(m.severity === 2) errors++; else warns++;
    console.log(`${lvl} ${where(map, m.line)}  ${m.message}  [${m.ruleId}]`);
  }
  if(worker){
    const wl = new ESLint({ overrideConfigFile: true, overrideConfig: [{ languageOptions: { ecmaVersion: 2024, sourceType: "script", globals: Object.assign({ document: "readonly" }, globals.worker) }, rules: { "no-undef": "error", "no-redeclare": "error" } }] });
    const wr = await wl.lintText(worker, { filePath: "worker.js" });
    for(const r of wr) for(const m of r.messages){ errors += m.severity === 2 ? 1 : 0; console.log(`worker:${m.line} ${m.message} [${m.ruleId}]`); }
  }
  console.log(`lint: エラー ${errors}、注意 ${warns}`);
  process.exitCode = errors ? 1 : 0;
})();
