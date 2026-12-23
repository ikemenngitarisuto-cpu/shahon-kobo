/* =========================================================
   字体の一覧：装丁が使う字体のうち、入っていないものと入手先を 1 つの画面に（仕様 8.3）
========================================================= */
import { icon } from "./icons.js";
import { UI } from "./ui.js";
import { blobToDataURL, firstFont, fontAvail, h } from "../base/dom.js";
import { late } from "../base/late.js";
import { esc } from "../base/util.js";
import { Bridge } from "../doc/bridge.js";
import { Objs } from "../edit/objects.js";
import { FONT_INFO, MY_THEMES, S, THEMES, themeIntoS } from "../parts/themes.js";

const Fonts = (() => {
  const F = { dir: "" };
  /* 4.2.1：fonts フォルダの字体は、画面には足してあっても、書き出す絵（別に組む紙）からは見えない。
     その丁に名前が出てくるものだけ、絵の中へ入れて渡す */
  const files = [];
  F.keep = (families, buf, desc) => { files.push({ families, desc, blob: new Blob([buf]), url: "" }); };
  F.embedCSS = async xml => {
    let css = "";
    for(const f of files){
      const fams = f.families.filter(n => xml.includes(n) || xml.includes(esc(n)));
      if(!fams.length) continue;
      if(!f.url) f.url = await blobToDataURL(f.blob);
      for(const n of fams) css += '@font-face{font-family:"' + n.replace(/["\\]/g, "\\$&") + '";src:url(' + f.url + ");font-weight:" + f.desc.weight + ";font-style:" + f.desc.style + "}";
    }
    return css;
  };
  const BUILTIN = /^(Yu Mincho|游明朝|Yu Gothic|游ゴシック|Palatino|Palatino Linotype|Georgia|Times New Roman|Meiryo|メイリオ|MS Mincho|ＭＳ 明朝|Arial|Bahnschrift|Courier New)$/;
  const famOf = stack => String(stack || "").split(",")[0].replace(/["']/g, "").trim();
  const ROLE = { jp: "和文", lt: "欧文", fh: "見出し", hand: "書き込み" };
  /* 装丁ごとに、使う字体を集める */
  function collect(){
    const map = new Map();
    const put = (fam, role, who, stack) => {
      if(!fam || /^(serif|sans-serif|cursive|monospace|fantasy)$/.test(fam)) return;
      let e = map.get(fam);
      if(!e){ e = { fam, roles: new Set(), themes: [], stack, cur: false }; map.set(fam, e); }
      e.roles.add(role);
      if(who && !e.themes.includes(who)) e.themes.push(who);
    };
    for(const t of THEMES.concat(typeof MY_THEMES !== "undefined" ? MY_THEMES : [])){
      let X;
      try{ X = themeIntoS(t, true, JSON.parse(JSON.stringify(S))); }catch(e){ continue; }
      for(const k of ["jp", "lt", "fh"]) put(famOf(X[k]), k, t.name, X[k]);
    }
    for(const k of ["jp", "lt", "fh"]){ const f = famOf(S[k]); put(f, k, null, S[k]); const e = map.get(f); if(e) e.cur = true; }
    for(const o of (S.objs || [])) if(o.kind === "note"){ const stack = Objs.O && Objs.O.handFont ? Objs.O.handFont(o.params.font) : ""; const f = famOf(stack); if(f){ put(f, "hand", null, stack); map.get(f).cur = true; } }
    return [...map.values()];
  }
  function status(e){
    const ok = files.some(f => f.families.includes(e.fam)) || fontAvail(e.fam) || BUILTIN.test(e.fam);
    return { ok, used: ok ? e.fam : firstFont(e.stack) };
  }
  function linkOf(e){
    const info = FONT_INFO[e.fam];
    if(info && /Google Fonts/.test(info[1])) return "https://fonts.google.com/specimen/" + e.fam.replace(/ /g, "+");
    if(info && /Adobe Fonts/.test(info[1])) return "https://fonts.adobe.com/search?query=" + encodeURIComponent(e.fam);
    return "https://www.google.com/search?q=" + encodeURIComponent((info ? info[0] : e.fam) + " フォント");
  }
  function open(opt){
    opt = opt || {};
    const list = collect().map(e => Object.assign(e, status(e)));
    const missing = list.filter(e => !e.ok);
    const onlyMissing = h("input", { type: "checkbox", checked: opt.all ? false : missing.length > 0 });
    const body = h("div", { class: "fontlist" });
    const launcher = Bridge.on && F.dir;
    const how = launcher
      ? h("div", { class: "fonthow" }, h("b", { text: "入れ方（ランチャー）" }),
          h("p", { text: "字体ファイル（.ttf／.otf／.woff2）を fonts フォルダに置いて、写本工房を開き直すだけです。Windows に入れなくても使えます。ファイル名は何でもかまいません（中の名前を読みます。.woff2 だけはファイル名を字体の名前にしてください）。" }),
          h("button", { class: "mbtn", text: "fonts フォルダを開く", onclick: () => Bridge.rpc("reveal", { path: F.dir }).catch(e => UI.toast(e.message)) }))
      : h("div", { class: "fonthow" }, h("b", { text: "入れ方" }),
          h("p", { text: "字体ファイルを右クリックして「すべてのユーザーに対してインストール」を選び、ブラウザを開き直します。起動.bat（ランチャー）から開くと、fonts フォルダに置くだけで使えます（Windows に入れなくてよい）。" }));
    const paint = () => {
      body.innerHTML = "";
      const rows = (onlyMissing.checked ? missing : list).slice().sort((a, b) => (b.cur - a.cur) || (a.ok - b.ok) || (b.themes.length - a.themes.length));
      if(!rows.length){ body.appendChild(h("p", { class: "phint", text: "足りない字体はありません。" })); return; }
      const tb = h("table", { class: "fonttab" }, h("tr", {}, ...["字体", "出どころ", "使う所", "いま", ""].map(t => h("th", { text: t }))));
      for(const e of rows){
        const info = FONT_INFO[e.fam];
        const roles = [...e.roles].map(r => ROLE[r]).join("・");
        const th = e.themes.length ? e.themes.length + " 種の装丁（" + e.themes.slice(0, 3).join("、") + (e.themes.length > 3 ? " ほか" : "") + "）" : "";
        tb.appendChild(h("tr", { class: e.ok ? "ok" : "no" },
          h("td", {}, h("div", { class: "fname", text: info ? info[0] : e.fam, style: { fontFamily: e.stack } }), h("small", { text: e.fam + "　" + roles })),
          h("td", { text: info ? info[1] : "—" }),
          h("td", {}, e.cur ? h("span", { class: "fcur", text: "いまの原稿" }) : null, document.createTextNode(th)),
          h("td", { html: e.ok ? '<span class="fontok">✓ 入っています</span>' : '<span class="fontno">入っていません</span><br><small>代わりに「' + esc(e.used) + "」で出ます</small>" }),
          h("td", {}, e.ok ? null : h("a", { href: linkOf(e), target: "_blank", rel: "noopener", text: "入手先" }))));
      }
      body.appendChild(tb);
    };
    onlyMissing.onchange = paint;
    paint();
    UI.sheet(h("div", { class: "objedit fontsheet" },
      h("div", { class: "sthead" }, h("h4", { text: "字体の一覧" }),
        h("span", { class: "phint", text: "装丁が使う字体 " + list.length + " 種のうち、" + (missing.length ? missing.length + " 種が入っていません" : "すべて入っています") }),
        h("button", { class: "shx", title: "閉じる", html: icon("close", 14), onclick: () => UI.closeSheet() })),
      h("label", { class: "rchk" }, onlyMissing, document.createTextNode(" 入っていないものだけ")),
      body, how,
      h("div", { class: "foot" }, h("button", { class: "mbtn primary", text: "閉じる", onclick: () => UI.closeSheet() }))), { width: "min(980px, 94vw)" });
  }
  F.open = open; F.collect = collect; F.status = status;
  return F;
})();

Object.assign(late, { Fonts });

export { Fonts };
