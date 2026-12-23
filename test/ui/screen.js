// 画面ごとの試験：開く画面と文例、探す・置き換える、小見出しの番号、書き込み、書き出しの種類、見本棚、書き出す前の点検、帯と右の欄
const W = ms => new Promise(r => setTimeout(r, ms));
module.exports = [
  { name: "起動すると最初の画面が出て、文例から始められる", opt: { keepStart: true }, run: async ({ p }, t) => {
    await p.waitForSelector(".start .stc", { timeout: 5000 });
    t.ok(await p.evaluate(() => document.querySelectorAll(".start .stc").length >= 13), "文例が並んでいる");
    const r = await p.evaluate(async () => {
      const card = Array.from(document.querySelectorAll(".start .stc")).find(c => c.querySelector("b").textContent === "稟議書");
      card.querySelector(".go").click(); await new Promise(r => setTimeout(r, 400));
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
      S.head.fields = Object.assign({}, S.head.fields, { r2: "灰の間" }); Hist.note(); Hist.commit();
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
      const flat = o => JSON.stringify(Object.entries(o).sort()), jp0 = S.jp, paper0 = flat(S.paper);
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
      const changedPaper = flat(S.paper) !== paper0, sameJp = S.jp === jp0;
      Hist.undo(); await new Promise(r => setTimeout(r, 200));
      return { all, darkN, cmp, changedPaper, sameJp, back: flat(S.paper) === paper0 };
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
  { name: "右の欄：封蝋を選ぶと色・彫りの札が出て、変えられて、戻せる", run: async ({ p }, t) => {
    await p.evaluate(async () => { IO.newDoc(); Gallery.apply("warrant", true, "", 1); Book.flow.innerHTML = "<p>短い</p>"; Edit.normalizeFlow(); await new Promise(r => setTimeout(r, 500)); Book.scrollToPage(0); });
    await t.sleep(400);
    const box = await p.evaluate(() => { const r = document.querySelector("#objFront .obj").getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.width / 2 }; });
    await p.mouse.click(box.x, box.y); await t.sleep(400);
    const r = await p.evaluate(async () => {
      const W = ms => new Promise(r => setTimeout(r, ms)), wax = () => S.objs.find(o => o.part === "waxseal").params, sw = Array.from(document.querySelectorAll("#panel button, #panel .sw")).find(b => b.title === "緑" || b.dataset.v === "green");
      const labels = Array.from(document.querySelectorAll("#panel .row > :first-child, #panel .lab")).map(x => x.textContent), mode = Strip.mode; if(!sw) return { none: true, labels, html: document.querySelector("#panel").innerHTML.slice(0, 900) };
      const a = wax().R.waxseal; sw.click(); await W(200); const b = wax().R.waxseal; Hist.undo(); await W(200); return { a, b, c: wax().R.waxseal, labels, mode, sel: !!Figures.selected() };
    });
    t.ok(!r.none, "緑の札がある " + JSON.stringify(r)); t.eq([r.a, r.b, r.c], ["red", "green", "red"], "色が変わり、戻せる"); t.eq(r.mode, "obj", "帯が置きものの道具になる");
  } },
  { name: "帯は、選んだものに合わせて中身が替わる（字・置きもの・表・挿絵・頭書き）", run: async ({ p }, t) => {
    const W = 260, mode = () => p.evaluate(() => Strip.mode), txt = () => p.evaluate(() => document.querySelector("#tools").textContent);
    await p.evaluate(() => { IO.newDoc(); }); await t.sleep(W); t.eq(await mode(), "text", "字を書いているとき"); t.ok(/太字.*傍点.*ルビ/.test(await txt()), "字の道具");
    await p.evaluate(() => { Objs.addStampFrom(Objs.templates()[0]); }); await t.sleep(W); t.eq(await mode(), "obj"); t.ok(/複製.*削除.*出す丁/.test(await txt()), "置きものの道具 " + await txt());
    await p.evaluate(() => { Figures.select(null); Tables.insert(2, 3, true); }); await t.sleep(W); t.eq(await mode(), "table"); t.ok(/行を消す.*列を消す/.test(await txt()), "表の道具");
    await p.evaluate(async () => { const c = document.createElement("canvas"); c.width = 60; c.height = 40; c.getContext("2d").fillRect(0, 0, 60, 40); await Figures.insertSources([c.toDataURL()], {}); }); await t.sleep(W); t.eq(await mode(), "fig"); t.ok(/差し替え.*説明文/.test(await txt()), "挿絵の道具");
    await p.evaluate(async () => { Figures.select(null); Gallery.apply("privy", true, "", 1); await new Promise(r => setTimeout(r, 300)); Book.scrollToPage(0); }); await t.sleep(W);
    const pt = await p.evaluate(() => { const s = HeadEdit.slotsOn(0).find(x => x.name === "r1" && x.part !== "l"); return Book.toClient(s.x + 10, s.y + s.h / 2); }); await p.mouse.click(pt.x, pt.y); await t.sleep(W); t.eq(await mode(), "head"); t.ok(/決める/.test(await txt()), "欄の道具");
  } },
  { name: "右の欄のつまみ：動かした分が紙に出て、1 手で戻る", run: async ({ p }, t) => {
    await p.evaluate(() => { IO.newDoc(); Panel.openSection("paper"); }); await t.sleep(200);
    const r = await p.evaluate(async () => {
      const W = ms => new Promise(r => setTimeout(r, ms)), row = Array.from(document.querySelectorAll("#panel .row")).find(x => x.textContent.startsWith("焼け")), i = row.querySelector("input[type=range]"), a = S.paper.burn, n0 = Hist.rec.pos;
      for(const v of [20, 35, 60, 90]){ i.value = v / 100 * (+i.max <= 1 ? 1 : 100) / (+i.max <= 1 ? 1 : 1); i.dispatchEvent(new Event("input", { bubbles: true })); await W(20); } i.dispatchEvent(new Event("change", { bubbles: true })); await W(700);
      const b = S.paper.burn; let k = 0; while(Hist.canUndo() && k < 9){ Hist.undo(); k++; } return { a, b, c: S.paper.burn, k };
    });
    t.ok(r.a !== r.b, "変わった " + JSON.stringify(r)); t.eq(r.c, r.a, "戻った"); t.eq(r.k, 1, "1 手で");
  } },
  { name: "右の欄の「探す」：設定を名前で探して開ける", run: async ({ p }, t) => {
    const r = await p.evaluate(async () => { const W = ms => new Promise(r => setTimeout(r, ms)); IO.newDoc(); await W(100); document.querySelector('#panel [title="設定を名前で探す"]').click(); await W(150); const i = document.querySelector("#pop input"); i.value = "綴じ"; i.dispatchEvent(new Event("input", { bubbles: true })); const hit = Array.from(document.querySelectorAll("#pop .mi")).map(x => x.textContent); Array.from(document.querySelectorAll("#pop .mi")).find(x => /影/.test(x.textContent)).click(); await W(150); return { hit, page: document.querySelector("#panel h2").textContent, row: (document.querySelector("#panel .hit") || {}).textContent }; });
    t.ok(r.hit.length >= 2 && r.hit.some(x => /綴じの影/.test(x)), "見つかる " + r.hit); t.eq(r.page, "版面", "その頁が開く"); t.ok(/綴じの影/.test(r.row || ""), "その行に印が付く " + r.row);
  } }
];
