// 置きもの：基準点とずれ、装丁から作る置きもの、出す丁、装丁の入れ替えの決まり
module.exports = [
  { name: "基準点とずれ：判型を変えても角の判は角に残る", run: async ({ p }, t) => {
    const r = await p.evaluate(() => {
      const { Objs, S } = Grimoire._;
      const o = {};
      Objs.place(o, S.w - 100, S.h - 90, S.w, S.h);
      const a = [o.anchor, o.dx, o.dy];
      const c2 = Objs.centerOf(o, 800, 1100);
      const o2 = {}; Objs.place(o2, S.w / 2 + 10, 40, S.w, S.h);
      return { a, c2, b: [o2.anchor, o2.dx, o2.dy] };
    });
    t.eq(r.a, ["br", -100, -90]);
    t.eq(r.c2, [700, 1010], "大きい判型でも右下から同じずれ");
    t.eq(r.b, ["tc", 10, 40]);
  } },
  { name: "装丁が置くものと、出す丁の既定", run: async ({ p }, t) => {
    const r = await p.evaluate(async () => {
      const { Gallery, S } = Grimoire._;
      const out = {};
      for(const id of ["proclaim", "privy", "warrant", "archive", "pass", "taxwrit"]){
        Gallery.apply(id, true, "", 1); await new Promise(r => setTimeout(r, 60));
        out[id] = S.objs.map(o => (o.kind === "stamp" ? (o.src || "").replace("stamps:", "") : o.part) + ":" + o.pages);
      }
      return out;
    });
    t.eq(r.proclaim, ["decree:last", "decree:last"], "王令は最後の丁");
    t.eq(r.privy, ["confirmed:first", "staple:first", "staple:first"]);
    t.eq(r.warrant, ["waxseal:last"], "封蝋は最後の丁");
    t.ok(r.archive.includes("binder:all"), "綴じ穴はすべての丁 " + r.archive);
    t.ok(r.pass.every(x => /:all$/.test(x)), "旅券の判はすべての丁");
    t.ok(r.taxwrit.includes("revenue:first"), "収入印紙は最初の丁");
  } },
  { name: "装丁を替えると、手を入れていない装丁の置きものだけ入れ替わる", run: async ({ p }, t) => {
    const r = await p.evaluate(async () => {
      const { Gallery, S, Objs } = Grimoire._;
      Gallery.apply("privy", true, "", 1);
      const st = S.objs.find(o => o.kind === "stamp");
      Objs.change(st, x => { x.dx += 20; });
      Objs.addSvg("magic");
      Gallery.apply("warrant", true, "", 1);
      return S.objs.map(o => o.from + ":" + (o.kind === "stamp" ? "stamp" : o.part) + ":" + !!o.touched);
    });
    t.eq(r.sort(), ["theme:stamp:true", "theme:waxseal:false", "user:magic:false"].sort());
  } },
  { name: "紙の乱数は v3.2 と同じ進み方（判のある紙の縁が変わらない）", run: async ({ p }, t) => {
    // 判を紙に刷る（v3.2 と同じ）とき・刷らない（v4）ときで、判から離れた所（上の縁）が 1 画素も違わないこと
    const r = await p.evaluate(() => {
      const { Paper } = Grimoire._;
      const out = [];
      for(const R of [{ base: "#e9e1cc", mottle: .4, grain: .3, stamps: "guild", edge: "torn", burn: .3 },
                      { base: "#e3d6b8", mottle: .3, waxseal: "red", ribbon: "#7a1a14", edge: "deckle" },
                      { base: "#efe6d0", tape: .3, edge: "torn", fox: .2 }]){
        const a = Paper.render(R, 240, 320, 1, 42, 0, null, { objInPaper: true });
        const b = Paper.render(R, 240, 320, 1, 42, 0, null);
        const da = a.getContext("2d").getImageData(60, 0, 120, 30).data, db = b.getContext("2d").getImageData(60, 0, 120, 30).data;
        let diff = 0; for(let i = 0; i < da.length; i++) if(da[i] !== db[i]) diff++;
        out.push(diff);
      }
      return out;
    });
    t.eq(r, [0, 0, 0], "上の縁の違い");
  } },
  { name: "頭書きの下端を基準にした判は、頭書きの背が変わると一緒に動く。装丁の判は頭書きに重ならない", run: async ({ p }, t) => {
    const r = await p.evaluate(async () => {
      const { Gallery, S, Objs, Book } = Grimoire._;
      Gallery.apply("lordsrec", false, "", 1); await new Promise(r => setTimeout(r, 100));
      const st = S.objs.find(o => o.kind === "stamp");
      const M = Book.insetsFor(S), b = Objs.boxOf(st);
      const a = st.anchor, y0 = Objs.centerOf(st)[1];
      // 頭書きの背を変える（欄の行を 1 つ外す）
      const hb0 = M.hb;
      const row = (Heads.HEAD[S.head.id].fields || []).find(f => f.kind === "row");
      S.head = Object.assign({}, S.head, { off: Object.assign({}, S.head.off, { [row.name]: true }) }); Book.applyStyle();
      const hb1 = Book.insetsFor(S).hb, y1 = Objs.centerOf(st)[1];
      return { a, top: b.y, hb0, hb1, dy: Math.round((y1 - y0) * 100) / 100, dh: Math.round((hb1 - hb0) * 100) / 100 };
    });
    t.ok(/^h/.test(r.a), "頭書きの下端が基準 " + r.a);
    t.ok(r.top >= r.hb0, "頭書きに重ならない " + r.top + " ≥ " + r.hb0);
    t.ok(r.dh !== 0, "頭書きの背が変わった " + r.dh);
    t.eq(r.dy, r.dh, "頭書きの背と同じだけ動く");
  } }
];
