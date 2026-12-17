// 頭書き：1 丁目だけに出て、2 丁目からは本文が上から始まる。欄に打った字は「元に戻す」で戻る
module.exports = [
  { name: "頭書きは 1 丁目だけ、2 丁目からは詰める", run: async ({ p }, t) => {
    const r = await p.evaluate(async () => {
      const { Gallery, IO, Book, Edit, S } = Grimoire._;
      IO.newDoc(); Book.flow.innerHTML = SEED_TEXT + SEED_TEXT + SEED_TEXT; Edit.normalizeFlow();
      Gallery.apply("warorder", true, "", 1); await new Promise(r => setTimeout(r, 300)); Book.layoutNow();
      const fr = Book.flow.getBoundingClientRect(), z = Book.z;
      const tops = [];
      for(const el of Book.flow.children){ const q = el.getClientRects()[0]; if(!q) continue; const y = (q.top - fr.top) / z; const pg = Math.floor(y / Book.pitch); if(tops[pg] == null) tops[pg] = y - pg * Book.pitch; }
      const sheets = Array.from(Book.sheets.children).map(s => getComputedStyle(s.querySelector(".pg-hd")).backgroundImage !== "none");
      return { n: Book.n, tops, sheets, M: Book.insetsFor(S), head: S.head };
    });
    t.ok(r.n >= 2, "2 丁以上");
    t.eq(r.sheets.map((v, i) => i === 0 ? v : !v).every(Boolean), true, "頭書きは 1 丁目だけ " + JSON.stringify(r.sheets));
    t.ok(r.M.headSp >= 40, "1 丁目だけ頭書きの分を空ける " + JSON.stringify(r.M));
    t.ok(r.M.mt <= 80, "2 丁目からは上の余白を詰める");
    const sp = await p.evaluate(() => parseFloat(getComputedStyle(Grimoire._.Book.flow, "::before").height));
    t.near(sp, r.M.headSp, 1, "詰め物の高さ");
  } },
  { name: "欄に打った字は「元に戻す」で戻る", run: async ({ p }, t) => {
    await p.evaluate(async () => { Grimoire._.Gallery.apply("privy", true, "", 1); await new Promise(r => setTimeout(r, 300)); Grimoire._.Book.scrollToPage(0); });
    await t.sleep(200);
    const pt = await p.evaluate(() => { const s = HeadEdit.slotsOn(0).find(x => x.name === "r2" && x.part !== "l"); return Grimoire._.Book.toClient(s.x + 10, s.y + s.h / 2); });
    await p.mouse.click(pt.x, pt.y); await t.sleep(150);
    await p.keyboard.type("王宮の小会議室"); await p.keyboard.press("Enter"); await t.sleep(300);
    t.eq(await p.evaluate(() => Grimoire._.S.head.fields.r2), "王宮の小会議室");
    await p.evaluate(() => Grimoire._.Hist.undo()); await t.sleep(200);
    t.eq(await p.evaluate(() => (Grimoire._.S.head.fields || {}).r2 || null), null, "戻った");
  } },
  { name: "世界設定を変えると、手を入れていない頭書きと判の文字が変わる", run: async ({ p }, t) => {
    const r = await p.evaluate(async () => {
      const { Gallery, S, Objs } = Grimoire._;
      Gallery.apply("warorder", true, "", 1);
      World.set(Object.assign(World.get(), { country: "帝国", offices: Object.assign(World.get().offices, { 騎士団参謀部: "近衛軍令部" }) }));
      await new Promise(r => setTimeout(r, 200));
      const hd = Heads.head(S);
      const st = S.objs.filter(o => o.kind === "stamp").map(o => Objs.resolved(o.params.spec).t.join(""));
      return { svg: hd.svg.includes("帝国近衛軍令部"), st };
    });
    t.ok(r.svg, "頭書きの役所の名が「帝国近衛軍令部」に");
  } }
];
