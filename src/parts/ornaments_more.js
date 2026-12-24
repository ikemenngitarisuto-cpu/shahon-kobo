/* =========================================================
   飾り（追補）：枠・飾り罫・頭文字の地・印を足す
   04_ornaments.js の登録口（FRAMES / DIVIDERS / DROPCAPS / STAMP_MORE）に入れる
========================================================= */
import { clamp, esc, mix, rgba, rng } from "../base/util.js";
import { Orn, n2 } from "./ornaments.js";

(() => {
  const { rect, dia, star4, star5, flake, leafShape, rune, goldDefs } = Orn.H;
  const FR = Orn.FRAMES, DV = Orn.DIVIDERS, DC = Orn.DROPCAPS, ST = Orn.STAMP_MORE;
  const TAU = Math.PI * 2;
  const pathOf = pts => "M" + pts.map(p => n2(p[0]) + "," + n2(p[1])).join(" L");
  const line = (x1, y1, x2, y2, c, sw, op) => `<path d="M${n2(x1)},${n2(y1)} L${n2(x2)},${n2(y2)}" stroke="${c}" stroke-width="${sw || 1}" stroke-linecap="round" opacity="${op == null ? 1 : op}"/>`;
  const circ = (x, y, r, fill, st, sw, op) => `<circle cx="${n2(x)}" cy="${n2(y)}" r="${n2(r)}" fill="${fill || "none"}"${st ? ` stroke="${st}" stroke-width="${sw || 1}"` : ""} opacity="${op == null ? 1 : op}"/>`;
  /* 四辺をなぞる（a→b の線分ごとに fn） */
  const sides = (X, inset, fn) => {
    const { x0, y0, x1, y1 } = X, d = inset || 0;
    return fn(x0 + d, y0 + d, x1 - d, y0 + d, 0) + fn(x1 - d, y0 + d, x1 - d, y1 - d, 1) + fn(x1 - d, y1 - d, x0 + d, y1 - d, 2) + fn(x0 + d, y1 - d, x0 + d, y0 + d, 3);
  };
  /* 正弦の帯（a→b の中心線に沿って、振幅 amp、半周期 per） */
  function waveD(ax, ay, bx, by, amp, per, ph, t0, t1){
    const L = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / L, uy = (by - ay) / L, px = -uy, py = ux;
    const a = t0 == null ? 0 : t0, b = t1 == null ? L : t1;
    let d = "";
    for(let t = a; t <= b + .01; t += 2){
      const s = Math.sin(t / per * Math.PI + ph) * amp;
      d += (t === a ? "M" : "L") + n2(ax + ux * t + px * s) + "," + n2(ay + uy * t + py * s);
    }
    return d;
  }
  const pentagram = (x, y, r, c, sw, op) => {
    let d = "";
    for(let i = 0; i <= 5; i++){ const a = -Math.PI / 2 + i * 4 * Math.PI / 5; d += (i ? "L" : "M") + n2(x + Math.cos(a) * r) + "," + n2(y + Math.sin(a) * r); }
    return `<path d="${d}" fill="none" stroke="${c}" stroke-width="${sw || 1}" stroke-linejoin="round" opacity="${op == null ? 1 : op}"/>`;
  };
  const gear = (x, y, r, teeth, c, fill, sw) => {
    let d = "";
    const n = teeth * 4;
    for(let i = 0; i <= n; i++){
      const a = i / n * TAU, rr = (i % 4 < 2) ? r : r * .8;
      d += (i ? "L" : "M") + n2(x + Math.cos(a) * rr) + "," + n2(y + Math.sin(a) * rr);
    }
    return `<path d="${d}Z" fill="${fill || "none"}" stroke="${c}" stroke-width="${sw || 1.2}" stroke-linejoin="round"/>` + circ(x, y, r * .42, "none", c, sw || 1.2) + circ(x, y, r * .14, c);
  };
  const bone = (x1, y1, x2, y2, r, c) => {
    const L = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / L, uy = (y2 - y1) / L, px = -uy, py = ux;
    let o = line(x1 + ux * r, y1 + uy * r, x2 - ux * r, y2 - uy * r, c, r * 1.1);
    for(const [x, y, s] of [[x1, y1, 1], [x2, y2, -1]]) for(const q of [-1, 1]) o += circ(x + ux * r * .5 * s + px * r * .62 * q, y + uy * r * .5 * s + py * r * .62 * q, r * .72, c);
    return o;
  };
  const skull = (x, y, s, c, paper) =>
    `<g transform="translate(${n2(x)},${n2(y)}) scale(${n2(s)})">`
    + `<path d="M-11,2 C-13,-10 -6,-15 0,-15 C6,-15 13,-10 11,2 C11,5 9,6 7,7 V11 H-7 V7 C-9,6 -11,5 -11,2 Z" fill="${c}"/>`
    + `<ellipse cx="-4.6" cy="-1.5" rx="3.1" ry="3.4" fill="${paper}"/><ellipse cx="4.6" cy="-1.5" rx="3.1" ry="3.4" fill="${paper}"/>`
    + `<path d="M0,3 L-1.6,6 H1.6 Z" fill="${paper}"/><path d="M-4,11 V8.5 M-1.3,11 V8.5 M1.3,11 V8.5 M4,11 V8.5" stroke="${paper}" stroke-width=".9"/></g>`;
  const sun = (x, y, r, c, rays) => {
    let o = circ(x, y, r, "none", c, 1.2) + circ(x, y, r * .55, c, null, 0, .35);
    for(let i = 0; i < (rays || 12); i++){
      const a = i / (rays || 12) * TAU, r1 = r * 1.25, r2 = r * (i % 2 ? 1.6 : 1.95);
      o += line(x + Math.cos(a) * r1, y + Math.sin(a) * r1, x + Math.cos(a) * r2, y + Math.sin(a) * r2, c, i % 2 ? .8 : 1.2);
    }
    return o;
  };
  const crescent = (x, y, r, c, rot) =>
    `<path d="M${n2(x)},${n2(y - r)} A${n2(r)},${n2(r)} 0 1 0 ${n2(x)},${n2(y + r)} A${n2(r * .78)},${n2(r * .78)} 0 1 1 ${n2(x)},${n2(y - r)} Z" fill="${c}" transform="rotate(${rot || 0} ${n2(x)} ${n2(y)})"/>`;
  /* 雷文（四角い渦の連なり） */
  const fret = (x, y, len, hgt, c, sw) => {
    const u = hgt / 4, step = hgt;
    let d = "";
    for(let t = 0; t + step <= len + .1; t += step){
      const X0 = x + t;
      d += `M${n2(X0)},${n2(y + hgt)} V${n2(y)} H${n2(X0 + 3 * u)} V${n2(y + 3 * u)} H${n2(X0 + u)} V${n2(y + u)} H${n2(X0 + 2 * u)} V${n2(y + 2 * u)} `;
      d += `M${n2(X0)},${n2(y + hgt)} H${n2(X0 + step)} `;
    }
    return `<path d="${d}" fill="none" stroke="${c}" stroke-width="${sw || 1}" stroke-linecap="square"/>`;
  };
  const fiveFlower = (x, y, r, c, center) => {
    let o = "";
    for(let i = 0; i < 5; i++){ const a = -Math.PI / 2 + i * TAU / 5; o += `<ellipse cx="${n2(x + Math.cos(a) * r * .55)}" cy="${n2(y + Math.sin(a) * r * .55)}" rx="${n2(r * .5)}" ry="${n2(r * .36)}" transform="rotate(${n2(a * 180 / Math.PI)} ${n2(x + Math.cos(a) * r * .55)} ${n2(y + Math.sin(a) * r * .55)})" fill="${c}"/>`; }
    return o + circ(x, y, r * .26, center || "#d8b04a");
  };

  /* =========================================================
     枠
  ========================================================= */

  /* ケルトの組紐：二本の帯が交互に上下をくぐる */
  FR.knot = X => {
    const { x0, y0, x1, y1, w, hh, c, paper, sc } = X;
    const b = 13 * clamp(sc, .75, 1.1), half = b / 2;
    let o = rect(x0, y0, w, hh, c, 1.3, .9) + rect(x0 + b, y0 + b, w - 2 * b, hh - 2 * b, c, 1.3, .9);
    const rib = (d, wide) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${n2(wide)}" stroke-linecap="butt"/><path d="${d}" fill="none" stroke="${paper}" stroke-width="${n2(wide * .45)}" stroke-linecap="butt"/>`;
    const side = (ax, ay, bx, by) => {
      const L = Math.hypot(bx - ax, by - ay), n = Math.max(2, Math.round(L / (b * 2.4))), per = L / n, amp = b * .3;
      let s = rib(waveD(ax, ay, bx, by, amp, per, 0), b * .34) + rib(waveD(ax, ay, bx, by, amp, per, Math.PI), b * .34);
      // 交差のひとつおきに、最初の帯を上へ描き直す
      for(let k = 1; k < n; k += 2) s += rib(waveD(ax, ay, bx, by, amp, per, 0, k * per - per * .32, k * per + per * .32), b * .34);
      return s;
    };
    o += side(x0 + b, y0 + half, x1 - b, y0 + half) + side(x0 + b, y1 - half, x1 - b, y1 - half)
      + side(x0 + half, y0 + b, x0 + half, y1 - b) + side(x1 - half, y0 + b, x1 - half, y1 - b);
    const knotC = (x, y) => {
      const r = b * .95;
      let s = circ(x, y, r, paper, c, 1.3);
      for(let i = 0; i < 4; i++){
        const a = i * Math.PI / 2 + Math.PI / 4;
        s += `<circle cx="${n2(x + Math.cos(a) * r * .38)}" cy="${n2(y + Math.sin(a) * r * .38)}" r="${n2(r * .42)}" fill="none" stroke="${c}" stroke-width="1.1"/>`;
      }
      return s + circ(x, y, r * .16, c);
    };
    o += knotC(x0 + half, y0 + half) + knotC(x1 - half, y0 + half) + knotC(x0 + half, y1 - half) + knotC(x1 - half, y1 - half);
    return { o };
  };

  /* 時祷書：余白いっぱいの蔦と小花、金の点 */
  FR.hours = X => {
    const { W, H, c, marg, rubric, accent, seed } = X;
    const rand = rng(seed ^ 0x40b5);
    const bx = clamp(marg.mx * .72, 18, 70), bt = clamp(marg.mt * .72, 18, 70), bb = clamp(marg.mb * .72, 18, 70);
    const ox = clamp(marg.mx * .14, 6, 16), ot = clamp(marg.mt * .14, 6, 16), ob = clamp(marg.mb * .14, 6, 16);
    const blue = "#33508f", green = "#4f6b38", gold = accent;
    let o = rect(ox, ot, W - 2 * ox, H - ot - ob, gold, 1.4, .9);
    o += rect(bx + ox, bt + ot, W - 2 * (bx + ox), H - (bt + ot) - (bb + ob), gold, 2.2, .9);
    // 帯の中を蔦がめぐる
    const band = (ax, ay, bx2, by2, thick) => {
      const L = Math.hypot(bx2 - ax, by2 - ay), ux = (bx2 - ax) / L, uy = (by2 - ay) / L, px = -uy, py = ux;
      const per = 24, amp = thick * .22;
      let s = `<path d="${waveD(ax, ay, bx2, by2, amp, per, 0)}" fill="none" stroke="${mix(gold, "#3a2808", .25)}" stroke-width="1.1" opacity=".85"/>`
        + `<path d="${waveD(ax, ay, bx2, by2, amp * .7, per * 1.5, Math.PI / 3)}" fill="none" stroke="${mix(gold, "#3a2808", .1)}" stroke-width=".6" opacity=".55"/>`;
      for(let t = per * .5, i = 0; t < L - 6; t += per, i++){
        const side = i % 2 ? 1 : -1;
        const cx = ax + ux * t + px * amp * side, cy = ay + uy * t + py * amp * side;
        const ex = cx + px * side * thick * .3 + ux * 8, ey = cy + py * side * thick * .3 + uy * 8;
        s += `<path d="M${n2(cx)},${n2(cy)} Q${n2(cx + px * side * thick * .25)},${n2(cy + py * side * thick * .25)} ${n2(ex)},${n2(ey)}" fill="none" stroke="${mix(gold, "#3a2808", .25)}" stroke-width=".8" opacity=".85"/>`;
        const r = rand();
        if(r < .42) s += fiveFlower(ex, ey, 4.6, rand() < .5 ? rubric : blue, gold);
        else if(r < .8){
          const a = Math.atan2(ey - cy, ex - cx);
          s += leafShape(ex, ey, a - .5, 7, rand() < .6 ? gold : green, .9) + leafShape(ex, ey, a + .5, 7, rand() < .6 ? gold : green, .9);
        } else s += circ(ex, ey, 2.4, gold, mix(gold, "#3a2808", .4), .5);
        // 帯のもう一方の側にも金の点
        s += circ(cx - px * side * thick * .28 + ux * 4, cy - py * side * thick * .28 + uy * 4, 1.5, gold, null, 0, .9);
      }
      return s;
    };
    const mt2 = (ot + bt + ot) / 2, mb2 = H - (ob + bb + ob) / 2, mxl = (ox + bx + ox) / 2, mxr = W - mxl;
    o += band(mxl, mt2, mxr, mt2, bt) + band(mxl, mb2, mxr, mb2, bb) + band(mxl, mt2, mxl, mb2, bx) + band(mxr, mt2, mxr, mb2, bx);
    // 四隅に大きめの花
    for(const [x, y] of [[mxl, mt2], [mxr, mt2], [mxl, mb2], [mxr, mb2]]) o += circ(x, y, 9, rgba(gold, .25), gold, 1.2) + fiveFlower(x, y, 7, rubric, gold);
    return { o };
  };

  /* 薬草書：細い二重罫と、四隅・辺の中ほどの草の小枝 */
  FR.herbal = X => {
    const { x0, y0, x1, y1, w, hh, c, sc, W, H } = X;
    const g = mix(c, "#4f6b38", .45);
    let o = rect(x0, y0, w, hh, c, 1.1, .85) + rect(x0 + 4, y0 + 4, w - 8, hh - 8, c, .6, .65);
    const sprig = (x, y, a, L) => {
      const ca = Math.cos(a), sa = Math.sin(a);
      let s = `<path d="M${n2(x)},${n2(y)} Q${n2(x + ca * L * .5 - sa * 4)},${n2(y + sa * L * .5 + ca * 4)} ${n2(x + ca * L)},${n2(y + sa * L)}" fill="none" stroke="${g}" stroke-width="1"/>`;
      for(let i = 1; i <= 5; i++){
        const t = i / 6, px = x + ca * L * t, py = y + sa * L * t, sz = L * (.28 - t * .12);
        s += leafShape(px, py, a - .9, sz, g, .75) + leafShape(px, py, a + .9, sz, g, .75);
      }
      return s + fiveFlower(x + ca * L, y + sa * L, 4, mix(c, "#a04a5a", .5), mix(c, "#d8b04a", .4));
    };
    const L = 44 * sc;
    o += sprig(x0 + 6, y0 + 6, Math.PI / 4, L) + sprig(x1 - 6, y0 + 6, Math.PI * 3 / 4, L) + sprig(x0 + 6, y1 - 6, -Math.PI / 4, L) + sprig(x1 - 6, y1 - 6, -Math.PI * 3 / 4, L);
    o += sprig(W / 2 - 18 * sc, y0 + 2, 0, 36 * sc) + sprig(W / 2 + 18 * sc, y0 + 2, Math.PI, 36 * sc);
    o += sprig(W / 2 - 18 * sc, y1 - 2, 0, 36 * sc) + sprig(W / 2 + 18 * sc, y1 - 2, Math.PI, 36 * sc);
    void H;
    return { o };
  };

  /* 死霊術：骨の交差と髑髏 */
  FR.bones = X => {
    const { x0, y0, x1, y1, w, hh, c, sc, W, paper } = X;
    let o = rect(x0, y0, w, hh, c, 1.6, .9) + rect(x0 + 6, y0 + 6, w - 12, hh - 12, c, .7, .6);
    const cross = (x, y) => { const L = 18 * sc, r = 2.4 * sc; return circ(x, y, 15 * sc, paper) + bone(x - L, y - L, x + L, y + L, r, c) + bone(x + L, y - L, x - L, y + L, r, c); };
    o += cross(x0, y0) + cross(x1, y0) + cross(x0, y1) + cross(x1, y1);
    o += `<rect x="${n2(W / 2 - 22 * sc)}" y="${n2(y0 - 18 * sc)}" width="${n2(44 * sc)}" height="${n2(34 * sc)}" fill="${paper}"/>` + skull(W / 2, y0 - 1 * sc, 1.25 * sc, c, paper);
    o += `<rect x="${n2(W / 2 - 34 * sc)}" y="${n2(y1 - 6 * sc)}" width="${n2(68 * sc)}" height="${n2(12 * sc)}" fill="${paper}"/>` + bone(W / 2 - 30 * sc, y1, W / 2 + 30 * sc, y1, 2.4 * sc, c);
    return { o };
  };

  /* 封印の鎖と錠前 */
  FR.chain = X => {
    const { x0, y0, x1, y1, w, hh, c, sc, W, paper } = X;
    let o = rect(x0 + 9, y0 + 9, w - 18, hh - 18, c, .8, .6);
    const lk = 15 * clamp(sc, .7, 1.1);
    const links = (ax, ay, bx, by) => {
      const L = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / L, uy = (by - ay) / L, n = Math.floor(L / lk), ang = Math.atan2(uy, ux) * 180 / Math.PI;
      let s = "";
      for(let i = 0; i < n; i++){
        const t = (i + .5) * L / n, x = ax + ux * t, y = ay + uy * t;
        if(i % 2 === 0) s += `<ellipse cx="${n2(x)}" cy="${n2(y)}" rx="${n2(lk * .62)}" ry="${n2(lk * .3)}" transform="rotate(${n2(ang)} ${n2(x)} ${n2(y)})" fill="none" stroke="${c}" stroke-width="${n2(2.2 * sc)}"/>`
          + `<ellipse cx="${n2(x)}" cy="${n2(y - .8)}" rx="${n2(lk * .5)}" ry="${n2(lk * .16)}" transform="rotate(${n2(ang)} ${n2(x)} ${n2(y)})" fill="none" stroke="${mix(c, "#ffffff", .45)}" stroke-width=".6" opacity=".6"/>`;
        else s += `<rect x="${n2(x - lk * .62)}" y="${n2(y - 1.6 * sc)}" width="${n2(lk * 1.24)}" height="${n2(3.2 * sc)}" rx="${n2(1.6 * sc)}" transform="rotate(${n2(ang)} ${n2(x)} ${n2(y)})" fill="${c}"/>`;
      }
      return s;
    };
    o += links(x0, y0, x1, y0) + links(x1, y0, x1, y1) + links(x1, y1, x0, y1) + links(x0, y1, x0, y0);
    for(const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) o += circ(x, y, 6 * sc, c) + circ(x, y, 2.6 * sc, paper);
    // 錠前
    const s = sc * 1.1, cx = W / 2, cy = y1;
    o += `<g transform="translate(${n2(cx)},${n2(cy)}) scale(${n2(s)})">`
      + `<path d="M-9,-6 V-14 A9,9 0 0 1 9,-14 V-6" fill="none" stroke="${c}" stroke-width="3.4"/>`
      + `<rect x="-15" y="-7" width="30" height="24" rx="3" fill="${c}"/>`
      + `<rect x="-12" y="-4" width="24" height="18" rx="2" fill="none" stroke="${mix(c, "#ffffff", .4)}" stroke-width=".8" opacity=".6"/>`
      + `<circle cx="0" cy="3" r="3.2" fill="${paper}"/><path d="M-1.4,4 L-2.4,11 H2.4 L1.4,4 Z" fill="${paper}"/></g>`;
    return { o };
  };

  /* 占星の暦：日・月・星 */
  FR.celestial = X => {
    const { x0, y0, x1, y1, w, hh, c, sc, W, H, paper } = X;
    const g2 = 9;
    let o = rect(x0, y0, w, hh, c, 1.3, .9) + rect(x0 + g2, y0 + g2, w - 2 * g2, hh - 2 * g2, c, .8, .8);
    let i = 0;
    for(let x = x0 + 40; x < x1 - 40; x += 24) o += (i++ % 3 ? circ(x, y0 + g2 / 2, .9, c) : star4(x, y0 + g2 / 2, 3.2, c, .9)) + (i % 3 ? circ(x, y1 - g2 / 2, .9, c) : star4(x, y1 - g2 / 2, 3.2, c, .9));
    for(let y = y0 + 40; y < y1 - 40; y += 24) o += (i++ % 3 ? circ(x0 + g2 / 2, y, .9, c) : star4(x0 + g2 / 2, y, 3.2, c, .9)) + (i % 3 ? circ(x1 - g2 / 2, y, .9, c) : star4(x1 - g2 / 2, y, 3.2, c, .9));
    const r = 11 * sc;
    o += circ(W / 2, y0 + g2 / 2, r * 2.1, paper) + sun(W / 2, y0 + g2 / 2, r, c, 16);
    o += circ(W / 2, y1 - g2 / 2, r * 1.5, paper) + crescent(W / 2, y1 - g2 / 2, r * 1.1, c, -30) + star4(W / 2 + r * .9, y1 - g2 / 2 - r * .5, 3.4, c, 1);
    // 四隅：惑星の輪、星、月の満ち欠け
    const pc = (x, y) => circ(x, y, 12 * sc, paper, c, 1);
    o += pc(x0 + g2 / 2, y0 + g2 / 2) + `<ellipse cx="${n2(x0 + g2 / 2)}" cy="${n2(y0 + g2 / 2)}" rx="${n2(11 * sc)}" ry="${n2(3.2 * sc)}" transform="rotate(-20 ${n2(x0 + g2 / 2)} ${n2(y0 + g2 / 2)})" fill="none" stroke="${c}" stroke-width="1"/>` + circ(x0 + g2 / 2, y0 + g2 / 2, 5 * sc, c);
    o += pc(x1 - g2 / 2, y0 + g2 / 2) + star5(x1 - g2 / 2, y0 + g2 / 2, 8 * sc, c, 1);
    o += pc(x0 + g2 / 2, y1 - g2 / 2) + crescent(x0 + g2 / 2, y1 - g2 / 2, 7 * sc, c, 20);
    o += pc(x1 - g2 / 2, y1 - g2 / 2) + circ(x1 - g2 / 2, y1 - g2 / 2, 6 * sc, c) + circ(x1 - g2 / 2, y1 - g2 / 2, 8.5 * sc, "none", c, .8);
    void H;
    return { o };
  };

  /* 漢籍の版本：四周双辺、魚尾、書耳 */
  FR.kanseki = X => {
    const { x0, y0, w, hh, c, W, sc } = X;
    let o = rect(x0, y0, w, hh, c, 3.2, .95) + rect(x0 + 5, y0 + 5, w - 10, hh - 10, c, 1, .9);
    const s = clamp(sc, .7, 1.2), fx = W / 2;
    // 魚尾（黒い燕尾形）
    o += `<path d="M${n2(fx - 14 * s)},${n2(y0 + 5)} H${n2(fx + 14 * s)} V${n2(y0 + 5 + 13 * s)} L${n2(fx)},${n2(y0 + 5 + 6 * s)} L${n2(fx - 14 * s)},${n2(y0 + 5 + 13 * s)} Z" fill="${c}"/>`;
    o += line(fx - 14 * s, y0 + 5 + 17 * s, fx + 14 * s, y0 + 5 + 17 * s, c, 1);
    // 書耳（左上の外にある小さな囲み）
    const ex = x0 + 6, ew = 30 * s, eh = 16 * s;
    o += `<rect x="${n2(ex)}" y="${n2(y0 - eh)}" width="${n2(ew)}" height="${n2(eh)}" fill="none" stroke="${c}" stroke-width="1.4"/>`;
    o += line(ex + 4 * s, y0 - eh * .5, ex + ew - 4 * s, y0 - eh * .5, c, 1.6, .5);
    return { o };
  };

  /* 陰陽師の符：雷文の帯、晴明紋 */
  FR.fu = X => {
    const { x0, y0, x1, y1, w, hh, c, sc, W, paper } = X;
    const b = 12 * clamp(sc, .7, 1.1);
    let o = rect(x0, y0, w, hh, c, 2.4, .95) + rect(x0 + b + 4, y0 + b + 4, w - 2 * b - 8, hh - 2 * b - 8, c, 1.2, .9);
    o += fret(x0 + 6, y0 + 4, w - 12, b, c, 1.1) + fret(x0 + 6, y1 - 4 - b, w - 12, b, c, 1.1);
    o += rect(x0 + 4, y0 + 2, w - 8, hh - 4, c, .6, .5);
    const r = 15 * sc;
    o += circ(W / 2, y0 + b / 2 + 4, r * 1.25, paper, c, 1.6) + pentagram(W / 2, y0 + b / 2 + 4, r, c, 1.6);
    for(const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) o += circ(x, y, 8 * sc, paper, c, 1.2) + pentagram(x, y, 6 * sc, c, 1.1);
    return { o };
  };

  /* アール・ヌーヴォー：むち打つ曲線と百合の蕾 */
  FR.nouveau = X => {
    const { x0, y0, x1, y1, w, hh, c, sc, W } = X;
    const rr = 26 * sc;
    let o = `<rect x="${n2(x0)}" y="${n2(y0)}" width="${n2(w)}" height="${n2(hh)}" rx="${n2(rr)}" fill="none" stroke="${c}" stroke-width="1.6" opacity=".9"/>`
      + `<rect x="${n2(x0 + 6)}" y="${n2(y0 + 6)}" width="${n2(w - 12)}" height="${n2(hh - 12)}" rx="${n2(rr * .8)}" fill="none" stroke="${c}" stroke-width=".7" opacity=".6"/>`;
    const whip = `<g fill="none" stroke="${c}" stroke-linecap="round">`
      + `<path d="M4,70 C2,40 10,14 40,6 C60,1 80,6 92,4" stroke-width="2"/>`
      + `<path d="M10,96 C8,64 16,34 34,24 C46,17 58,20 62,30 C66,40 56,48 48,42" stroke-width="1.4"/>`
      + `<path d="M70,10 C60,18 54,30 58,44" stroke-width="1"/></g>`
      + `<path d="M48,42 C40,40 38,32 44,28 C46,34 50,36 48,42 Z" fill="${c}" opacity=".8"/>`;
    o += X.corners(whip);
    const lily = (x, y, s, flip) => `<g transform="translate(${n2(x)},${n2(y)}) scale(${n2(s)},${n2(flip ? -s : s)})" fill="${c}">`
      + `<path d="M0,-2 C-4,-10 -3,-18 0,-24 C3,-18 4,-10 0,-2 Z"/><path d="M0,0 C-8,-4 -14,-12 -12,-20 C-8,-14 -4,-10 0,-6 Z" opacity=".8"/>`
      + `<path d="M0,0 C8,-4 14,-12 12,-20 C8,-14 4,-10 0,-6 Z" opacity=".8"/>`
      + `<path d="M-40,4 C-24,4 -12,2 0,0 C12,2 24,4 40,4" fill="none" stroke="${c}" stroke-width="1.2"/></g>`;
    o += lily(W / 2, y0 + 3, sc, false) + lily(W / 2, y1 - 3, sc, true);
    return { o };
  };

  /* アール・デコ：段の角、扇の放射、三本の平行線 */
  FR.deco = X => {
    const { x0, y0, x1, y1, w, hh, c, sc, W, H, paper } = X;
    let o = rect(x0, y0, w, hh, c, 1.4, .9) + rect(x0 + 4, y0 + 4, w - 8, hh - 8, c, .7, .8) + rect(x0 + 8, y0 + 8, w - 16, hh - 16, c, .7, .8);
    const step = 7 * sc;
    const corner = (x, y, sx, sy) => {
      let d = `M${n2(x)},${n2(y + sy * step * 4)}`;
      for(let i = 3; i >= 0; i--) d += ` H${n2(x + sx * step * (4 - i))} V${n2(y + sy * step * i)}`;
      return `<path d="${d} H${n2(x + sx * step * 4)}" fill="none" stroke="${c}" stroke-width="1.3"/>`
        + `<rect x="${n2(sx > 0 ? x : x - step * 1.6)}" y="${n2(sy > 0 ? y : y - step * 1.6)}" width="${n2(step * 1.6)}" height="${n2(step * 1.6)}" fill="${c}"/>`;
    };
    o += corner(x0 - 6, y0 - 6, 1, 1) + corner(x1 + 6, y0 - 6, -1, 1) + corner(x0 - 6, y1 + 6, 1, -1) + corner(x1 + 6, y1 + 6, -1, -1);
    const fan = (cx, cy, r, dir) => {
      let s = `<path d="M${n2(cx - r)},${n2(cy)} A${n2(r)},${n2(r)} 0 0 ${dir > 0 ? 1 : 0} ${n2(cx + r)},${n2(cy)} Z" fill="${paper}" stroke="${c}" stroke-width="1.3"/>`;
      for(let i = 1; i < 9; i++){ const a = Math.PI * i / 9; s += line(cx, cy, cx - Math.cos(a) * r, cy - dir * Math.sin(a) * r, c, .9); }
      s += `<path d="M${n2(cx - r * .45)},${n2(cy)} A${n2(r * .45)},${n2(r * .45)} 0 0 ${dir > 0 ? 1 : 0} ${n2(cx + r * .45)},${n2(cy)} Z" fill="${c}"/>`;
      return s;
    };
    o += fan(W / 2, y0 + 8, 24 * sc, 1) + fan(W / 2, y1 - 8, 24 * sc, -1);
    const chev = (x, y, s) => `<path d="M${n2(x - s)},${n2(y - s)} L${n2(x)},${n2(y)} L${n2(x - s)},${n2(y + s)} M${n2(x - s * 1.8)},${n2(y - s)} L${n2(x - s * .8)},${n2(y)} L${n2(x - s * 1.8)},${n2(y + s)}" fill="none" stroke="${c}" stroke-width="1.2"/>`;
    o += `<g>${chev(x0 + 14, H / 2, 5 * sc)}</g><g transform="translate(${W},0) scale(-1,1)">${chev(x0 + 14, H / 2, 5 * sc)}</g>`;
    return { o };
  };

  /* 博物誌の図版：細い二重罫、四隅の小さな枡、下に図版番号の札 */
  FR.plate = X => {
    const { x0, y0, x1, y1, w, hh, c, sc, W, paper } = X;
    let o = rect(x0, y0, w, hh, c, 1.8, .9) + rect(x0 + 4, y0 + 4, w - 8, hh - 8, c, .6, .8);
    const q = 9 * sc;
    for(const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) o += `<rect x="${n2(x - q / 2)}" y="${n2(y - q / 2)}" width="${n2(q)}" height="${n2(q)}" fill="${paper}" stroke="${c}" stroke-width="1"/>` + line(x - q / 2, y - q / 2, x + q / 2, y + q / 2, c, .6) + line(x + q / 2, y - q / 2, x - q / 2, y + q / 2, c, .6);
    const pw = 70 * sc, ph = 13 * sc, cut = 4 * sc;
    const lab = (cx, cy) => `<path d="M${n2(cx - pw / 2 + cut)},${n2(cy - ph / 2)} H${n2(cx + pw / 2 - cut)} L${n2(cx + pw / 2)},${n2(cy)} L${n2(cx + pw / 2 - cut)},${n2(cy + ph / 2)} H${n2(cx - pw / 2 + cut)} L${n2(cx - pw / 2)},${n2(cy)} Z" fill="${paper}" stroke="${c}" stroke-width="1"/>`
      + line(cx - pw / 2 + cut * 2.5, cy, cx + pw / 2 - cut * 2.5, cy, c, .6, .5);
    o += lab(W / 2, y1);
    return { o };
  };

  /* 魔導機械：歯車と配管、鋲 */
  FR.gears = X => {
    const { x0, y0, x1, y1, w, hh, c, sc, W, paper } = X;
    let o = rect(x0, y0, w, hh, c, 2.2, .9) + rect(x0 + 5, y0 + 5, w - 10, hh - 10, c, .9, .7);
    for(let x = x0 + 30; x < x1 - 30; x += 36) o += circ(x, y0 + 2.5, 1.6, c) + circ(x, y1 - 2.5, 1.6, c);
    for(let y = y0 + 30; y < y1 - 30; y += 36) o += circ(x0 + 2.5, y, 1.6, c) + circ(x1 - 2.5, y, 1.6, c);
    const r = 17 * sc;
    o += gear(x0 + 4, y0 + 4, r, 10, c, paper, 1.3) + gear(x0 + 4 + r * 1.55, y0 + 4 + r * .35, r * .55, 7, c, paper, 1.1);
    o += gear(x1 - 4, y0 + 4, r * .9, 9, c, paper, 1.3);
    o += gear(x0 + 4, y1 - 4, r * .9, 9, c, paper, 1.3);
    o += gear(x1 - 4, y1 - 4, r, 10, c, paper, 1.3) + gear(x1 - 4 - r * 1.55, y1 - 4 - r * .35, r * .55, 7, c, paper, 1.1);
    // 計器
    const gx = W / 2, gy = y0 + 2, gr = 14 * sc;
    o += circ(gx, gy, gr, paper, c, 1.6) + circ(gx, gy, gr * .8, "none", c, .6);
    for(let i = 0; i <= 8; i++){ const a = Math.PI * (1 + i / 8); o += line(gx + Math.cos(a) * gr * .62, gy + Math.sin(a) * gr * .62, gx + Math.cos(a) * gr * .8, gy + Math.sin(a) * gr * .8, c, .8); }
    o += line(gx, gy, gx + Math.cos(-Math.PI * .3) * gr * .7, gy + Math.sin(-Math.PI * .3) * gr * .7, c, 1.3) + circ(gx, gy, 1.8, c);
    return { o };
  };

  /* 天上の光：上の余白に光の筋、四隅に八芒星 */
  FR.radiant = X => {
    const { x0, y0, x1, y1, w, hh, c, sc, W, marg, defs0 } = X;
    void defs0;
    const defs = goldDefs("rd", c);
    const G = "url(#rd)";
    let o = rect(x0, y0, w, hh, G, 1.6, .95) + rect(x0 + 5, y0 + 5, w - 10, hh - 10, G, .7, .8);
    const cy = y0 + 5, top = Math.max(4, y0 - 2), rays = 25, spread = Math.min(W * .32, 150 * sc);
    for(let i = 0; i < rays; i++){
      const t = i / (rays - 1) - .5, ex = W / 2 + t * spread * 2;
      o += line(W / 2, cy + marg.mt * .35, ex, top, G, i % 2 ? .5 : 1, i % 2 ? .45 : .7);
    }
    const st8 = (x, y, r) => star4(x, y, r, G, 1) + `<g transform="rotate(45 ${n2(x)} ${n2(y)})">${star4(x, y, r * .62, G, .9)}</g>`;
    o += st8(x0, y0, 11 * sc) + st8(x1, y0, 11 * sc) + st8(x0, y1, 11 * sc) + st8(x1, y1, 11 * sc) + st8(W / 2, y1, 8 * sc);
    void x1;
    return { o, defs: defs };
  };

  /* 証書の地紋：重なり合う波の帯と、角のロゼット */
  FR.guilloche = X => {
    const { x0, y0, x1, y1, w, hh, c, sc } = X;
    const b = 14 * clamp(sc, .75, 1.1), half = b / 2;
    let o = rect(x0, y0, w, hh, c, 1.2, .9) + rect(x0 + b, y0 + b, w - 2 * b, hh - 2 * b, c, 1.2, .9);
    const band = (ax, ay, bx, by) => {
      let s = "";
      for(const [amp, per, ph, sw] of [[.36, 9, 0, .6], [.36, 9, Math.PI, .6], [.24, 6, Math.PI / 2, .5], [.24, 6, -Math.PI / 2, .5]])
        s += `<path d="${waveD(ax, ay, bx, by, b * amp, per, ph)}" fill="none" stroke="${c}" stroke-width="${sw}" opacity=".85"/>`;
      return s;
    };
    o += band(x0 + b, y0 + half, x1 - b, y0 + half) + band(x0 + b, y1 - half, x1 - b, y1 - half) + band(x0 + half, y0 + b, x0 + half, y1 - b) + band(x1 - half, y0 + b, x1 - half, y1 - b);
    const rosette = (x, y) => {
      let s = "";
      const r = b * 1.15;
      for(let i = 0; i < 12; i++){ const a = i / 12 * TAU; s += circ(x + Math.cos(a) * r * .45, y + Math.sin(a) * r * .45, r * .55, "none", c, .5, .8); }
      return circ(x, y, r * 1.05, X.paper) + s + circ(x, y, r * 1.05, "none", c, 1);
    };
    o += rosette(x0 + half, y0 + half) + rosette(x1 - half, y0 + half) + rosette(x0 + half, y1 - half) + rosette(x1 - half, y1 - half);
    return { o };
  };

  /* 喪の縁取り：黒い太縁 */
  FR.mourning = X => {
    const { x0, y0, w, hh, c, sc } = X;
    const b = 7 * clamp(sc, .7, 1.2);
    return { o: `<path d="M${n2(x0)},${n2(y0)} h${n2(w)} v${n2(hh)} h${n2(-w)} Z M${n2(x0 + b)},${n2(y0 + b)} v${n2(hh - 2 * b)} h${n2(w - 2 * b)} v${n2(-hh + 2 * b)} Z" fill="${c}" fill-rule="evenodd"/>`
      + rect(x0 + b + 4, y0 + b + 4, w - 2 * b - 8, hh - 2 * b - 8, c, .7, .8) };
  };

  /* 書式（機密文書・通行証）：番号欄と押印欄 */
  FR.form = X => {
    const { x0, y0, x1, y1, w, hh, c, sc } = X;
    const font = '"Yu Gothic","Noto Sans CJK JP","Noto Sans JP",sans-serif';
    let o = rect(x0, y0, w, hh, c, 1.6, .9) + rect(x0 + 4, y0 + 4, w - 8, hh - 8, c, .6, .7);
    const bw = 120 * sc, bh = 20 * sc, bx = x1 - 10 - bw, by = y0 + 10;
    o += `<rect x="${n2(bx)}" y="${n2(by)}" width="${n2(bw)}" height="${n2(bh)}" fill="none" stroke="${c}" stroke-width="1"/>` + line(bx + 34 * sc, by, bx + 34 * sc, by + bh, c, 1);
    o += `<text x="${n2(bx + 17 * sc)}" y="${n2(by + bh * .7)}" text-anchor="middle" font-family='${font}' font-size="${n2(10 * sc)}" fill="${c}">番号</text>`;
    const q = 34 * sc, qx = x1 - 10 - q, qy = y1 - 10 - q;
    o += `<rect x="${n2(qx)}" y="${n2(qy)}" width="${n2(q)}" height="${n2(q)}" fill="none" stroke="${c}" stroke-width="1" stroke-dasharray="3 2"/>`;
    o += `<text x="${n2(qx + q / 2)}" y="${n2(qy - 4)}" text-anchor="middle" font-family='${font}' font-size="${n2(8 * sc)}" fill="${c}" opacity=".8">印</text>`;
    o += line(x0 + 10, y0 + 10 + bh + 6, bx - 10, y0 + 10 + bh + 6, c, .8, .7);
    return { o };
  };

  /* 便箋：角の丸い細枠、点線、薔薇とリボン */
  FR.letter = X => {
    const { x0, y0, x1, y1, w, hh, c, sc, W, accent } = X;
    let o = `<rect x="${n2(x0)}" y="${n2(y0)}" width="${n2(w)}" height="${n2(hh)}" rx="${n2(12 * sc)}" fill="none" stroke="${c}" stroke-width="1.2" opacity=".85"/>`
      + `<rect x="${n2(x0 + 6)}" y="${n2(y0 + 6)}" width="${n2(w - 12)}" height="${n2(hh - 12)}" rx="${n2(8 * sc)}" fill="none" stroke="${c}" stroke-width=".8" stroke-dasharray="1.5 3.5" stroke-linecap="round" opacity=".8"/>`;
    const rose = (x, y, s) => {
      let p = `<g transform="translate(${n2(x)},${n2(y)}) scale(${n2(s)})">`;
      p += leafShape(-3, 3, 2.4, 11, mix(c, "#5a7a4a", .6), .8) + leafShape(3, 3, .7, 11, mix(c, "#5a7a4a", .6), .8);
      p += `<circle cx="0" cy="0" r="6.5" fill="${accent}" opacity=".85"/><path d="M0,0 m-1.5,0 a1.5,1.5 0 1 1 3,0 a3,3 0 1 1 -6,0 a4.5,4.5 0 1 1 9,.5" fill="none" stroke="${mix(accent, "#3a1018", .45)}" stroke-width=".9"/></g>`;
      return p;
    };
    o += rose(x0 + 4, y0 + 4, sc) + rose(x1 - 4, y0 + 4, sc) + rose(x0 + 4, y1 - 4, sc) + rose(x1 - 4, y1 - 4, sc);
    const bow = `<g transform="translate(${n2(W / 2)},${n2(y0)}) scale(${n2(sc)})" fill="none" stroke="${accent}" stroke-width="1.6" stroke-linejoin="round">`
      + `<path d="M0,0 C-10,-12 -26,-10 -22,0 C-20,8 -8,4 0,0 Z" fill="${rgba(accent, .25)}"/><path d="M0,0 C10,-12 26,-10 22,0 C20,8 8,4 0,0 Z" fill="${rgba(accent, .25)}"/>`
      + `<path d="M0,0 C-4,8 -10,14 -14,20 M0,0 C4,8 10,14 14,20"/><circle cx="0" cy="0" r="3" fill="${accent}"/></g>`;
    o += bow;
    return { o };
  };

  /* 設計図：目盛り、区画の記号、表題欄 */
  FR.blueprint = X => {
    const { x0, y0, x1, y1, w, hh, c, sc } = X;
    const g2 = 12;
    let o = rect(x0, y0, w, hh, c, 1.6, .9) + rect(x0 + g2, y0 + g2, w - 2 * g2, hh - 2 * g2, c, 1, .85);
    let d = "";
    for(let x = x0 + g2, i = 0; x <= x1 - g2; x += 10, i++){ const L = i % 10 === 0 ? 6 : i % 5 === 0 ? 4 : 2; d += `M${n2(x)},${n2(y0 + g2)}v${-L}M${n2(x)},${n2(y1 - g2)}v${L}`; }
    for(let y = y0 + g2, i = 0; y <= y1 - g2; y += 10, i++){ const L = i % 10 === 0 ? 6 : i % 5 === 0 ? 4 : 2; d += `M${n2(x0 + g2)},${n2(y)}h${-L}M${n2(x1 - g2)},${n2(y)}h${L}`; }
    o += `<path d="${d}" stroke="${c}" stroke-width=".6" opacity=".8"/>`;
    const font = '"Consolas","Courier New",monospace';
    const zones = 4;
    for(let i = 0; i < zones; i++){
      const x = x0 + g2 + (w - 2 * g2) * (i + .5) / zones, y = y0 + g2 + (hh - 2 * g2) * (i + .5) / zones;
      o += `<text x="${n2(x)}" y="${n2(y0 + g2 * .75)}" text-anchor="middle" font-family='${font}' font-size="8" fill="${c}">${i + 1}</text>`;
      o += `<text x="${n2(x0 + g2 * .5)}" y="${n2(y + 3)}" text-anchor="middle" font-family='${font}' font-size="8" fill="${c}">${"ABCD"[i]}</text>`;
    }
    const tw = 150 * sc, th = 42 * sc, tx = x1 - g2 - tw, ty = y1 - g2 - th;
    o += `<rect x="${n2(tx)}" y="${n2(ty)}" width="${n2(tw)}" height="${n2(th)}" fill="none" stroke="${c}" stroke-width="1.2"/>`
      + line(tx, ty + th * .45, tx + tw, ty + th * .45, c, .8) + line(tx + tw * .55, ty + th * .45, tx + tw * .55, ty + th, c, .8) + line(tx + tw * .55, ty + th * .72, tx + tw, ty + th * .72, c, .6);
    return { o };
  };

  /* 刻み込んだ溝（石碑） */
  FR.carved = X => {
    const { x0, y0, w, hh, c, sc } = X;
    const lt = mix(c, "#ffffff", .7), dk = mix(c, "#000000", .35);
    const groove = (d, sw) => rect(x0 + d + 1, y0 + d + 1, w - 2 * d, hh - 2 * d, lt, sw, .55) + rect(x0 + d, y0 + d, w - 2 * d, hh - 2 * d, dk, sw, .8);
    let o = groove(0, 2.6) + groove(7, 1.2);
    const q = 8 * sc;
    for(const [x, y] of [[x0 + 3.5, y0 + 3.5], [x0 + w - 3.5, y0 + 3.5], [x0 + 3.5, y0 + hh - 3.5], [x0 + w - 3.5, y0 + hh - 3.5]])
      o += dia(x + 1, y + 1, q, lt, .5) + dia(x, y, q, dk, .85);
    return { o };
  };

  /* =========================================================
     飾り罫（240×24）
  ========================================================= */
  DV.sword = (c, L) =>
    L(14, 34, .9, .6) + L(206, 226, .9, .6)
    + `<path d="M64,12 L184,10.6 L196,12 L184,13.4 Z" fill="${c}" opacity=".9"/>`
    + `<path d="M70,12 H180" stroke="${mix(c, "#ffffff", .5)}" stroke-width=".5" opacity=".7"/>`
    + `<rect x="58" y="4" width="4" height="16" rx="1.5" fill="${c}"/><rect x="42" y="10.2" width="16" height="3.6" rx="1.4" fill="${c}"/>`
    + `<circle cx="39" cy="12" r="3.4" fill="${c}"/>`;
  DV.moon = (c, L) => {
    let o = L(10, 50, .8, .6) + L(190, 230, .8, .6);
    const xs = [66, 84, 102, 120, 138, 156, 174];
    xs.forEach((x, i) => {
      const r = i === 3 ? 7 : 5;
      o += circ(x, 12, r, "none", c, .8, .8);
      const ph = [0, .35, .6, 1, .6, .35, 0][i];
      if(ph === 1) o += circ(x, 12, r, c);
      else if(ph > 0) o += `<path d="M${x},${12 - r} A${r},${r} 0 0 ${i < 3 ? 1 : 0} ${x},${12 + r} A${n2(r * (1 - ph) * 1.6)},${r} 0 0 ${i < 3 ? 0 : 1} ${x},${12 - r} Z" fill="${c}"/>`;
    });
    return o;
  };
  DV.chain = (c, L) => {
    let o = "";
    for(let x = 36, i = 0; x < 204; x += 12, i++){
      if(i % 2 === 0) o += `<ellipse cx="${x + 6}" cy="12" rx="8" ry="4" fill="none" stroke="${c}" stroke-width="1.8"/>`;
      else o += `<rect x="${x - 2}" y="10.6" width="16" height="2.8" rx="1.4" fill="${c}"/>`;
    }
    return o + L(10, 28, .8, .6) + L(212, 230, .8, .6);
  };
  DV.knot = (c, L) => {
    let o = "";
    for(const ph of [0, Math.PI]) o += `<path d="${waveD(40, 12, 200, 12, 6, 16, ph)}" fill="none" stroke="${c}" stroke-width="1.6"/>`;
    o += circ(120, 12, 7, "none", c, 1.4) + circ(40, 12, 2.2, c) + circ(200, 12, 2.2, c);
    return o + L(12, 32, .8, .6) + L(208, 228, .8, .6);
  };
  DV.gear = (c, L) => L(20, 100, 1.1) + L(140, 220, 1.1) + gear(120, 12, 10, 9, c, "none", 1.2) + gear(102, 16, 5, 6, c, "none", .9) + gear(138, 8, 5, 6, c, "none", .9);
  DV.feather = (c, L) => {
    let o = `<path d="M40,13 C80,4 150,4 202,11" fill="none" stroke="${c}" stroke-width="1.1"/>`;
    for(let x = 70; x < 196; x += 5){
      const t = (x - 70) / 126, top = 8 - Math.sin(t * Math.PI) * 4.5, bot = 15 + Math.sin(t * Math.PI) * 4;
      o += line(x, 9 + t * 1.2, x - 7, top, c, .6, .8) + line(x, 9.6 + t * 1.2, x - 6, bot, c, .6, .8);
    }
    return o + `<path d="M40,13 L28,15" stroke="${c}" stroke-width="1.6" stroke-linecap="round"/>`;
  };
  DV.bubbles = c => {
    const r = rng(77);
    let o = "";
    for(let i = 0; i < 16; i++){
      const x = 40 + i * 10.6 + (r() - .5) * 4, y = 12 + (r() - .5) * 10, rr = 1.2 + r() * (i % 4 === 0 ? 4.2 : 2.4);
      o += circ(x, y, rr, "none", c, .8, .85) + circ(x - rr * .35, y - rr * .35, rr * .25, c, null, 0, .6);
    }
    return o;
  };
  DV.petals = c => {
    let o = "";
    const r = rng(31);
    for(let i = 0; i < 9; i++){
      const x = 40 + i * 20 + (r() - .5) * 6, y = 12 + (r() - .5) * 8, a = r() * 360;
      o += `<path d="M0,0 C3,-4 8,-4 10,0 C8,4 3,4 0,0 Z" transform="translate(${n2(x)},${n2(y)}) rotate(${n2(a)})" fill="${c}" opacity="${n2(.55 + r() * .4)}"/>`;
    }
    return o + fiveFlower(120, 12, 7, c, mix(c, "#ffffff", .6));
  };
  DV.deco = (c, L) => L(16, 96, 1.1) + L(144, 224, 1.1)
    + `<path d="M24,8.5 H92 M24,15.5 H92 M148,8.5 H216 M148,15.5 H216" stroke="${c}" stroke-width=".6" opacity=".7"/>`
    + `<path d="M120,2 L130,12 L120,22 L110,12 Z" fill="none" stroke="${c}" stroke-width="1.2"/><path d="M120,6 L126,12 L120,18 L114,12 Z" fill="${c}"/>`
    + `<path d="M100,12 L106,6 L106,18 Z M140,12 L134,6 L134,18 Z" fill="${c}"/>`;
  DV.nouveau = c =>
    `<g fill="none" stroke="${c}" stroke-linecap="round"><path d="M14,14 C50,14 70,4 96,10 C106,12 110,18 104,20 C98,22 96,15 102,13" stroke-width="1.4"/>`
    + `<path d="M226,14 C190,14 170,4 144,10 C134,12 130,18 136,20 C142,22 144,15 138,13" stroke-width="1.4"/></g>`
    + `<path d="M120,3 C124,8 124,14 120,21 C116,14 116,8 120,3 Z" fill="${c}"/><path d="M120,21 C112,18 108,12 110,8 C114,12 117,15 120,21 Z M120,21 C128,18 132,12 130,8 C126,12 123,15 120,21 Z" fill="${c}" opacity=".75"/>`;
  DV.cloud = (c, L) => {
    const cl = (x, s) => `<g transform="translate(${x},12) scale(${s},1)" fill="none" stroke="${c}" stroke-width="1.3" stroke-linecap="round">`
      + `<path d="M-22,6 H22 C28,6 30,0 26,-3 C22,-6 17,-3 18,0 M18,0 C16,-7 8,-9 3,-6 C-1,-10 -10,-9 -12,-3 C-17,-6 -24,-3 -22,2 C-21,5 -16,5 -15,2"/>`
      + `<path d="M-6,0 C-6,-3 -2,-4 0,-2 C1,0 -1,2 -3,1" stroke-width="1"/></g>`;
    return L(10, 80, .9, .7) + L(160, 230, .9, .7) + cl(120, 1) + circ(88, 12, 1.6, c) + circ(152, 12, 1.6, c);
  };
  DV.bones = (c, L) => L(14, 86, 1, .7) + L(154, 226, 1, .7) + bone(102, 4, 138, 20, 2.1, c) + bone(138, 4, 102, 20, 2.1, c);
  DV.seiman = (c, L) => L(14, 100, 1, .8) + L(140, 226, 1, .8) + circ(120, 12, 10, "none", c, 1.2) + pentagram(120, 12.6, 8.4, c, 1.2) + dia(14, 12, 2.4, c) + dia(226, 12, 2.4, c);
  DV.fret = c => fret(36, 4, 168, 16, c, 1.2);

  /* =========================================================
     頭文字の地（100×100）
  ========================================================= */
  DC.knot = (c, accent, paper) => {
    paper = paper || "#efe4c8";
    let o = `<rect x="3" y="3" width="94" height="94" fill="${rgba(accent, .12)}" stroke="${accent}" stroke-width="2"/>`;
    const rib = d => `<path d="${d}" fill="none" stroke="${accent}" stroke-width="5"/><path d="${d}" fill="none" stroke="${paper}" stroke-width="2.2"/>`;
    for(const [ax, ay, bx, by] of [[10, 9, 90, 9], [10, 91, 90, 91], [9, 10, 9, 90], [91, 10, 91, 90]]){
      o += rib(waveD(ax, ay, bx, by, 3, 10, 0)) + rib(waveD(ax, ay, bx, by, 3, 10, Math.PI));
      for(let k = 1; k < 8; k += 2) o += rib(waveD(ax, ay, bx, by, 3, 10, 0, k * 10 - 3, k * 10 + 3));
    }
    for(const [x, y] of [[9, 9], [91, 9], [9, 91], [91, 91]]) o += circ(x, y, 6, paper, accent, 1.6) + circ(x, y, 2, accent);
    return `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100">${o}</svg>`;
  };
  DC.floral = (c, accent) => {
    let o = `<rect x="2" y="2" width="96" height="96" fill="${rgba(accent, .1)}" stroke="${accent}" stroke-width="1.4"/>`;
    const blue = "#33508f";
    o += `<path d="M8,92 C8,60 20,30 8,8 M92,8 C80,30 92,60 92,92" fill="none" stroke="${mix(accent, "#3a5a2a", .5)}" stroke-width="1"/>`;
    for(const [x, y, col] of [[10, 10, c], [90, 10, blue], [10, 90, blue], [90, 90, c], [50, 6, c], [50, 94, blue], [6, 50, c], [94, 50, blue]]) o += fiveFlower(x, y, 5, col, accent);
    for(const [x, y, a] of [[24, 8, 0], [76, 8, Math.PI], [24, 92, 0], [76, 92, Math.PI], [8, 30, Math.PI / 2], [92, 70, -Math.PI / 2]]) o += leafShape(x, y, a, 9, mix(accent, "#3a5a2a", .4), .8);
    return `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100">${o}</svg>`;
  };
  DC.deco = (c, accent) => {
    let o = `<rect x="2" y="2" width="96" height="96" fill="${rgba(accent, .14)}" stroke="${accent}" stroke-width="2"/>`
      + `<rect x="7" y="7" width="86" height="86" fill="none" stroke="${accent}" stroke-width=".8"/>`;
    for(let i = 1; i < 8; i++){ const a = Math.PI * i / 8; o += line(50, 98, 50 - Math.cos(a) * 46, 98 - Math.sin(a) * 46, accent, .6, .55); }
    for(const [x, y, sx, sy] of [[2, 2, 1, 1], [98, 2, -1, 1], [2, 98, 1, -1], [98, 98, -1, -1]])
      o += `<path d="M${x},${y + sy * 16} H${x + sx * 6} V${y + sy * 10} H${x + sx * 10} V${y + sy * 6} H${x + sx * 16} V${y}" fill="none" stroke="${accent}" stroke-width="1.4"/>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100">${o}</svg>`;
  };
  DC.nouveau = (c, accent) => {
    const o = `<rect x="3" y="3" width="94" height="94" rx="14" fill="${rgba(accent, .12)}" stroke="${accent}" stroke-width="1.6"/>`
      + `<g fill="none" stroke="${accent}" stroke-linecap="round"><path d="M8,70 C4,40 14,14 40,8 C56,4 70,8 78,6" stroke-width="1.4"/>`
      + `<path d="M92,30 C96,60 86,86 60,92 C44,96 30,92 22,94" stroke-width="1.4"/>`
      + `<path d="M14,86 C18,76 26,72 32,76 C36,80 32,86 27,84" stroke-width="1"/><path d="M86,14 C82,24 74,28 68,24 C64,20 68,14 73,16" stroke-width="1"/></g>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100">${o}</svg>`;
  };
  DC.carved = (c, accent, paper) => {
    const p = paper || "#8a867a", lt = mix(p, "#ffffff", .35), dk = mix(p, "#000000", .45);
    return `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100">`
      + `<rect x="4" y="4" width="92" height="92" fill="${mix(p, "#000000", .12)}"/>`
      + `<path d="M4,96 V4 H96" fill="none" stroke="${dk}" stroke-width="4"/><path d="M96,4 V96 H4" fill="none" stroke="${lt}" stroke-width="3" opacity=".8"/>`
      + `<rect x="11" y="11" width="78" height="78" fill="none" stroke="${dk}" stroke-width="1" opacity=".6"/></svg>`;
  };

  /* =========================================================
     印（挿絵として置く）
  ========================================================= */
  const STAMP_FONT = '"Yu Mincho","Shippori Mincho B1","Noto Serif CJK JP","Noto Serif JP",serif';
  const STAMP_GO = '"Yu Gothic","Noto Sans CJK JP","Noto Sans JP",sans-serif';
  const rough = id => `<filter id="${id}" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="2" seed="5" result="n"/>`
    + `<feDisplacementMap in="SourceGraphic" in2="n" scale="2.6"/></filter>`
    + `<filter id="${id}m"><feTurbulence type="fractalNoise" baseFrequency=".05" numOctaves="3" seed="9"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.5 1.7"/><feComposite in="SourceGraphic" operator="in"/></filter>`;
  ST.secret = opt => {
    const c = opt.color || "#b02a22";
    return `<svg xmlns="http://www.w3.org/2000/svg" width="440" height="200" viewBox="0 0 440 200"><defs>${rough("s")}</defs>`
      + `<g filter="url(#s)"><g filter="url(#sm)"><rect x="14" y="14" width="412" height="172" fill="none" stroke="${c}" stroke-width="14"/>`
      + `<rect x="34" y="34" width="372" height="132" fill="none" stroke="${c}" stroke-width="4"/>`
      + `<text x="220" y="136" text-anchor="middle" font-family='${STAMP_FONT}' font-weight="800" font-size="98" letter-spacing="40" fill="${c}">極秘</text></g></g></svg>`;
  };
  const ring = (top, mid, bot, c) => `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400"><defs>${rough("r")}</defs>`
    + `<g filter="url(#r)"><g filter="url(#rm)"><circle cx="200" cy="200" r="182" fill="none" stroke="${c}" stroke-width="16"/>`
    + `<circle cx="200" cy="200" r="150" fill="none" stroke="${c}" stroke-width="5"/>`
    + `<path d="M84,150 H316 M84,256 H316" stroke="${c}" stroke-width="5"/>`
    + `<text x="200" y="236" text-anchor="middle" font-family='${STAMP_FONT}' font-weight="800" font-size="92" fill="${c}">${esc(mid)}</text>`
    + `<text x="200" y="126" text-anchor="middle" font-family='${STAMP_GO}' font-weight="700" font-size="40" fill="${c}">${esc(top)}</text>`
    + `<text x="200" y="306" text-anchor="middle" font-family='${STAMP_GO}' font-weight="700" font-size="40" fill="${c}">${esc(bot)}</text></g></g></svg>`;
  ST.received = opt => ring("冒険者組合", "受付", "第七支部", opt.color || "#b02a22");
  ST.passed = opt => ring("北の関所", "通過", "検印済", opt.color || "#2a4a8a");

  Orn.STAMPS.push(["secret", "極秘の判"], ["received", "受付の判"], ["passed", "通過の判"]);
})();
