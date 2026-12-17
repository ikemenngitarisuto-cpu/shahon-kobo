// ランチャーから開いたとき：本体に取り込んだ連携がつながり、保存は原稿フォルダへ、落としたファイルは開く
const { spawn } = require("child_process");
const path = require("path"), fs = require("fs"), readline = require("readline");
module.exports = { name: "ランチャーとつながる（保存・落としたファイル・字体）", wait: 0, run: async ({ p }, t) => {
  const py = spawn("python3", [path.join(__dirname, "..", "launcher", "serve.py")], { stdio: ["pipe", "pipe", "inherit"] });
  const rl = readline.createInterface({ input: py.stdout });
  const lines = [];
  rl.on("line", l => lines.push(JSON.parse(l)));
  const next = async () => { for(let i = 0; i < 100 && !lines.length; i++) await t.sleep(50); return lines.shift(); };
  try{
    const info = await next();
    await p.goto(info.url, { waitUntil: "load" });
    await t.sleep(1500);
    await p.evaluate(() => { const b = document.getElementById("cfNo"); if(b) b.click(); });
    t.ok(await p.evaluate(() => /ランチャー接続中/.test(document.body.textContent)), "状態の帯に「ランチャー接続中」");
    // 保存：名前を聞かれたら答える
    await p.evaluate(() => { Grimoire.setDocName("試しの書"); });
    await p.keyboard.down("Control"); await p.keyboard.press("s"); await p.keyboard.up("Control");
    await t.sleep(800);
    const f = path.join(info.dir, "原稿", "試しの書.json");
    t.ok(fs.existsSync(f), "原稿フォルダに保存された");
    t.eq(JSON.parse(fs.readFileSync(f, "utf8")).v, 5, "形式 5");
    // 落としたファイル：.md を渡すと開いている窓が受け取る
    const md = path.join(info.dir, "下書き.md");
    fs.writeFileSync(md, "# 王令\n\n本文の一行目。\n");
    py.stdin.write(JSON.stringify({ push: [md] }) + "\n");
    await next();
    await t.sleep(1200);
    const got = await p.evaluate(() => Grimoire._.Book.flow.textContent);
    t.ok(/本文の一行目/.test(got) || /王令/.test(got), "流し込まれた: " + got.slice(0, 40));
  } finally { py.kill(); }
} };
