/* =========================================================
   飾り（枠・飾り罫・頭文字の地・印）すべて SVG で描く
========================================================= */
import { clamp, esc, hashStr, kanji, lerp, mix, rgba, rng, roman } from "../base/util.js";
import { S } from "./themes.js";

const svgURL = svg => "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
const n2 = v => Math.round(v * 100) / 100;

const Orn = (() => {

  function goldDefs(id, c){
    return `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1">`
      + `<stop offset="0" stop-color="${mix(c, "#fff3c4", .55)}"/><stop offset=".45" stop-color="${c}"/>`
      + `<stop offset=".7" stop-color="${mix(c, "#3a2808", .4)}"/><stop offset="1" stop-color="${mix(c, "#fff0b8", .4)}"/></linearGradient>`;
  }
  const rect = (x, y, w, h, st, sw, op, extra) =>
    `<rect x="${n2(x)}" y="${n2(y)}" width="${n2(w)}" height="${n2(h)}" fill="none" stroke="${st}" stroke-width="${sw}" opacity="${op == null ? 1 : op}"${extra || ""}/>`;
  const dia = (x, y, r, c, op) => `<path d="M${n2(x)},${n2(y - r)} L${n2(x + r)},${n2(y)} L${n2(x)},${n2(y + r)} L${n2(x - r)},${n2(y)} Z" fill="${c}" opacity="${op == null ? .85 : op}"/>`;
  const star4 = (x, y, r, c, op) => `<path d="M${n2(x)},${n2(y - r)} Q${n2(x + r * .18)},${n2(y - r * .18)} ${n2(x + r)},${n2(y)} Q${n2(x + r * .18)},${n2(y + r * .18)} ${n2(x)},${n2(y + r)} Q${n2(x - r * .18)},${n2(y + r * .18)} ${n2(x - r)},${n2(y)} Q${n2(x - r * .18)},${n2(y - r * .18)} ${n2(x)},${n2(y - r)} Z" fill="${c}" opacity="${op == null ? .9 : op}"/>`;
  const star5 = (x, y, r, c, op) => {
    let d = "";
    for(let i = 0; i < 10; i++){ const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * .42 : r; d += (i ? "L" : "M") + n2(x + Math.cos(a) * rr) + "," + n2(y + Math.sin(a) * rr); }
    return `<path d="${d}Z" fill="${c}" opacity="${op == null ? .9 : op}"/>`;
  };
  const flake = (x, y, r, c, sw, op) => {
    let d = "";
    for(let i = 0; i < 6; i++){
      const a = i * Math.PI / 3, ex = x + Math.cos(a) * r, ey = y + Math.sin(a) * r;
      d += `M${n2(x)},${n2(y)} L${n2(ex)},${n2(ey)} `;
      const bx = x + Math.cos(a) * r * .55, by = y + Math.sin(a) * r * .55;
      for(const s of [-1, 1]){ const b = a + s * .7; d += `M${n2(bx)},${n2(by)} L${n2(bx + Math.cos(b) * r * .32)},${n2(by + Math.sin(b) * r * .32)} `; }
    }
    return `<path d="${d}" fill="none" stroke="${c}" stroke-width="${sw || 1.2}" stroke-linecap="round" opacity="${op == null ? .9 : op}"/>`;
  };
  /* 角の唐草（原点が角、x と y の正の向きへ伸びる） */
  const flourish = (c, sw) =>
    `<g fill="none" stroke="${c}" stroke-width="${sw || 1.5}" stroke-linecap="round">`
    + `<path d="M0,44 C0,20 20,0 44,0"/><path d="M44,0 C30,1 20,10 18,23 C17,32 23,39 32,39 C39,39 44,34 44,27 C44,22 40,18 35,19"/>`
    + `<path d="M8,44 C8,25 25,8 44,8" opacity=".55"/><path d="M2,58 C10,56 15,50 16,43" opacity=".7"/>`
    + `<path d="M58,2 C56,10 50,15 43,16" opacity=".7"/></g>`
    + `<path d="M20,20 C26,10 36,6 45,6 C39,16 30,21 20,20 Z" fill="${c}" opacity=".75"/>`;
  const scroll = (c, sw) =>
    `<g fill="none" stroke="${c}" stroke-width="${sw || 1.6}" stroke-linecap="round">`
    + `<path d="M0,70 C0,30 30,0 70,0"/><path d="M12,70 C12,36 36,12 70,12" opacity=".5"/>`
    + `<path d="M70,0 C52,2 40,14 40,30 C40,42 50,50 60,48 C68,46 70,38 66,33 C62,29 55,31 56,37"/>`
    + `<path d="M0,70 C2,52 14,40 30,40 C42,40 50,50 48,60 C46,68 38,70 33,66 C29,62 31,55 37,56"/>`
    + `<path d="M18,18 C26,26 34,28 44,26" opacity=".8"/><path d="M18,18 C26,26 28,34 26,44" opacity=".8"/>`
    + `<circle cx="18" cy="18" r="3.2" fill="${c}" stroke="none"/></g>`;
  const leafShape = (x, y, a, L, c, op) => {
    const ca = Math.cos(a), sa = Math.sin(a), px = -sa, py = ca, w = L * .38;
    const tx = x + ca * L, ty = y + sa * L;
    return `<path d="M${n2(x)},${n2(y)} Q${n2(x + ca * L * .5 + px * w)},${n2(y + sa * L * .5 + py * w)} ${n2(tx)},${n2(ty)} Q${n2(x + ca * L * .5 - px * w)},${n2(y + sa * L * .5 - py * w)} ${n2(x)},${n2(y)} Z" fill="${c}" opacity="${op == null ? .8 : op}"/>`
      + `<path d="M${n2(x)},${n2(y)} L${n2(x + ca * L * .85)},${n2(y + sa * L * .85)}" stroke="${mix(c, "#ffffff", .35)}" stroke-width=".6" opacity=".7"/>`;
  };
  /* 北欧の刻み文字ふうの字形（線だけ） */
  const RUNES = ["M0,0V10M0,2L4,0M0,5L4,3", "M0,0V10M4,0V10M0,0L4,4", "M2,0V10M2,3L4,5L2,7", "M0,0V10M0,0L4,3L0,6", "M0,10V0L4,10V0",
    "M0,0L4,10M4,0L0,10", "M2,0V10M0,2L2,4L4,2", "M0,0V10M0,0L4,5L0,10", "M2,0V10M0,3L4,7", "M0,5L2,0L4,5L2,10Z", "M0,0L4,5L0,10", "M2,0V10M0,0L2,3L4,0"];
  const rune = (x, y, i, sc, c, sw) => `<path d="${RUNES[i % RUNES.length]}" transform="translate(${n2(x - 2 * sc)},${n2(y - 5 * sc)}) scale(${n2(sc)})" fill="none" stroke="${c}" stroke-width="${n2((sw || 1.2) / sc)}" stroke-linecap="round" stroke-linejoin="round"/>`;

  /* ---------------------------------------------------------
     枠
  --------------------------------------------------------- */
  /* 追補（04b）が足す枠・飾り罫・頭文字の地・印 */
  const FRAMES = {}, DIVIDERS = {}, DROPCAPS = {}, STAMP_MORE = {};
  function frame(kind, W, H, c, marg, opt){
    if(!kind || kind === "none") return "";
    opt = opt || {};
    const mm = Math.min(marg.mx, marg.mt, marg.mb);
    const f = clamp(mm * .34, 12, 34);
    const sc = clamp(mm / 64, .55, 1.2);
    const x0 = f, y0 = f, w = W - 2 * f, hh = H - 2 * f, x1 = W - f, y1 = H - f;
    let o = "", defs = "";
    const corners = g => {
      const s = sc;
      return `<g transform="translate(${n2(x0 + 3)},${n2(y0 + 3)}) scale(${n2(s)},${n2(s)})">${g}</g>`
        + `<g transform="translate(${n2(x1 - 3)},${n2(y0 + 3)}) scale(${n2(-s)},${n2(s)})">${g}</g>`
        + `<g transform="translate(${n2(x0 + 3)},${n2(y1 - 3)}) scale(${n2(s)},${n2(-s)})">${g}</g>`
        + `<g transform="translate(${n2(x1 - 3)},${n2(y1 - 3)}) scale(${n2(-s)},${n2(-s)})">${g}</g>`;
    };
    switch(kind){
      case "rule": o = rect(x0, y0, w, hh, c, 1.2, .9); break;
      case "double": o = rect(x0, y0, w, hh, c, 1.6, .92) + rect(x0 + 5, y0 + 5, w - 10, hh - 10, c, .8, .65); break;
      case "thick": o = rect(x0, y0, w, hh, c, 3.4, .92) + rect(x0 + 7, y0 + 7, w - 14, hh - 14, c, 1, .5); break;
      case "band": o = rect(x0, y0, w, hh, c, 1.8, .9) + rect(x0 + 6, y0 + 6, w - 12, hh - 12, c, 1.8, .9); break;
      case "bracket": {
        const L = Math.min(W, H) * .085;
        const br = (x, y, sx, sy) => `<path d="M${n2(x + sx * L)},${n2(y)} H${n2(x)} V${n2(y + sy * L)}" fill="none" stroke="${c}" stroke-width="2.6" stroke-linecap="square" opacity=".9"/>`
          + `<path d="M${n2(x + sx * (L * .55))},${n2(y + sy * 6)} H${n2(x + sx * 6)} V${n2(y + sy * (L * .55))}" fill="none" stroke="${c}" stroke-width="1" opacity=".6"/>`;
        o = br(x0, y0, 1, 1) + br(x1, y0, -1, 1) + br(x0, y1, 1, -1) + br(x1, y1, -1, -1);
        break;
      }
      case "corner":
        o = rect(x0, y0, w, hh, c, 1, .55) + corners(flourish(c));
        o += dia(W / 2, y0, 4.5, c) + dia(W / 2, y1, 4.5, c) + dia(x0, H / 2, 4.5, c) + dia(x1, H / 2, 4.5, c);
        break;
      case "vine":
        o = rect(x0, y0, w, hh, c, 1.6, .9) + rect(x0 + 5, y0 + 5, w - 10, hh - 10, c, .8, .6) + corners(flourish(c));
        o += dia(W / 2, y0, 4.5, c) + dia(W / 2, y1, 4.5, c) + dia(x0, H / 2, 4.5, c) + dia(x1, H / 2, 4.5, c);
        break;
      case "gilded": {
        defs = goldDefs("gd", c);
        const G = "url(#gd)";
        o = rect(x0, y0, w, hh, G, 3, 1) + rect(x0 + 6, y0 + 6, w - 12, hh - 12, G, 1, .9) + rect(x0 - 4, y0 - 4, w + 8, hh + 8, G, .8, .7);
        const q = 22 * sc;
        const ros = (x, y) => {
          let p = "";
          for(let i = 0; i < 8; i++){ const a = i * Math.PI / 4; p += `<ellipse cx="${n2(x + Math.cos(a) * q * .26)}" cy="${n2(y + Math.sin(a) * q * .26)}" rx="${n2(q * .16)}" ry="${n2(q * .08)}" transform="rotate(${n2(a * 180 / Math.PI)} ${n2(x + Math.cos(a) * q * .26)} ${n2(y + Math.sin(a) * q * .26)})" fill="${G}"/>`; }
          return `<rect x="${n2(x - q / 2)}" y="${n2(y - q / 2)}" width="${n2(q)}" height="${n2(q)}" fill="${rgba(c, .12)}" stroke="${G}" stroke-width="1.6"/>` + p + `<circle cx="${n2(x)}" cy="${n2(y)}" r="${n2(q * .12)}" fill="${mix(c, "#7a1a10", .6)}"/>`;
        };
        o += ros(x0, y0) + ros(x1, y0) + ros(x0, y1) + ros(x1, y1);
        o += dia(W / 2, y0, 6, G, 1) + dia(W / 2, y1, 6, G, 1) + dia(x0, H / 2, 6, G, 1) + dia(x1, H / 2, 6, G, 1);
        // 側辺の小さな点列
        for(let x = x0 + 40; x < x1 - 40; x += 18){ o += `<circle cx="${n2(x)}" cy="${n2(y0 + 3)}" r=".9" fill="${G}"/><circle cx="${n2(x)}" cy="${n2(y1 - 3)}" r=".9" fill="${G}"/>`; }
        for(let y = y0 + 40; y < y1 - 40; y += 18){ o += `<circle cx="${n2(x0 + 3)}" cy="${n2(y)}" r=".9" fill="${G}"/><circle cx="${n2(x1 - 3)}" cy="${n2(y)}" r=".9" fill="${G}"/>`; }
        break;
      }
      case "ornate": {
        o = rect(x0, y0, w, hh, c, 1.8, .92) + rect(x0 + 6, y0 + 6, w - 12, hh - 12, c, .8, .7) + corners(scroll(c, 1.5));
        // 王冠の頭飾り
        const cx = W / 2, cy = y0, s = 1.1 * sc;
        o += `<g transform="translate(${n2(cx)},${n2(cy)}) scale(${n2(s)})" fill="none" stroke="${c}" stroke-width="1.4" stroke-linejoin="round">`
          + `<rect x="-40" y="-9" width="80" height="18" fill="${rgba(c, 0)}" stroke="none"/>`
          + `<path d="M-22,6 L-26,-10 L-12,-2 L0,-16 L12,-2 L26,-10 L22,6 Z" fill="${rgba(c, .22)}"/>`
          + `<path d="M-22,6 H22"/><circle cx="-26" cy="-12" r="2.2" fill="${c}"/><circle cx="0" cy="-18" r="2.4" fill="${c}"/><circle cx="26" cy="-12" r="2.2" fill="${c}"/>`
          + `<path d="M-60,0 C-48,-6 -36,-4 -28,2 M60,0 C48,-6 36,-4 28,2" opacity=".8"/></g>`;
        // 下の百合
        o += `<g transform="translate(${n2(W / 2)},${n2(y1)}) scale(${n2(sc)})" fill="${c}" opacity=".9">`
          + `<path d="M0,-12 C4,-6 4,-2 0,4 C-4,-2 -4,-6 0,-12 Z"/><path d="M0,0 C6,-8 16,-6 14,2 C10,-2 5,0 0,5 C-5,0 -10,-2 -14,2 C-16,-6 -6,-8 0,0 Z"/></g>`;
        o += dia(x0, H / 2, 5, c) + dia(x1, H / 2, 5, c);
        break;
      }
      case "runes": {
        const g2 = 11;
        o = rect(x0, y0, w, hh, c, 1.1, .85) + rect(x0 + g2, y0 + g2, w - 2 * g2, hh - 2 * g2, c, 1.1, .85);
        let i = 0;
        const step = 26;
        for(let x = x0 + 34; x < x1 - 34; x += step){ o += rune(x, y0 + g2 / 2, i++, .75, c) + rune(x, y1 - g2 / 2, i++, .75, c); }
        for(let y = y0 + 34; y < y1 - 34; y += step){ o += rune(x0 + g2 / 2, y, i++, .75, c) + rune(x1 - g2 / 2, y, i++, .75, c); }
        const hexa = (x, y) => {
          const r = 12 * sc;
          let t1 = "", t2 = "";
          for(let k = 0; k < 3; k++){ const a = -Math.PI / 2 + k * 2 * Math.PI / 3; t1 += (k ? "L" : "M") + n2(x + Math.cos(a) * r) + "," + n2(y + Math.sin(a) * r); }
          for(let k = 0; k < 3; k++){ const a = Math.PI / 2 + k * 2 * Math.PI / 3; t2 += (k ? "L" : "M") + n2(x + Math.cos(a) * r) + "," + n2(y + Math.sin(a) * r); }
          return `<circle cx="${n2(x)}" cy="${n2(y)}" r="${n2(r * 1.25)}" fill="${rgba(c, .08)}" stroke="${c}" stroke-width="1.1"/><path d="${t1}Z${t2}Z" fill="none" stroke="${c}" stroke-width="1"/>`;
        };
        o += hexa(x0 + g2 / 2, y0 + g2 / 2) + hexa(x1 - g2 / 2, y0 + g2 / 2) + hexa(x0 + g2 / 2, y1 - g2 / 2) + hexa(x1 - g2 / 2, y1 - g2 / 2);
        break;
      }
      case "stars": {
        o = rect(x0, y0, w, hh, c, 1.4, .9) + rect(x0 + 8, y0 + 8, w - 16, hh - 16, c, .7, .7);
        let t = "";
        const ti = 8;
        for(let x = x0 + 8, i = 0; x <= x1 - 8; x += ti, i++){ const L = i % 5 ? 3 : 7; t += `M${n2(x)},${n2(y0 + 8)}v${L}M${n2(x)},${n2(y1 - 8)}v${-L}`; }
        for(let y = y0 + 8, i = 0; y <= y1 - 8; y += ti, i++){ const L = i % 5 ? 3 : 7; t += `M${n2(x0 + 8)},${n2(y)}h${L}M${n2(x1 - 8)},${n2(y)}h${-L}`; }
        o += `<path d="${t}" stroke="${c}" stroke-width=".7" opacity=".75"/>`;
        o += star4(x0 + 4, y0 + 4, 11 * sc, c) + star4(x1 - 4, y0 + 4, 11 * sc, c) + star4(x0 + 4, y1 - 4, 11 * sc, c) + star4(x1 - 4, y1 - 4, 11 * sc, c);
        o += star5(W / 2, y0 + 4, 6, c) + star5(W / 2, y1 - 4, 6, c);
        break;
      }
      case "leaf": {
        o = rect(x0 + 5, y0 + 5, w - 10, hh - 10, c, .7, .55);
        const vine = (ax, ay, bx, by, horiz) => {
          const L = Math.hypot(bx - ax, by - ay), n = Math.max(4, Math.round(L / 34));
          let d = `M${n2(ax)},${n2(ay)}`, lv = "";
          for(let i = 0; i < n; i++){
            const t0 = i / n, t1 = (i + 1) / n, amp = (i % 2 ? 1 : -1) * 4;
            const mx = lerp(ax, bx, (t0 + t1) / 2) + (horiz ? 0 : amp), my = lerp(ay, by, (t0 + t1) / 2) + (horiz ? amp : 0);
            d += ` Q${n2(mx)},${n2(my)} ${n2(lerp(ax, bx, t1))},${n2(lerp(ay, by, t1))}`;
            const lx = lerp(ax, bx, t0 + .5 / n), ly = lerp(ay, by, t0 + .5 / n);
            const base = horiz ? (i % 2 ? Math.PI / 2 : -Math.PI / 2) : (i % 2 ? 0 : Math.PI);
            lv += leafShape(lx + (horiz ? 0 : amp * .6), ly + (horiz ? amp * .6 : 0), base + (horiz ? .5 : -.5) * (i % 2 ? 1 : -1) + (horiz ? 0 : .3), 10 * sc, c, .75);
          }
          return `<path d="${d}" fill="none" stroke="${c}" stroke-width="1.2" opacity=".85"/>` + lv;
        };
        o += vine(x0 + 20, y0, x1 - 20, y0, true) + vine(x0 + 20, y1, x1 - 20, y1, true) + vine(x0, y0 + 20, x0, y1 - 20, false) + vine(x1, y0 + 20, x1, y1 - 20, false);
        const curl = `<path d="M0,30 C0,12 12,0 30,0 M8,26 C10,14 16,10 26,8 C20,14 18,18 18,24 C18,28 22,30 25,28" fill="none" stroke="${c}" stroke-width="1.3"/>` + leafShape(6, 6, .8, 14, c, .8);
        o += corners(curl);
        break;
      }
      case "crystal": {
        o = rect(x0, y0, w, hh, c, 1, .75) + rect(x0 + 4, y0 + 4, w - 8, hh - 8, c, .5, .5);
        const cl = (x, y, s) => {
          const shard = (a, L, wd) => {
            const ca = Math.cos(a), sa = Math.sin(a), px = -sa, py = ca;
            const p = [[x, y], [x + ca * L * .25 + px * wd, y + sa * L * .25 + py * wd], [x + ca * L, y + sa * L], [x + ca * L * .25 - px * wd, y + sa * L * .25 - py * wd]];
            return `<path d="M${p.map(q => n2(q[0]) + "," + n2(q[1])).join(" L")} Z" fill="${rgba(c, .18)}" stroke="${c}" stroke-width=".9"/>`;
          };
          return shard(-Math.PI / 2, 22 * s, 4 * s) + shard(-Math.PI / 2 - .6, 15 * s, 3 * s) + shard(-Math.PI / 2 + .6, 15 * s, 3 * s)
            + shard(Math.PI / 2, 12 * s, 3 * s) + shard(0, 14 * s, 3 * s) + shard(Math.PI, 14 * s, 3 * s);
        };
        o += cl(W / 2, y0, sc) + cl(W / 2, y1, sc) + cl(x0, H / 2, sc * .9) + cl(x1, H / 2, sc * .9);
        o += flake(x0, y0, 13 * sc, c, 1.1) + flake(x1, y0, 13 * sc, c, 1.1) + flake(x0, y1, 13 * sc, c, 1.1) + flake(x1, y1, 13 * sc, c, 1.1);
        break;
      }
      case "iron": {
        const b = 9;
        const lt = mix(c, "#ffffff", .35), dk = mix(c, "#000000", .45);
        o = `<path d="M${x0},${y0} H${x1} V${y1} H${x0} Z M${x0 + b},${y0 + b} V${y1 - b} H${x1 - b} V${y0 + b} Z" fill="${rgba(c, .55)}" fill-rule="evenodd"/>`
          + `<path d="M${x0},${y1} V${y0} H${x1}" fill="none" stroke="${lt}" stroke-width="1.2" opacity=".7"/>`
          + `<path d="M${x1},${y0} V${y1} H${x0}" fill="none" stroke="${dk}" stroke-width="1.2" opacity=".8"/>`
          + `<path d="M${x0 + b},${y1 - b} H${x1 - b} V${y0 + b}" fill="none" stroke="${lt}" stroke-width="1" opacity=".55"/>`
          + `<path d="M${x0 + b},${y1 - b} V${y0 + b} H${x1 - b}" fill="none" stroke="${dk}" stroke-width="1" opacity=".7"/>`;
        const plate = (x, y) => `<rect x="${n2(x - 13)}" y="${n2(y - 13)}" width="26" height="26" fill="${rgba(c, .8)}" stroke="${dk}" stroke-width="1"/><path d="M${n2(x - 13)},${n2(y + 13)} V${n2(y - 13)} H${n2(x + 13)}" fill="none" stroke="${lt}" stroke-width="1" opacity=".7"/><path d="M${n2(x - 7)},${n2(y)} H${n2(x + 7)} M${n2(x)},${n2(y - 7)} V${n2(y + 7)}" stroke="${dk}" stroke-width="1.4"/>`;
        o += plate(x0 + b / 2, y0 + b / 2) + plate(x1 - b / 2, y0 + b / 2) + plate(x0 + b / 2, y1 - b / 2) + plate(x1 - b / 2, y1 - b / 2);
        break;
      }
      case "wanted": {
        o = rect(x0, y0, w, hh, c, 4.2, .95) + rect(x0 + 8, y0 + 8, w - 16, hh - 16, c, 1.2, .85);
        const sq = (x, y) => `<rect x="${n2(x - 4)}" y="${n2(y - 4)}" width="8" height="8" fill="${c}"/>`;
        o += sq(x0 + 4, y0 + 4) + sq(x1 - 4, y0 + 4) + sq(x0 + 4, y1 - 4) + sq(x1 - 4, y1 - 4);
        o += star5(W / 2, y0 + 4, 5.5, c, 1) + star5(W / 2 - 16, y0 + 4, 3.5, c, 1) + star5(W / 2 + 16, y0 + 4, 3.5, c, 1);
        break;
      }
      case "map": {
        const g2 = 7;
        o = rect(x0, y0, w, hh, c, 1.2, .9) + rect(x0 + g2, y0 + g2, w - 2 * g2, hh - 2 * g2, c, .9, .9);
        let d = "";
        const seg = 26;
        for(let x = x0 + g2, i = 0; x < x1 - g2; x += seg, i++) if(i % 2 === 0){ const e = Math.min(seg, x1 - g2 - x); d += `M${n2(x)},${n2(y0 + g2 / 2)}h${n2(e)}M${n2(x)},${n2(y1 - g2 / 2)}h${n2(e)}`; }
        for(let y = y0 + g2, i = 0; y < y1 - g2; y += seg, i++) if(i % 2 === 0){ const e = Math.min(seg, y1 - g2 - y); d += `M${n2(x0 + g2 / 2)},${n2(y)}v${n2(e)}M${n2(x1 - g2 / 2)},${n2(y)}v${n2(e)}`; }
        o += `<path d="${d}" stroke="${c}" stroke-width="${g2 - 1.5}" opacity=".85"/>`;
        const cb = (x, y) => `<rect x="${n2(x)}" y="${n2(y)}" width="${g2}" height="${g2}" fill="${c}"/>`;
        o += cb(x0, y0) + cb(x1 - g2, y0) + cb(x0, y1 - g2) + cb(x1 - g2, y1 - g2);
        break;
      }
      case "thorn": {
        o = rect(x0, y0, w, hh, c, 1.3, .9) + rect(x0 + 5, y0 + 5, w - 10, hh - 10, c, .6, .6);
        let d = "";
        const T = 5;
        for(let x = x0 + 16, i = 0; x < x1 - 16; x += 21, i++){ const s = i % 2 ? 1 : -1; d += `M${n2(x - 3)},${n2(y0)} L${n2(x + s * 2)},${n2(y0 - T)} L${n2(x + 3)},${n2(y0)} Z M${n2(x - 3)},${n2(y1)} L${n2(x - s * 2)},${n2(y1 + T)} L${n2(x + 3)},${n2(y1)} Z `; }
        for(let y = y0 + 16, i = 0; y < y1 - 16; y += 21, i++){ const s = i % 2 ? 1 : -1; d += `M${n2(x0)},${n2(y - 3)} L${n2(x0 - T)},${n2(y + s * 2)} L${n2(x0)},${n2(y + 3)} Z M${n2(x1)},${n2(y - 3)} L${n2(x1 + T)},${n2(y - s * 2)} L${n2(x1)},${n2(y + 3)} Z `; }
        o += `<path d="${d}" fill="${c}" opacity=".85"/>`;
        const knot = `<path d="M0,36 C4,20 14,8 34,2 M4,22 C10,22 14,18 16,12 M18,6 C22,10 26,10 30,8" fill="none" stroke="${c}" stroke-width="1.4"/><path d="M12,16 l-5,-3 l3,5z M22,8 l-2,-5 l4,3z" fill="${c}"/>`;
        o += corners(knot);
        break;
      }
      case "news": {
        const ty = marg.mt * .78, by = H - marg.mb * .5;
        o = `<path d="M${marg.mx},${n2(ty)} H${W - marg.mx}" stroke="${c}" stroke-width="2.6"/>`
          + `<path d="M${marg.mx},${n2(ty + 4)} H${W - marg.mx}" stroke="${c}" stroke-width=".8"/>`
          + `<path d="M${marg.mx},${n2(by)} H${W - marg.mx}" stroke="${c}" stroke-width=".8"/>`;
        break;
      }
      default: {
        const fn = FRAMES[kind];
        if(!fn) return "";
        const r = fn({ W, H, c, marg, x0, y0, x1, y1, w, hh, sc, f, mm, corners, paper: opt.paper || "#e7dab9", accent: opt.accent || c, rubric: opt.rubric || c, seed: opt.seed || 1 });
        o = r.o || ""; defs = r.defs || "";
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${defs ? "<defs>" + defs + "</defs>" : ""}${o}</svg>`;
  }

  /* ---------------------------------------------------------
     飾り罫（横 240×24）
  --------------------------------------------------------- */
  function divider(kind, c){
    let o = "", defs = "";
    const L = (x1, x2, sw, op) => `<path d="M${x1},12 H${x2}" stroke="${c}" stroke-width="${sw || 1.3}" stroke-linecap="round" opacity="${op == null ? 1 : op}"/>`;
    switch(kind){
      case "none": return "";
      case "floral":
        o = `<g fill="none" stroke="${c}" stroke-width="1.4" stroke-linecap="round"><path d="M10,12 H92"/><path d="M148,12 H230"/>`
          + `<path d="M104,12 C104,6 110,3 116,6 C121,9 119,17 113,18 C107,19 104,16 104,12 Z"/>`
          + `<path d="M136,12 C136,18 130,21 124,18 C119,15 121,7 127,6 C133,5 136,8 136,12 Z"/></g>`
          + `<path d="M120,4 L124,12 L120,20 L116,12 Z" fill="${c}"/>`;
        break;
      case "fleur":
        o = L(14, 96) + L(144, 226) + L(40, 96, .7, .6) + L(144, 200, .7, .6)
          + `<g transform="translate(120,12) scale(.95)" fill="${c}"><path d="M0,-11 C4,-5 4,-1 0,5 C-4,-1 -4,-5 0,-11 Z"/>`
          + `<path d="M0,1 C6,-7 16,-5 14,3 C10,-1 5,1 0,6 C-5,1 -10,-1 -14,3 C-16,-5 -6,-7 0,1 Z"/><rect x="-7" y="6" width="14" height="2.2"/></g>`
          + `<circle cx="100" cy="12" r="1.8" fill="${c}"/><circle cx="140" cy="12" r="1.8" fill="${c}"/>`;
        break;
      case "stars":
        o = L(20, 88, 1, .7) + L(152, 220, 1, .7) + star4(120, 12, 9, c, 1) + star4(100, 12, 4.5, c, .8) + star4(140, 12, 4.5, c, .8)
          + `<circle cx="88" cy="12" r="1.3" fill="${c}"/><circle cx="152" cy="12" r="1.3" fill="${c}"/>`;
        break;
      case "runes": {
        o = L(8, 60, 1, .7) + L(180, 232, 1, .7);
        for(let i = 0; i < 7; i++) o += rune(78 + i * 14, 12, i * 5 + 2, .95, c, 1.3);
        break;
      }
      case "linedot":
        o = L(40, 108, 1.1) + L(132, 200, 1.1) + `<circle cx="120" cy="12" r="3" fill="${c}"/><circle cx="34" cy="12" r="1.3" fill="${c}"/><circle cx="206" cy="12" r="1.3" fill="${c}"/>`;
        break;
      case "line":
        o = L(30, 210, .9, .85);
        break;
      case "wave": {
        let d = "M20,12";
        for(let x = 20; x < 220; x += 20) d += ` q5,-7 10,0 t10,0`;
        o = `<path d="${d}" fill="none" stroke="${c}" stroke-width="1.3" stroke-linecap="round"/>`;
        break;
      }
      case "diamond":
        o = L(24, 104, 1) + L(136, 216, 1) + dia(120, 12, 7, c, 1) + dia(120, 12, 3, mix(c, "#ffffff", .7), 1) + dia(108, 12, 3, c, .8) + dia(132, 12, 3, c, .8);
        break;
      case "asterism":
        o = [[120, 6], [112, 17], [128, 17]].map(([x, y]) => {
          let d = ""; for(let i = 0; i < 6; i++){ const a = i * Math.PI / 3 - Math.PI / 2; d += `M${x},${y} L${n2(x + Math.cos(a) * 4.6)},${n2(y + Math.sin(a) * 4.6)} `; }
          return `<path d="${d}" stroke="${c}" stroke-width="1.3" stroke-linecap="round"/>`;
        }).join("");
        break;
      case "thorn": {
        o = `<path d="M16,12 C60,6 90,18 120,12 C150,6 180,18 224,12" fill="none" stroke="${c}" stroke-width="1.3"/>`;
        let d = "";
        for(let x = 30, i = 0; x < 214; x += 16, i++){ const s = i % 2 ? 1 : -1; d += `M${x - 2},12 L${x + 2},${12 + s * 6} L${x + 3},12 Z `; }
        o += `<path d="${d}" fill="${c}"/>` + `<circle cx="120" cy="12" r="3.6" fill="${c}"/>`;
        break;
      }
      case "leaf":
        o = `<path d="M24,12 C60,4 90,20 120,12 C150,4 180,20 216,12" fill="none" stroke="${c}" stroke-width="1.2"/>`
          + leafShape(60, 9, -2.4, 12, c, .8) + leafShape(84, 14, .7, 11, c, .8) + leafShape(156, 10, -.8, 12, c, .8) + leafShape(180, 14, 2.3, 11, c, .8)
          + leafShape(120, 12, -1.9, 10, c, .9) + leafShape(120, 12, -1.2, 10, c, .9);
        break;
      case "snow":
        o = L(24, 100, .9, .7) + L(140, 216, .9, .7) + flake(120, 12, 9, c, 1.2, 1) + flake(92, 12, 4, c, .9, .8) + flake(148, 12, 4, c, .9, .8);
        break;
      default:
        if(DIVIDERS[kind]){ const r = DIVIDERS[kind](c, L); o = r.o || r; defs = r.defs || ""; }
        else o = L(40, 200);
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="24" viewBox="0 0 240 24">${defs ? "<defs>" + defs + "</defs>" : ""}${o}</svg>`;
  }
  /* 縦組み用に 90 度回した飾り罫 */
  function dividerV(kind, c){
    const s = divider(kind, c);
    if(!s) return "";
    const inner = s.replace(/^<svg[^>]*>/, "").replace(/<\/svg>$/, "");
    return `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="240" viewBox="0 0 24 240"><g transform="translate(24,0) rotate(90)">${inner}</g></svg>`;
  }

  /* ---------------------------------------------------------
     頭文字の地
  --------------------------------------------------------- */
  function dropcapBG(kind, c, accent, paper){
    if(DROPCAPS[kind]) return DROPCAPS[kind](c, accent, paper);
    if(kind === "gilded"){
      return `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100"><defs>${goldDefs("g", accent)}</defs>`
        + `<rect x="2" y="2" width="96" height="96" fill="url(#g)"/><rect x="7" y="7" width="86" height="86" fill="none" stroke="${mix(accent, "#3a2808", .5)}" stroke-width="1.2"/>`
        + `<g fill="none" stroke="${mix(accent, "#fff6d0", .5)}" stroke-width="1" opacity=".7"><path d="M10,30 C18,26 22,18 20,10 M90,30 C82,26 78,18 80,10 M10,70 C18,74 22,82 20,90 M90,70 C82,74 78,82 80,90"/></g>`
        + `<rect x="2" y="2" width="96" height="96" fill="none" stroke="${mix(accent, "#3a2808", .55)}" stroke-width="2"/></svg>`;
    }
    // ornate：淡い地に唐草
    const bg = rgba(accent, .14);
    return `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100">`
      + `<rect x="2" y="2" width="96" height="96" fill="${bg}" stroke="${accent}" stroke-width="1.6"/>`
      + `<rect x="7" y="7" width="86" height="86" fill="none" stroke="${accent}" stroke-width=".7" opacity=".7"/>`
      + `<g fill="none" stroke="${accent}" stroke-width="1.1" opacity=".75" stroke-linecap="round">`
      + `<path d="M10,26 C10,16 16,10 26,10 C20,14 18,18 20,24 C22,28 26,28 27,25"/><path d="M90,26 C90,16 84,10 74,10 C80,14 82,18 80,24 C78,28 74,28 73,25"/>`
      + `<path d="M10,74 C10,84 16,90 26,90 C20,86 18,82 20,76 C22,72 26,72 27,75"/><path d="M90,74 C90,84 84,90 74,90 C80,86 82,82 80,76 C78,72 74,72 73,75"/></g>`
      + leafShape(50, 8, 0, 9, accent, .6) + leafShape(50, 8, Math.PI, 9, accent, .6)
      + leafShape(50, 92, 0, 9, accent, .6) + leafShape(50, 92, Math.PI, 9, accent, .6) + `</svg>`;
  }

  /* ---------------------------------------------------------
     印（自由配置の挿絵として置く）
  --------------------------------------------------------- */
  function sealWax(color, emblem){
    const r = rng(hashStr(color + emblem));
    let d = "";
    const n = 40;
    for(let i = 0; i <= n; i++){
      const a = i / n * Math.PI * 2, rr = 170 + (r() - .5) * 18 + (i % 7 === 0 ? 12 : 0);
      d += (i ? "L" : "M") + n2(200 + Math.cos(a) * rr) + "," + n2(200 + Math.sin(a) * rr);
    }
    const lt = mix(color, "#ffffff", .35), dk = mix(color, "#000000", .45);
    const em = emblem === "star" ? star5(203, 203, 58, lt, .45) + star5(200, 200, 58, dk, .85)
      : emblem === "rose" ? `<g fill="none" stroke="${dk}" stroke-width="7" opacity=".85"><circle cx="200" cy="200" r="22"/><path d="M200,178 C230,150 262,190 222,212 C250,246 200,262 190,228 C160,258 128,214 168,200 C140,168 182,146 200,178"/></g>`
      : emblem === "crown" ? `<path d="M143,239 L131,171 L171,199 L203,153 L235,199 L275,171 L263,239 Z" fill="${lt}" opacity=".45"/><path d="M140,236 L128,168 L168,196 L200,150 L232,196 L272,168 L260,236 Z" fill="${dk}" opacity=".85"/>`
      : `<text x="203" y="239" text-anchor="middle" font-family='Cinzel,"Palatino Linotype",Georgia,serif' font-size="124" fill="${lt}" opacity=".55">${esc(emblem || "G")}</text>`
        + `<text x="200" y="236" text-anchor="middle" font-family='Cinzel,"Palatino Linotype",Georgia,serif' font-size="124" fill="${dk}" opacity=".9">${esc(emblem || "G")}</text>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400"><defs>`
      + `<radialGradient id="w" cx=".38" cy=".34" r=".75"><stop offset="0" stop-color="${lt}"/><stop offset=".55" stop-color="${color}"/><stop offset="1" stop-color="${dk}"/></radialGradient>`
      + `<radialGradient id="i" cx=".6" cy=".65" r=".7"><stop offset="0" stop-color="${dk}"/><stop offset="1" stop-color="${color}"/></radialGradient></defs>`
      + `<path d="${d}Z" fill="url(#w)"/>`
      + `<circle cx="200" cy="200" r="118" fill="url(#i)" stroke="${dk}" stroke-width="5" opacity=".95"/>`
      + `<circle cx="200" cy="200" r="104" fill="none" stroke="${lt}" stroke-width="2.5" opacity=".45"/>`
      + em
      + `<ellipse cx="150" cy="118" rx="44" ry="16" transform="rotate(-30 150 118)" fill="#ffffff" opacity=".22"/></svg>`;
  }
  function sealRed(text, color){
    const t = (text || "写本工房").replace(/\s/g, "").slice(0, 4).split("");
    while(t.length < 4) t.push("");
    const font = '"Yuji Syuku","Shippori Mincho B1","Shippori Mincho","Yu Mincho",serif';
    // 右上→右下→左上→左下（縦書きの順）
    const pos = [[292, 172], [292, 330], [108, 172], [108, 330]];
    const chars = t.map((ch, i) => ch ? `<text x="${pos[i][0]}" y="${pos[i][1]}" text-anchor="middle" font-family='${font}' font-size="150" font-weight="700" fill="${color}">${esc(ch)}</text>` : "").join("");
    return `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400"><defs>`
      + `<filter id="r" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="7" result="n"/>`
      + `<feDisplacementMap in="SourceGraphic" in2="n" scale="7"/><feComponentTransfer><feFuncA type="discrete" tableValues="0 1 1 1 1"/></feComponentTransfer></filter>`
      + `<filter id="m"><feTurbulence type="fractalNoise" baseFrequency=".06" numOctaves="3" seed="3"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -2.2 1.35"/><feComposite in="SourceGraphic" operator="in"/></filter></defs>`
      + `<g filter="url(#r)" opacity=".9"><g filter="url(#m)">`
      + `<rect x="18" y="18" width="364" height="364" rx="16" fill="none" stroke="${color}" stroke-width="18"/>`
      + chars + `</g></g></svg>`;
  }
  function magicCircle(color){
    const c = color;
    let o = `<circle cx="200" cy="200" r="186" fill="none" stroke="${c}" stroke-width="3"/><circle cx="200" cy="200" r="172" fill="none" stroke="${c}" stroke-width="1.5"/>`
      + `<circle cx="200" cy="200" r="128" fill="none" stroke="${c}" stroke-width="2"/><circle cx="200" cy="200" r="60" fill="none" stroke="${c}" stroke-width="2"/>`;
    // ルーン環
    for(let i = 0; i < 24; i++){
      const a = i / 24 * Math.PI * 2 - Math.PI / 2, x = 200 + Math.cos(a) * 150, y = 200 + Math.sin(a) * 150;
      o += `<g transform="rotate(${n2(a * 180 / Math.PI + 90)} ${n2(x)} ${n2(y)})">${rune(x, y, i * 7 + 3, 1.7, c, 2)}</g>`;
    }
    // 六芒星
    let t1 = "", t2 = "";
    for(let k = 0; k < 3; k++){ const a = -Math.PI / 2 + k * 2 * Math.PI / 3; t1 += (k ? "L" : "M") + n2(200 + Math.cos(a) * 128) + "," + n2(200 + Math.sin(a) * 128); }
    for(let k = 0; k < 3; k++){ const a = Math.PI / 2 + k * 2 * Math.PI / 3; t2 += (k ? "L" : "M") + n2(200 + Math.cos(a) * 128) + "," + n2(200 + Math.sin(a) * 128); }
    o += `<path d="${t1}Z${t2}Z" fill="none" stroke="${c}" stroke-width="2"/>`;
    for(let k = 0; k < 6; k++){ const a = -Math.PI / 2 + k * Math.PI / 3; o += `<circle cx="${n2(200 + Math.cos(a) * 128)}" cy="${n2(200 + Math.sin(a) * 128)}" r="9" fill="${c}"/>`; }
    o += star5(200, 200, 44, c, .9) + `<circle cx="200" cy="200" r="10" fill="none" stroke="${mix(c, "#ffffff", .5)}" stroke-width="2"/>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400"><g opacity=".92">${o}</g></svg>`;
  }
  function compass(color, accent){
    const c = color, a2 = accent || color;
    const pt = (r1, r2, n, rot, f1, f2) => {
      let o = "";
      for(let i = 0; i < n; i++){
        const a = rot + i / n * Math.PI * 2, b1 = a - Math.PI / n, b2 = a + Math.PI / n;
        const tip = [200 + Math.cos(a) * r1, 200 + Math.sin(a) * r1];
        const l = [200 + Math.cos(b1) * r2, 200 + Math.sin(b1) * r2], r = [200 + Math.cos(b2) * r2, 200 + Math.sin(b2) * r2];
        o += `<path d="M200,200 L${n2(tip[0])},${n2(tip[1])} L${n2(l[0])},${n2(l[1])} Z" fill="${f1}"/><path d="M200,200 L${n2(tip[0])},${n2(tip[1])} L${n2(r[0])},${n2(r[1])} Z" fill="${f2}" stroke="${c}" stroke-width="1"/>`;
      }
      return o;
    };
    let o = `<circle cx="200" cy="200" r="180" fill="none" stroke="${c}" stroke-width="2.4"/><circle cx="200" cy="200" r="166" fill="none" stroke="${c}" stroke-width="1"/>`;
    for(let i = 0; i < 64; i++){ const a = i / 64 * Math.PI * 2, r1 = 166, r2 = i % 8 ? 158 : 148; o += `<path d="M${n2(200 + Math.cos(a) * r1)},${n2(200 + Math.sin(a) * r1)} L${n2(200 + Math.cos(a) * r2)},${n2(200 + Math.sin(a) * r2)}" stroke="${c}" stroke-width="1.1"/>`; }
    o += pt(120, 22, 8, -Math.PI / 2 + Math.PI / 8, rgba(c, .25), "#fff0");
    o += pt(160, 30, 4, -Math.PI / 2, c, mix(a2, "#ffffff", .6));
    o += `<circle cx="200" cy="200" r="12" fill="${a2}" stroke="${c}" stroke-width="2"/>`;
    const lab = (t, x, y) => `<text x="${x}" y="${y}" text-anchor="middle" font-family='Cinzel,"Palatino Linotype",Georgia,serif' font-size="30" fill="${c}">${t}</text>`;
    o += lab("N", 200, 12 + 20) + lab("S", 200, 398) + lab("E", 385, 211) + lab("W", 16, 211);
    return `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400">${o}</svg>`;
  }
  function crest(color, accent){
    const c = color, a = accent || color;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="440" viewBox="0 0 400 440"><defs>${goldDefs("g", a)}</defs>`
      + `<path d="M200,40 C150,40 100,28 70,20 V190 C70,300 150,370 200,410 C250,370 330,300 330,190 V20 C300,28 250,40 200,40 Z" fill="${rgba(c, .9)}" stroke="url(#g)" stroke-width="10"/>`
      + `<path d="M200,62 C158,62 118,52 92,46 V190 C92,288 160,348 200,382 C240,348 308,288 308,190 V46 C282,52 242,62 200,62 Z" fill="none" stroke="url(#g)" stroke-width="3"/>`
      + `<g transform="translate(200,210) scale(3.2)" fill="url(#g)"><path d="M0,-30 C10,-15 10,-5 0,12 C-10,-5 -10,-15 0,-30 Z"/>`
      + `<path d="M0,0 C15,-20 40,-15 35,5 C25,-5 12,0 0,14 C-12,0 -25,-5 -35,5 C-40,-15 -15,-20 0,0 Z"/><rect x="-18" y="14" width="36" height="6"/>`
      + `<path d="M-8,20 C-8,28 8,28 8,20 Z"/></g></svg>`;
  }
  function fleuron(color){
    return `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="220" viewBox="0 0 400 220"><g fill="none" stroke="${color}" stroke-width="5" stroke-linecap="round">`
      + `<path d="M200,110 C170,60 110,50 80,80 C60,100 70,140 100,140 C124,140 130,116 116,104"/>`
      + `<path d="M200,110 C230,60 290,50 320,80 C340,100 330,140 300,140 C276,140 270,116 284,104"/>`
      + `<path d="M200,110 C180,150 150,176 110,180 M200,110 C220,150 250,176 290,180"/>`
      + `<path d="M40,110 H70 M330,110 H360"/></g><path d="M200,40 L216,110 L200,180 L184,110 Z" fill="${color}"/></svg>`;
  }
  const STAMPS = [
    ["wax", "封蝋（紋）"], ["waxStar", "封蝋（星）"], ["waxRose", "封蝋（薔薇）"], ["waxCrown", "封蝋（王冠）"],
    ["seal", "朱印"], ["magic", "魔法陣"], ["compass", "羅針図"], ["crest", "紋章"], ["fleuron", "花形飾り"]
  ];
  function stamp(kind, opt){
    opt = opt || {};
    const red = opt.color || "#8e1c16";
    switch(kind){
      case "wax": return sealWax(opt.color || "#8a1d18", opt.text || "G");
      case "waxStar": return sealWax(opt.color || "#2c3a2a", "star");
      case "waxRose": return sealWax(opt.color || "#6a1426", "rose");
      case "waxCrown": return sealWax(opt.color || "#5a3a10", "crown");
      case "seal": return sealRed(opt.text, opt.color || "#b8281c");
      case "magic": return magicCircle(opt.color || red);
      case "compass": return compass(opt.color || "#3a2e22", opt.accent || "#b08a35");
      case "crest": return crest(opt.color || "#1f2a44", opt.accent || "#c9a54f");
      case "fleuron": return fleuron(opt.color || "#7a2b22");
    }
    if(STAMP_MORE[kind]) return STAMP_MORE[kind](opt);
    return "";
  }
  const hasDropBG = kind => kind === "gilded" || kind === "ornate" || !!DROPCAPS[kind];
  const H = { goldDefs, rect, dia, star4, star5, flake, flourish, scroll, leafShape, rune, RUNES };

  return { frame, divider, dividerV, dropcapBG, hasDropBG, stamp, STAMPS, FRAMES, DIVIDERS, DROPCAPS, STAMP_MORE, H };
})();

/* 丁付の飾り */
function folioText(i){
  // 最初の何丁かは丁付を付けない（扉など）。数え始めの数は自由に（数えるのは 1 丁目から）
  if(i < (S.folioSkip || 0)) return "";
  const n = i + (S.folioStart == null ? 1 : +S.folioStart);
  if(n < 1) return "";
  let t = S.folio === "arabic" ? String(n) : S.folio === "roman" ? roman(n) : S.folio === "kanji" ? kanji(n) : "";
  if(!t) return "";
  switch(S.folioDeco){
    case "dots": return "· " + t + " ·";
    case "dashes": return "— " + t + " —";
    case "brackets": return "[ " + t + " ]";
    case "kakko": return "〔" + t + "〕";
    case "stars": return "✦ " + t + " ✦";
    case "leaves": return "❧ " + t + " ☙";
  }
  return t;
}

export { svgURL, n2, Orn, folioText };
