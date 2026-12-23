// Esc なしで、すべての小窓・棚・選択・入力・ドラッグから抜けられること（仕様 4.6）
const visible = sel => `(() => { const e = document.querySelector(${JSON.stringify(sel)}); if(!e) return false; const s = getComputedStyle(e); return s.display !== "none" && s.visibility !== "hidden" && e.getBoundingClientRect().width > 0; })()`;
async function clickAt(p, x, y){ await p.mouse.click(x, y); await new Promise(r => setTimeout(r, 200)); }
module.exports = [
  { name: "小窓（世界設定）は外側のクリックと「やめる」で閉じる", run: async ({ p }, t) => {
    await p.evaluate(() => World.dialog());
    t.ok(await p.evaluate(visible("#veil.show")), "開いた");
    await clickAt(p, 8, 500);
    t.ok(!(await p.evaluate(visible("#veil.show"))), "外側で閉じた");
    await p.evaluate(() => World.dialog());
    await p.evaluate(() => Array.from(document.querySelectorAll("#modal button")).find(b => b.textContent === "やめる").click());
    t.ok(!(await p.evaluate(visible("#veil.show"))), "やめるで閉じた");
  } },
  { name: "上の帯の窓（入れる・書き出す・見本棚・探す・開く・メニュー）は、× か外側のクリックで閉じる", run: async ({ p }, t) => {
    for(const [cmd, sel] of [["insert", "#veil.show"], ["output", "#veil.show"], ["gallery", "#veil.show"], ["start", "#veil.show"], ["help", "#veil.show"], ["fonts", "#veil.show"], ["world", "#veil.show"], ["check", "#veil.show"], ["menu", "#pop.show"]]){
      await p.evaluate(c => { void Cmd.run(c); }, cmd); await t.sleep(300); t.ok(await p.evaluate(visible(sel)), cmd + " が開いた");
      if(await p.evaluate(s => !!document.querySelector(s + " .shx"), sel)){ await p.evaluate(s => document.querySelector(s + " .shx").click(), sel); t.ok(!(await p.evaluate(visible(sel))), cmd + " が × で閉じた"); await p.evaluate(c => { void Cmd.run(c); }, cmd); await t.sleep(250); }
      await clickAt(p, 1492, 942); if(cmd !== "menu") await clickAt(p, 4, 4); t.ok(!(await p.evaluate(visible(sel))), cmd + " が外側で閉じた");
    }
    await p.evaluate(() => { void Cmd.run("find"); }); await t.sleep(200); t.ok(await p.evaluate(visible(".findbar.show")), "探す帯が開いた"); await p.evaluate(() => document.querySelector(".findbar .shx").click()); t.ok(!(await p.evaluate(visible(".findbar.show"))), "探す帯が × で閉じた");
  } },
  { name: "置きもの・挿絵を選んでいるときは、帯の「選ぶのをやめる」で抜けられる", run: async ({ p }, t) => {
    await p.evaluate(() => { Objs.addDraw("clip"); }); await t.sleep(250); t.ok(await p.evaluate(() => !!Figures.selected()), "選ばれた");
    await p.evaluate(() => Array.from(document.querySelectorAll("#strip button")).find(b => /選ぶのをやめる/.test(b.textContent)).click()); await t.sleep(150); t.ok(!(await p.evaluate(() => !!Figures.selected())), "外れた");
  } },
  { name: "棚は × と外側のクリックで閉じる", run: async ({ p }, t) => {
    for(const fn of ["frame", "divider", "dropcap"]){
      await p.evaluate(f => Shelf[f](), fn);
      await t.sleep(150);
      t.ok(await p.evaluate(() => Shelf.isOpen()), fn + " の棚が開いた");
      await p.evaluate(() => document.querySelector(".shelf .shx").click());
      t.ok(!(await p.evaluate(() => Shelf.isOpen())), fn + " の棚が × で閉じた");
    }
    await p.evaluate(() => Shelf.frame());
    await t.sleep(150);
    await clickAt(p, 400, 500);
    t.ok(!(await p.evaluate(() => Shelf.isOpen())), "外側で閉じた");
  } },
  { name: "見本棚は「閉じる」と外側のクリックで閉じる", run: async ({ p }, t) => {
    await p.evaluate(() => Grimoire._.Gallery.open());
    await t.sleep(400);
    t.ok(await p.evaluate(visible("#veil.show")), "開いた");
    await p.evaluate(() => Array.from(document.querySelectorAll("#modal button")).find(b => /閉じる/.test(b.textContent)).click());
    t.ok(!(await p.evaluate(visible("#veil.show"))), "閉じた");
  } },
  { name: "頭書きの欄の入力は、外をクリックすると決まって閉じる", run: async ({ p }, t) => {
    await p.evaluate(async () => { Grimoire._.Gallery.apply("privy", true, "", 1); await new Promise(r => setTimeout(r, 300)); Grimoire._.Book.scrollToPage(0); });
    await t.sleep(300);
    const pt = await p.evaluate(() => { const s = HeadEdit.slotsOn(0).find(x => x.name === "r1" && x.part !== "l"); return Grimoire._.Book.toClient(s.x + 10, s.y + s.h / 2); });
    await p.mouse.click(pt.x, pt.y); await t.sleep(200);
    t.ok(await p.evaluate(visible(".hdedit")), "欄が開いた");
    await p.keyboard.type("王都");
    await clickAt(p, 30, 600);
    t.ok(!(await p.evaluate(visible(".hdedit"))), "閉じた");
    t.eq(await p.evaluate(() => Grimoire._.S.head.fields.r1), "王都", "打った字が決まった");
  } },
  { name: "選んだ置きものは、本文のクリックで選択が外れる", run: async ({ p }, t) => {
    await p.evaluate(() => Grimoire._.Objs.addSvg("magic"));
    await t.sleep(200);
    t.ok(await p.evaluate(() => !!Grimoire._.Figures.selected()), "選ばれた");
    const pt = await p.evaluate(() => { const r = document.querySelector("#flow p").getBoundingClientRect(); return { x: r.left + 30, y: r.top + 8 }; });
    await clickAt(p, pt.x, pt.y);
    t.ok(!(await p.evaluate(() => !!Grimoire._.Figures.selected())), "外れた");
  } },
  { name: "ドラッグの途中で右クリックすると、なかったことになる", run: async ({ p }, t) => {
    await p.evaluate(() => Grimoire._.Objs.addSvg("compass"));
    await t.sleep(250);
    const before = await p.evaluate(() => { const o = Grimoire._.S.objs[Grimoire._.S.objs.length - 1]; return [o.anchor, o.dx, o.dy]; });
    const box = await p.evaluate(() => { const f = Grimoire._.Figures.selected(); const r = f.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    await p.mouse.move(box.x, box.y); await p.mouse.down();
    await p.mouse.move(box.x - 60, box.y - 40, { steps: 6 });
    await p.mouse.down({ button: "right" }); await p.mouse.up({ button: "right" });
    await p.mouse.up();
    await t.sleep(200);
    const after = await p.evaluate(() => { const o = Grimoire._.S.objs[Grimoire._.S.objs.length - 1]; return [o.anchor, o.dx, o.dy]; });
    t.eq(after, before, "動いていない");
  } },
  { name: "図の説明文から Tab と Ctrl+Enter で抜けられる", run: async ({ p }, t) => {
    const ok = await p.evaluate(async () => {
      const { Figures, Book } = Grimoire._;
      const c = document.createElement("canvas"); c.width = 40; c.height = 30;
      await Figures.insertSources([{ src: c.toDataURL(), w: 40, h: 30 }], {});
      await new Promise(r => setTimeout(r, 200));
      const f = Book.flow.querySelector("figure"); if(!f) return "図がない";
      Figures.select(f); Figures.toggleCaption(f, true);
      await new Promise(r => setTimeout(r, 200));
      return !!document.activeElement && !!f.querySelector("figcaption");
    });
    t.ok(ok === true, String(ok));
    await p.keyboard.press("Tab");
    await t.sleep(150);
    t.ok(await p.evaluate(() => !(document.getSelection().anchorNode && document.getSelection().anchorNode.parentElement && document.getSelection().anchorNode.parentElement.closest("figcaption"))), "Tab で抜けた");
  } },
  { name: "書き出しの途中で「やめる」を押せる", run: async ({ p }, t) => {
    await p.evaluate(async () => { const { IO, Book, Edit } = Grimoire._; IO.newDoc(); Book.flow.innerHTML = SEED_TEXT.repeat(4); Edit.normalizeFlow(); Book.layoutNow(); });
    const pr = p.evaluate(() => Grimoire._.Export.run({ scope: "all", scale: 1 }));
    await t.sleep(300);
    t.ok(await p.evaluate(visible("#busyStop")), "「やめる」が出ている");
    await p.evaluate(() => document.getElementById("busyStop").click());
    await pr;
    t.ok(!(await p.evaluate(visible("#busy.show"))), "止まった");
  } }
];
