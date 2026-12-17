// 原稿の形式：変換の鎖（2/3 → 4 → 5）と、保存→読み込みで中身が変わらないこと
const fs = require("fs"), path = require("path");
const FIX = path.join(__dirname, "..", "fixtures");
const load = f => JSON.parse(fs.readFileSync(path.join(FIX, f), "utf8"));
module.exports = [
  { name: "見本原稿を開いて保存し直しても同じ", run: async ({ p }, t) => {
    for(const f of fs.readdirSync(FIX).filter(f => f.endsWith(".json"))){
      const r = await p.evaluate(async d => {
        const { IO } = Grimoire._;
        IO.load(d, { name: "x" }); await new Promise(r => setTimeout(r, 120));
        const a = IO.serialize(); IO.load(JSON.parse(JSON.stringify(a)), { name: "x" }); await new Promise(r => setTimeout(r, 120));
        const b = IO.serialize(); delete a.saved; delete b.saved;
        const norm = x => JSON.stringify(x).replace(/"id":"f[^"]*"/g, '"id":"f"');
        return { same: norm(a) === norm(b), v: a.v, hasPage: !!a.page && !!a.look, paperGrouped: !!(a.look.paper && a.look.paper.base) };
      }, load(f));
      t.ok(r.same, f + "：保存→読み込みで変わった");
      t.eq([r.v, r.hasPage, r.paperGrouped], [5, true, true], f + "：形式 5 の形");
    }
  } },
  { name: "v3.2 の原稿の判と添え物は「すべての丁」の置きものになる", run: async ({ p }, t) => {
    const r = await p.evaluate(async d => {
      const { IO, S, Book } = Grimoire._;
      IO.load(d, { name: "x" }); await new Promise(r => setTimeout(r, 200)); Book.layoutNow();
      return { objs: S.objs.map(o => [o.kind, o.part, o.pages, o.layer, o.from]), n: Book.n, inst: document.querySelectorAll("#objBack figure.obj").length };
    }, load("v4-privy.json"));
    t.eq(r.objs.map(o => o[2]), ["all", "all", "all"], "すべての丁");
    t.ok(r.objs.every(o => o[3] === "back"), "本文の後ろ（v3.2 と同じ重なり）");
    t.eq(r.inst, r.objs.length * r.n, "丁ごとに姿がある");
  } },
  { name: "形式 2 と 3 の原稿も開ける", run: async ({ p }, t) => {
    for(const f of ["v2-old.json", "v3-old.json"]){
      const r = await p.evaluate(async d => { const { IO, Book } = Grimoire._; IO.load(d, { name: "x" }); await new Promise(r => setTimeout(r, 120)); return { n: Book.n, text: Book.flow.textContent.length }; }, load(f));
      t.ok(r.text > 10, f + "：本文が読めた");
    }
  } },
  { name: "新しい版の原稿は開かずに知らせる", run: async ({ p }, t) => {
    const r = await p.evaluate(() => { try{ Grimoire._.IO.load({ v: 6, flow: "" }); return "loaded"; }catch(e){ return e.message; } });
    t.ok(/新しい版/.test(r), r);
  } }
];
