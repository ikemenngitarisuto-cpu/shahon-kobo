// v4.1〜4.2 で足したもの：最初の画面と文例、探す・置き換える、小見出しの番号、書き込み、書き出しの追加、見本棚、書き出す前の点検
const W = ms => new Promise(r => setTimeout(r, ms));
module.exports = [
  { name: "起動すると最初の画面が出て、文例から始められる", opt: { keepStart: true }, run: async ({ p }, t) => {
    t.ok(await p.evaluate(() => !!document.querySelector(".start")), "最初の画面が出ている");
    const r = await p.evaluate(async () => {
      const b = BUNREI.find(x => x.id === "ringi");
      Start.applyBunrei(b); await new Promise(r => setTimeout(r, 400));
      const { S, Book } = Grimoire._;
      return { theme: S.theme, maru: (Book.flow.textContent.match(/○○/g) || []).length, start: !!document.querySelector(".start") };
    });
    t.eq(r.theme, "ringi", "文例の装丁");
    t.ok(r.maru >= 1, "「○○」の空欄がある");
  } },
  { name: "探す・置き換える：本文と頭書きの欄、まとめて置き換えて Ctrl+Z で戻る", run: async ({ p }, t) => {
    const r = await p.evaluate(async () => {
      const { Gallery, IO, Book, Edit, S, Hist } = Grimoire._;
      IO.newDoc(); Gallery.apply("privy", true, "", 1);
      Book.flow.innerHTML = "<p>灰の都の灰色の塔。</p><p>灰は降る。</p>"; Edit.normalizeFlow(); Hist.reset();
      S.head.fields = Object.assign({}, S.head.fields, { r2: "灰の間" });
      await new Promise(r => setTimeout(r, 100));
      Find.open(true); Find.search("灰");
      const n = document.querySelector(".fdrep") ? 1 : 0;
      document.querySelector(".fdrep").value = "炎";
      const hits = Find.search && (Find.search("灰"), document.querySelector(".findbar .fdcount, .fdcount") || null);
      Find.replace(true);
      await new Promise(r => setTimeout(r, 100));
      const after = Book.flow.textContent, f = S.head.fields.r2;
      Hist.undo(); await new Promise(r => setTimeout(r, 200));
      return { n, after, f, back: Book.flow.textContent, fb: (S.head.fields || {}).r2, cnt: hits && hits.textContent };
    });
    t.eq(r.after, "炎の都の炎色の塔。炎は降る。", "本文を置き換え");
    t.eq(r.f, "炎の間", "頭書きの欄も置き換え");
    t.eq(r.back, "灰の都の灰色の塔。灰は降る。", "Ctrl+Z で本文が戻る");
    t.eq(r.fb, "灰の間", "Ctrl+Z で欄も戻る");
  } },
  { name: "小見出しの番号：(1) (2) と ア イ", run: async ({ p }, t) => {
    const r = await p.evaluate(async () => {
      const { IO, Book, Edit, S } = Grimoire._;
      IO.newDoc(); Book.flow.innerHTML = "<h3>一</h3><p>あ</p><h3>二</h3><p>い</p>"; Edit.normalizeFlow();
      const out = {};
      for(const k of ["paren", "kana"]){ S.h3num = k; Book.applyStyle(); await new Promise(r => setTimeout(r, 60)); out[k] = Array.from(Book.flow.querySelectorAll("h3")).map(h => getComputedStyle(h, "::before").content); }
      S.h3num = ""; Book.applyStyle();
      return out;
    });
    t.ok(/"\(" counter\(gwsub\) "\)/.test(r.paren[0]), "(1) (2) " + JSON.stringify(r.paren));
    t.ok(/katakana/.test(r.kana[0]), "ア イ " + JSON.stringify(r.kana));
  } },
  { name: "書き込み：置きものとして置け、保存して読み直しても残る", run: async ({ p }, t) => {
    const r = await p.evaluate(async () => {
      const { IO, Objs, S, UI } = Grimoire._;
      IO.newDoc();
      const o = Objs.addNote(); await new Promise(r => setTimeout(r, 120)); UI.closeSheet();
      const doc = IO.serialize();
      IO.newDoc(); await IO.load(JSON.parse(JSON.stringify(doc)), { name: "t" }); await new Promise(r => setTimeout(r, 200));
      const n = S.objs.filter(x => x.kind === "note");
      return { kind: o.kind, n: n.length, text: n[0] && n[0].params.text, el: document.querySelectorAll("#objFront .obj").length };
    });
    t.eq(r.kind, "note"); t.eq(r.n, 1, "読み直しても 1 つ"); t.eq(r.text, "要確認"); t.ok(r.el >= 1, "紙の上に出ている");
  } },
  { name: "書き出しの追加：縦につなぐ・並べる・層ごと・PSD・置き撮り", run: async ({ p }, t) => {
    const r = await p.evaluate(async () => {
      const { IO, Book, Edit, Gallery, Export, S } = Grimoire._;
      IO.newDoc(); Gallery.apply("proclaim", true, "", 1); Book.flow.innerHTML = SEED_TEXT + SEED_TEXT + SEED_TEXT; Edit.normalizeFlow();
      await new Promise(r => setTimeout(r, 300)); Book.layoutNow();
      const got = [];
      Grimoire.handlers.saveImages = async files => { got.push(...files); };
      await Export.extra("join", { pages: [0, 1], gap: 20, gapColor: "#000000", scale: 1 });
      await Export.extra("tile", { pages: [0, 1], grid: "row", scale: 1 });
      await Export.extra("layers", { page: 0, scale: 1 });
      await Export.extra("psd", { page: 0, scale: 1 });
      await Export.extra("desk", { pages: [0, 1], count: 2, scale: 1 });
      delete Grimoire.handlers.saveImages;
      const psd = got.find(f => /\.psd$/.test(f.name));
      const head = new Uint8Array(await psd.blob.slice(0, 26).arrayBuffer());
      // 字だけの層は四隅が透明、紙だけの層は不透明
      const alphaAt = async (f, x, y) => { const bm = await createImageBitmap(f.blob); const c = new OffscreenCanvas(bm.width, bm.height); const g = c.getContext("2d"); g.drawImage(bm, 0, 0); return g.getImageData(x, y, 1, 1).data[3]; };
      const text = got.find(f => /_字\.png$/.test(f.name)), paper = got.find(f => /_紙\.png$/.test(f.name));
      return { names: got.map(f => f.name), sizes: got.map(f => [f.w, f.h]), W: S.w, H: S.h, sig: String.fromCharCode(...head.slice(0, 4)), ch: head[13], psdW: (head[20] << 8 | head[21]) >>> 0, psdSize: psd.blob.size,
        ta: await alphaAt(text, 3, 3), pa: await alphaAt(paper, Math.round(S.w / 2), Math.round(S.h / 2)) };
    });
    t.log(r.names.join(" "));
    t.eq(r.names.length, 1 + 1 + 3 + 1 + 1, "ファイルの数");
    t.eq(r.sizes[0], [Math.round(r.W), Math.round(r.H) * 2 + 20], "縦につなぐ：高さ＝2 丁＋すき間");
    t.ok(r.sizes[1][0] > r.W * 2, "並べる：横幅が 2 丁ぶん以上");
    t.eq(r.sig, "8BPS", "PSD の頭"); t.eq(r.ch, 4, "PSD は 4 チャンネル"); t.eq(r.psdW, Math.round(r.W), "PSD の幅");
    t.ok(r.psdSize > r.W * r.H * 4 * 3, "PSD に 3 層ぶんの画素");
    t.eq(r.ta, 0, "字だけの層は隅が透明"); t.eq(r.pa, 255, "紙だけの層は不透明");
  } },
  { name: "見本棚：絞り込み・紙だけ借りる・並べて比べる", run: async ({ p }, t) => {
    const r = await p.evaluate(async () => {
      const { IO, Gallery, S, Hist, UI } = Grimoire._;
      IO.newDoc(); Gallery.apply("parchment", true, "", 1); Hist.reset();
      const jp0 = S.jp, paper0 = JSON.stringify(S.paper);
      Gallery.open(); await new Promise(r => setTimeout(r, 400));
      const count = () => document.querySelectorAll(".gallery .gcard").length;
      const all = count();
      const dark = Array.from(document.querySelectorAll(".gl-filters .gl-chip")).find(b => b.textContent === "暗い紙"); dark.click();
      await new Promise(r => setTimeout(r, 200));
      const darkN = count();
      dark.click(); await new Promise(r => setTimeout(r, 200));
      // 📌 を 2 つ → 並べて比べる
      const pins = document.querySelectorAll(".gallery .gcard .gpin"); pins[0].click(); pins[5].click();
      document.querySelector(".gl-filters .mbtn").click(); await new Promise(r => setTimeout(r, 400));
      const cmp = document.querySelectorAll(".gl-compare .gl-cmpcol").length;
      UI.closeSheet();
      Gallery.borrow(Grimoire._.THEMES.find(x => x.id === "forbidden"), "paper");
      const changedPaper = JSON.stringify(S.paper) !== paper0, sameJp = S.jp === jp0;
      Hist.undo(); await new Promise(r => setTimeout(r, 200));
      return { all, darkN, cmp, changedPaper, sameJp, back: JSON.stringify(S.paper) === paper0 };
    });
    t.ok(r.darkN > 0 && r.darkN < r.all, "暗い紙で絞れる " + r.darkN + "/" + r.all);
    t.eq(r.cmp, 2, "ピン留めした 2 種を並べる");
    t.ok(r.changedPaper, "紙が変わる"); t.ok(r.sameJp, "字体はそのまま"); t.ok(r.back, "Ctrl+Z で紙が戻る");
  } },
  { name: "書き出す前の点検：「○○」と空の欄を知らせる", run: async ({ p }, t) => {
    const w = await p.evaluate(async () => {
      const { IO, Book, Edit, Gallery, Export } = Grimoire._;
      IO.newDoc(); Gallery.apply("privy", true, "", 1); Book.flow.innerHTML = "<p>○○殿へ</p>"; Edit.normalizeFlow();
      await new Promise(r => setTimeout(r, 150));
      return Export.preflight();
    });
    t.log(w.join(" / "));
    t.ok(w.some(x => /○○/.test(x)), "○○ を知らせる");
    t.ok(w.some(x => /欄が空/.test(x)), "空の欄を知らせる");
  } },
  { name: "記法の付いた文章を貼ると、見出しやルビに直る（Ctrl+Shift+V なら文字のまま）", run: async ({ p }, t) => {
    const r = await p.evaluate(async () => {
      const { IO, Book, Edit } = Grimoire._;
      IO.newDoc(); Book.flow.innerHTML = "<p><br></p>"; Edit.normalizeFlow();
      const pasteText = txt => {
        const p0 = Book.flow.lastElementChild; const rg = document.createRange(); rg.selectNodeContents(p0); rg.collapse(false);
        getSelection().removeAllRanges(); getSelection().addRange(rg); Book.flow.focus();
        const dt = new DataTransfer(); dt.setData("text/plain", txt);
        Book.flow.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
      };
      pasteText("# 第一章\n｜灰都《はいと》の朝\n**太字**です");
      await new Promise(r => setTimeout(r, 150));
      const a = { h1: Book.flow.querySelectorAll("h1").length, ruby: Book.flow.querySelectorAll("ruby").length, b: Book.flow.querySelectorAll("b,strong").length };
      IO.newDoc(); Book.flow.innerHTML = "<p><br></p>"; Edit.normalizeFlow();
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "V", ctrlKey: true, shiftKey: true, bubbles: true }));
      pasteText("# 第一章\n本文");
      await new Promise(r => setTimeout(r, 150));
      return { a, plain: Book.flow.querySelectorAll("h1").length, txt: Book.flow.textContent };
    });
    t.eq(r.a, { h1: 1, ruby: 1, b: 1 }, "見出し・ルビ・太字に直る");
    t.eq(r.plain, 0, "Ctrl+Shift+V は記法のまま"); t.ok(r.txt.includes("# 第一章"), "記号も残る");
  } },
  { name: "字体の一覧：入っていない字体と入手先", run: async ({ p }, t) => {
    const r = await p.evaluate(async () => {
      const { UI } = Grimoire._;
      Fonts.open(); await new Promise(r => setTimeout(r, 200));
      const rows = document.querySelectorAll(".fonttab tr.no").length, links = Array.from(document.querySelectorAll(".fonttab a")).map(a => a.href);
      const all = Fonts.collect().length;
      UI.closeSheet();
      return { rows, links: links.slice(0, 3), all, gf: links.some(h => h.startsWith("https://fonts.google.com/specimen/")) };
    });
    t.log(JSON.stringify(r));
    t.ok(r.all >= 20, "装丁が使う字体を集める " + r.all);
    t.ok(r.rows > 0, "入っていない字体が並ぶ");
    t.ok(r.gf, "Google Fonts は見本の頁へ");
  } },
  { name: "手元バー：封蝋の色と判のかすれを変える", run: async ({ p }, t) => {
    await p.evaluate(async () => { const { Gallery, IO, Book, Edit } = Grimoire._; IO.newDoc(); Gallery.apply("warrant", true, "", 1); Book.flow.innerHTML = "<p>短い</p>"; Edit.normalizeFlow(); await new Promise(r => setTimeout(r, 500)); Book.scrollToPage(0); });
    await t.sleep(400);
    const box = await p.evaluate(() => { const f = document.querySelector("#objFront .obj"); const r = f.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    await p.mouse.click(box.x, box.y); await t.sleep(400);
    const r = await p.evaluate(async () => {
      const sel = Array.from(document.querySelectorAll(".objpages")).find(s => s.title === "色");
      if(!sel) return { none: true };
      const before = Grimoire._.S.objs.find(o => o.part === "waxseal").params.R.waxseal;
      sel.value = "green"; sel.dispatchEvent(new Event("change"));
      await new Promise(r => setTimeout(r, 200));
      const after = Grimoire._.S.objs.find(o => o.part === "waxseal").params.R.waxseal;
      Grimoire._.Hist.undo(); await new Promise(r => setTimeout(r, 200));
      return { before, after, back: Grimoire._.S.objs.find(o => o.part === "waxseal").params.R.waxseal };
    });
    t.ok(!r.none, "色の札がある");
    t.eq([r.before, r.after, r.back], ["red", "green", "red"], "色が変わり、Ctrl+Z で戻る");
  } }
];
