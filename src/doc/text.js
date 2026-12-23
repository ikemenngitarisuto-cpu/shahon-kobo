/* =========================================================
   テキストの流し込みと書き出し（.txt／.md）
   出張先のスマホで書いた文章を、簡単な記号のまま紙面にする。
     # 章題　## 節題　### 小見出し　> 引用　- 箇条　1. 番号
     --- 飾り罫　=== 改丁
     **太字**　｜漢字《かんじ》（漢字だけなら｜は省ける）　《《傍点》》　[[黒塗り]]
   同じ記号で .txt に書き出せる（流し込み→書き出しで元に戻る）。
========================================================= */
import { Bus, h } from "../base/dom.js";
import { late } from "../base/late.js";
import { Hist } from "./history.js";
import { IO } from "./io.js";
import { Edit } from "../edit/editing.js";
import { Book } from "../layout/book.js";

const TextIO = (() => {
  const escT = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function inline(s){
    let t = escT(s);
    t = t.replace(/《《([^《》]+)》》/g, '<span class="bouten">$1</span>');
    t = t.replace(/[｜|]([^｜|《》]+)《([^《》]+)》/g, "<ruby>$1<rt>$2</rt></ruby>");
    t = t.replace(/([一-龥々〆ヵヶ]+)《([^《》]+)》/g, "<ruby>$1<rt>$2</rt></ruby>");
    t = t.replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>");
    t = t.replace(/\[\[([^\]]+)\]\]/g, '<span class="redact">$1</span>');
    return t;
  }
  /* 記号つきのテキスト → 本文の HTML */
  function toHTML(text){
    const lines = String(text || "").replace(/\r\n?/g, "\n").replace(/^﻿/, "").split("\n");
    const out = [];
    let list = null, quote = null;
    const flush = () => {
      if(list){ out.push("<" + list.tag + ">" + list.items.map(x => "<li>" + x + "</li>").join("") + "</" + list.tag + ">"); list = null; }
      if(quote){ out.push("<blockquote>" + quote.map(x => "<p>" + x + "</p>").join("") + "</blockquote>"); quote = null; }
    };
    for(const raw of lines){
      const line = raw.replace(/\s+$/, "");
      let m;
      if(!line.trim()){ flush(); continue; }
      if(/^\s*={3,}\s*$/.test(line)){ flush(); out.push('<hr class="brk">'); continue; }
      if(/^\s*(-{3,}|\*{3,}|＊{3,})\s*$/.test(line)){ flush(); out.push("<hr>"); continue; }
      if((m = line.match(/^(#{1,3})[ 　]+(.*)$/))){ flush(); const n = m[1].length; out.push("<h" + n + ">" + inline(m[2]) + "</h" + n + ">"); continue; }
      if((m = line.match(/^[>＞][ 　]?(.*)$/))){ if(list) flush(); (quote || (quote = [])).push(inline(m[1]) || "<br>"); continue; }
      if((m = line.match(/^\s*[-・*＊][ 　]+(.*)$/))){ if(quote || (list && list.tag !== "ul")) flush(); (list || (list = { tag: "ul", items: [] })).items.push(inline(m[1])); continue; }
      if((m = line.match(/^\s*\d+[.．、][ 　]*(.*)$/))){ if(quote || (list && list.tag !== "ol")) flush(); (list || (list = { tag: "ol", items: [] })).items.push(inline(m[1])); continue; }
      flush();
      out.push("<p>" + inline(line.replace(/^[ 　]/, "")) + "</p>");
    }
    flush();
    return out.join("\n") || "<p><br></p>";
  }
  /* 本文 → 記号つきのテキスト */
  function inlineText(el){
    let s = "";
    for(const n of el.childNodes){
      if(n.nodeType === 3){ s += n.nodeValue; continue; }
      if(n.nodeType !== 1) continue;
      const tg = n.tagName, cl = n.classList;
      if(tg === "RUBY"){ const rt = n.querySelector("rt"); const base = Array.from(n.childNodes).filter(x => !(x.nodeType === 1 && /^(RT|RP)$/.test(x.tagName))).map(x => x.textContent).join(""); s += "｜" + base + "《" + (rt ? rt.textContent : "") + "》"; continue; }
      if(tg === "BR"){ s += "\n"; continue; }
      if(tg === "B" || tg === "STRONG"){ s += "**" + inlineText(n) + "**"; continue; }
      if(cl && cl.contains("bouten")){ s += "《《" + inlineText(n) + "》》"; continue; }
      if(cl && cl.contains("redact")){ s += "[[" + inlineText(n) + "]]"; continue; }
      if(cl && cl.contains("dropcap")){ s += n.textContent; continue; }
      s += inlineText(n);
    }
    return s;
  }
  function fromFlow(root){
    const out = [];
    for(const n of (root || Book.flow).children){
      const tg = n.tagName;
      if(tg === "H1" || tg === "H2" || tg === "H3"){ out.push("#".repeat(+tg[1]) + " " + inlineText(n).trim(), ""); continue; }
      if(tg === "HR"){ out.push(n.classList.contains("brk") ? "===" : "---", ""); continue; }
      if(tg === "BLOCKQUOTE"){ for(const p of n.querySelectorAll("p")) out.push("> " + inlineText(p)); out.push(""); continue; }
      if(tg === "UL" || tg === "OL"){ let i = 0; for(const li of n.children) out.push((tg === "UL" ? "- " : (++i) + ". ") + inlineText(li)); out.push(""); continue; }
      if(tg === "FIGURE"){ const cap = n.querySelector("figcaption"); out.push("［挿絵" + (cap && cap.textContent.trim() ? "：" + cap.textContent.trim() : "") + "］", ""); continue; }
      if(tg === "TABLE"){ for(const tr of n.querySelectorAll("tr")) out.push("| " + Array.from(tr.children).map(c => c.textContent.trim()).join(" | ") + " |"); out.push(""); continue; }
      if(tg === "P" || tg === "DIV"){ const t = inlineText(n); out.push(t.trim() ? t : ""); continue; }
    }
    return out.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
  }
  /* 記号つきのテキストらしいか（貼り付けで変えるかどうか） */
  function looksMarked(t){
    return /^(#{1,3}[ 　]|[>＞]|={3,}\s*$|-{3,}\s*$)/m.test(t) || /《《|[｜|][^《]+《|\*\*[^*]+\*\*|\[\[[^\]]+\]\]/.test(t);
  }
  /* 新しい原稿として流し込む（いまの装丁のまま） */
  function importAsDoc(text, opt){
    opt = opt || {};
    const go = () => {
      IO.newDoc();
      Hist.suspend(() => { Book.flow.innerHTML = toHTML(text); });
      Edit.normalizeFlow();
      Book.layoutNow();
      Hist.reset && Hist.reset();
      if(opt.name){ IO.name = opt.name; Bus.emit("name", IO.name); }
      IO.setDirty && IO.setDirty(true);
      late.UI.toast("テキストを流し込みました" + (opt.name ? "：" + opt.name : "") + "（章題・節題・ルビなどの記号を読み取りました）");
    };
    IO.replaceWith("いまの原稿を閉じて、テキストを新しい原稿に流し込みます。", go, "流し込む");
  }
  function exportFile(){
    const name = (IO.name || Book.docTitle() || "灰の書") + ".txt";
    const blob = new Blob([fromFlow()], { type: "text/plain;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    late.UI.toast("テキストで書き出しました：" + name);
  }
  function pickFile(){
    const inp = h("input", { type: "file", accept: ".txt,.md,.markdown,text/plain" });
    inp.onchange = async () => {
      const f = inp.files && inp.files[0]; if(!f) return;
      const buf = await f.arrayBuffer();
      let text = new TextDecoder("utf-8").decode(buf);
      if(/�/.test(text)){ try{ text = new TextDecoder("shift_jis").decode(buf); }catch(e){} }
      importAsDoc(text, { name: f.name.replace(/\.(txt|md|markdown)$/i, "") });
    };
    inp.click();
  }
  return { toHTML, fromFlow, looksMarked, importAsDoc, exportFile, pickFile, inline };
})();

Object.assign(late, { TextIO });

export { TextIO };
