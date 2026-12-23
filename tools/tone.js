/* 紙の色を 4.2 に寄せる表（src/render/tones.ts）を作り直す。
   109 種の白紙を 4.2 の描き方と 5 の描き方で描き、まん中の色の中央値を比べる。
   使い方： node tools/build.js && node tools/tone.js   （Chrome 157 以降か、WebGL2 の使える Chromium） */
const fs = require("fs"), path = require("path"), puppeteer = require("puppeteer-core");
const root = path.resolve(__dirname, ".."), PULL = .72, out = path.join(root, "src/render/tones.ts");
(async () => {
  const br = await puppeteer.launch({ headless: true, executablePath: process.env.CHROME || "/usr/bin/google-chrome", protocolTimeout: 1800000, args: ["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  const p = await br.newPage(); await p.setViewport({ width: 1300, height: 900 }); p.on("pageerror", e => console.log("ERR", e.message));
  await p.goto("file://" + path.join(root, "dist/shahon.html")); await new Promise(r => setTimeout(r, 900));
  const res = await p.evaluate(async () => {
    const I = Grimoire._, { S, Book, IO, Gallery, THEMES, Export, Live, paintPage } = I, lin = v => { v /= 255; return v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); };
    await Live.first;
    const med = c => { const w = c.width, h = c.height, d = c.getContext("2d").getImageData(w * .14 | 0, h * .14 | 0, w * .72 | 0, h * .72 | 0).data, o = [[], [], []]; for(let i = 0; i < d.length; i += 4) if(d[i + 3] > 250) for(let k = 0; k < 3; k++) o[k].push(d[i + k]); return o.map(a => { a.sort((x, y) => x - y); const q = a.slice(a.length * .25 | 0, Math.max(1, a.length * .75 | 0)); return q.reduce((s, v) => s + lin(v), 0) / q.length; }); };
    const old = async () => { const svg = await Export.svgForPage(0, .5, "paper"), im = new Image(); im.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg); await im.decode(); const c = document.createElement("canvas"); c.width = S.w * .5; c.height = S.h * .5; c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); return c; };
    const rows = [];
    for(const t of THEMES){
      IO.newDoc(); Gallery.apply(t.id, true, "", 1); S.frame = "none"; S.head = S.foot = null; S.objs = []; if(S.prog) S.prog = null; Book.applyStyle(); Book.layoutNow();
      const a = med(await old()), b = med(await paintPage(0, .5, { layer: "paper" })); rows.push([t.id, S.paper.base || "#e7dab9", a.map((v, k) => v / Math.max(b[k], 1e-4)), a, b]);
    }
    return rows;
  });
  await br.close();
  const again = process.argv.includes("--check"), cur = again ? {} : null; void cur;
  const r3 = v => Math.round(v * 1000) / 1000, clampT = v => Math.min(1.7, Math.max(.5, v));
  if(again){ const off = res.map(r => [r[0], Math.max(...r[2].map(v => Math.abs(Math.log2(v))))]).sort((a, b) => b[1] - a[1]); console.log("4.2 との色の差（明るさの段。1 で 2 倍）：まん中 " + r3(off[off.length >> 1][1]) + "　大きい順 " + off.slice(0, 12).map(x => x[0] + " " + r3(x[1])).join("、")); return; }
  const head = fs.readFileSync(out, "utf8").split("export const TONES")[0];
  fs.writeFileSync(out, head + "export const TONES: Record<string, [string, number, number, number]> = {\n" + res.map(r => `  ${r[0]}: ["${r[1]}", ${r[2].map(v => r3(clampT(Math.pow(v, PULL)))).join(", ")}]`).join(",\n") + "\n};\n");
  console.log("書きました：" + res.length + " 種");
})();
