// 作業が消えないこと：1 手ごとにファイルへ残す仕組みを、本物の裏方とつないで確かめる
"use strict";
const fs = require("fs"), path = require("path"); const { openApp, close, serve, sleep } = require("../lib/browser"), { plain } = require("../lib/kiroku");
const docs = srv => fs.readdirSync(srv.docs).filter(f => /\.(shahon|json)$/.test(f)).sort(), read = (srv, n) => fs.readFileSync(path.join(srv.docs, n), "utf8");
/* いちばん新しい原稿ファイルを読み解いた本文 */
const now = srv => { const f = docs(srv).filter(f => f.endsWith(".shahon")); if(!f.length) return ""; f.sort((a, b) => fs.statSync(path.join(srv.docs, b)).mtimeMs - fs.statSync(path.join(srv.docs, a)).mtimeMs); try{ return plain(path.join(srv.docs, f[0])); }catch(e){ return ""; } };
/* 本文の終わりに打つ */
async function type(p, s){ await p.evaluate(() => { const l = Book.flow.lastElementChild; Edit.caretAt(l, l.textContent.length, false); Book.flow.focus(); }); await p.keyboard.type(s); }
const until = async (f, ms = 6000) => { const t = Date.now(); for(;;){ const v = await f(); if(v) return v; if(Date.now() - t > ms) return v; await sleep(60); } };
const kept = p => p.evaluate(() => document.querySelector("#kept").textContent), text = p => p.evaluate(() => Book.flow.textContent), sheet = p => p.evaluate(() => UI.isOpen() ? document.querySelector("#modal").textContent : "");
const press = (p, t) => p.evaluate(t => { const b = Array.from(document.querySelectorAll("#modal button, #pop button")).find(b => b.textContent.trim() === t || b.textContent.trim().startsWith(t)); if(!b) throw new Error("ボタンが無い：" + t); b.click(); }, t);
const settle = p => p.evaluate(() => { Hist.commit(); return Keep.settled(); });
const noise = n => { const c = document.createElement("canvas"); c.width = c.height = n; const g = c.getContext("2d"), d = g.createImageData(n, n); for(let i = 0; i < d.data.length; i++) d.data[i] = i % 4 === 3 ? 255 : Math.random() * 256; g.putImageData(d, 0, 0); return c.toDataURL("image/jpeg", .9); };

module.exports = [
  { name: "開いただけではファイルを作らない。1 字打つと、すぐファイルに残る", server: true, run: async ({ p, srv }, t) => {
    t.eq(docs(srv), [], "何も無い"); t.ok(/まだ書いていません|書くと残ります/.test(await kept(p)), "表示 " + await kept(p));
    const t0 = Date.now(); await type(p, "kiri"); await until(() => now(srv).includes("kiri")); const ms = Date.now() - t0;
    t.eq(docs(srv).length, 1, "1 つできた"); t.ok(/^名前のない原稿 /.test(docs(srv)[0]), docs(srv)[0]); t.ok(ms < 2500, "打ち始めて " + ms + " ミリ秒"); await until(async () => /残しました/.test(await kept(p))); t.ok(/\d\d:\d\d 残しました/.test(await kept(p)), await kept(p));
  } },
  { name: "打った直後に窓を閉じても残る。開き直すと、閉じる前の手に戻れる", server: true, run: async ({ br, srv, p }, t) => {
    await type(p, "hajime"); await until(() => docs(srv).length); await settle(p); await sleep(800); await type(p, "SAIGO"); await p.close({ runBeforeUnload: true }); await until(() => now(srv).includes("SAIGO"), 3000);
    t.ok(now(srv).includes("SAIGO"), "閉じぎわの字が残っている"); const name = docs(srv)[0].replace(".shahon", "");
    const a = await openApp({ browser: br, server: srv }); await a.p.evaluate(n => IO.openDoc(n, ".shahon"), name); t.ok((await text(a.p)).endsWith("hajimeSAIGO"), "開いた"); await a.p.evaluate(() => Hist.undo()); await sleep(100); t.ok((await text(a.p)).endsWith("hajime"), "閉じる前の手へ戻れた " + (await text(a.p)).slice(-20)); await a.p.evaluate(() => Hist.redo()); t.ok((await text(a.p)).endsWith("SAIGO")); await close(a);
  } },
  { name: "停電（裏方もブラウザもいきなり止まる）でも、直前に打った分まで残る", server: true, run: async (app, t) => {
    const { br, p } = app; let srv = app.srv; await type(p, "teiden mae"); await until(() => now(srv).includes("teiden mae"), 3000); await srv.kill(); await close(app); const f = docs(srv)[0]; t.ok(now(srv).includes("teiden mae"), "残っている");
    fs.appendFileSync(path.join(srv.docs, f), '{"k":"op","n":999,"set":[["1",3,"","とち'); srv = app.srv = await serve(srv.dir); const a = await openApp({ browser: br, server: srv }); await a.p.evaluate(n => IO.openDoc(n, ".shahon"), f.replace(".shahon", "")); t.ok((await text(a.p)).endsWith("teiden mae"), "途中で切れた行があっても開く"); await type(a.p, " tsuzuki"); await until(() => now(srv).includes("tsuzuki")); t.ok(read(srv, f).split("\n").filter(Boolean).every(l => { try{ JSON.parse(l); return true; }catch(e){ return false; } }), "どの行も読める"); await close(a);
  } },
  { name: "裏方が応答しない間は「残せていません」と赤で出て、戻ると全部残る", server: true, run: async ({ p, srv }, t) => {
    await type(p, "mae"); await settle(p); srv.p.kill("SIGSTOP"); await type(p, " tomatta"); await until(async () => /残せていません|残しています/.test(await kept(p)), 5000); const a = await kept(p); await type(p, " ato"); srv.p.kill("SIGCONT"); await settle(p); await until(async () => /残しました/.test(await kept(p)), 9000);
    t.ok(/残し/.test(a), a); t.ok(now(srv).includes("ato"), "ためた分も書かれた"); const n = read(srv, docs(srv)[0]).trim().split("\n").map(l => JSON.parse(l).n).filter(Boolean); t.eq(n, n.slice().sort((x, y) => x - y), "番号の順"); t.eq(new Set(n).size, n.length, "重なりが無い");
  } },
  { name: "裏方が落ちたまま打ち続け、窓を閉じても、次に開いたときに書き足される", server: true, allowErrors: true, run: async (app, t) => {
    const { br, p } = app; let srv = app.srv; await type(p, "mae"); await settle(p); const f = docs(srv)[0]; await srv.kill(); await type(p, " ochita ato"); await until(async () => /残せていません/.test(await kept(p)), 7000); t.ok(/残せていません/.test(await kept(p)), await kept(p)); t.ok(await p.evaluate(() => document.querySelector("#kept").classList.contains("bad")), "赤"); await sleep(600);
    // 同じ番号で立て直す（ブラウザの中に置いた分は、同じアドレスでないと見えない）
    await p.close(); srv = app.srv = await serve(srv.dir, srv.port); const a = await openApp({ browser: br, server: srv }); await until(() => now(srv).includes("ochita"), 4000); t.ok(now(srv).includes("ochita"), "書き足された"); await close(a);
  } },
  { name: "黒い窓（裏方）だけが閉じても、もう一度起動すれば、同じ窓のまま続きから書ける", server: true, allowErrors: true, run: async (app, t) => {
    const { p } = app; let srv = app.srv; await type(p, "mae"); await settle(p); const f = docs(srv)[0]; await srv.kill(); await until(async () => /残せない状態/.test(await kept(p)), 6000); t.ok(/残せない状態/.test(await kept(p)), "打つ前から分かる：" + await kept(p)); t.ok(await p.evaluate(() => /起動\.bat をもう一度/.test(document.querySelector("#toast, .toast")?.textContent || document.body.innerText)), "どうすればよいかが出る");
    await type(p, " aida"); await until(async () => /残せていません/.test(await kept(p)), 5000); t.ok(/残せていません/.test(await kept(p)), await kept(p)); await p.evaluate(() => { void Cmd.run("keptInfo"); }); t.ok(/起動\.bat を、もう一度開いてください/.test(await sheet(p)), "案内"); await p.evaluate(() => UI.closeSheet());
    srv = app.srv = await serve(srv.dir, srv.port); await until(async () => /残しました/.test(await kept(p)), 9000); t.ok(/残しました/.test(await kept(p)), await kept(p)); t.eq(docs(srv), [f], "原稿は 1 つのまま"); t.ok(now(srv).endsWith("mae aida"), "止まっていた間の分も残る"); t.eq(await p.evaluate(() => Ura.down), false, "つながっている");
    await type(p, " ato"); await settle(p); t.ok(now(srv).endsWith("mae aida ato"), "続きも残る"); const n = read(srv, f).trim().split("\n").map(l => JSON.parse(l).n); t.eq(n, n.map((_, i) => n[0] + i), "行の番号が続いている");
    for(let i = 0; i < 3; i++) await p.evaluate(() => Hist.undo()); await settle(p); t.ok(!(await text(p)).includes("mae"), "止まる前の手まで戻せる"); for(let i = 0; i < 3; i++) await p.evaluate(() => Hist.redo()); await settle(p); t.ok(now(srv).endsWith("mae aida ato"), "やり直せる");
    const g = path.join(srv.dir, "渡す.txt"); fs.writeFileSync(g, "落とした文"); await srv.ask({ push: [g] }); await until(async () => /渡す|落とした/.test(await sheet(p) + await text(p)), 5000); t.ok(/渡す|落とした/.test(await sheet(p) + await text(p)), "起動.bat へ落としたファイルも、この窓に届く");
  } },
  { name: "つなぎ直すまでの間に、ほかの所で書き換わっていた原稿は、上書きせずに聞く", server: true, allowErrors: true, run: async (app, t) => {
    const { p } = app; let srv = app.srv; await type(p, "mae"); await settle(p); const f = docs(srv)[0]; await srv.kill(); await type(p, " kochira"); await sleep(400); const n = Math.max(...read(srv, f).trim().split("\n").map(l => JSON.parse(l).n)); fs.appendFileSync(path.join(srv.docs, f), JSON.stringify({ k: "memo", n: n + 1, t: "よそ" }) + "\n"); const was = read(srv, f);
    srv = app.srv = await serve(srv.dir, srv.port); await until(async () => /どちらを使うか/.test(await sheet(p)), 9000); t.ok(/どちらを使うか/.test(await sheet(p)), "聞く"); t.eq(read(srv, f), was, "上書きしていない"); await press(p, "この窓の分を、別の原稿として残す"); await until(() => docs(srv).length === 2); t.ok(now(srv).endsWith("mae kochira"), "この窓の分も残る");
  } },
  { name: "残せないまま窓を閉じようとすると、閉じてよいか聞く", server: true, allowErrors: true, run: async (app, t) => {
    const { p, srv } = app; await type(p, "mae"); await settle(p); await srv.kill(); await type(p, " nokoranai"); await until(async () => /残せていません/.test(await kept(p)), 7000); await p.mouse.click(700, 500); p.close({ runBeforeUnload: true }).catch(() => {}); await until(() => app.dialogs.length, 4000); t.eq(app.dialogs[0], "beforeunload", "聞く");
  } },
  { name: "窓の中に置いておいた分を拾い直すとき、行を取りこぼさない。別の続きがあれば、別の原稿にする", server: true, run: async (app, t) => {
    const { p, br, srv } = app; for(const s of ["ichi", " ni", " san", " yon"]){ await type(p, s); await settle(p); } const f = docs(srv)[0], name = f.replace(".shahon", ""), L = read(srv, f).trimEnd().split("\n"), num = l => JSON.parse(l).n, file = path.join(srv.docs, f), put = l => fs.writeFileSync(file, l.join("\n") + "\n"), k = L.length;
    const again = async (from, prev, mine) => { const q = await openApp({ browser: br, server: srv, beforeLoad: q => q.evaluateOnNewDocument(() => { window.__noKami = true; }) }); await q.p.evaluate(r => IDB.set("nokori", r), { name, from: num(from), prev, text: mine.join("\n") + "\n" }); await q.p.evaluate(() => { window.__r = Keep.recover(); return window.__r; }); const r = await q.p.evaluate(() => window.__r), left = await q.p.evaluate(() => IDB.get("nokori")); await close(q); return [r, left]; };
    put(L.slice(0, k - 1)); let [r, left] = await again(L[k - 2], L[k - 3], L.slice(k - 2)); t.eq([r, left ?? null], [name, null], "途中まで書けていた"); t.eq(read(srv, f), L.join("\n") + "\n", "足りない行だけが足される");
    [r, left] = await again(L[k - 2], L[k - 3], L.slice(k - 2)); t.eq([r, left ?? null], ["", null], "全部書けていたら、何もしない"); t.eq(read(srv, f), L.join("\n") + "\n", "同じまま");
    const X = JSON.stringify({ k: "memo", n: num(L[k - 2]), t: "別の続き" }); put([...L.slice(0, k - 2), X]); [r, left] = await again(L[k - 2], L[k - 3], L.slice(k - 2)); t.ok(/残せなかった続き/.test(r) && !left, "別の原稿：" + r); t.ok(read(srv, f).endsWith(X + "\n"), "元の原稿は、そのまま"); t.ok(plain(path.join(srv.docs, r + ".shahon")).endsWith("ichi ni san yon"), "置いてあった分も残る");
    put(L.slice(0, k - 3)); [r, left] = await again(L[k - 2], L[k - 3], L.slice(k - 2)); t.ok(r === "" && left, "間が抜けているときは、捨てずに置いたまま");
  } },
  { name: "名前を付ける・変える。同じ名前があれば断る", server: true, run: async ({ p, srv }, t) => {
    const put = async s => { await p.evaluate(() => { const i = document.querySelector("#docName"); i.focus(); i.select(); }); await p.keyboard.type(s); await p.keyboard.press("Enter"); await sleep(500); };
    await type(p, "a"); await settle(p); await put("灰の書"); t.eq(docs(srv), ["灰の書.shahon"], "ファイルの名前も変わる"); await type(p, "tsuzuki"); await settle(p); t.ok(now(srv).includes("tsuzuki"), "そのまま書き続ける");
    fs.writeFileSync(path.join(srv.docs, "先客.shahon"), '{"k":"base","v":6}\n'); await put("先客"); t.ok(docs(srv).includes("灰の書.shahon"), "変えない"); t.eq(read(srv, "先客.shahon"), '{"k":"base","v":6}\n', "先にある原稿は無事"); t.eq(await p.evaluate(() => document.querySelector("#docName").value), "灰の書", "欄も戻る");
    t.ok(/灰の書 — 写本工房/.test(await p.title()), await p.title());
  } },
  { name: "Ctrl+S で控えを取り、控えから開くと別の原稿になる（今の原稿は変わらない）", server: true, run: async ({ p, srv }, t) => {
    await type(p, "ICHI"); await settle(p); await p.evaluate(() => IO.rename("控えの試験")); await p.evaluate(() => { document.activeElement.blur(); Book.flow.focus(); }); await p.keyboard.down("Control"); await p.keyboard.press("s"); await p.keyboard.up("Control"); await sleep(600);
    const bak = path.join(srv.docs, "控え", "控えの試験"); t.eq(fs.readdirSync(bak).length, 1, "控えができた"); await type(p, " NI"); await settle(p); const now = read(srv, "控えの試験.shahon");
    await p.evaluate(() => Start.backups("控えの試験")); await sleep(300); await p.evaluate(() => document.querySelector("#modal .mi").click()); await sleep(800); if(await sheet(p)) { await press(p, "開く"); await sleep(800); }
    const s = await text(p); t.ok(s.endsWith("ICHI"), "控えの姿 " + s.slice(-12)); t.eq(read(srv, "控えの試験.shahon"), now, "今の原稿は変わらない"); await type(p, " SAN"); await settle(p); t.eq(read(srv, "控えの試験.shahon"), now, "直しても、今の原稿は変わらない"); t.ok(docs(srv).length === 2, docs(srv).join());
  } },
  { name: "前の版の .json：開いただけでは何も作らない。直すと .shahon になり、元の .json はそのまま", server: true, before: s => { fs.copyFileSync(path.join(__dirname, "..", "fixtures", "v4-privy.json"), path.join(s.docs, "前の原稿.json")); }, run: async ({ p, srv }, t) => {
    const a = read(srv, "前の原稿.json"); await p.evaluate(() => IO.openDoc("前の原稿", ".json")); await sleep(900); t.eq(docs(srv), ["前の原稿.json"], "開いただけ"); t.eq(await p.evaluate(() => document.querySelector("#docName").value), "前の原稿"); await type(p, "naoshi"); await settle(p); t.ok(docs(srv).some(f => /^前の原稿.*\.shahon$/.test(f)), docs(srv).join()); t.eq(read(srv, "前の原稿.json"), a, "元の .json は変わらない");
    await p.evaluate(() => Hist.undo()); t.ok(!(await text(p)).includes("naoshi"), "戻せる");
  } },
  { name: "ほかの所で書き換わった原稿は、上書きせずに聞く", server: true, run: async ({ p, srv }, t) => {
    await type(p, "kochira"); await settle(p); const f = path.join(srv.docs, docs(srv)[0]); await sleep(30); fs.appendFileSync(f, JSON.stringify({ k: "op", n: 900, note: "yoso" }) + "\n"); const before = fs.readFileSync(f, "utf8"); await type(p, " tsuzuki"); await until(() => sheet(p), 5000);
    const s = await sheet(p); t.ok(/書き換わ|ほかの/.test(s), "聞いている：" + s.slice(0, 120)); t.eq(fs.readFileSync(f, "utf8"), before, "上書きしていない"); t.log(s);
  } },
  { name: "起動.bat へ落としたファイル：絵は紙へ、文章は流し込み、原稿は開く", server: true, run: async ({ p, srv }, t) => {
    const d = fs.mkdtempSync("/tmp/otoshi"); fs.writeFileSync(path.join(d, "文.txt"), "# 題\n霧の町。"); fs.copyFileSync(path.join(__dirname, "..", "fixtures", "v4-parchment.json"), path.join(d, "見本.json")); fs.writeFileSync(path.join(d, "絵.jpg"), Buffer.from((await p.evaluate(noise, 40)).split(",")[1], "base64"));
    await srv.ask({ push: [path.join(d, "絵.jpg")] }); await until(() => p.evaluate(() => document.querySelectorAll(".flow figure, .pg-free figure:not(.obj)").length)); t.eq(await p.evaluate(() => document.querySelectorAll(".flow figure, .pg-free figure:not(.obj)").length), 1, "絵が入った");
    await srv.ask({ push: [path.join(d, "文.txt")] }); await sleep(700); if(await sheet(p)){ t.log(await sheet(p)); await p.evaluate(() => document.querySelector("#modal .primary").click()); await sleep(600); } t.ok((await text(p)).includes("霧の町"), "文章が入った " + (await text(p)).slice(0, 60));
    await srv.ask({ push: [path.join(d, "見本.json")] }); await until(() => sheet(p), 3000); if(await sheet(p)) await p.evaluate(() => document.querySelector("#modal .primary").click()); await until(async () => !(await text(p)).includes("霧の町"), 4000); t.ok(!(await text(p)).includes("霧の町"), "原稿が開いた"); fs.rmSync(d, { recursive: true });
  } },
  { name: "大きな絵を貼った直後に閉じると、送り終わるまで待つ問いが出て、残る", server: true, run: async ({ p, srv }, t) => {
    await type(p, "omoi"); await settle(p); await p.bringToFront(); const bb = await (await p.$("#flow p")).boundingBox(); await p.mouse.click(bb.x + 30, bb.y + 8); const asks = []; p.on("dialog", d => asks.push(d.type()));
    srv.p.kill("SIGSTOP"); await p.evaluate(async src => { await Grimoire.insertImage(src, {}); Hist.commit(); }, await p.evaluate(noise, 500)); const cl = p.close({ runBeforeUnload: true }); await sleep(700); srv.p.kill("SIGCONT"); await cl; await until(() => read(srv, docs(srv)[0]).includes('"k":"img"'), 6000); t.eq(asks, ["beforeunload"], "閉じる前に問う"); t.ok(read(srv, docs(srv)[0]).includes('"k":"img"'), "絵が残っている");
  } },
  { name: "一覧から消すと「消した原稿」へ移り、戻せる", server: true, run: async ({ p, srv }, t) => {
    await type(p, "kesu"); await settle(p); await p.evaluate(() => IO.rename("消す原稿")); await p.evaluate(() => IO.newDoc()); await p.evaluate(() => Start.show({ tab: "docs" })); await sleep(300);
    await p.evaluate(() => document.querySelector(".stc .more").click()); await sleep(150); await p.evaluate(() => Array.from(document.querySelectorAll("#pop .mi")).find(b => /消す/.test(b.textContent)).click()); await sleep(200); await p.evaluate(() => document.getElementById("cfYes").click()); await sleep(600); t.eq(docs(srv), [], "一覧から消えた"); t.eq(fs.readdirSync(path.join(srv.docs, "控え", "消した原稿")).length, 1, "消した原稿にある");
    await p.evaluate(() => { Array.from(document.querySelectorAll(".start .tabs button")).find(b => /消した原稿/.test(b.textContent)).click(); document.querySelector(".stc .go").click(); }); await sleep(600); t.eq(docs(srv), ["消す原稿.shahon"], "戻った");
  } },
  { name: "自分で残した文例は、裏方のファイルに残り、開く画面から始められて、消せる", server: true, run: async ({ p, srv }, t) => {
    await p.evaluate(() => { IO.newDoc(); Book.flow.innerHTML = "<p>わたしの型</p>"; Edit.normalizeFlow(); void Start.saveAsBunrei(); }); await until(() => p.evaluate(() => UI.isOpen())); await p.evaluate(() => { document.querySelector("#askIn").value = "型その一"; document.querySelector("#askOk").click(); }); const f = path.join(srv.dir, "data", "bunrei.json"); await until(() => fs.existsSync(f)); t.eq(JSON.parse(fs.readFileSync(f, "utf8")).map(x => x.label), ["型その一"]);
    await p.evaluate(() => { IO.newDoc(); Book.flow.innerHTML = "<p>別</p>"; void Start.show({ tab: "rei" }); }); await until(() => p.evaluate(() => document.querySelector(".start .stc .more"))); await p.evaluate(() => Array.from(document.querySelectorAll(".start .stc")).find(c => /型その一/.test(c.textContent)).querySelector(".go").click()); await until(async () => /わたしの型/.test(await text(p))); t.ok(/わたしの型/.test(await text(p)), "文例から始められる");
    await p.evaluate(() => { void Start.show({ tab: "rei" }); }); await until(() => p.evaluate(() => document.querySelector(".start .stc .more"))); await p.evaluate(() => document.querySelector(".start .stc .more").click()); await press(p, "この文例を消す"); await until(() => p.evaluate(() => document.getElementById("cfYes"))); await p.evaluate(() => document.getElementById("cfYes").click()); await until(() => !JSON.parse(fs.readFileSync(f, "utf8")).length); t.eq(JSON.parse(fs.readFileSync(f, "utf8")), [], "消えた");
  } },
  { name: "読み直しても（F5）つながったまま。合言葉はアドレスに残らない", server: true, run: async ({ p, srv }, t) => {
    t.ok(!(await p.url()).includes(srv.token), "アドレス " + await p.url()); await p.reload({ waitUntil: "load" }); await p.waitForFunction(() => window.__booted); t.ok(await p.evaluate(() => Grimoire._.Ura.on), "つながっている"); t.ok(await p.evaluate(() => Grimoire._.Ura.call("list").then(r => r.ok)), "頼める");
  } },
  { name: "書き出した絵が「書き出し」のフォルダに出る。PNG に余計な情報が無い", server: true, run: async ({ p, srv }, t) => {
    await p.evaluate(async () => { IO.newDoc(); await Export.run({ scope: "current", scale: 1, format: "png" }); }); const dir = path.join(srv.dir, "書き出し"), fold = fs.readdirSync(dir); t.eq(fold.length, 1, "フォルダが 1 つ"); const fs1 = fs.readdirSync(path.join(dir, fold[0])); t.eq(fs1.length, 1); const b = fs.readFileSync(path.join(dir, fold[0], fs1[0])); const kinds = []; let i = 8; while(i < b.length){ const n = b.readUInt32BE(i); kinds.push(b.toString("latin1", i + 4, i + 8)); i += 12 + n; } t.eq([...new Set(kinds)].filter(k => !/^(IHDR|IDAT|IEND|sRGB|gAMA|cHRM|pHYs|iCCP|PLTE|tRNS)$/.test(k)), [], "PNG の中の札 " + kinds.join());
  } },
  { name: "fonts フォルダの字体が、画面にも書き出した絵にも出る", server: true, before: s => { fs.mkdirSync(path.join(s.dir, "fonts"), { recursive: true }); fs.copyFileSync(path.join(__dirname, "..", "fixtures", "shikaku.ttf"), path.join(s.dir, "fonts", "shikaku.ttf")); }, run: async ({ p }, t) => {
    const r = await p.evaluate(async () => { const dark = async () => { const c = await Export.renderPage(0, { scale: 1 }), d = c.getContext("2d").getImageData(60, 60, c.width - 120, 300).data; let n = 0; for(let i = 0; i < d.length; i += 4) if(d[i] + d[i + 1] + d[i + 2] < 270) n++; return n; }; IO.newDoc(); Book.flow.innerHTML = "<p>灰の書第七の月、塩の港に霧が降りた。</p>"; Edit.normalizeFlow(); S.fs = 26; S.jp = "serif"; Book.applyStyle(); Book.layoutNow(); const plain = await dark(); S.jp = '"Shikaku Shiken",serif'; Book.applyStyle(); Book.layoutNow(); return { plain, box: await dark() }; });
    t.ok(r.box > r.plain * 3 && r.box > 5000, JSON.stringify(r));
  } }
];
