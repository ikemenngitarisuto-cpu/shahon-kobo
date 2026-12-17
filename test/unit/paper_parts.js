// 紙の台帳：v3.2 の平らな設定 ⇄ 4 つの組 が、全装丁・全色違いで元に戻ること
module.exports = { name: "全装丁×全色違いの紙の設定が行き来で変わらない", run: async ({ p }, t) => {
  const r = await p.evaluate(() => {
    const { THEMES, PaperParts, S } = Grimoire._;
    const bad = [], etc = [];
    let n = 0;
    const eq = (a, b) => JSON.stringify(Object.keys(a).sort().map(k => [k, a[k]])) === JSON.stringify(Object.keys(b).sort().map(k => [k, b[k]]));
    for(const th of THEMES) for(const w of waysOf(th)){
      const X = themeIntoS(th, true, JSON.parse(JSON.stringify(S)), w[0]);
      const g = PaperParts.toGroups(X.paper);
      if(!eq(X.paper, PaperParts.fromGroups(g))) bad.push(th.id + "/" + w[0]);
      if(g.etc) etc.push(th.id + ":" + Object.keys(g.etc).join(","));
      n++;
    }
    return { bad, etc, n };
  });
  t.eq(r.bad, [], "戻らなかった装丁");
  t.eq(r.etc, [], "台帳にない紙の項目");
  t.ok(r.n > 400, "装丁×色違いの数 " + r.n);
} };
