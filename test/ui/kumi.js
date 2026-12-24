// 組み方と紙：頭文字の収まり、短すぎる最後の行、前に描いた紙の写り込み
const T = "塩の港に霧が降りた。港の者はそれを息と呼び、内陸から来た者はそれを前触れと呼んだ。海鳥が一羽も鳴かない朝だった。";
module.exports = [
  { name: "頭文字の墨が、3 行分の箱からはみ出さない（109 種 × 5 字）", run: async ({ p }, t) => {
    const bad = await p.evaluate(async T => { const cx = document.createElement("canvas").getContext("2d"), bad = [];
      for(const th of THEMES){ IO.newDoc(); Gallery.apply(th.id, true, "", 1); if(S.dropcap === "none" || S.dir === "v") continue; await document.fonts.ready;
        for(const ch of "AQJSW"){ Book.lastInputAt = 0; Book.flow.innerHTML = '<p class="noindent"><span class="dropcap">' + ch + "</span>" + T + T + "</p>"; Edit.normalizeFlow(); Book.layoutNow(); const d = Book.flow.querySelector(".dropcap"), z = Book.z, fs = parseFloat(getComputedStyle(d).fontSize);
          // 字の台（ベースライン）の高さは、背の無い小箱を足して量る
          const b = document.createElement("span"); b.style.cssText = "display:inline-block;width:0;height:0"; d.append(b); const y = b.getBoundingClientRect().bottom / z, r = d.getBoundingClientRect(); b.remove(); cx.font = "200px serif"; cx.font = "200px " + S.lt; const m = cx.measureText(ch), top = y - m.actualBoundingBoxAscent / 200 * fs, bot = y + m.actualBoundingBoxDescent / 200 * fs, box = [r.top / z, r.bottom / z], tol = fs * .05 + 1, tail = d.matches(".dc-plain .dropcap, .dc-outline .dropcap, .dc-glow .dropcap") ? fs * .125 + 1 : tol;   // 箱の無い型では、Q などの短い尾は行の間へ垂れてよい
          if(top < box[0] - tol || bot > box[1] + tail) bad.push(th.id + " " + ch + "（上 " + (top - box[0]).toFixed(1) + "、下 " + (box[1] - bot).toFixed(1) + "）"); } } return bad; }, T);
    t.eq(bad, [], "はみ出した頭文字");
  } },
  { name: "最後の行が 1〜2 字だけにならない（そのまま・傍点・ルビ・黒塗り・頭文字）", run: async ({ p }, t) => {
    const bad = await p.evaluate(T => { IO.newDoc(); Gallery.apply("sutra", true, "", 1); S.dropcap = "plain"; Book.applyStyle(); const bad = [], kinds = { "そのまま": s => s, "傍点": s => s.replace("前触れ", '<span class="bouten">前触れ</span>'), "ルビ": s => s.replace("霧", "<ruby>霧<rt>きり</rt></ruby>"), "黒塗り": s => s.replace("前触れ", '<span class="redact">前触れ</span>'), "頭文字": s => '<span class="dropcap">A</span>' + s + s };
      const short = q => { const w = document.createTreeWalker(q, NodeFilter.SHOW_TEXT), L = []; let n; while((n = w.nextNode())) if(!n.parentElement.closest("rt, .dropcap")) L.push(n); const R = document.createRange(), at = []; for(let i = L.length - 1; i >= 0 && at.length < 3; i--) for(let k = L[i].nodeValue.length - 1; k >= 0 && at.length < 3; k--){ R.setStart(L[i], k); R.setEnd(L[i], k + 1); at.push(R.getBoundingClientRect()); } return Math.abs(at[2].bottom - at[0].bottom) > at[0].height * .8; };
      for(const [k, f] of Object.entries(kinds)) for(let c = 30; c <= T.length; c++){ Book.lastInputAt = 0; Book.flow.innerHTML = '<p class="noindent">' + f(T.slice(0, c - 1) + "。") + "</p>"; Edit.normalizeFlow(); Book.layoutNow(); if(short(Book.flow.firstElementChild)) bad.push(k + c); } return bad; }, T);
    t.eq(bad, [], "短い最後の行"); t.eq(await p.evaluate(() => { const h = Hist.rec.state(); return /data-tk|data-i[crxy]/.test(h); }), false, "合わせるための印は、記録に残らない");
  } },
  { name: "前に描いた紙の、虫食いや模様が写り込まない", kami: true, run: async ({ p }, t) => {
    const r = await p.evaluate(async () => { await Live.first; Live.quiet = true; const draw = async id => { IO.newDoc(); Gallery.apply(id, true, "", 1); S.seed = 7; S.objs = []; Book.flow.innerHTML = "<p>白</p>"; Edit.normalizeFlow(); Book.applyStyle(); Book.layoutNow(); const c = await paintPage(0, .6); return c.getContext("2d").getImageData(0, 0, c.width, c.height).data; };
      const a = await draw("caravan"); await draw("bookworm"); await draw("starchart"); await draw("starchart"); const b = await draw("caravan"); let n = 0; for(let i = 0; i < a.length; i++) if(Math.abs(a[i] - b[i]) > 24) n++;   // 線の描き手がブラウザの都合で替わると、わずかに違う
      return n; });
    t.eq(r, 0, "違う画素");
  } }
];
