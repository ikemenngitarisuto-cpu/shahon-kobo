// v4.2.1：書きかけが消えないこと（窓を閉じる・新しく・名前のない原稿どうし）と、fonts フォルダの字体が書き出しにも出ること
const { spawn } = require("child_process");
const path = require("path"), fs = require("fs"), readline = require("readline");
async function start(p, t, before){
  const py = spawn("python3", [path.join(__dirname, "..", "launcher", "serve.py")], { stdio: ["pipe", "pipe", "inherit"] });
  const rl = readline.createInterface({ input: py.stdout });
  const lines = []; rl.on("line", l => lines.push(JSON.parse(l)));
  for(let i = 0; i < 100 && !lines.length; i++) await t.sleep(50);
  const info = lines.shift();
  if(before) before(info);
  await p.goto(info.url, { waitUntil: "load" });
  await p.waitForFunction(() => /ランチャー接続中/.test(document.body.textContent), { timeout: 8000 });
  await t.sleep(700);
  await p.evaluate(() => { if(document.querySelector(".start")) Grimoire._.UI.closeSheet(); });
  const auto = path.join(info.dir, "data", "autosave");
  const inAuto = s => fs.readdirSync(auto).filter(f => f.endsWith(".json") && fs.readFileSync(path.join(auto, f), "utf8").includes(s));
  return { py, info, inAuto, auto };
}
const write = (p, text, name) => p.evaluate((text, name) => {
  const { IO, Book, Edit } = Grimoire._;
  IO.newDoc(); if(name) Grimoire.setDocName(name);
  Book.flow.innerHTML = "<p>" + text + "</p>"; Edit.normalizeFlow(); Grimoire._.Bus.emit("dirty");
}, text, name || "");
module.exports = [
  { name: "手が止まって数秒で自動保存に残る。「新しく」で閉じた原稿は「開く」の下書きから戻せる", wait: 0, run: async ({ p }, t) => {
    const L = await start(p, t);
    try{
      await write(p, "一つ目の物語。");
      t.eq(L.inAuto("一つ目の物語").length, 0, "直した直後はまだ残していない");
      await t.sleep(4200);
      t.eq(L.inAuto("一つ目の物語").length, 1, "4 秒後には残っている（2 分を待たない）");
      // 打ち続けていても 15 秒ごとに残る
      await p.evaluate(() => { const e = document.createElement("p"); e.id = "tt"; e.textContent = "打ち続け"; Grimoire._.Book.flow.appendChild(e); window.__k = setInterval(() => { document.getElementById("tt").textContent += "あ"; }, 500); });
      await t.sleep(16500);
      t.eq(L.inAuto("打ち続けああああ").length, 1, "手を止めなくても残っている");
      await p.evaluate(() => clearInterval(window.__k)); await t.sleep(300);
      // すぐに「新しく」：残してから閉じる
      await write(p, "二つ目の物語。");
      await p.evaluate(() => { document.querySelector('[data-cmd="new"]').click(); }); await t.sleep(300);
      t.ok(await p.evaluate(() => /自動保存に残します/.test(document.querySelector("#modal").textContent)), "残すことを伝えている");
      await p.evaluate(() => document.getElementById("cfYes").click()); await t.sleep(700);
      t.eq(L.inAuto("二つ目の物語").length, 1, "閉じる前に残した");
      t.eq(L.inAuto("一つ目の物語").length, 1, "前の名前のない原稿も、そのまま残っている");
      // 開く → 下書き
      await p.evaluate(() => Grimoire._.IO.open()); await t.sleep(600);
      const rows = await p.evaluate(() => Array.from(document.querySelectorAll(".msrow b")).map(b => b.textContent));
      t.ok(rows.some(r => /二つ目の物語/.test(r)) && rows.some(r => /一つ目の物語/.test(r)), "下書きが、書き出しの文で並ぶ: " + rows.join("／"));
      await p.evaluate(() => { Array.from(document.querySelectorAll(".msrow")).find(r => /一つ目の物語/.test(r.textContent)).click(); }); await t.sleep(700);
      t.ok(await p.evaluate(() => Grimoire._.Book.flow.textContent.includes("一つ目の物語")), "下書きが開いた");
      // 名前を付けて保存すると、下書きは片づく
      await p.evaluate(() => { Grimoire.setDocName("一話"); return Grimoire._.IO.save(false); }); await t.sleep(700);
      t.ok(fs.readFileSync(path.join(L.info.dir, "原稿", "一話.json"), "utf8").includes("一つ目の物語"), "原稿フォルダに保存");
      t.eq(L.inAuto("一つ目の物語").length, 0, "保存した下書きは片づく");
      t.eq(L.inAuto("二つ目の物語").length, 1, "ほかの下書きは残る");
    } finally { L.py.kill(); }
  } },
  { name: "保存しないまま閉じた原稿を「開く」から開くと、続きがあることを知らせる", wait: 0, run: async ({ p }, t) => {
    const L = await start(p, t);
    try{
      const open = async () => { await p.evaluate(() => Grimoire._.IO.open()); await t.sleep(500); await p.evaluate(() => { Array.from(document.querySelectorAll(".msrow")).find(r => /続きもの/.test(r.textContent)).click(); }); await t.sleep(700); };
      const text = () => p.evaluate(() => Grimoire._.Book.flow.textContent);
      await write(p, "保存した所。", "続きもの"); await p.evaluate(() => Grimoire._.IO.save(false)); await t.sleep(500);
      await p.evaluate(() => { const e = document.createElement("p"); e.textContent = "そのあとの続き。"; Grimoire._.Book.flow.appendChild(e); }); await t.sleep(200);
      await p.evaluate(() => Grimoire._.IO.autosave()); await t.sleep(300);
      const f = path.join(L.auto, "続きもの.json"), later = Date.now() / 1000 + 60; fs.utimesSync(f, later, later);
      await p.evaluate(() => Grimoire._.IO.newDoc());
      await open();
      t.ok(!/そのあとの続き/.test(await text()), "まず保存した所が開く");
      t.ok(await p.evaluate(() => /保存していない続き/.test(document.querySelector("#modal").textContent)), "続きがあると知らせる");
      await p.evaluate(() => document.getElementById("cfYes").click()); await t.sleep(600);
      t.ok(/そのあとの続き/.test(await text()), "続きから開いた");
      // 「保存した所から」を選ぶと、続きは控えへ移る（消さない）
      await p.evaluate(() => Grimoire._.IO.newDoc()); await open();
      await p.evaluate(() => document.getElementById("cfNo").click()); await t.sleep(500);
      t.eq(L.inAuto("そのあとの続き").length, 0, "自動保存からは片づく");
      const bak = path.join(L.info.dir, "data", "backup");
      t.ok(fs.readdirSync(bak).some(n => n.startsWith("続きもの-") && fs.readFileSync(path.join(bak, n), "utf8").includes("そのあとの続き")), "控えに残っている");
    } finally { L.py.kill(); }
  } },
  { name: "絵の入った原稿（64KB より大きい）を、直してすぐ閉じても残る", wait: 0, run: async ({ p, br }, t) => {
    const q = await br.newPage(); let asked = 0;
    await q.setViewport({ width: 1500, height: 950 });
    q.on("dialog", async d => { asked++; await t.sleep(400); await d.accept().catch(() => {}); });
    const L = await start(q, t);
    try{
      await write(q, "重い原稿。", "重い原稿");
      await q.evaluate(async () => {
        const c = document.createElement("canvas"); c.width = c.height = 500; const g = c.getContext("2d"), d = g.createImageData(500, 500);
        for(let i = 0; i < d.data.length; i++) d.data[i] = i % 4 === 3 ? 255 : Math.random() * 256;
        g.putImageData(d, 0, 0); await Grimoire.insertImage(c.toDataURL("image/jpeg", .8), {});
        await Grimoire._.IO.autosave(); Grimoire._.Book.scrollToPage(0);
      });
      await t.sleep(500);
      await q.bringToFront();
      const bb = await (await q.$("#flow p")).boundingBox();
      await q.mouse.click(bb.x + 30, bb.y + 8); await q.keyboard.type("closing line"); await t.sleep(500);
      t.ok(await q.evaluate(() => Grimoire._.Book.flow.textContent.includes("closing line")), "打った字が紙に入っている");
      t.ok(await q.evaluate(() => Grimoire._.IO.pendingAutosave()), "まだ残していない変更がある");
      await q.close({ runBeforeUnload: true }); await t.sleep(1500);
      t.eq(asked, 1, "閉じる前に尋ねている（その間に届く）");
      t.eq(L.inAuto("closing line").length, 1, "閉じぎわの変更が残っている");
      t.eq(fs.readdirSync(L.auto).filter(f => !f.endsWith(".json")).length, 0, "書きかけのファイルが残っていない");
    } finally { L.py.kill(); }
  } },
  { name: "fonts フォルダの字体が書き出した絵にも出る。足りない字体は点検が知らせる", wait: 0, run: async ({ p }, t) => {
    const L = await start(p, t, info => fs.copyFileSync(path.join(__dirname, "..", "fixtures", "shikaku.ttf"), path.join(info.dir, "fonts", "shikaku.ttf")));
    try{
      const r = await p.evaluate(async () => {
        const { S, Book, Edit, IO, Export } = Grimoire._;
        const dark = async () => { const c = await Export.renderPage(0, { scale: 1 }); const d = c.getContext("2d").getImageData(60, 60, c.width - 120, 300).data; let n = 0; for(let i = 0; i < d.length; i += 4) if(d[i] + d[i + 1] + d[i + 2] < 270) n++; return n; };
        IO.newDoc(); Book.flow.innerHTML = "<p>灰の書第七の月、塩の港に霧が降りた。</p>"; Edit.normalizeFlow();
        S.fs = 26; S.jp = "serif"; Book.applyStyle(); Book.layoutNow(); const plain = await dark();
        S.jp = '"Shikaku Shiken",serif'; Book.applyStyle(); Book.layoutNow(); const box = await dark();
        const ok = Export.preflight().filter(x => /入っていません/.test(x) && /Shikaku/.test(x)).length;
        S.jp = '"どこにもない字体",serif'; const ng = Export.preflight().filter(x => /どこにもない字体/.test(x)).length;
        return { plain, box, ok, ng };
      });
      t.ok(r.box > r.plain * 3 && r.box > 5000, "四角の字体で書き出されている " + JSON.stringify(r));
      t.eq(r.ok, 0, "ある字体では知らせない"); t.eq(r.ng, 1, "ない字体は知らせる");
    } finally { L.py.kill(); }
  } }
];
