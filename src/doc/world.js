/* =========================================================
   世界設定：国の名・君主・宰相・暦と日付・役所の名・通貨
   頭書きの欄・判・証券の文字は「{国}{宰相府}」のような差し込みで持ち、ここで決めたことばに置き換える。
   既定のままなら v3.2 と同じ文字になる。原稿ごとに S.world に保存し、名前を付けて残せる。
========================================================= */
import { Bus, Prefs, h } from "../base/dom.js";
import { late } from "../base/late.js";

const World = (() => {
  const OFFICES = ["宰相府", "枢密院", "貴族院", "諜報部", "宮廷魔導院", "騎士団参謀部", "財務府", "公文書館"];
  const BASE = { country: "王国", monarch: "国王", chancellor: "宰相", era: "王暦", year: "三一二", month: "霜月", day: "十四", currency: "",
    offices: Object.fromEntries(OFFICES.map(o => [o, o === "騎士団参謀部" ? "騎士団　参謀部" : o])) };
  const LABELS = [["country", "国の名"], ["monarch", "君主の称号"], ["chancellor", "宰相の称号"], ["era", "暦の名"], ["year", "年"], ["month", "月"], ["day", "日"], ["currency", "通貨の単位"]];

  const clone = v => JSON.parse(JSON.stringify(v));
  /* 新しい原稿の初期値（「これを既定にする」で変わる） */
  function defaults(){
    const d = Prefs.get("worldDefault", null);
    return merge(BASE, d);
  }
  function merge(a, b){
    const o = clone(a);
    if(b && typeof b === "object"){
      for(const k of Object.keys(b)) if(k !== "offices" && b[k] != null) o[k] = b[k];
      if(b.offices) for(const k of Object.keys(b.offices)) if(b.offices[k] != null) o.offices[k] = b.offices[k];
    }
    return o;
  }
  /* いまの原稿の世界設定（S.world がなければ既定） */
  function get(){ return merge(defaults(), late.S.world); }
  function vars(w){
    w = w || get();
    const v = { 国: w.country, 君主: w.monarch, 宰相: w.chancellor, 暦: w.era, 年: w.year, 月: w.month, 日: w.day, 通貨: w.currency,
      日付: w.era + w.year + "年 " + w.month + w.day + "日" };
    for(const k of OFFICES) v[k] = (w.offices || {})[k] || k;
    return v;
  }
  /* 差し込みを埋める（知らない名前はそのまま残す） */
  function fill(str, w){
    if(str == null) return "";
    const v = vars(w);
    return String(str).replace(/\{([^{}]{1,8})\}/g, (m, k) => (v[k] != null ? v[k] : m));
  }
  /* v3.2 の決まった文字 → 差し込みの形（既定の世界設定なら元の文字に戻る） */
  /* 一度に置き換える（置き換えたものを、もう一度置き換えないように） */
  const TPL_RE = new RegExp(["王暦三一二年\\s?霜月十四日", "騎士団　参謀部"].concat(OFFICES.slice().sort((a, b) => b.length - a.length), ["王暦", "国王", "宰相(?!府)", "王国"]).join("|"), "g");
  function templatize(str){
    if(str == null) return str;
    return String(str).replace(TPL_RE, m => {
      if(/^王暦三一二年/.test(m)) return "{日付}";
      if(m === "騎士団　参謀部") return "{騎士団参謀部}";
      if(OFFICES.includes(m)) return "{" + m + "}";
      return { 王暦: "{暦}", 国王: "{君主}", 宰相: "{宰相}", 王国: "{国}" }[m] || m;
    });
  }
  function hasVars(str){ return /\{[^{}]{1,8}\}/.test(String(str || "")); }

  /* ---------- 変える・残す ---------- */
  function set(w){
    late.Hist.commit();
    late.S.world = merge(BASE, w);
    late.Hist.note();
    Bus.emit("world");
    Bus.emit("style");
    Bus.emit("dirty");
  }
  const saved = () => Prefs.get("worlds", []);
  function saveAs(name, w){
    const list = saved().filter(x => x.name !== name);
    list.push({ name, world: merge(BASE, w || get()) });
    Prefs.set("worlds", list);
  }
  function makeDefault(w){ Prefs.set("worldDefault", merge(BASE, w || get())); }

  /* ---------- 小窓 ---------- */
  function dialog(){
    const w = get();
    const inputs = {};
    const row = (label, key, val, ph) => {
      const inp = h("input", { type: "text", value: val || "", placeholder: ph || "" });
      inputs[key] = inp;
      return h("label", { class: "objrow" }, h("span", { text: label }), inp);
    };
    const preview = h("p", { class: "phint wprev" });
    const read = () => {
      const o = clone(w);
      for(const [k] of LABELS) o[k] = inputs[k].value;
      for(const off of OFFICES) o.offices[off] = inputs["o:" + off].value || off;
      return o;
    };
    const upd = () => { const o = read(); preview.textContent = "例：" + fill("{国}{宰相府}　{君主}之璽　{日付}", o); };
    const list = saved();
    const pick = h("select", { onchange: e => { const it = list.find(x => x.name === e.target.value); if(!it) return; const o = merge(BASE, it.world); for(const [k] of LABELS) inputs[k].value = o[k]; for(const off of OFFICES) inputs["o:" + off].value = o.offices[off]; upd(); } },
      h("option", { value: "", text: list.length ? "残した世界設定から…" : "（残した世界設定はまだありません）" }), ...list.map(x => h("option", { value: x.name, text: x.name })));
    const box = h("div", { class: "objedit worlddlg" },
      h("h4", { text: "世界設定" }),
      h("p", { class: "phint", text: "ここで決めたことばが、頭書き・判・証券の文字に差し込まれます。自分で書き換えた所はそのままです。" }),
      h("div", { class: "wgrid" }, ...LABELS.map(([k, l]) => row(l, k, w[k]))),
      h("div", { class: "psub", text: "役所の名" }),
      h("div", { class: "wgrid" }, ...OFFICES.map(o => row(o, "o:" + o, w.offices[o]))),
      preview,
      h("div", { class: "pbtns" }, pick,
        h("button", { class: "pbtn", text: "名前を付けて残す", onclick: async () => { const n = await late.UI.prompt("世界設定の名前", ""); if(n){ saveAs(n.trim() || "無題", read()); late.UI.toast("「" + n + "」を残しました"); dialog(); } } }),
        h("button", { class: "pbtn", text: "これを既定にする", title: "新しい原稿の初期値にします", onclick: () => { makeDefault(read()); late.UI.toast("新しい原稿の世界設定の初期値にしました"); } }),
        h("button", { class: "pbtn", text: "初めの値に戻す", onclick: () => { for(const [k] of LABELS) inputs[k].value = BASE[k]; for(const off of OFFICES) inputs["o:" + off].value = BASE.offices[off]; upd(); } })),
      h("div", { class: "foot" }, h("button", { class: "mbtn", text: "やめる", onclick: () => late.UI.closeSheet() }), h("button", { class: "mbtn primary", text: "決める", onclick: () => { const o = read(); late.UI.closeSheet(); set(o); late.UI.toast("世界設定を変えました　Ctrl+Z で戻せます"); } })));
    Object.values(inputs).forEach(inp => inp.addEventListener("input", upd));
    upd();
    late.UI.sheet(box, { width: "620px" });
  }

  /* 本文に差し込んだことば（<span class="wv" data-k="日付">）を、世界設定に合わせて書き直す */
  function refreshFlow(){
    const v = vars();
    late.Hist.suspend(() => {
      for(const el of late.Book.flow.querySelectorAll("span.wv[data-k]")){
        const t = v[el.dataset.k];
        if(t != null && el.textContent !== t) el.textContent = t;
      }
    });
  }
  function insertVar(key){
    const v = vars();
    if(v[key] == null) return;
    const span = h("span", { class: "wv", "data-k": key, contenteditable: "false", text: v[key] });
    late.Fmt.focusFlow();
    const fr = document.createDocumentFragment(); fr.appendChild(span);
    late.Edit.insertInline(fr);
    late.Hist.note();
  }
  function init(){ Bus.on("world", refreshFlow); Bus.on("loaded", refreshFlow); }
  return { BASE, OFFICES, LABELS, get, vars, fill, templatize, hasVars, set, saved, saveAs, makeDefault, defaults, dialog, insertVar, refreshFlow, init };
})();

export { World };
