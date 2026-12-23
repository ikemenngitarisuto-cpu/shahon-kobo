/* =========================================================
   使い方：説明書と同じ Markdown（manual/manual.md → HELP_MD）から作る。
   数（装丁の数など）は文章に書かず、{{themes}} のように台帳から差し込む（仕様 11.7）。
   説明書（PDF）を作る tools/manual/build.js も、ここの md() を本体の中で呼んで組む。
========================================================= */
import { DIV_CHOICES, DROPCAP_CHOICES, FRAME_CHOICES } from "./choices.ts";
import { Fonts } from "./fonts.js";
import { icon } from "./icons.js";
import { UI } from "./ui.ts";
import { h } from "../base/dom.js";
import { late } from "../base/late.js";
import { debounce, esc } from "../base/util.js";
import { Hist } from "../doc/history.js";
import { Objs } from "../edit/objects.js";
import { BUNREI } from "../parts/bunrei.js";
import { Heads } from "../parts/heads.js";
import { PaperParts } from "../parts/paper_parts.js";
import { GROUPS, THEMES } from "../parts/themes.js";

const Help = (() => {
  /* 台帳から数える */
  function counts(){
    const n = {};
    const safe = (k, f) => { try{ n[k] = f(); }catch(e){ n[k] = "—"; } };
    safe("themes", () => THEMES.length);
    safe("shelves", () => GROUPS.filter(g => g[0] !== "mine").length);
    safe("bunrei", () => BUNREI.length);
    safe("heads", () => Heads.list("head").length);
    safe("feet", () => Heads.list("foot").length);
    safe("stamps", () => Objs.templates().length);
    safe("patterns", () => Object.keys(PaperParts.PATTERN).length);
    safe("damages", () => Object.keys(PaperParts.DAMAGE).length);
    safe("dividers", () => DIV_CHOICES.length);
    safe("dropcaps", () => DROPCAP_CHOICES.length);
    safe("frames", () => FRAME_CHOICES.length);
    safe("fonts", () => Fonts.collect().length);
    safe("undo", () => Hist.H.max);
    safe("version", () => APP_VERSION);
    return n;
  }
  /* 付録の一覧（画面の中では名前だけ。説明書では opt.catalog が絵つきで作る） */
  function catalogText(kind){
    const li = (a, b) => "<li><b>" + esc(a) + "</b>" + (b ? "　" + esc(b) : "") + "</li>";
    if(kind === "themes"){
      return GROUPS.filter(g => g[0] !== "mine").map(([gid, name, note]) => {
        const ts = THEMES.filter(t => t.group === gid);
        return "<h4>" + esc(name) + "<small>" + ts.length + " 種　" + esc(note || "") + "</small></h4><ul class=\"hl-cols\">" + ts.map(t => li(t.name, "")).join("") + "</ul>";
      }).join("");
    }
    if(kind === "bunrei") return "<ul>" + BUNREI.map(b => li(b.label, b.note)).join("") + "</ul>";
    if(kind === "heads") return "<h4>頭書き</h4><ul class=\"hl-cols\">" + Heads.list("head").map(x => li(x.label || x.id, "")).join("") + "</ul><h4>脚</h4><ul class=\"hl-cols\">" + Heads.list("foot").map(x => li(x.label || x.id, "")).join("") + "</ul>";
    if(kind === "stamps") return "<ul class=\"hl-cols\">" + Objs.templates().map(x => li(x.label || x.id, "")).join("") + "</ul>";
    if(kind === "paper") return "<h4>地模様</h4><ul class=\"hl-cols\">" + Object.values(PaperParts.PATTERN).map(x => li(x.label, "")).join("") + "</ul><h4>傷み</h4><ul class=\"hl-cols\">" + Object.values(PaperParts.DAMAGE).map(x => li(x.label, "")).join("") + "</ul>";
    return "";
  }
  /* 行の中：**太字**、`キー`、\ の打ち消し */
  function inline(s){
    const keep = [];
    s = s.replace(/\\([\\*[\]`|#>_-])/g, (m, c) => { keep.push(c); return "\u0001" + (keep.length - 1) + "\u0002"; });
    s = esc(s);
    s = s.replace(/`([^`]+)`/g, (m, k) => k.split("+").map(x => "<kbd>" + x + "</kbd>").join("+"));
    s = s.replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>");
    return s.replace(/\u0001(\d+)\u0002/g, (m, i) => esc(keep[+i]));
  }
  /* Markdown → HTML。opt.shots { 名前: 画像 URL }、opt.catalog(kind) → HTML、opt.print（説明書用） */
  function md(text, opt){
    opt = opt || {};
    const N = Object.assign(counts(), opt.counts || {});
    text = String(text || "").replace(/\{\{(\w+)\}\}/g, (m, k) => N[k] != null ? String(N[k]) : m);
    const lines = text.replace(/\r\n?/g, "\n").split("\n");
    const out = [], toc = [];
    let para = [], list = null, table = null, quote = [];
    let ch = 0, sec = 0;
    const flushPara = () => { if(para.length){ out.push("<p>" + inline(para.join("")) + "</p>"); para = []; } };
    const flushList = () => { if(list){ out.push("<ul>" + list.map(x => "<li>" + inline(x) + "</li>").join("") + "</ul>"); list = null; } };
    const flushTable = () => {
      if(!table) return;
      const rows = table.filter(r => !/^\s*\|?\s*-{3,}/.test(r)).map(r => r.replace(/^\s*\|/, "").replace(/\|\s*$/, "").split(/(?<!\\)\|/).map(c => c.trim()));
      const [head, ...body] = rows;
      out.push('<table class="hl-t"><thead><tr>' + head.map(c => "<th>" + inline(c) + "</th>").join("") + "</tr></thead><tbody>"
        + body.map(r => "<tr>" + r.map(c => "<td>" + inline(c) + "</td>").join("") + "</tr>").join("") + "</tbody></table>");
      table = null;
    };
    const flushQuote = () => { if(quote.length){ out.push('<div class="hl-note">' + inline(quote.join("")) + "</div>"); quote = []; } };
    const flush = () => { flushPara(); flushList(); flushTable(); flushQuote(); };
    for(const raw of lines){
      const l = raw.replace(/\s+$/, "");
      let m;
      if(!l.trim()){ flush(); continue; }
      if((m = l.match(/^# (.+)$/))){
        flush();
        const appendix = /^付録/.test(m[1]);
        if(!appendix) ch++;
        sec = 0;
        const id = "hl-c" + toc.length;
        toc.push({ id, title: m[1], n: appendix ? "" : ch });
        out.push('<h2 id="' + id + '" class="hl-ch' + (appendix ? " hl-app" : "") + '">' + (appendix ? "" : '<span class="hl-n">' + ch + "</span>") + inline(m[1]) + "</h2>");
        continue;
      }
      if((m = l.match(/^## (.+)$/))){ flush(); sec++; out.push("<h3>" + inline(m[1]) + "</h3>"); continue; }
      if((m = l.match(/^### (.+)$/))){ flush(); out.push("<h4>" + inline(m[1]) + "</h4>"); continue; }
      if((m = l.match(/^!\[([^\]]*)\]\(shot:(\w+)\)$/))){
        flush();
        const src = opt.shots && opt.shots[m[2]];
        if(src) out.push('<figure class="hl-shot"><img src="' + src + '" alt=""><figcaption>' + esc(m[1]) + "</figcaption></figure>");
        continue;
      }
      if((m = l.match(/^\{\{catalog:(\w+)\}\}$/))){ flush(); out.push('<div class="hl-cat">' + (opt.catalog ? opt.catalog(m[1]) : catalogText(m[1])) + "</div>"); continue; }
      if(/^\s*\|/.test(l)){ flushPara(); flushList(); flushQuote(); (table = table || []).push(l); continue; }
      if((m = l.match(/^- (.+)$/))){ flushPara(); flushTable(); flushQuote(); (list = list || []).push(m[1]); continue; }
      if((m = l.match(/^> ?(.*)$/))){ flushPara(); flushList(); flushTable(); quote.push(m[1]); continue; }
      flushList(); flushTable(); flushQuote();
      para.push(l.trim());
    }
    flush();
    void sec;
    return { html: out.join("\n"), toc };
  }
  /* 画面の中の「使い方」：左に目次、右に本文。外側のクリックか「閉じる」で閉じる */
  function open(at){
    const { html, toc } = md(HELP_MD);
    const body = h("div", { class: "hl-body", html });
    const nav = h("div", { class: "hl-toc" }, ...toc.map(c => h("button", { html: (c.n ? "<b>" + c.n + "</b>" : "<b>・</b>") + esc(c.title), onclick: () => { const el = body.querySelector("#" + c.id); if(el) body.scrollTo({ top: el.offsetTop - 8, behavior: "smooth" }); } })));
    const search = h("input", { type: "search", class: "hl-search", placeholder: "使い方を探す（例：判、欄、PSD）" });
    search.oninput = debounce(() => {
      const q = search.value.trim();
      body.querySelectorAll(".hl-hit").forEach(x => x.classList.remove("hl-hit"));
      if(!q) return;
      const hit = Array.from(body.querySelectorAll("p, li, td, h3, h4, .hl-note")).find(x => x.textContent.includes(q));
      if(hit){ hit.classList.add("hl-hit"); body.scrollTo({ top: hit.offsetTop - 40, behavior: "smooth" }); }
    }, 250);
    UI.sheet(h("div", { class: "help hl" },
      h("div", { class: "sthead" }, h("h4", { text: "写本工房の使い方" }), h("span", { class: "phint", text: "v" + APP_VERSION + "　説明書（PDF）と同じ内容です" }), search,
        h("button", { class: "shx", title: "閉じる", html: icon("close", 21), onclick: () => UI.closeSheet() })),
      h("div", { class: "hl-main" }, nav, body),
      h("div", { class: "foot" }, h("button", { class: "mbtn primary", text: "閉じる", onclick: () => UI.closeSheet() }))), { width: "min(1100px, 94vw)" });
    if(at){ const c = toc.find(x => x.title.includes(at)); if(c) setTimeout(() => { const el = body.querySelector("#" + c.id); if(el) body.scrollTop = el.offsetTop - 8; }, 30); }
  }
  return { open, md, counts, catalogText };
})();

Object.assign(late, { Help });

export { Help };
