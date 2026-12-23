/* =========================================================
   頭書き（紋・役所名・欄・決裁欄）と脚（署名欄・切取線）
   v3.2 は枠の絵に一緒に描いていた。v4 では枠から分け、
     ・欄の文字を紙の上で打てる（値は S.head.fields / S.foot.fields）
     ・使う高さを組版が自動で空ける（bottom／top）
     ・どの丁に出すかを選べる
   ようにする。既定の文字のままなら、v3.2 と同じ絵になる。

   台帳の 1 項目：{ label, group, vertical, fields:[{ name, label, def, kind }], draw(X, F) → { o, defs, bottom|top, slots } }
     kind  text（文字だけ）／row（見出し＋書く線）／cell（升目の見出し＋値）／grid（決裁欄）
     slots 打てる所の位置（紙の座標）。{ name, part: "v"|"l", x, y, w, h, fs, anchor }
========================================================= */
import { late } from "../base/late.js";
import { clamp, rng } from "../base/util.js";
import { World } from "../doc/world.js";
import { Orn, n2 } from "./ornaments.js";
import { setThemeHook } from "./themes.js";

const Heads = (() => {
  const { T, line, circ, emblem, crown, rect, GO } = Orn.R;
  const HEAD = {}, FOOT = {};

  /* 枠と同じ測り方（余白の一番小さい所から、枠の線の位置と大きさの倍率を決める） */
  function geo(W, H, marg){
    const mm = Math.min(marg.mx, marg.mt, marg.mb);
    const f = clamp(mm * .34, 12, 34), sc = clamp(mm / 64, .55, 1.2);
    return { W, H, mm, f, sc, x0: f, y0: f, x1: W - f, y1: H - f, w: W - 2 * f, hh: H - 2 * f };
  }
  /* 欄の文字（差し込みを埋め、手で書いた値を優先） */
  function fieldsAPI(def, st){
    st = st || {};
    const vals = st.fields || {}, labels = st.labels || {}, off = st.off || {};
    const byName = Object.fromEntries((def.fields || []).map(f => [f.name, f]));
    const fill = s => World.fill(s);
    return {
      v: n => fill(vals[n] != null ? vals[n] : (byName[n] && byName[n].def) || ""),
      raw: n => (vals[n] != null ? vals[n] : null),
      label: n => fill(labels[n] != null ? labels[n] : (byName[n] && byName[n].label) || ""),
      on: n => !off[n],
      rows: kind => (def.fields || []).filter(f => f.kind === (kind || "row") && !off[f.name]),
      grid: () => {
        const g = st.grid || (byName.grid && byName.grid.cells) || [];
        return g.map(c => ({ t: fill(c.t || ""), m: c.m || "" }));
      }
    };
  }

  /* ================= 用箋（宰相府・枢密院・貴族院・諜報部・魔導院・騎士団・財務府） ================= */
  function letterhead(id, opt){
    const fields = [
      { name: "org", label: "役所の名", def: World.templatize(opt.org), kind: "text" },
      { name: "sub", label: "添え書き", def: opt.sub || "", kind: "text" }
    ];
    if(opt.box) fields.push({ name: "box", label: "区分の札", def: opt.box, kind: "text" });
    (opt.fields || []).forEach((lb, i) => fields.push({ name: "r" + (i + 1), label: lb, def: "", kind: "row" }));
    if(opt.banner) fields.push({ name: "banner", label: "上下の帯", def: opt.banner, kind: "text" });
    HEAD[id] = {
      label: opt.label, group: "用箋", vertical: false, fields, cont: true,
      draw(X, F){
        const { W, x0, y0, x1, c, sc, rubric, paper, ink } = X;
        let o = "";
        const slots = [];
        const top = y0 + 2;
        o += emblem(opt.emblem, x0 + 16 * sc, top + 15 * sc, 12 * sc, c, paper);
        const org = F.v("org");
        o += T(org, x0 + 36 * sc, top + 20 * sc, 15 * sc, c, { anchor: "start", ls: ".22em", weight: 600 });
        let boxL = x1;
        if(opt.box && F.on("box")){
          const bt = F.v("box");
          const bw = (bt.length * 13 + 18) * sc, bx = x1 - bw - 2, by = top + 4 * sc, bh = 22 * sc;
          o += `<rect x="${n2(bx)}" y="${n2(by)}" width="${n2(bw)}" height="${n2(bh)}" fill="none" stroke="${rubric}" stroke-width="1.6"/>`
            + T(bt, bx + bw / 2, by + bh * .72, 12 * sc, rubric, { weight: 700, ls: ".1em" });
          slots.push({ name: "box", x: bx, y: by, w: bw, h: bh, fs: 12 * sc, anchor: "middle" });
          boxL = bx - 6;
        }
        slots.unshift({ name: "org", x: x0 + 36 * sc, y: top + 4 * sc, w: Math.max(60, boxL - x0 - 40 * sc), h: 20 * sc, fs: 15 * sc });
        if(F.on("sub")){
          const sub = F.v("sub");
          if(sub) o += T(sub, x0 + 36 * sc, top + 33 * sc, 8.5 * sc, c, { anchor: "start", ls: ".35em", font: GO, op: .85 });
          slots.push({ name: "sub", x: x0 + 36 * sc, y: top + 25 * sc, w: Math.max(60, boxL - x0 - 40 * sc), h: 11 * sc, fs: 8.5 * sc });
        }
        const ry = top + 42 * sc;
        o += line(x0, ry, x1, ry, c, 2, .9) + line(x0, ry + 3, x1, ry + 3, c, .7, .8);
        let bottom = ry + 3;
        const rows = F.rows("row");
        rows.forEach((r, i) => {
          const y = ry + 22 * sc + i * 19 * sc;
          o += T(F.label(r.name), x0 + 4, y, 9.5 * sc, c, { anchor: "start", font: GO, ls: ".2em" }) + line(x0 + 54 * sc, y + 3 * sc, x1 - 4, y + 3 * sc, c, .6, .65);
          const v = F.v(r.name);
          if(v) o += T(v, x0 + 58 * sc, y, 10.5 * sc, ink, { anchor: "start" });
          slots.push({ name: r.name, part: "l", x: x0 + 2, y: y - 11 * sc, w: 50 * sc, h: 14 * sc, fs: 9.5 * sc });
          slots.push({ name: r.name, x: x0 + 56 * sc, y: y - 12 * sc, w: x1 - 4 - (x0 + 56 * sc), h: 15 * sc, fs: 10.5 * sc });
        });
        if(rows.length){
          const fy = ry + 22 * sc + rows.length * 19 * sc - 6 * sc;
          o += line(x0, fy, x1, fy, c, .8, .7);
          bottom = fy;
        }
        if(opt.banner && F.on("banner")){
          const s = (F.v("banner") + "　・　").repeat(6);
          o += T(s, W / 2, Math.max(9, y0 * .62), 8.5 * sc, rubric, { ls: ".18em", weight: 700 });
        }
        return { o, bottom, slots };
      }
    };
    FOOT[id] = {
      label: opt.label, group: "用箋", vertical: false,
      fields: [{ name: "foot", label: "脚の文字", def: World.templatize(opt.foot || ""), kind: "text" }].concat(opt.banner ? [{ name: "banner", label: "下の帯", def: opt.banner, kind: "text" }] : []),
      draw(X, F){
        const { W, H, x0, y0, x1, y1, c, sc, rubric } = X;
        let o = "";
        if(opt.banner && F.on("banner")){
          const s = (F.v("banner") + "　・　").repeat(6);
          o += T(s, W / 2, H - Math.max(4, y0 * .32), 8.5 * sc, rubric, { ls: ".18em", weight: 700 });
        }
        o += line(x0, y1 - 13 * sc, x1, y1 - 13 * sc, c, .6, .7);
        const ft = F.v("foot");
        if(ft) o += T(ft, W / 2, y1 - 2 * sc, 7.5 * sc, c, { ls: ".4em", op: .8 });
        return { o, top: y1 - 13 * sc, slots: [{ name: "foot", x: x0 + 20, y: y1 - 11 * sc, w: x1 - x0 - 40, h: 11 * sc, fs: 7.5 * sc, anchor: "middle" }] };
      }
    };
  }
  letterhead("memo", { label: "宰相府の用箋", emblem: "crown", org: "王国宰相府", sub: "CHANCELLERY OF THE REALM", box: "部内限り", foot: "宰相府用箋" });
  letterhead("minutes", { label: "枢密院の議事録", emblem: "pillar", org: "枢密院", sub: "議　事　録", box: "部外秘", fields: ["日　時", "場　所", "出席者"], foot: "枢密院書記局" });
  letterhead("lords", { label: "貴族院の速記録", emblem: "pillar", org: "王国議会　貴族院", sub: "HOUSE OF LORDS ・ 議事速記録", fields: ["会　期", "議　題"], foot: "貴族院書記官室" });
  letterhead("intel", { label: "諜報部の報告", emblem: "eye", org: "王国諜報部", sub: "第二課　報告", box: "極秘", banner: "極秘 ― 取扱注意 ― 複製を禁ず", foot: "諜報部用箋　閲覧後は返却のこと" });
  letterhead("mage", { label: "魔導院の研究報告", emblem: "hex", org: "宮廷魔導院", sub: "ROYAL ACADEMY OF ARCANA ・ 研究報告", box: "院内", foot: "宮廷魔導院　研究報告用紙" });
  letterhead("military", { label: "騎士団の作戦命令", emblem: "swords", org: "王国騎士団　参謀部", sub: "作　戦　命　令", box: "軍機", fields: ["発", "宛", "件名"], foot: "騎士団参謀部" });
  letterhead("treasury", { label: "財務府の用箋", emblem: "coin", org: "王国財務府", sub: "ROYAL TREASURY ・ 会計報告", box: "計算書", foot: "財務府用箋" });

  /* ================= 稟議書：右上の決裁欄、左上に文書番号と起案日 ================= */
  HEAD.ringi = {
    label: "稟議書の決裁欄", group: "書式", vertical: false, cont: true,
    fields: [
      { name: "docno", label: "文書番号", def: "宰府第　　　号", kind: "pair" },
      { name: "date", label: "起 案 日", def: "{暦}　　年　　月　　日", kind: "pair" },
      { name: "grid", label: "決裁欄", kind: "grid", cells: [{ t: "{君主}", m: "" }, { t: "{宰相}", m: "鷲" }, { t: "大臣", m: "梟" }, { t: "局長", m: "狐" }, { t: "課長", m: "鴉" }, { t: "起案", m: "鼠" }] }
    ],
    draw(X, F){
      const { x0, y0, x1, c, sc, rubric, seed, ink } = X;
      const rand = rng((seed | 0) ^ 0x5ea1);
      let o = "";
      const slots = [];
      const cells = F.on("grid") ? F.grid() : [];
      const cw = 40 * sc, lh = 14 * sc, ch = 40 * sc, n = cells.length;
      const gx = x1 - 8 - cw * n, gy = y0 + 8, lw = 18 * sc;
      if(n){
        o += `<rect x="${n2(gx - lw)}" y="${n2(gy)}" width="${n2(lw + cw * n)}" height="${n2(lh + ch)}" fill="none" stroke="${c}" stroke-width="1.2"/>`;
        o += T("決", gx - lw / 2, gy + (lh + ch) * .38, 11 * sc, c) + T("裁", gx - lw / 2, gy + (lh + ch) * .72, 11 * sc, c);
        o += line(gx, gy, gx, gy + lh + ch, c, 1) + line(gx, gy + lh, gx + cw * n, gy + lh, c, .8);
        cells.forEach((cl, i) => {
          const x = gx + cw * i;
          if(i) o += line(x, gy, x, gy + lh + ch, c, .8);
          o += T(cl.t, x + cw / 2, gy + lh * .74, 8.5 * sc, c, { font: GO });
          slots.push({ name: "grid", part: "t" + i, x, y: gy, w: cw, h: lh, fs: 8.5 * sc, anchor: "middle" });
          slots.push({ name: "grid", part: "m" + i, x, y: gy + lh, w: cw, h: ch, fs: 13 * sc, anchor: "middle" });
          if(cl.m){
            const r = 13 * sc, cx = x + cw / 2 + (rand() - .5) * 4 * sc, cy = gy + lh + ch / 2 + (rand() - .5) * 4 * sc, rot = (rand() - .5) * 24;
            o += `<g transform="rotate(${n2(rot)} ${n2(cx)} ${n2(cy)})" opacity=".85">` + circ(cx, cy, r, "none", rubric, 1.6) + T(cl.m, cx, cy + r * .42, r * 1.1, rubric, { weight: 700 }) + `</g>`;
          }
        });
      }
      const tx = x0 + 10, ty = gy + 14 * sc, lx = (n ? gx - lw : x1) - 16;
      const pair = (name, yy) => {
        if(!F.on(name)) return;
        o += T(F.label(name), tx, yy, 9.5 * sc, c, { anchor: "start", font: GO }) + T(F.v(name), tx + 52 * sc, yy, 10 * sc, F.raw(name) != null ? ink : c, { anchor: "start" }) + line(tx + 48 * sc, yy + 4 * sc, lx, yy + 4 * sc, c, .6, .7);
        slots.push({ name, part: "l", x: tx - 2, y: yy - 11 * sc, w: 46 * sc, h: 14 * sc, fs: 9.5 * sc });
        slots.push({ name, x: tx + 50 * sc, y: yy - 12 * sc, w: Math.max(40, lx - tx - 52 * sc), h: 15 * sc, fs: 10 * sc });
      };
      pair("docno", ty); pair("date", ty + 22 * sc);
      const by = (n ? gy + lh + ch : ty + 26 * sc) + 8;
      o += line(x0, by, x1, by, c, 1.4, .9) + line(x0, by + 3, x1, by + 3, c, .6, .8);
      return { o, bottom: by + 3, slots };
    }
  };

  /* ================= 魔導電信：塗りの帯と局名、発信局・受信・時刻・字数の欄 ================= */
  HEAD.telegram = {
    label: "電信の用紙", group: "書式", vertical: false, cont: false,
    fields: [
      { name: "title", label: "帯の文字", def: "王　国　魔　導　電　信", kind: "text" },
      { name: "c1", label: "発 信 局", def: "", kind: "cell" }, { name: "c2", label: "受　信", def: "", kind: "cell" },
      { name: "c3", label: "時　刻", def: "", kind: "cell" }, { name: "c4", label: "字　数", def: "", kind: "cell" }
    ],
    draw(X, F){
      const { W, x0, y0, x1, w, c, sc, paper, ink } = X;
      const bh = 28 * sc;
      let o = `<rect x="${n2(x0)}" y="${n2(y0)}" width="${n2(w)}" height="${n2(bh)}" fill="${c}"/>`;
      const bolt = (x, y, s) => `<path d="M${n2(x + 2 * s)},${n2(y - 8 * s)} L${n2(x - 4 * s)},${n2(y + 1 * s)} L${n2(x + 0.5 * s)},${n2(y + 1 * s)} L${n2(x - 2 * s)},${n2(y + 8 * s)} L${n2(x + 4 * s)},${n2(y - 1 * s)} L${n2(x - .5 * s)},${n2(y - 1 * s)} Z" fill="${paper}"/>`;
      o += bolt(x0 + 16 * sc, y0 + bh / 2, sc) + bolt(x1 - 16 * sc, y0 + bh / 2, sc);
      o += T(F.v("title"), W / 2, y0 + bh * .7, 14 * sc, paper, { weight: 700 });
      const slots = [{ name: "title", x: x0 + 34 * sc, y: y0 + 4, w: w - 68 * sc, h: bh - 8, fs: 14 * sc, anchor: "middle" }];
      const cells = F.rows("cell");
      let bottom = y0 + bh;
      if(cells.length){
        const cw = w / cells.length, ry = y0 + bh + 4, rh = 24 * sc;
        o += `<rect x="${n2(x0)}" y="${n2(ry)}" width="${n2(w)}" height="${n2(rh)}" fill="none" stroke="${c}" stroke-width="1"/>`;
        cells.forEach((cl, i) => {
          if(i) o += line(x0 + cw * i, ry, x0 + cw * i, ry + rh, c, .8);
          o += T(F.label(cl.name), x0 + cw * i + 6, ry + rh * .42, 7.5 * sc, c, { anchor: "start", font: GO });
          const v = F.v(cl.name);
          if(v) o += T(v, x0 + cw * i + cw / 2, ry + rh * .88, 9.5 * sc, ink, {});
          slots.push({ name: cl.name, part: "l", x: x0 + cw * i + 2, y: ry + 2, w: cw - 4, h: rh * .45, fs: 7.5 * sc });
          slots.push({ name: cl.name, x: x0 + cw * i + 2, y: ry + rh * .48, w: cw - 4, h: rh * .5, fs: 9.5 * sc, anchor: "middle" });
        });
        bottom = ry + rh;
      }
      return { o, bottom, slots };
    }
  };
  FOOT.tear = {
    label: "切取線", group: "書式", vertical: false,
    fields: [{ name: "label", label: "切取線の文字", def: "切 取 線", kind: "text" }],
    draw(X, F){
      const { x0, x1, y1, c, sc } = X;
      const o = `<path d="M${n2(x0)},${n2(y1)} H${n2(x1)}" stroke="${c}" stroke-width=".8" stroke-dasharray="4 3"/>` + T(F.v("label"), x0 + 2, y1 - 4, 7 * sc, c, { anchor: "start", font: GO, op: .7 });
      return { o, top: y1 - 4 - 7 * sc, slots: [{ name: "label", x: x0, y: y1 - 4 - 8 * sc, w: 90 * sc, h: 9 * sc, fs: 7 * sc }] };
    }
  };

  /* ================= 告示：塗りの帯の中の文字 ================= */
  HEAD.notice = {
    label: "告示の帯", group: "書式", vertical: false, cont: false,
    fields: [{ name: "title", label: "帯の文字", def: "{国}告示", kind: "text" }, { name: "no", label: "番号", def: "公示第　　号", kind: "text" }],
    draw(X, F){
      const { W, x0, y0, x1, w, c, sc, paper } = X;
      const bh = 26 * sc;
      let o = `<rect x="${n2(x0)}" y="${n2(y0)}" width="${n2(w)}" height="${n2(bh)}" fill="${c}"/>`;
      o += crown(W / 2, y0 + bh * .52, 9 * sc, paper);
      // v3.2 の「王　国　告　示」と同じく、字の間に全角の間を入れる
      const title = Array.from(F.v("title")).join("　");
      o += T(title, x0 + 14, y0 + bh * .68, 11 * sc, paper, { anchor: "start", weight: 700 });
      o += T(F.v("no"), x1 - 14, y0 + bh * .68, 9.5 * sc, paper, { anchor: "end" });
      return { o, bottom: y0 + bh + 6, slots: [
        { name: "title", x: x0 + 10, y: y0 + 3, w: W / 2 - x0 - 30 * sc, h: bh - 6, fs: 11 * sc },
        { name: "no", x: W / 2 + 20 * sc, y: y0 + 3, w: x1 - 14 - W / 2 - 20 * sc, h: bh - 6, fs: 9.5 * sc, anchor: "end" }] };
    }
  };

  /* ================= 条約：二人の全権の署名欄 ================= */
  FOOT.treaty = {
    label: "全権の署名欄", group: "署名", vertical: false,
    fields: [{ name: "a", label: "王 国 全 権", def: "", kind: "sign" }, { name: "b", label: "同 盟 国 全 権", def: "", kind: "sign" }],
    draw(X, F){
      const { x0, x1, y1, w, c, sc, ink } = X;
      const sy = y1 - 26 * sc, half = (w - 60) / 2;
      let o = "";
      const slots = [];
      const one = (name, la, lb) => {
        o += line(la, sy, lb, sy, c, .8) + T(F.label(name), (la + lb) / 2, sy + 12 * sc, 8.5 * sc, c, { font: GO });
        const v = F.v(name);
        if(v) o += T(v, (la + lb) / 2, sy - 5 * sc, 13 * sc, ink, { font: X.handFont || undefined });
        slots.push({ name, x: la, y: sy - 20 * sc, w: lb - la, h: 18 * sc, fs: 13 * sc, anchor: "middle" });
        slots.push({ name, part: "l", x: la, y: sy + 3 * sc, w: lb - la, h: 12 * sc, fs: 8.5 * sc, anchor: "middle" });
      };
      one("a", x0 + 20, x0 + 20 + half - 20);
      one("b", x1 - 20 - (half - 20), x1 - 20);
      return { o, top: sy - 22 * sc, slots };
    }
  };

  /* ================= 署名欄（v4）：日付・肩書き・名前 ================= */
  FOOT.sign = {
    label: "署名欄", group: "署名", vertical: false,
    fields: [{ name: "date", label: "日付", def: "{日付}", kind: "text" }, { name: "title", label: "肩書き", def: "{国}{宰相}", kind: "text" }, { name: "name", label: "名前", def: "○○", kind: "text" }],
    draw(X, F){
      const { x1, y1, c, sc, ink } = X;
      const rx = x1 - 26 * sc, ny = y1 - 20 * sc;
      let o = "";
      const slots = [];
      if(F.on("date")){ o += T(F.v("date"), rx, ny - 42 * sc, 10 * sc, ink, { anchor: "end" }); slots.push({ name: "date", x: rx - 200 * sc, y: ny - 54 * sc, w: 200 * sc, h: 14 * sc, fs: 10 * sc, anchor: "end" }); }
      if(F.on("title")){ o += T(F.v("title"), rx - 120 * sc, ny - 2 * sc, 11 * sc, ink, { anchor: "end", ls: ".1em" }); slots.push({ name: "title", x: rx - 330 * sc, y: ny - 16 * sc, w: 210 * sc, h: 16 * sc, fs: 11 * sc, anchor: "end" }); }
      o += T(F.v("name"), rx, ny, 17 * sc, ink, { anchor: "end", font: X.handFont || undefined, ls: ".08em" });
      o += line(rx - 112 * sc, ny + 6 * sc, rx + 4 * sc, ny + 6 * sc, c, .7, .7);
      slots.push({ name: "name", x: rx - 112 * sc, y: ny - 20 * sc, w: 116 * sc, h: 24 * sc, fs: 17 * sc, anchor: "end" });
      return { o, top: ny - (F.on("date") ? 58 : 26) * sc, slots };
    }
  };

  /* ================= 2 丁目からの「続きの頭」：役所の名と文書番号を 1 行で ================= */
  function contHead(X, F, def){
    const { x0, y0, x1, c, sc } = X;
    const org = F.v("org") || (def && def.label) || "";
    const no = F.v("docno");
    let o = T(org, x0 + 4, y0 + 14 * sc, 10 * sc, c, { anchor: "start", ls: ".18em", weight: 600 });
    if(no) o += T(no, x1 - 4, y0 + 14 * sc, 9 * sc, c, { anchor: "end" });
    o += line(x0, y0 + 20 * sc, x1, y0 + 20 * sc, c, .8, .75);
    return { o, bottom: y0 + 20 * sc, slots: [] };
  }

  /* ---------------------------------------------------------
     描く：SVG と、使う高さ・打てる所
  --------------------------------------------------------- */
  function ctxFor(X, marg){
    const G = geo(X.w, X.h, marg || { mx: X.mx, mt: X.mt, mb: X.mb });
    return Object.assign(G, { c: X.frameC, paper: (X.paper || {}).base || "#e7dab9", accent: X.accent || X.frameC, rubric: X.rubric || X.frameC, ink: X.ink || X.frameC, seed: X.seed || 1,
      handFont: X.handFont || "" });
  }
  function svgOf(o, defs, W, H){
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${defs ? "<defs>" + defs + "</defs>" : ""}${o}</svg>`;
  }
  function render(table, st, X, cont){
    const id = st && st.id;
    const def = id && table[id];
    if(!def) return null;
    const C = ctxFor(X);
    const F = fieldsAPI(def, st);
    let r;
    try{ r = cont ? contHead(C, F, def) : def.draw(C, F); }
    catch(e){ console.warn("頭書き", id, e); return null; }
    return { svg: svgOf(r.o, r.defs, X.w, X.h), bottom: r.bottom, top: r.top, slots: r.slots || [], geo: C };
  }
  const head = (X, cont) => render(HEAD, X.head, X, cont);
  const foot = X => render(FOOT, X.foot, X, false);

  /* v3.2 の枠を、枠・頭書き・脚に分ける表 */
  const SPLIT = {
    memo: ["none", "memo", "memo"], minutes: ["none", "minutes", "minutes"], lords: ["none", "lords", "lords"], intel: ["none", "intel", "intel"],
    mage: ["none", "mage", "mage"], military: ["none", "military", "military"], treasury: ["none", "treasury", "treasury"],
    ringi: ["ringiRule", "ringi", null], telegram: ["none", "telegram", "tear"], notice: ["noticeFrame", "notice", null], treaty: ["treatyFrame", null, "treaty"]
  };
  function split(frame){ const s = SPLIT[frame]; return s ? { frame: s[0], head: s[1], foot: s[2] } : { frame, head: null, foot: null }; }

  /* 棚と説明書のための一覧 */
  const list = kind => Object.keys(kind === "foot" ? FOOT : HEAD).map(id => Object.assign({ id }, (kind === "foot" ? FOOT : HEAD)[id]));
  return { HEAD, FOOT, geo, head, foot, split, SPLIT, list, fieldsAPI, ctxFor };
})();

/* 分けたあとの枠（v3.2 の枠から頭書き・脚を除いたもの） */
(() => {
  const { rect, line, T, GO } = Orn.R;
  const FR = Orn.FRAMES;
  FR.ringiRule = X => ({ o: rect(X.x0, X.y0, X.w, X.hh, X.c, 1, .75) });
  FR.noticeFrame = X => {
    const { x0, y0, w, hh, c, sc } = X;
    const bh = 26 * sc;
    return { o: rect(x0, y0, w, hh, c, 3, .95) + rect(x0 + 6, y0 + bh + 6, w - 12, hh - bh - 12, c, .8, .8) };
  };
  FR.treatyFrame = X => {
    // 条約の枠から、下の署名欄（脚）を除いたもの
    const full = FR.treaty(X);
    const { x0, x1, y1, w, c, sc } = X;
    const sy = y1 - 26 * sc, half = (w - 60) / 2;
    const sig = line(x0 + 20, sy, x0 + 20 + half - 20, sy, c, .8) + T("王 国 全 権", x0 + 20 + (half - 20) / 2, sy + 12 * sc, 8.5 * sc, c, { font: GO })
      + line(x1 - 20 - (half - 20), sy, x1 - 20, sy, c, .8) + T("同 盟 国 全 権", x1 - 20 - (half - 20) / 2, sy + 12 * sc, 8.5 * sc, c, { font: GO });
    return { o: full.o.replace(sig, ""), defs: full.defs };
  };
})();

/* 装丁を当てたとき：v3.2 の枠を、枠・頭書き・脚に分ける。
   「文字組みも着せ替える」のときは、頭書きのある 1 丁目の本文の始まりを v3.2 と同じ高さに保ちながら、
   2 丁目からは頭書きの分を詰める（上の余白を左右・下と同じにして、頭書きの分は詰め物で空ける） */
/* 枠を選ぶ（装丁を当てる・枠の棚から選ぶ）：v3.2 の用箋などの枠は、枠・頭書き・脚に分ける。
   withType（「文字組みも着せ替える」）のときは、頭書きのある 1 丁目の本文の始まりを v3.2 と同じ高さに保ちながら、
   2 丁目からは頭書きの分を詰める（上の余白を左右・下と同じにして、頭書きの分は詰め物で空ける） */
Heads.choose = (X, frameId, withType) => {
  const sp = Heads.split(frameId);
  const prevH = X.head, prevF = X.foot;
  X.frame = sp.frame;
  X.framePages = "all";
  const carry = (prev, id, table) => {
    if(!prev || !prev.fields || !table[id]) return {};
    const names = new Set((table[id].fields || []).map(f => f.name));
    const out = {};
    for(const k of Object.keys(prev.fields)) if(names.has(k)) out[k] = prev.fields[k];
    return out;
  };
  const legacy = X.autoInset === false;
  X.head = sp.head ? { id: sp.head, pages: legacy ? "all" : "first", cont: false, fields: carry(prevH, sp.head, Heads.HEAD) } : null;
  X.foot = sp.foot ? { id: sp.foot, pages: legacy ? "all" : "last", fields: carry(prevF, sp.foot, Heads.FOOT) } : null;
  if(X.head && !legacy && withType){
    const r = Heads.head(X);
    if(r && r.bottom != null){
      X.head.gap = Math.round((X.mt - r.bottom) * 100) / 100;
      // 罫線など本文の行に合わせて描く紙は、どの丁も同じ所から始めたいので詰めない
      if(!late.Book.recipeNeedsGeo(X.paper || {})) X.mt = Math.min(X.mt, Math.max(Math.min(X.mx, X.mb), 0));
    }
  }
  if(X.foot && !legacy && withType){
    const r = Heads.foot(X);
    if(r && r.top != null) X.foot.gap = Math.max(4, Math.round((r.top - (X.h - X.mb)) * 100) / 100);
  }
  return X;
};
setThemeHook((X, t, withType) => Heads.choose(X, X.frame, withType));

export { Heads };
