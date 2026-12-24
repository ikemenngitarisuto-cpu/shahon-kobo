/* =========================================================
   飾り（王宮と官庁）：布告・勅許状・稟議・用箋・証書・条約・綴り・告示・証券・
   法廷・紋章・勲章・電信の枠と、王冠・月桂樹・三重罫・切り取り線などの飾り罫
========================================================= */
import { clamp, esc, mix, rgba, rng } from "../base/util.js";
import { Orn, n2 } from "./ornaments.js";

(() => {
  const { rect, dia, star4, star5, leafShape, scroll, goldDefs } = Orn.H;
  const FR = Orn.FRAMES, DV = Orn.DIVIDERS;
  const TAU = Math.PI * 2;
  const MIN = '"Yu Mincho","游明朝","Shippori Mincho B1","Noto Serif CJK JP",serif';
  const GO = '"Yu Gothic","游ゴシック","Noto Sans CJK JP",sans-serif';
  const SER = '"Cinzel","Trajan Pro","Palatino Linotype","Noto Serif CJK JP",serif';
  const line = (x1, y1, x2, y2, c, sw, op) => `<path d="M${n2(x1)},${n2(y1)} L${n2(x2)},${n2(y2)}" stroke="${c}" stroke-width="${sw || 1}" stroke-linecap="round" opacity="${op == null ? 1 : op}"/>`;
  const circ = (x, y, r, fill, st, sw, op) => `<circle cx="${n2(x)}" cy="${n2(y)}" r="${n2(r)}" fill="${fill || "none"}"${st ? ` stroke="${st}" stroke-width="${sw || 1}"` : ""} opacity="${op == null ? 1 : op}"/>`;
  const T = (s, x, y, size, fill, o) => {
    o = o || {};
    return `<text x="${n2(x)}" y="${n2(y)}" font-family='${o.font || MIN}' font-size="${n2(size)}" fill="${fill}" text-anchor="${o.anchor || "middle"}"`
      + (o.ls ? ` letter-spacing="${o.ls}"` : "") + (o.weight ? ` font-weight="${o.weight}"` : "") + (o.op != null ? ` opacity="${o.op}"` : "") + `>${esc(s)}</text>`;
  };
  function waveD(ax, ay, bx, by, amp, per, ph){
    const L = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / L, uy = (by - ay) / L, px = -uy, py = ux;
    let d = "";
    for(let t = 0; t <= L + .01; t += 2){
      const s = Math.sin(t / per * Math.PI + ph) * amp;
      d += (t ? "L" : "M") + n2(ax + ux * t + px * s) + "," + n2(ay + uy * t + py * s);
    }
    return d;
  }
  /* 王冠（中心 cx,cy、幅 2r） */
  const crown = (cx, cy, r, c, op) =>
    `<path d="M${n2(cx - r * .9)},${n2(cy + r * .28)} L${n2(cx - r)},${n2(cy - r * .42)} L${n2(cx - r * .52)},${n2(cy - r * .02)} L${n2(cx)},${n2(cy - r * .58)} L${n2(cx + r * .52)},${n2(cy - r * .02)} L${n2(cx + r)},${n2(cy - r * .42)} L${n2(cx + r * .9)},${n2(cy + r * .28)} Z M${n2(cx - r * .9)},${n2(cy + r * .34)} h${n2(r * 1.8)} v${n2(r * .22)} h${n2(-r * 1.8)} Z" fill="${c}" opacity="${op == null ? 1 : op}"/>`
    + [[-r, -.42], [0, -.58], [r, -.42]].map(([dx, dy]) => circ(cx + dx, cy + dy * r - r * .06, r * .1, c, null, 0, op)).join("");
  /* 盾 */
  const shield = (cx, cy, s, fill, st, sw) =>
    `<path d="M${n2(cx - 16 * s)},${n2(cy - 18 * s)} H${n2(cx + 16 * s)} V${n2(cy - 2 * s)} C${n2(cx + 16 * s)},${n2(cy + 14 * s)} ${n2(cx + 4 * s)},${n2(cy + 22 * s)} ${n2(cx)},${n2(cy + 24 * s)} C${n2(cx - 4 * s)},${n2(cy + 22 * s)} ${n2(cx - 16 * s)},${n2(cy + 14 * s)} ${n2(cx - 16 * s)},${n2(cy - 2 * s)} Z" fill="${fill}" stroke="${st}" stroke-width="${sw || 1.4}"/>`;
  /* 月桂樹の枝（円の片側を下から上へ。sd=1 で左、-1 で右） */
  const laurel = (cx, cy, R, sd, c, n) => {
    let d = "", lv = "";
    for(let i = 0; i <= n; i++){
      const th = Math.PI / 2 + sd * (.3 + i / n * 1.85), x = cx + Math.cos(th) * R, y = cy + Math.sin(th) * R;
      d += (i ? "L" : "M") + n2(x) + "," + n2(y);
      if(i){ const tg = th + sd * Math.PI / 2; lv += leafShape(x, y, tg - .62, R * .3, c, .85) + leafShape(x, y, tg + .62, R * .3, c, .85); }
    }
    return `<path d="${d}" fill="none" stroke="${c}" stroke-width="1"/>` + lv;
  };
  /* 小さな紋（用箋の頭に置く） */
  const emblem = (kind, cx, cy, r, c, paper) => {
    switch(kind){
      case "eye":
        return `<path d="M${n2(cx - r)},${n2(cy)} Q${n2(cx)},${n2(cy - r * .9)} ${n2(cx + r)},${n2(cy)} Q${n2(cx)},${n2(cy + r * .9)} ${n2(cx - r)},${n2(cy)} Z" fill="none" stroke="${c}" stroke-width="1.4"/>`
          + circ(cx, cy, r * .36, c) + circ(cx - r * .1, cy - r * .1, r * .1, paper)
          + `<path d="M${n2(cx - r * 1.15)},${n2(cy + r * .95)} L${n2(cx)},${n2(cy - r * 1.25)} L${n2(cx + r * 1.15)},${n2(cy + r * .95)} Z" fill="none" stroke="${c}" stroke-width="1"/>`;
      case "hex": {
        let t1 = "", t2 = "";
        for(let i = 0; i < 3; i++){ const a = -Math.PI / 2 + i * TAU / 3; t1 += (i ? "L" : "M") + n2(cx + Math.cos(a) * r * .85) + "," + n2(cy + Math.sin(a) * r * .85); }
        for(let i = 0; i < 3; i++){ const a = Math.PI / 2 + i * TAU / 3; t2 += (i ? "L" : "M") + n2(cx + Math.cos(a) * r * .85) + "," + n2(cy + Math.sin(a) * r * .85); }
        return circ(cx, cy, r, "none", c, 1.4) + `<path d="${t1}Z${t2}Z" fill="none" stroke="${c}" stroke-width="1.1"/>` + circ(cx, cy, r * .16, c);
      }
      case "swords":
        return [1, -1].map(sd => `<g transform="rotate(${sd * 40} ${n2(cx)} ${n2(cy)})"><path d="M${n2(cx)},${n2(cy - r * 1.1)} L${n2(cx + r * .1)},${n2(cy + r * .5)} L${n2(cx - r * .1)},${n2(cy + r * .5)} Z" fill="${c}"/>`
          + line(cx - r * .32, cy + r * .5, cx + r * .32, cy + r * .5, c, 1.6) + line(cx, cy + r * .5, cx, cy + r * .9, c, 2) + circ(cx, cy + r * 1, r * .1, c) + `</g>`).join("");
      case "coin":
        return circ(cx, cy, r, "none", c, 1.6) + circ(cx, cy, r * .82, "none", c, .7) + crown(cx, cy + r * .08, r * .5, c);
      case "pillar":
        return `<path d="M${n2(cx - r)},${n2(cy - r * .45)} L${n2(cx)},${n2(cy - r * 1.05)} L${n2(cx + r)},${n2(cy - r * .45)} Z" fill="none" stroke="${c}" stroke-width="1.2"/>`
          + [-.62, -.2, .2, .62].map(dx => line(cx + dx * r, cy - r * .32, cx + dx * r, cy + r * .72, c, 1.5)).join("") + line(cx - r * 1.05, cy + r * .82, cx + r * 1.05, cy + r * .82, c, 1.6);
      case "scales":
        return line(cx, cy - r, cx, cy + r * .9, c, 1.4) + line(cx - r * .9, cy - r * .62, cx + r * .9, cy - r * .62, c, 1.4)
          + [-1, 1].map(sd => line(cx + sd * r * .9, cy - r * .62, cx + sd * r * .62, cy + r * .1, c, .7) + line(cx + sd * r * .9, cy - r * .62, cx + sd * r * 1.18, cy + r * .1, c, .7)
            + `<path d="M${n2(cx + sd * r * .58)},${n2(cy + r * .1)} Q${n2(cx + sd * r * .9)},${n2(cy + r * .45)} ${n2(cx + sd * r * 1.22)},${n2(cy + r * .1)} Z" fill="${c}"/>`).join("")
          + line(cx - r * .45, cy + r * .9, cx + r * .45, cy + r * .9, c, 1.6) + circ(cx, cy - r * 1.02, r * .1, c);
      default:
        return crown(cx, cy, r, c);
    }
  };
  const rosette = (x, y, r, c, paper) => {
    let s = circ(x, y, r, paper, c, 1.2);
    for(let i = 0; i < 8; i++){ const a = i / 8 * TAU; s += circ(x + Math.cos(a) * r * .45, y + Math.sin(a) * r * .45, r * .45, "none", c, .5, .8); }
    return s + circ(x, y, r * .16, c);
  };
  const serial = seed => String(100000 + (Math.abs(seed | 0) % 900000)).padStart(7, "0");

  /* =========================================================
     枠
  ========================================================= */

  /* 王の布告：太い二重罫、四隅の花形、上に月桂樹と王冠を戴いた盾 */
  FR.decree = X => {
    const { W, x0, y0, x1, y1, w, hh, c, sc, paper, accent } = X;
    let o = rect(x0, y0, w, hh, c, 3.2, .95) + rect(x0 + 6, y0 + 6, w - 12, hh - 12, c, 1, .85);
    const ros = (x, y) => circ(x, y, 9 * sc, paper, c, 1.4) + [0, 1, 2, 3].map(i => dia(x + Math.cos(i * Math.PI / 2) * 4.4 * sc, y + Math.sin(i * Math.PI / 2) * 4.4 * sc, 2.8 * sc, c, .9)).join("") + circ(x, y, 1.6 * sc, c);
    o += ros(x0, y0) + ros(x1, y0) + ros(x0, y1) + ros(x1, y1);
    const cy = y0 + 26 * sc, lc = mix(accent, c, .35);
    o += `<ellipse cx="${n2(W / 2)}" cy="${n2(cy)}" rx="${n2(54 * sc)}" ry="${n2(40 * sc)}" fill="${paper}"/>`;
    o += laurel(W / 2, cy + 2 * sc, 34 * sc, 1, lc, 8) + laurel(W / 2, cy + 2 * sc, 34 * sc, -1, lc, 8);
    o += shield(W / 2, cy + 6 * sc, .95 * sc, rgba(c, .1), c, 1.6);
    o += `<path d="M${n2(W / 2)},${n2(cy - 10 * sc)} V${n2(cy + 26 * sc)} M${n2(W / 2 - 15 * sc)},${n2(cy + 2 * sc)} H${n2(W / 2 + 15 * sc)}" stroke="${c}" stroke-width="${n2(2.2 * sc)}" opacity=".8"/>`;
    o += crown(W / 2, cy - 22 * sc, 14 * sc, c);
    o += `<ellipse cx="${n2(W / 2)}" cy="${n2(y1)}" rx="${n2(16 * sc)}" ry="${n2(9 * sc)}" fill="${paper}"/>` + crown(W / 2, y1 + 1 * sc, 8 * sc, c);
    o += dia(x0, (y0 + y1) / 2, 5, c) + dia(x1, (y0 + y1) / 2, 5, c);
    return { o };
  };

  /* 勅許状：金の太枠、四隅の唐草、上に大きな王冠と月桂樹 */
  FR.charter = X => {
    const { W, H, x0, y0, x1, y1, w, hh, c, sc, paper } = X;
    const defs = goldDefs("ch", c), G = "url(#ch)";
    let o = rect(x0, y0, w, hh, G, 3.4, 1) + rect(x0 + 7, y0 + 7, w - 14, hh - 14, G, 1, .9) + rect(x0 - 4, y0 - 4, w + 8, hh + 8, G, .7, .7);
    o += X.corners(scroll(G, 1.5));
    const cy = y0 + 4 * sc;
    o += `<ellipse cx="${n2(W / 2)}" cy="${n2(cy)}" rx="${n2(60 * sc)}" ry="${n2(22 * sc)}" fill="${paper}"/>`;
    o += laurel(W / 2, cy + 22 * sc, 44 * sc, 1, G, 6).replace(/opacity=".85"/g, 'opacity=".95"') + laurel(W / 2, cy + 22 * sc, 44 * sc, -1, G, 6);
    o += crown(W / 2, cy - 2 * sc, 22 * sc, G);
    for(const y of [H * .38, H * .62]) o += dia(x0, y, 5, G, 1) + dia(x1, y, 5, G, 1);
    o += star4(W / 2, y1, 8 * sc, G, 1);
    return { o, defs };
  };

  /* 稟議書：右上の決裁欄に朱の印、左上に文書番号と起案日 */
  FR.ringi = X => {
    const { x0, y0, x1, w, hh, c, sc, rubric, seed } = X;
    const rand = rng((seed | 0) ^ 0x5ea1);
    let o = rect(x0, y0, w, hh, c, 1, .75);
    const labels = ["国王", "宰相", "大臣", "局長", "課長", "起案"], marks = ["", "鷲", "梟", "狐", "鴉", "鼠"];
    const cw = 40 * sc, lh = 14 * sc, ch = 40 * sc, n = labels.length;
    const gx = x1 - 8 - cw * n, gy = y0 + 8, lw = 18 * sc;
    o += `<rect x="${n2(gx - lw)}" y="${n2(gy)}" width="${n2(lw + cw * n)}" height="${n2(lh + ch)}" fill="none" stroke="${c}" stroke-width="1.2"/>`;
    o += T("決", gx - lw / 2, gy + (lh + ch) * .38, 11 * sc, c) + T("裁", gx - lw / 2, gy + (lh + ch) * .72, 11 * sc, c);
    o += line(gx, gy, gx, gy + lh + ch, c, 1) + line(gx, gy + lh, gx + cw * n, gy + lh, c, .8);
    labels.forEach((lb, i) => {
      const x = gx + cw * i;
      if(i) o += line(x, gy, x, gy + lh + ch, c, .8);
      o += T(lb, x + cw / 2, gy + lh * .74, 8.5 * sc, c, { font: GO });
      if(marks[i]){
        const r = 13 * sc, cx = x + cw / 2 + (rand() - .5) * 4 * sc, cy = gy + lh + ch / 2 + (rand() - .5) * 4 * sc, rot = (rand() - .5) * 24;
        o += `<g transform="rotate(${n2(rot)} ${n2(cx)} ${n2(cy)})" opacity=".85">` + circ(cx, cy, r, "none", rubric, 1.6) + T(marks[i], cx, cy + r * .42, r * 1.1, rubric, { weight: 700 }) + `</g>`;
      }
    });
    // 左上：文書番号と起案日
    const tx = x0 + 10, ty = gy + 14 * sc, lx = gx - lw - 16;
    o += T("文書番号", tx, ty, 9.5 * sc, c, { anchor: "start", font: GO }) + T("宰府第　　　号", tx + 52 * sc, ty, 10 * sc, c, { anchor: "start" }) + line(tx + 48 * sc, ty + 4 * sc, lx, ty + 4 * sc, c, .6, .7);
    o += T("起 案 日", tx, ty + 22 * sc, 9.5 * sc, c, { anchor: "start", font: GO }) + T("王暦　　年　　月　　日", tx + 52 * sc, ty + 22 * sc, 10 * sc, c, { anchor: "start" }) + line(tx + 48 * sc, ty + 26 * sc, lx, ty + 26 * sc, c, .6, .7);
    o += line(x0, gy + lh + ch + 8, x1, gy + lh + ch + 8, c, 1.4, .9) + line(x0, gy + lh + ch + 11, x1, gy + lh + ch + 11, c, .6, .8);
    return { o };
  };

  /* 用箋（宰相府・枢密院・諜報部・魔導院・騎士団・財務府・貴族院）：頭に紋と役所の名、右上に区分の札 */
  const letterhead = opt => X => {
    const { W, H, x0, y0, x1, y1, c, sc, rubric, paper } = X;
    let o = "";
    const top = y0 + 2;
    o += emblem(opt.emblem, x0 + 16 * sc, top + 15 * sc, 12 * sc, c, paper);
    o += T(opt.org, x0 + 36 * sc, top + 20 * sc, 15 * sc, c, { anchor: "start", ls: ".22em", weight: 600 });
    if(opt.sub) o += T(opt.sub, x0 + 36 * sc, top + 33 * sc, 8.5 * sc, c, { anchor: "start", ls: ".35em", font: GO, op: .85 });
    if(opt.box){
      const bw = (opt.box.length * 13 + 18) * sc, bx = x1 - bw - 2, by = top + 4 * sc, bh = 22 * sc;
      o += `<rect x="${n2(bx)}" y="${n2(by)}" width="${n2(bw)}" height="${n2(bh)}" fill="none" stroke="${rubric}" stroke-width="1.6"/>`
        + T(opt.box, bx + bw / 2, by + bh * .72, 12 * sc, rubric, { weight: 700, ls: ".1em" });
    }
    const ry = top + 42 * sc;
    o += line(x0, ry, x1, ry, c, 2, .9) + line(x0, ry + 3, x1, ry + 3, c, .7, .8);
    if(opt.fields){
      opt.fields.forEach((lb, i) => {
        const y = ry + 22 * sc + i * 19 * sc;
        o += T(lb, x0 + 4, y, 9.5 * sc, c, { anchor: "start", font: GO, ls: ".2em" }) + line(x0 + 54 * sc, y + 3 * sc, x1 - 4, y + 3 * sc, c, .6, .65);
      });
      const fy = ry + 22 * sc + opt.fields.length * 19 * sc - 6 * sc;
      o += line(x0, fy, x1, fy, c, .8, .7);
    }
    if(opt.banner){
      const s = (opt.banner + "　・　").repeat(6);
      o += T(s, W / 2, Math.max(9, y0 * .62), 8.5 * sc, rubric, { ls: ".18em", weight: 700 }) + T(s, W / 2, H - Math.max(4, y0 * .32), 8.5 * sc, rubric, { ls: ".18em", weight: 700 });
    }
    o += line(x0, y1 - 13 * sc, x1, y1 - 13 * sc, c, .6, .7);
    if(opt.foot) o += T(opt.foot, W / 2, y1 - 2 * sc, 7.5 * sc, c, { ls: ".4em", op: .8 });
    return { o };
  };
  FR.memo = letterhead({ emblem: "crown", org: "王国宰相府", sub: "CHANCELLERY OF THE REALM", box: "部内限り", foot: "宰相府用箋" });
  FR.minutes = letterhead({ emblem: "pillar", org: "枢密院", sub: "議　事　録", box: "部外秘", fields: ["日　時", "場　所", "出席者"], foot: "枢密院書記局" });
  FR.lords = letterhead({ emblem: "pillar", org: "王国議会　貴族院", sub: "HOUSE OF LORDS ・ 議事速記録", fields: ["会　期", "議　題"], foot: "貴族院書記官室" });
  FR.intel = letterhead({ emblem: "eye", org: "王国諜報部", sub: "第二課　報告", box: "極秘", banner: "極秘 ― 取扱注意 ― 複製を禁ず", foot: "諜報部用箋　閲覧後は返却のこと" });
  FR.mage = letterhead({ emblem: "hex", org: "宮廷魔導院", sub: "ROYAL ACADEMY OF ARCANA ・ 研究報告", box: "院内", foot: "宮廷魔導院　研究報告用紙" });
  FR.military = letterhead({ emblem: "swords", org: "王国騎士団　参謀部", sub: "作　戦　命　令", box: "軍機", fields: ["発", "宛", "件名"], foot: "騎士団参謀部" });
  FR.treasury = letterhead({ emblem: "coin", org: "王国財務府", sub: "ROYAL TREASURY ・ 会計報告", box: "計算書", foot: "財務府用箋" });

  /* 証書：二重罫、四隅のロゼット、王冠、右上に朱の番号 */
  FR.certificate = X => {
    const { W, x0, y0, x1, y1, w, hh, c, sc, rubric, paper, seed } = X;
    let o = rect(x0, y0, w, hh, c, 2, .95) + rect(x0 + 5, y0 + 5, w - 10, hh - 10, c, .7, .8);
    for(const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) o += rosette(x, y, 11 * sc, c, paper);
    o += `<ellipse cx="${n2(W / 2)}" cy="${n2(y0)}" rx="${n2(20 * sc)}" ry="${n2(10 * sc)}" fill="${paper}"/>` + crown(W / 2, y0 + 1, 11 * sc, c);
    o += T("No. " + serial(seed), x1 - 14, y0 + 24 * sc, 12 * sc, rubric, { anchor: "end", font: SER, ls: ".12em", weight: 700 });
    o += dia(W / 2, y1, 4.5, c);
    return { o };
  };

  /* 条約：両国の紋章、下に二人の全権の署名欄 */
  FR.treaty = X => {
    const { W, x0, y0, x1, y1, w, hh, c, sc, paper, accent } = X;
    let o = rect(x0, y0, w, hh, c, 1.6, .9) + rect(x0 + 5, y0 + 5, w - 10, hh - 10, c, .7, .75);
    const crest = (cx, sun) => {
      let s = `<ellipse cx="${n2(cx)}" cy="${n2(y0 + 6 * sc)}" rx="${n2(26 * sc)}" ry="${n2(30 * sc)}" fill="${paper}"/>` + shield(cx, y0 + 14 * sc, .8 * sc, rgba(c, .08), c, 1.4);
      if(sun){ s += circ(cx, y0 + 10 * sc, 5.5 * sc, accent); for(let i = 0; i < 12; i++){ const a = i / 12 * TAU; s += line(cx + Math.cos(a) * 7.5 * sc, y0 + 10 * sc + Math.sin(a) * 7.5 * sc, cx + Math.cos(a) * 10.5 * sc, y0 + 10 * sc + Math.sin(a) * 10.5 * sc, accent, 1); } }
      else s += crown(cx, y0 + 10 * sc, 8 * sc, accent);
      return s;
    };
    o += crest(x0 + 52 * sc, false) + crest(x1 - 52 * sc, true);
    o += `<path d="${waveD(x0 + 84 * sc, y0 + 5, x1 - 84 * sc, y0 + 5, 2.5, 18, 0)}" fill="none" stroke="${c}" stroke-width=".7" opacity=".7"/>`;
    const sy = y1 - 26 * sc, half = (w - 60) / 2;
    o += line(x0 + 20, sy, x0 + 20 + half - 20, sy, c, .8) + T("王 国 全 権", x0 + 20 + (half - 20) / 2, sy + 12 * sc, 8.5 * sc, c, { font: GO });
    o += line(x1 - 20 - (half - 20), sy, x1 - 20, sy, c, .8) + T("同 盟 国 全 権", x1 - 20 - (half - 20) / 2, sy + 12 * sc, 8.5 * sc, c, { font: GO });
    return { o };
  };

  /* 綴り（保存文書）：左の綴じ代に二本の罫と綴じ穴の目印、右上に「綴」の札 */
  FR.binder = X => {
    const { H, x0, y0, x1, y1, w, hh, c, sc } = X;
    let o = rect(x0, y0, w, hh, c, .9, .7);
    const bx = x0 + 24 * sc;
    o += line(bx, y0, bx, y1, c, 1.2, .8) + line(bx + 3, y0, bx + 3, y1, c, .5, .7);
    for(const y of [H * .36, H * .64]) o += circ(x0 + 12 * sc, y, 5.5 * sc, "none", c, .7, .6);
    const bw = 34 * sc, bh = 44 * sc, rx = x1 - bw - 6, ry = y0 + 6;
    o += `<rect x="${n2(rx)}" y="${n2(ry)}" width="${n2(bw)}" height="${n2(bh)}" fill="none" stroke="${c}" stroke-width="1.2"/>`
      + T("綴", rx + bw / 2, ry + bh * .48, 17 * sc, c, { weight: 700 }) + T("第　冊", rx + bw / 2, ry + bh * .86, 7.5 * sc, c, { font: GO });
    return { o };
  };

  /* 告示：太い黒枠、上に塗りの帯（紋と「王国告示」） */
  FR.notice = X => {
    const { W, x0, y0, x1, w, hh, c, sc, paper } = X;
    const bh = 26 * sc;
    let o = rect(x0, y0, w, hh, c, 3, .95) + rect(x0 + 6, y0 + bh + 6, w - 12, hh - bh - 12, c, .8, .8);
    o += `<rect x="${n2(x0)}" y="${n2(y0)}" width="${n2(w)}" height="${n2(bh)}" fill="${c}"/>`;
    o += crown(W / 2, y0 + bh * .52, 9 * sc, paper);
    o += T("王　国　告　示", x0 + 14, y0 + bh * .68, 11 * sc, paper, { anchor: "start", weight: 700 });
    o += T("公示第　　号", x1 - 14, y0 + bh * .68, 9.5 * sc, paper, { anchor: "end" });
    return { o };
  };

  /* 証券：地紋の太い帯、四隅の額面、上に王冠を抱いた楕円の札 */
  FR.bond = X => {
    const { W, x0, y0, x1, y1, w, hh, c, sc, paper, accent } = X;
    const b = 18 * clamp(sc, .75, 1.1), half = b / 2;
    let o = rect(x0, y0, w, hh, c, 1.6, .95) + rect(x0 + b, y0 + b, w - 2 * b, hh - 2 * b, c, 1.4, .95) + rect(x0 + b + 4, y0 + b + 4, w - 2 * b - 8, hh - 2 * b - 8, c, .5, .7);
    const band = (ax, ay, bx2, by2) => [[.38, 8, 0, .55], [.38, 8, Math.PI, .55], [.26, 5.5, Math.PI / 2, .45], [.26, 5.5, -Math.PI / 2, .45], [.12, 3, 0, .35]]
      .map(([amp, per, ph, sw]) => `<path d="${waveD(ax, ay, bx2, by2, b * amp, per, ph)}" fill="none" stroke="${c}" stroke-width="${sw}" opacity=".85"/>`).join("");
    o += band(x0 + b, y0 + half, x1 - b, y0 + half) + band(x0 + b, y1 - half, x1 - b, y1 - half) + band(x0 + half, y0 + b, x0 + half, y1 - b) + band(x1 - half, y0 + b, x1 - half, y1 - b);
    for(const [x, y] of [[x0 + half, y0 + half], [x1 - half, y0 + half], [x0 + half, y1 - half], [x1 - half, y1 - half]]){
      o += circ(x, y, b * 1.25, paper, c, 1.4) + circ(x, y, b * 1.05, "none", c, .6) + T("100", x, y + b * .32, b * .8, c, { font: SER, weight: 700 });
    }
    const cy = y0 + b + 22 * sc;
    o += `<ellipse cx="${n2(W / 2)}" cy="${n2(cy)}" rx="${n2(40 * sc)}" ry="${n2(20 * sc)}" fill="${paper}" stroke="${c}" stroke-width="1.4"/>`
      + `<ellipse cx="${n2(W / 2)}" cy="${n2(cy)}" rx="${n2(35 * sc)}" ry="${n2(16 * sc)}" fill="none" stroke="${c}" stroke-width=".6"/>` + crown(W / 2, cy + 1 * sc, 11 * sc, accent);
    o += T("王 国 財 務 府 発 行", W / 2, y1 - b - 8 * sc, 8 * sc, c, { font: GO });
    return { o };
  };

  /* 法廷：二重罫と、上に天秤 */
  FR.court = X => {
    const { W, x0, y0, x1, y1, w, hh, c, sc, paper } = X;
    let o = rect(x0, y0, w, hh, c, 1.8, .9) + rect(x0 + 5, y0 + 5, w - 10, hh - 10, c, .7, .75);
    o += `<ellipse cx="${n2(W / 2)}" cy="${n2(y0 + 8 * sc)}" rx="${n2(30 * sc)}" ry="${n2(26 * sc)}" fill="${paper}"/>` + emblem("scales", W / 2, y0 + 12 * sc, 18 * sc, c, paper);
    for(const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) o += dia(x, y, 5.5, c);
    o += `<path d="M${n2(W / 2 - 26 * sc)},${n2(y1)} H${n2(W / 2 + 20 * sc)} L${n2(W / 2 + 28 * sc)},${n2(y1)}" stroke="${paper}" stroke-width="7"/>`
      + `<path d="M${n2(W / 2 - 24 * sc)},${n2(y1)} H${n2(W / 2 + 16 * sc)} L${n2(W / 2 + 26 * sc)},${n2(y1 - 1.6 * sc)} M${n2(W / 2 + 16 * sc)},${n2(y1)} L${n2(W / 2 + 26 * sc)},${n2(y1 + 1.6 * sc)}" stroke="${c}" stroke-width="1.6" fill="none"/>`
      + line(W / 2 - 16 * sc, y1 - 5 * sc, W / 2 - 16 * sc, y1 + 5 * sc, c, 2);
    return { o };
  };

  /* 紋章院：六つの紋章色を交互に並べた縁取りと、四隅の小さな盾 */
  FR.heraldic = X => {
    const { x0, y0, x1, y1, w, hh, sc, c, paper } = X;
    const b = 11 * clamp(sc, .75, 1.1), tile = 22 * clamp(sc, .75, 1.1);
    const tinc = ["#9a1c16", "#c9a24a", "#1f3a7a", "#e9e4d8", "#2a5a2e", "#1e1a18"];
    let o = "", i = 0;
    const side = (ax, ay, bx2, by2, horiz) => {
      const L = horiz ? bx2 - ax : by2 - ay, n = Math.max(1, Math.round(L / tile)), t = L / n;
      let s = "";
      for(let j = 0; j < n; j++, i++){
        const col = tinc[i % tinc.length];
        s += horiz ? `<rect x="${n2(ax + j * t)}" y="${n2(ay)}" width="${n2(t)}" height="${n2(b)}" fill="${col}"/>` : `<rect x="${n2(ax)}" y="${n2(ay + j * t)}" width="${n2(b)}" height="${n2(t)}" fill="${col}"/>`;
      }
      return s;
    };
    o += side(x0, y0, x1, y0, true) + side(x1 - b, y0 + b, x1 - b, y1 - b, false) + side(x0, y1 - b, x1, y1 - b, true) + side(x0, y0 + b, x0, y1 - b, false);
    o += rect(x0, y0, w, hh, c, 1.2, .9) + rect(x0 + b, y0 + b, w - 2 * b, hh - 2 * b, c, 1.2, .9) + rect(x0 + b + 5, y0 + b + 5, w - 2 * b - 10, hh - 2 * b - 10, c, .5, .7);
    const charges = [
      (x, y, s) => `<path d="M${n2(x - 12 * s)},${n2(y + 8 * s)} L${n2(x)},${n2(y - 6 * s)} L${n2(x + 12 * s)},${n2(y + 8 * s)}" fill="none" stroke="#c9a24a" stroke-width="${n2(4 * s)}"/>`,
      (x, y, s) => `<path d="M${n2(x)},${n2(y - 16 * s)} V${n2(y + 20 * s)} M${n2(x - 14 * s)},${n2(y - 2 * s)} H${n2(x + 14 * s)}" stroke="#e9e4d8" stroke-width="${n2(5 * s)}"/>`,
      (x, y, s) => `<rect x="${n2(x - 5 * s)}" y="${n2(y - 18 * s)}" width="${n2(10 * s)}" height="${n2(40 * s)}" fill="#9a1c16"/>`,
      (x, y, s) => star5(x, y, 9 * s, "#c9a24a", 1)
    ];
    const fields = ["#1f3a7a", "#9a1c16", "#e9e4d8", "#2a5a2e"];
    [[x0 + b / 2, y0 + b / 2], [x1 - b / 2, y0 + b / 2], [x0 + b / 2, y1 - b / 2], [x1 - b / 2, y1 - b / 2]].forEach(([x, y], j) => {
      const s = .62 * clamp(sc, .75, 1.1);
      o += circ(x, y + 2 * s, 20 * s, paper) + shield(x, y, s, fields[j], c, 1.2) + charges[j](x, y, s);
    });
    return { o };
  };

  /* 勲章：金の二重罫と、上から垂れる綬と星の勲章 */
  FR.medal = X => {
    const { W, x0, y0, x1, y1, w, hh, c, sc, paper, accent, rubric } = X;
    let o = rect(x0, y0, w, hh, c, 2.2, .95) + rect(x0 + 6, y0 + 6, w - 12, hh - 12, c, .8, .8);
    for(const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) o += star4(x, y, 8 * sc, c, 1);
    const cx = W / 2, top = y0 - 4, my = y0 + 44 * sc, rw = 13 * sc, rib = rubric;
    o += `<rect x="${n2(cx - 34 * sc)}" y="${n2(y0 - 3)}" width="${n2(68 * sc)}" height="6" fill="${paper}"/>`;
    for(const sd of [-1, 1]){
      o += `<path d="M${n2(cx + sd * 2 * sc)},${n2(top)} L${n2(cx + sd * (2 * sc + rw))},${n2(top)} L${n2(cx + sd * 6 * sc)},${n2(my - 10 * sc)} L${n2(cx - sd * 4 * sc)},${n2(my - 12 * sc)} Z" fill="${rib}"/>`
        + `<path d="M${n2(cx + sd * (2 * sc + rw * .5))},${n2(top)} L${n2(cx + sd * 1 * sc)},${n2(my - 11 * sc)}" stroke="${mix(rib, "#ffffff", .6)}" stroke-width="${n2(2 * sc)}"/>`;
    }
    const defs = goldDefs("md", accent), G = "url(#md)";
    let st = "";
    for(let i = 0; i < 16; i++){ const a = -Math.PI / 2 + i / 16 * TAU, r = i % 2 ? 9 * sc : 20 * sc; st += (i ? "L" : "M") + n2(cx + Math.cos(a) * r) + "," + n2(my + Math.sin(a) * r); }
    o += `<path d="${st}Z" fill="${G}" stroke="${mix(accent, "#3a2808", .5)}" stroke-width=".8"/>`;
    o += circ(cx, my, 8.5 * sc, mix(rib, "#000000", .1), G, 1.6) + crown(cx, my + .5 * sc, 5 * sc, G);
    return { o, defs };
  };

  /* 魔導電信：頭に塗りの帯と局名、その下に発信局・受信・時刻・字数の欄 */
  FR.telegram = X => {
    const { W, H, x0, y0, x1, y1, w, c, sc, paper } = X;
    const bh = 28 * sc;
    let o = `<rect x="${n2(x0)}" y="${n2(y0)}" width="${n2(w)}" height="${n2(bh)}" fill="${c}"/>`;
    const bolt = (x, y, s) => `<path d="M${n2(x + 2 * s)},${n2(y - 8 * s)} L${n2(x - 4 * s)},${n2(y + 1 * s)} L${n2(x + 0.5 * s)},${n2(y + 1 * s)} L${n2(x - 2 * s)},${n2(y + 8 * s)} L${n2(x + 4 * s)},${n2(y - 1 * s)} L${n2(x - .5 * s)},${n2(y - 1 * s)} Z" fill="${paper}"/>`;
    o += bolt(x0 + 16 * sc, y0 + bh / 2, sc) + bolt(x1 - 16 * sc, y0 + bh / 2, sc);
    o += T("王　国　魔　導　電　信", W / 2, y0 + bh * .7, 14 * sc, paper, { weight: 700 });
    const labels = ["発 信 局", "受　信", "時　刻", "字　数"], cw = w / labels.length, ry = y0 + bh + 4, rh = 24 * sc;
    o += `<rect x="${n2(x0)}" y="${n2(ry)}" width="${n2(w)}" height="${n2(rh)}" fill="none" stroke="${c}" stroke-width="1"/>`;
    labels.forEach((lb, i) => { if(i) o += line(x0 + cw * i, ry, x0 + cw * i, ry + rh, c, .8); o += T(lb, x0 + cw * i + 6, ry + rh * .42, 7.5 * sc, c, { anchor: "start", font: GO }); });
    o += `<path d="M${n2(x0)},${n2(y1)} H${n2(x1)}" stroke="${c}" stroke-width=".8" stroke-dasharray="4 3"/>` + T("切 取 線", x0 + 2, y1 - 4, 7 * sc, c, { anchor: "start", font: GO, op: .7 });
    void H;
    return { o };
  };

  /* =========================================================
     飾り罫（240×24）
  ========================================================= */
  DV.crown = (c, L) => L(16, 100, 1.1) + L(140, 224, 1.1) + crown(120, 13, 10, c) + dia(104, 12, 2.4, c) + dia(136, 12, 2.4, c);
  DV.laurel = c => {
    let o = "";
    for(const sd of [-1, 1]){
      let d = "";
      for(let i = 0; i <= 8; i++){
        const x = 120 + sd * (8 + i * 11), y = 12 + Math.sin(i / 8 * Math.PI) * -1.5;
        d += (i ? "L" : "M") + n2(x) + "," + n2(y);
        if(i){ const a = sd > 0 ? 0 : Math.PI; o += leafShape(x, y, a - sd * .75, 8, c, .85) + leafShape(x, y, a + sd * .75, 8, c, .85); }
      }
      o += `<path d="${d}" fill="none" stroke="${c}" stroke-width="1"/>`;
    }
    return o + circ(120, 12, 3, c);
  };
  DV.rule3 = c => `<path d="M14,7.5 H226 M14,16.5 H226" stroke="${c}" stroke-width=".8"/><path d="M14,12 H226" stroke="${c}" stroke-width="2.6"/>`;
  DV.cut = c => `<path d="M38,12 H226" stroke="${c}" stroke-width="1" stroke-dasharray="5 4"/>`
    + `<g fill="none" stroke="${c}" stroke-width="1.3"><circle cx="17" cy="7" r="3.6"/><circle cx="17" cy="17" r="3.6"/><path d="M20,9 L34,15 M20,15 L34,9"/></g>`;
  DV.scales = (c, L) => L(16, 100, 1) + L(140, 224, 1) + emblem("scales", 120, 12, 8, c, "#fff");
  /* 頭書きと脚（04h）が使う道具 */
  Orn.R = { T, line, circ, emblem, crown, shield, laurel, rosette, waveD, rect, MIN, GO, SER };
})();
