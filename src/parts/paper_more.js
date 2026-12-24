/* =========================================================
   紙の地模様（追補）：鱗・樹皮・椰子の葉・絹・粘土・蝋板・拓本・石と苔・
   波紋・花びら・真珠・海藻・帳簿・重ね書き・虫食い・雨粒・継ぎ当て・日焼け・
   蜘蛛の巣・煤・テープ・鋲・押し葉・霞・判
   どれも recipe の項目があるときだけ描く（無い装丁の見た目は変わらない）
========================================================= */
import { clamp, isDark, lerp, mix, rgba, rng } from "../base/util.js";
import { Paper } from "./paper.js";

(() => {
  const P = Paper, E = P.EXTRA, TAU = Math.PI * 2;
  const rel = X => X.W * X.H / (620 * 877 * X.k * X.k);          // A5 を 1 とした面積
  const pick = (rand, arr) => arr[Math.floor(rand() * arr.length) % arr.length];
  /* 縁に寄せた位置（frac：縁からの幅の割合） */
  const nearEdge = (X, frac) => {
    const { W, H, rand } = X, s = Math.floor(rand() * 4), t = rand(), d = Math.pow(rand(), 1.6) * frac;
    if(s === 0) return [t * W, d * H];
    if(s === 1) return [W - d * W, t * H];
    if(s === 2) return [t * W, H - d * H];
    return [d * W, t * H];
  };
  /* 真ん中ほど薄くする（文字の下が読みにくくならないように） */
  function fadeCenter(o, W, H, inner){
    o.save(); o.globalCompositeOperation = "destination-in";
    const gr = o.createRadialGradient(W / 2, H / 2, Math.min(W, H) * .12, W / 2, H / 2, Math.hypot(W, H) * .55);
    gr.addColorStop(0, "rgba(0,0,0," + inner + ")"); gr.addColorStop(1, "rgba(0,0,0,1)");
    o.fillStyle = gr; o.fillRect(0, 0, W, H); o.restore();
  }
  function poly(g, pts){ g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for(let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); }
  function smooth(g, pts){
    g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
    for(let i = 1; i < pts.length - 1; i++){ const mx = (pts[i][0] + pts[i + 1][0]) / 2, my = (pts[i][1] + pts[i + 1][1]) / 2; g.quadraticCurveTo(pts[i][0], pts[i][1], mx, my); }
    const l = pts[pts.length - 1]; g.lineTo(l[0], l[1]);
  }
  function walk(rand, x, y, a, len, step, turn){
    const pts = [[x, y]];
    for(let d = 0; d < len; d += step){ a += (rand() - .5) * turn; x += Math.cos(a) * step; y += Math.sin(a) * step; pts.push([x, y]); }
    return pts;
  }

  /* ================= base（肌理の直後） ================= */

  /* 竜の鱗：下から上へ重ねて、丸い下端が見える鱗にする */
  E.base.push(["scales", (g, X, s) => {
    const { W, H, k, rand, R, base } = X;
    const sz = (R.scaleSize || 30) * k, r = sz * .56, rowH = sz * .5;
    const off = P.cv(W, H), o = off.getContext("2d");
    const rim = R.scaleC || mix(base, "#000000", .55), hi = mix(base, "#ffffff", .3);
    const rows = [];
    for(let row = 0, y = -sz * .5; y < H + sz; row++, y += rowH) rows.push([row, y]);
    for(let i = rows.length - 1; i >= 0; i--){
      const [row, y] = rows[i];
      for(let x = -sz + ((row & 1) ? sz / 2 : 0); x < W + sz; x += sz){
        const c = mix(base, X.tint, rand() * .45);
        const gr = o.createRadialGradient(x, y + r * .25, r * .05, x, y + r * .1, r * 1.05);
        gr.addColorStop(0, mix(c, "#ffffff", .18)); gr.addColorStop(.62, c); gr.addColorStop(1, mix(c, "#000000", .45));
        o.fillStyle = gr;
        o.beginPath(); o.moveTo(x - r, y - r * .2);
        o.bezierCurveTo(x - r, y + r * 1.15, x + r, y + r * 1.15, x + r, y - r * .2);
        o.lineTo(x - r, y - r * .2); o.fill();
        o.strokeStyle = rgba(rim, .55); o.lineWidth = 1.1 * k;
        o.beginPath(); o.moveTo(x - r, y - r * .2); o.bezierCurveTo(x - r, y + r * 1.15, x + r, y + r * 1.15, x + r, y - r * .2); o.stroke();
        o.strokeStyle = rgba(hi, .22); o.lineWidth = .9 * k;
        o.beginPath(); o.arc(x, y + r * .05, r * .62, Math.PI * .2, Math.PI * .8); o.stroke();
      }
    }
    fadeCenter(o, W, H, R.scaleInner == null ? .32 : R.scaleInner);
    g.globalAlpha = Math.min(1, s); g.drawImage(off, 0, 0);
  }]);

  /* 白樺の樹皮：横に走る皮目（黒い筋）と、剥がれた薄皮の帯 */
  E.base.push(["bark", (g, X, s) => {
    const { W, H, k, rand, R, base } = X;
    for(let y = 0; y < H;){
      const hh = (3 + rand() * 26) * k;
      g.fillStyle = rgba(rand() < .5 ? mix(base, "#ffffff", .55) : mix(base, "#7d7466", .45), (.04 + rand() * .1) * s);
      g.fillRect(0, y, W, hh); y += hh;
    }
    g.lineCap = "round";
    for(let i = 0; i < 700 * s * rel(X); i++){
      const x = rand() * W, y = rand() * H, L = (20 + rand() * 140) * k;
      g.strokeStyle = rgba(rand() < .6 ? "#6a6256" : "#ffffff", .05 + rand() * .08); g.lineWidth = (.4 + rand() * .7) * k;
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + L / 2, y + (rand() - .5) * 2 * k, x + L, y + (rand() - .5) * 2 * k); g.stroke();
    }
    const dark = R.barkC || "#2a241f";
    const n = Math.round(150 * s * rel(X));
    for(let i = 0; i < n; i++){
      const edge = rand() < .65;
      const x = edge ? (rand() < .5 ? rand() * W * .18 : W - rand() * W * .18) : rand() * W;
      const y = rand() * H, L = (6 + Math.pow(rand(), 2) * 56) * k, t = (1 + rand() * 2.8) * k;
      g.fillStyle = rgba(dark, .4 + rand() * .45);
      g.beginPath(); g.moveTo(x - L / 2, y); g.quadraticCurveTo(x, y - t, x + L / 2, y); g.quadraticCurveTo(x, y + t * .8, x - L / 2, y); g.fill();
      g.strokeStyle = "rgba(255,255,255,.28)"; g.lineWidth = .6 * k;
      g.beginPath(); g.moveTo(x - L * .38, y + t * .95); g.lineTo(x + L * .38, y + t * .95); g.stroke();
    }
    // 枝の跡（くの字の黒い痕）
    for(let i = 0, m = 1 + Math.round(rand() * 3 * s); i < m; i++){
      const x = rand() < .5 ? W * (.04 + rand() * .12) : W * (.84 + rand() * .12), y = H * (.1 + rand() * .8), L = (30 + rand() * 40) * k;
      g.strokeStyle = rgba(dark, .55); g.lineWidth = (3 + rand() * 3) * k;
      g.beginPath(); g.moveTo(x - L, y + L * .35); g.quadraticCurveTo(x, y - L * .05, x + L, y + L * .35); g.stroke();
      g.strokeStyle = rgba(dark, .25); g.lineWidth = 1.2 * k;
      g.beginPath(); g.moveTo(x - L * .7, y + L * .5); g.quadraticCurveTo(x, y + L * .15, x + L * .7, y + L * .5); g.stroke();
    }
  }]);

  /* 椰子の葉（貝葉）：横に走る細い繊維、上下の縁の色づき、紐を通す穴 */
  E.base.push(["palm", (g, X, s) => {
    const { W, H, k, rand, R, base } = X;
    const dark = mix(base, "#5a4020", .55), light = mix(base, "#fff4d0", .5);
    for(let y = 0; y < H; y += (1.1 + rand() * 2.2) * k){
      g.fillStyle = rgba(rand() < .5 ? dark : light, (.03 + rand() * .07) * s);
      g.fillRect(0, y, W, Math.max(.5, (.4 + rand()) * k));
    }
    g.lineCap = "round";
    for(let i = 0; i < 7; i++){
      const y = rand() * H; let yy = y;
      g.strokeStyle = rgba(dark, .1 * s); g.lineWidth = (1 + rand()) * k;
      g.beginPath(); g.moveTo(0, yy);
      for(let x = 0; x <= W; x += 40 * k){ yy += (rand() - .5) * 2 * k; g.lineTo(x, yy); }
      g.stroke();
    }
    for(const [y0, y1] of [[0, 46 * k], [H, H - 46 * k]]){
      const gr = g.createLinearGradient(0, y0, 0, y1);
      gr.addColorStop(0, rgba(dark, .32 * s)); gr.addColorStop(1, rgba(dark, 0));
      g.fillStyle = gr; g.fillRect(0, Math.min(y0, y1), W, 46 * k);
    }
    if(R.holes !== 0){
      const fx = R.holeX || .07;
      for(const x of [W * fx, W * (1 - fx)]){
        const y = H / 2, r = 7.5 * k;
        const sh = g.createRadialGradient(x, y, r * .4, x, y, r * 2.4);
        sh.addColorStop(0, rgba(dark, .45)); sh.addColorStop(1, rgba(dark, 0));
        g.fillStyle = sh; g.beginPath(); g.arc(x, y, r * 2.4, 0, TAU); g.fill();
        g.fillStyle = "rgba(24,16,8,.92)"; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
        g.strokeStyle = rgba(light, .6); g.lineWidth = 1 * k; g.beginPath(); g.arc(x, y + .6 * k, r + .8 * k, Math.PI * .1, Math.PI * .9); g.stroke();
      }
      if(R.cordC){
        const x = W * fx, y = H / 2;
        for(const [c, w, dx] of [["rgba(0,0,0,.35)", 4.2, 1.2], [R.cordC, 3, 0], [mix(R.cordC, "#ffffff", .35), 1, -.6]]){
          g.strokeStyle = c; g.lineWidth = w * k; g.lineCap = "round";
          g.beginPath(); g.moveTo(x + dx * k, y); g.bezierCurveTo(x - 6 * k + dx * k, y - H * .2, x + 10 * k, y - H * .35, x - 4 * k + dx * k, -4 * k); g.stroke();
        }
      }
    }
  }]);

  /* 絹の織り目と、角度で変わる艶 */
  E.base.push(["silk", (g, X, s) => {
    const { W, H, k, rand } = X;
    const u = Math.max(2, Math.round(2.2 * k)), t = P.cv(u * 2, u * 2), c = t.getContext("2d");
    // 経糸と緯糸が交互に上へ出る（平織り）
    c.fillStyle = "rgba(255,255,255,.5)"; c.fillRect(0, 0, u, u); c.fillRect(u, u, u, u);
    c.fillStyle = "rgba(0,0,0,.28)"; c.fillRect(u, 0, u, u); c.fillRect(0, u, u, u);
    c.fillStyle = "rgba(0,0,0,.2)"; c.fillRect(0, u - Math.max(1, k * .5), u * 2, Math.max(1, k * .5)); c.fillRect(u * 2 - Math.max(1, k * .5), 0, Math.max(1, k * .5), u * 2);
    g.save(); g.globalCompositeOperation = "soft-light"; g.globalAlpha = .5 * s; g.fillStyle = g.createPattern(t, "repeat"); g.fillRect(0, 0, W, H); g.restore();
    // 糸の太さのむら（横に走る節）
    for(let i = 0; i < 900 * s * rel(X); i++){
      const x = rand() * W, y = rand() * H, L = (6 + rand() * 40) * k;
      g.fillStyle = rand() < .5 ? "rgba(255,255,255," + (.08 + rand() * .1) + ")" : "rgba(0,0,0," + (.04 + rand() * .05) + ")";
      g.fillRect(x, y, L, Math.max(.6, (.5 + rand() * .7) * k));
    }
    // 角度で変わる艶
    const gr = g.createLinearGradient(0, 0, W, H * .7);
    gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(.35, "rgba(255,255,255," + (.3 * s) + ")");
    gr.addColorStop(.5, "rgba(255,255,255," + (.05 * s) + ")"); gr.addColorStop(.72, "rgba(255,255,255," + (.24 * s) + ")"); gr.addColorStop(1, "rgba(255,255,255,0)");
    g.globalCompositeOperation = "soft-light"; g.fillStyle = gr; g.fillRect(0, 0, W, H);
  }]);

  /* 粘土：細かな気泡と砂粒 */
  E.base.push(["clay", (g, X, s) => {
    const { W, H, k, rand, base } = X;
    const dk = mix(base, "#2a160a", .6), lt = mix(base, "#fff0d8", .5);
    for(let i = 0; i < 2600 * s * rel(X); i++){
      const x = rand() * W, y = rand() * H, r = (.4 + Math.pow(rand(), 2.5) * 2.4) * k;
      g.fillStyle = rgba(dk, .25 + rand() * .3); g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
      g.fillStyle = rgba(lt, .25); g.beginPath(); g.arc(x + r * .3, y + r * .45, r * .7, 0, Math.PI); g.fill();
    }
    for(let i = 0; i < 1600 * s * rel(X); i++){
      g.fillStyle = rgba(rand() < .5 ? lt : dk, .2 + rand() * .3);
      g.fillRect(rand() * W, rand() * H, (.5 + rand()) * k, (.5 + rand()) * k);
    }
    // 指で押さえた跡
    for(let i = 0; i < 4 * s; i++){
      const [x, y] = nearEdge(X, .12), R0 = (16 + rand() * 18) * k;
      const gr = g.createRadialGradient(x - R0 * .2, y - R0 * .2, R0 * .1, x, y, R0);
      gr.addColorStop(0, rgba(lt, .14)); gr.addColorStop(.7, rgba(dk, .08)); gr.addColorStop(1, rgba(dk, 0));
      g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, R0, R0 * .8, rand() * 3, 0, TAU); g.fill();
    }
  }]);

  /* 楔の刻み跡（粘土板の上下の帯に） */
  E.base.push(["wedges", (g, X, s) => {
    const { W, H, k, rand, base } = X;
    const dk = mix(base, "#1e0f06", .7), lt = mix(base, "#fff4e0", .55);
    const wedge = (x, y, a, L) => {
      const hd = L * .42, ca = Math.cos(a), sa = Math.sin(a), px = -sa, py = ca;
      g.fillStyle = rgba(dk, .62);
      g.beginPath(); g.moveTo(x + px * hd * .55, y + py * hd * .55); g.lineTo(x - px * hd * .55, y - py * hd * .55); g.lineTo(x + ca * hd, y + sa * hd); g.closePath(); g.fill();
      g.strokeStyle = rgba(dk, .55); g.lineWidth = 1.5 * k;
      g.beginPath(); g.moveTo(x + ca * hd * .6, y + sa * hd * .6); g.lineTo(x + ca * L, y + sa * L); g.stroke();
      g.strokeStyle = rgba(lt, .5); g.lineWidth = .8 * k;
      g.beginPath(); g.moveTo(x - px * hd * .55 + .8 * k, y - py * hd * .55 + .8 * k); g.lineTo(x + ca * hd + .8 * k, y + sa * hd + .8 * k); g.stroke();
    };
    const band = y0 => {
      let x = W * .07;
      while(x < W * .93){
        const n = 1 + Math.floor(rand() * 4);
        for(let j = 0; j < n; j++){
          const v = rand() < .55;
          wedge(x + j * 7 * k, y0 + (v ? -5 * k : (rand() - .5) * 6 * k), v ? Math.PI / 2 : (rand() < .8 ? 0 : -.8), (10 + rand() * 6) * k);
        }
        x += (n * 7 + 10 + rand() * 12) * k;
      }
    };
    const m = Math.max(1, Math.round(2 * s));
    for(let i = 0; i < m; i++){ band(H * (.035 + i * .028)); band(H * (.965 - i * .028)); }
  }]);

  /* 蝋板：ならした跡と細い引っかき */
  E.base.push(["waxTab", (g, X, s) => {
    const { W, H, k, rand } = X;
    g.lineCap = "round";
    for(let i = 0; i < 300 * s * rel(X); i++){
      const x = rand() * W, y = rand() * H, r = (20 + rand() * 90) * k, a = rand() * TAU, sw = .3 + rand() * .8;
      g.strokeStyle = rand() < .5 ? "rgba(255,240,210," + (.03 + rand() * .06) + ")" : "rgba(0,0,0," + (.06 + rand() * .08) + ")";
      g.lineWidth = (.6 + rand() * 1.8) * k;
      g.beginPath(); g.arc(x, y, r, a, a + sw); g.stroke();
    }
    for(let i = 0; i < 150 * s * rel(X); i++){
      const x = rand() * W, y = rand() * H, a = (rand() - .5) * .8, L = (8 + rand() * 50) * k;
      g.strokeStyle = "rgba(255,236,200," + (.06 + rand() * .1) + ")"; g.lineWidth = (.4 + rand() * .6) * k;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L); g.stroke();
    }
    const gr = g.createLinearGradient(0, 0, W, H);
    gr.addColorStop(0, "rgba(255,230,190,0)"); gr.addColorStop(.45, "rgba(255,230,190," + (.08 * s) + ")"); gr.addColorStop(.6, "rgba(255,230,190,0)");
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
  }]);

  /* 皺（くしゃくしゃにした紙・拓本の和紙）：長い折れ線が交わり、稜線の片側に光、片側に影 */
  E.base.push(["wrinkles", (g, X, s) => {
    const { W, H, k, rand, base } = X;
    const dark = isDark(base);
    const q = .5, off = P.cv(W * q, H * q), o = off.getContext("2d");
    o.scale(q, q); o.lineCap = "butt"; o.lineJoin = "round";
    const fadeStroke = (pts, color, a, wd, dx, dy) => {
      const [x0, y0] = pts[0], [x1, y1] = pts[pts.length - 1];
      const gr = o.createLinearGradient(x0, y0, x1, y1);
      gr.addColorStop(0, color + "0)"); gr.addColorStop(.2, color + a + ")"); gr.addColorStop(.8, color + a + ")"); gr.addColorStop(1, color + "0)");
      o.strokeStyle = gr; o.lineWidth = wd;
      o.save(); o.translate(dx, dy); poly(o, pts); o.stroke(); o.restore();
    };
    const n = Math.round(46 * s * Math.sqrt(rel(X)));
    const lines = [];
    for(let i = 0; i < n; i++){
      const x = rand() * W, y = rand() * H, a = rand() * TAU, L = (160 + rand() * 520) * k, segs = 2 + Math.floor(rand() * 3);
      const pts = [[x - Math.cos(a) * L / 2, y - Math.sin(a) * L / 2]];
      let b = a, px = pts[0][0], py = pts[0][1];
      for(let j = 0; j < segs; j++){ b += (rand() - .5) * .5; px += Math.cos(b) * L / segs; py += Math.sin(b) * L / segs; pts.push([px, py]); }
      lines.push(pts);
      const al = (.035 + rand() * .05) * (dark ? 1.3 : 1), wd = (5 + rand() * 9) * k;
      fadeStroke(pts, "rgba(0,0,0,", al, wd, wd * .32, wd * .32);
      fadeStroke(pts, "rgba(255,255,255,", al * (dark ? .8 : 1.5), wd * .8, -wd * .3, -wd * .3);
    }
    g.save(); g.imageSmoothingQuality = "high"; g.drawImage(off, 0, 0, W, H); g.restore();
    // 稜線そのものの細い線
    g.lineCap = "round";
    for(const pts of lines){
      const [x0, y0] = pts[0], [x1, y1] = pts[pts.length - 1];
      const c = dark ? "rgba(255,255,255," : "rgba(60,50,40,", a = .06 + rand() * .07;
      const gr = g.createLinearGradient(x0, y0, x1, y1);
      gr.addColorStop(0, c + "0)"); gr.addColorStop(.25, c + a + ")"); gr.addColorStop(.75, c + a + ")"); gr.addColorStop(1, c + "0)");
      g.strokeStyle = gr; g.lineWidth = .7 * k; poly(g, pts); g.stroke();
    }
  }]);

  /* 石の肌（花崗岩の粒） */
  E.base.push(["stone", (g, X, s) => {
    const { W, H, k, rand, base } = X;
    const cols = ["#1d1c1a", "#3a3833", "#f2efe6", "#8a6a4a", "#5a5650", "#cfc9bb"];
    for(let i = 0; i < 9000 * s * rel(X); i++){
      const x = rand() * W, y = rand() * H, r = (.3 + Math.pow(rand(), 3) * 1.8) * k;
      g.fillStyle = rgba(pick(rand, cols), .12 + rand() * .3);
      g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    }
    P.blotch(g, W, H, rand, mix(base, "#000000", .35), 90 * k, .9, 0, .25 * s);
    // 石目の筋
    g.lineCap = "round";
    for(let i = 0; i < 5 * s; i++){
      const pts = walk(rand, rand() * W, rand() * H, rand() * TAU, (120 + rand() * 300) * k, 14 * k, .5);
      g.strokeStyle = rgba(mix(base, "#ffffff", .4), .12); g.lineWidth = (1 + rand() * 2) * k; smooth(g, pts); g.stroke();
    }
  }]);

  /* 波紋 */
  E.base.push(["ripples", (g, X, s) => {
    const { W, H, k, rand, R } = X;
    const c = R.rippleC || "#ffffff";
    const m = 3 + Math.floor(rand() * 3);
    for(let i = 0; i < m; i++){
      const x = rand() * W, y = rand() * H, sq = .7 + rand() * .3;
      for(let j = 1; j <= 14; j++){
        const r = (6 + j * j * 2.2) * k, al = (.26 - j * .016) * s;
        if(al <= 0) break;
        g.strokeStyle = rgba(c, al); g.lineWidth = (1.4 - j * .05) * k;
        g.beginPath(); g.ellipse(x, y, r, r * sq, 0, 0, TAU); g.stroke();
        g.strokeStyle = "rgba(0,0,0," + (al * .3) + ")"; g.lineWidth = 1 * k;
        g.beginPath(); g.ellipse(x, y, r - 2.2 * k, (r - 2.2 * k) * sq, 0, 0, TAU); g.stroke();
      }
    }
    const gr = g.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, rgba(c, .1 * s)); gr.addColorStop(1, rgba(c, 0));
    g.globalCompositeOperation = "soft-light"; g.fillStyle = gr; g.fillRect(0, 0, W, H);
  }]);

  /* 海藻の繊維と泡 */
  E.base.push(["seaweed", (g, X, s) => {
    const { W, H, k, rand, R } = X;
    const c = R.weedC || "#3d5a3a";
    g.lineCap = "round";
    for(let i = 0; i < 46 * s * Math.sqrt(rel(X)); i++){
      let x = rand() * W, y = rand() * H;
      const L = (120 + rand() * 360) * k, ph = rand() * TAU, amp = (4 + rand() * 10) * k, a0 = Math.PI / 2 + (rand() - .5) * .8;
      const pts = [];
      for(let d = 0; d <= L; d += 6 * k){ const w = Math.sin(ph + d / (26 * k)) * amp; pts.push([x + Math.cos(a0) * d + Math.cos(a0 + Math.PI / 2) * w, y + Math.sin(a0) * d + Math.sin(a0 + Math.PI / 2) * w]); }
      g.strokeStyle = rgba(c, .06 + rand() * .12); g.lineWidth = (1 + rand() * 2.5) * k; smooth(g, pts); g.stroke();
    }
    for(let i = 0; i < 160 * s * rel(X); i++){
      const x = rand() * W, y = rand() * H, r = (1.2 + Math.pow(rand(), 2) * 5) * k;
      g.strokeStyle = "rgba(255,255,255," + (.18 + rand() * .25) + ")"; g.lineWidth = .7 * k;
      g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke();
      g.fillStyle = "rgba(255,255,255,.4)"; g.beginPath(); g.arc(x - r * .35, y - r * .35, r * .22, 0, TAU); g.fill();
    }
  }]);

  /* 帳簿の罫（行の罫、左の朱の二重線、右の金額欄） */
  E.base.push(["ledger", (g, X, s) => {
    const { W, H, k, R, geo } = X;
    if(!geo || !geo.lineH) return;
    const c = R.ledgerC || "#5b7a9a", red = "#b0473a";
    const top = geo.mt * k, lh = geo.lineH * k, bottom = H - geo.mb * .55 * k, x0 = geo.mx * .45 * k, x1 = W - geo.mx * .45 * k;
    g.fillStyle = rgba(c, .6 * s);
    g.fillRect(x0, top - lh * .15, x1 - x0, 1.3 * k); g.fillRect(x0, top - lh * .15 + 3 * k, x1 - x0, .7 * k);
    g.fillStyle = rgba(c, .42 * s);
    for(let y = top + lh * .9; y < bottom; y += lh) g.fillRect(x0, y, x1 - x0, Math.max(.7, .8 * k));
    g.fillStyle = rgba(red, .5 * s);
    for(const x of [geo.mx * .78 * k, geo.mx * .78 * k + 3 * k]) g.fillRect(x, top - lh * .15, Math.max(.8, .9 * k), bottom - top + lh * .15);
    g.fillStyle = rgba(c, .4 * s);
    for(const x of [W - geo.mx * .78 * k, W - geo.mx * .78 * k - 3 * k, W - geo.mx * .3 * k]) g.fillRect(x, top - lh * .15, Math.max(.7, .8 * k), bottom - top + lh * .15);
  }]);

  /* 重ね書き：削り落とした昔の文字が、向きを変えて薄く残る */
  E.base.push(["palimpsest", (g, X, s) => {
    const { W, H, k, rand, R } = X;
    const c = R.palimC || "#6a3f22", q = .5;
    const off = P.cv(W * q, H * q), o = off.getContext("2d");
    o.translate(off.width / 2, off.height / 2); o.rotate(((R.palimRot == null ? -90 : R.palimRot) + (rand() - .5) * 4) * Math.PI / 180);
    const L = Math.hypot(off.width, off.height), fs = 15 * k * q, lh = 30 * k * q;
    o.font = "italic " + fs + 'px "IM FELL English","Palatino Linotype",Georgia,serif';
    o.fillStyle = rgba(c, 1);
    const syl = ["in", "et", "dom", "ini", "sanc", "tus", "qui", "est", "lux", "mun", "di", "ver", "bum", "pa", "ter", "nos", "ter", "ca", "eli", "glo", "ria", "rex", "sae", "cu", "lo", "rum"];
    for(let y = -L / 2; y < L / 2; y += lh){
      let x = -L / 2 + rand() * 30 * k * q, line = "";
      while(line.length < 120){ let w = ""; for(let j = 0, m = 1 + Math.floor(rand() * 3); j < m; j++) w += pick(rand, syl); line += w + " "; }
      o.globalAlpha = .45 + rand() * .55;
      o.fillText(line, x, y);
    }
    g.globalAlpha = .1 * s; g.globalCompositeOperation = "multiply"; g.imageSmoothingQuality = "low";
    g.drawImage(off, 0, 0, W, H);
    g.globalAlpha = 1; g.globalCompositeOperation = "source-over";
    const lt = mix(X.base, "#ffffff", .5);
    for(let i = 0; i < 80 * s; i++){
      const y = rand() * H, hh = (2 + rand() * 9) * k, x = rand() * W * .5;
      g.fillStyle = rgba(lt, .04 + rand() * .06); g.fillRect(x, y, W * (.3 + rand() * .7), hh);
    }
  }]);

  /* ================= mid（汚れの後） ================= */

  /* ひび割れ（crackGlow を指定すると、溶岩のように光る） */
  E.mid.push(["cracks", (g, X, s) => {
    const { W, H, k, rand, R, base } = X;
    const lines = [];
    const grow = (x, y, a, len, depth) => {
      const pts = [[x, y]], step = (6 + rand() * 8) * k;
      for(let d = 0; d < len; d += step){
        a += (rand() - .5) * .9; x += Math.cos(a) * step; y += Math.sin(a) * step; pts.push([x, y]);
        if(depth < 2 && rand() < .08) grow(x, y, a + (rand() < .5 ? 1 : -1) * (.6 + rand() * .8), len * (.25 + rand() * .35), depth + 1);
      }
      lines.push([pts, depth]);
    };
    const n = Math.round((4 + 10 * s) * Math.sqrt(rel(X)));
    for(let i = 0; i < n; i++){
      const [x, y] = R.crackGlow ? [rand() * W, rand() * H] : nearEdge(X, .35);
      grow(x, y, rand() * TAU, (60 + rand() * 260) * k, 0);
    }
    g.lineJoin = "round"; g.lineCap = "round";
    if(R.crackGlow){
      const c = R.crackGlow;
      g.shadowColor = c; g.shadowBlur = 9 * k;
      for(const [pts, d] of lines){ g.strokeStyle = rgba(c, .85); g.lineWidth = Math.max(.6, (2.4 - d * .7)) * k; poly(g, pts); g.stroke(); }
      g.shadowBlur = 0;
      for(const [pts, d] of lines){ g.strokeStyle = rgba(mix(c, "#fff2b0", .65), .9); g.lineWidth = Math.max(.4, (1 - d * .3)) * k; poly(g, pts); g.stroke(); }
    } else {
      const dk = R.crackC || mix(base, "#000000", .62), lt = mix(base, "#ffffff", .5);
      for(const [pts, d] of lines){
        g.save(); g.translate(.8 * k, .9 * k); g.strokeStyle = rgba(lt, .35); g.lineWidth = Math.max(.5, (1.4 - d * .35)) * k; poly(g, pts); g.stroke(); g.restore();
        g.strokeStyle = rgba(dk, .6 - d * .14); g.lineWidth = Math.max(.4, (1.2 - d * .35)) * k; poly(g, pts); g.stroke();
      }
    }
  }]);

  /* 苔と地衣（縁や角に） */
  E.mid.push(["moss", (g, X, s) => {
    const { W, H, k, rand } = X;
    const greens = ["#4d6b2e", "#6f8a3a", "#8fa04a", "#3a4f24", "#a3a55a"];
    const m = Math.round(8 + 10 * s);
    for(let i = 0; i < m; i++){
      const [x, y] = rand() < .5 ? [rand() < .5 ? rand() * W * .15 : W - rand() * W * .15, rand() < .5 ? rand() * H * .15 : H - rand() * H * .15] : nearEdge(X, .1);
      const R0 = (14 + rand() * 50) * k * (.6 + s * .6);
      for(let j = 0; j < 160 * s; j++){
        const a = rand() * TAU, d = Math.pow(rand(), .9) * R0, r = (.6 + rand() * 2.8) * k;
        g.fillStyle = rgba(pick(rand, greens), (.2 + rand() * .45) * (1 - d / R0 * .6));
        g.beginPath(); g.arc(x + Math.cos(a) * d, y + Math.sin(a) * d * .8, r, 0, TAU); g.fill();
      }
    }
    for(let i = 0; i < 6 * s; i++){
      const [x, y] = nearEdge(X, .2), r = (6 + rand() * 16) * k;
      g.fillStyle = "rgba(205,204,160,.28)"; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
      g.strokeStyle = "rgba(225,222,180,.55)"; g.lineWidth = 1.2 * k; g.stroke();
      g.fillStyle = "rgba(150,150,110,.25)"; g.beginPath(); g.arc(x, y, r * .45, 0, TAU); g.fill();
    }
  }]);

  /* 花びらを漉き込む */
  E.mid.push(["petals", (g, X, s) => {
    const { W, H, k, rand, R } = X;
    const c = R.petalC || "#f0b4c4";
    const n = Math.round((24 + 60 * s) * rel(X));
    for(let i = 0; i < n; i++){
      const x = rand() * W, y = rand() * H, L = (6 + rand() * 12) * k, a = rand() * TAU, al = .18 + rand() * .32;
      g.save(); g.translate(x, y); g.rotate(a);
      const gr = g.createLinearGradient(0, 0, L, 0);
      gr.addColorStop(0, rgba(mix(c, "#ffffff", .5), al)); gr.addColorStop(1, rgba(c, al));
      g.fillStyle = gr;
      g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(L * .3, -L * .45, L * .9, -L * .4, L, -L * .05); g.lineTo(L * .92, L * .06); g.bezierCurveTo(L * .9, L * .4, L * .3, L * .45, 0, 0); g.fill();
      g.strokeStyle = rgba(mix(c, "#8a3a4a", .4), al * .5); g.lineWidth = .4 * k;
      g.beginPath(); g.moveTo(L * .1, 0); g.lineTo(L * .8, 0); g.stroke();
      g.restore();
    }
    for(let i = 0; i < 6 * s; i++){
      const x = rand() * W, y = rand() * H, r = (3 + rand() * 4) * k;
      for(let j = 0; j < 5; j++){
        const a = j / 5 * TAU + rand() * .3;
        g.fillStyle = rgba(c, .28); g.beginPath(); g.ellipse(x + Math.cos(a) * r, y + Math.sin(a) * r, r * .9, r * .55, a, 0, TAU); g.fill();
      }
      g.fillStyle = "rgba(220,180,60,.4)"; g.beginPath(); g.arc(x, y, r * .45, 0, TAU); g.fill();
    }
  }]);

  /* 押し葉・押し花の跡 */
  E.mid.push(["pressed", (g, X, s) => {
    const { W, H, k, rand } = X;
    const n = 2 + Math.round(2 * s);
    for(let i = 0; i < n; i++){
      const x = rand() < .5 ? W * (.06 + rand() * .2) : W * (.74 + rand() * .2), y = H * (.08 + rand() * .84);
      const L = (34 + rand() * 46) * k, a = rand() * TAU, c = pick(rand, ["#6b5a2a", "#5a6a3a", "#7a5a3a", "#8a6a4a"]);
      g.save(); g.translate(x, y); g.rotate(a);
      if(rand() < .7){
        g.fillStyle = rgba(c, .14 + rand() * .08);
        g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(L * .5, -L * .32, L, 0); g.quadraticCurveTo(L * .5, L * .32, 0, 0); g.fill();
        g.strokeStyle = rgba(c, .2); g.lineWidth = .9 * k;
        g.beginPath(); g.moveTo(-L * .25, 0); g.lineTo(L * .95, 0); g.stroke();
        g.lineWidth = .6 * k;
        for(let j = 1; j < 6; j++){ const t = j / 6 * L * .9; g.beginPath(); g.moveTo(t, 0); g.lineTo(t + L * .12, -L * .14 * Math.sin(t / L * Math.PI)); g.moveTo(t, 0); g.lineTo(t + L * .12, L * .14 * Math.sin(t / L * Math.PI)); g.stroke(); }
      } else {
        const r = L * .22;
        for(let j = 0; j < 5; j++){ const b = j / 5 * TAU; g.fillStyle = "rgba(150,80,90,.14)"; g.beginPath(); g.ellipse(Math.cos(b) * r, Math.sin(b) * r, r * 1.05, r * .6, b, 0, TAU); g.fill(); }
        g.fillStyle = "rgba(180,140,50,.22)"; g.beginPath(); g.arc(0, 0, r * .5, 0, TAU); g.fill();
        g.strokeStyle = rgba(c, .2); g.lineWidth = .9 * k; g.beginPath(); g.moveTo(0, r * 1.4); g.quadraticCurveTo(r * .6, L * .7, -r * .3, L * 1.2); g.stroke();
      }
      g.restore();
    }
  }]);

  /* 紙魚の食い跡（すじ状の食害と、ところどころの穴） */
  E.mid.push(["wormholes", (g, X, s) => {
    const { W, H, k, rand, base } = X;
    const lt = mix(base, "#fff8e8", .35), dk = mix(base, "#3a2410", .55);
    g.lineCap = "round"; g.lineJoin = "round";
    const n = Math.round(2 + 5 * s);
    for(let i = 0; i < n; i++){
      let [x, y] = nearEdge(X, .05);
      const a = Math.atan2(H / 2 - y, W / 2 - x) + (rand() - .5) * 1.4;
      const pts = walk(rand, x, y, a, (80 + rand() * 300) * k, 3 * k, .55);
      const w = (2.2 + rand() * 2) * k;
      g.strokeStyle = rgba(dk, .28); g.lineWidth = w + 1.8 * k; smooth(g, pts); g.stroke();
      g.strokeStyle = rgba(lt, .65); g.lineWidth = w; smooth(g, pts); g.stroke();
      for(let j = 8; j < pts.length; j += 10 + Math.floor(rand() * 20)){
        const [hx, hy] = pts[j], r = (1.6 + rand() * 2.6) * k;
        g.fillStyle = "rgba(22,14,8,.9)"; g.beginPath(); g.ellipse(hx, hy, r, r * (.7 + rand() * .3), rand() * 3, 0, TAU); g.fill();
        g.strokeStyle = rgba(lt, .7); g.lineWidth = .7 * k; g.beginPath(); g.arc(hx, hy, r + .6 * k, .3, 2.6); g.stroke();
      }
    }
    for(let i = 0; i < 10 * s; i++){
      const x = rand() * W, y = rand() * H, r = (.8 + rand() * 1.4) * k;
      g.fillStyle = "rgba(22,14,8,.85)"; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    }
  }]);

  /* 雨粒の輪じみと、流れたあと */
  E.mid.push(["raindrops", (g, X, s) => {
    const { W, H, k, rand, R } = X;
    const c = R.rainC || R.stainC || mix(X.tint, "#3a2410", .5);
    const n = Math.round(70 * s * rel(X));
    for(let i = 0; i < n; i++){
      const x = rand() * W, y = Math.pow(rand(), .85) * H * .9, r = (2 + Math.pow(rand(), 2) * 11) * k, sq = .85 + rand() * .2;
      g.fillStyle = rgba(c, .04 + rand() * .03); g.beginPath(); g.ellipse(x, y, r, r * sq, 0, 0, TAU); g.fill();
      g.strokeStyle = rgba(c, .14 + rand() * .14); g.lineWidth = (.6 + rand() * .9) * k;
      g.beginPath(); g.ellipse(x, y, r, r * sq, 0, 0, TAU); g.stroke();
      if(rand() < .2){
        const L = (20 + rand() * 100) * k, w = r * .55;
        const gr = g.createLinearGradient(0, y, 0, y + L);
        gr.addColorStop(0, rgba(c, .12)); gr.addColorStop(1, rgba(c, 0));
        g.fillStyle = gr; g.beginPath(); g.moveTo(x - w, y); g.quadraticCurveTo(x - w * .4 + (rand() - .5) * 4 * k, y + L * .6, x, y + L); g.quadraticCurveTo(x + w * .4, y + L * .6, x + w, y); g.fill();
      }
    }
  }]);

  /* 継ぎ当て（色の違う紙で繕い、糸でかがった跡） */
  E.mid.push(["patches", (g, X, s) => {
    const { W, H, k, rand, R, base } = X;
    const n = 1 + Math.round(2.5 * s);
    const thread = R.threadC || "#6b3a2a";
    for(let i = 0; i < n; i++){
      const w = (60 + rand() * 120) * k, h = (40 + rand() * 90) * k;
      let [cx, cy] = nearEdge(X, .14);
      cx = clamp(cx, w * .3, W - w * .3); cy = clamp(cy, h * .3, H - h * .3);
      const a = (rand() - .5) * .35, pc = R.patchC || mix(base, pick(rand, ["#d8c8a0", "#bfb08a", "#e8dcc0", "#cbb48a"]), .55);
      const pts = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([px, py]) => {
        const jx = px + (rand() - .5) * 8 * k, jy = py + (rand() - .5) * 8 * k;
        return [cx + jx * Math.cos(a) - jy * Math.sin(a), cy + jx * Math.sin(a) + jy * Math.cos(a)];
      });
      g.save(); g.translate(1.8 * k, 2.6 * k); g.fillStyle = "rgba(0,0,0,.16)"; poly(g, pts); g.closePath(); g.fill(); g.restore();
      g.fillStyle = pc; poly(g, pts); g.closePath(); g.fill();
      g.save(); poly(g, pts); g.closePath(); g.clip();
      const t = P.grayNoise(Math.max(2, W / (3 * k)), Math.max(2, H / (3 * k)), rand, .6);
      g.globalCompositeOperation = "overlay"; g.globalAlpha = .45; g.drawImage(t, 0, 0, W, H);
      g.restore();
      g.strokeStyle = rgba(mix(pc, "#3a2410", .5), .4); g.lineWidth = 1 * k; poly(g, pts); g.closePath(); g.stroke();
      g.strokeStyle = rgba(thread, .85); g.lineWidth = 1.1 * k; g.lineCap = "round";
      for(let e = 0; e < 4; e++){
        const [ax, ay] = pts[e], [bx, by] = pts[(e + 1) % 4], L = Math.hypot(bx - ax, by - ay), nx = -(by - ay) / L, ny = (bx - ax) / L;
        for(let d = 6 * k; d < L - 4 * k; d += 7 * k){
          const px = ax + (bx - ax) * d / L, py = ay + (by - ay) * d / L;
          g.beginPath(); g.moveTo(px - nx * 3 * k, py - ny * 3 * k); g.lineTo(px + nx * 3 * k + (bx - ax) / L * 2 * k, py + ny * 3 * k + (by - ay) / L * 2 * k); g.stroke();
        }
      }
    }
  }]);

  /* 片側の日焼け（覆われていた所だけ色が残る） */
  E.mid.push(["sunfade", (g, X, s) => {
    const { W, H, k, rand, base } = X;
    const x0 = W * (.42 + rand() * .2), x1 = x0 + (rand() - .5) * W * .5;
    const pale = mix(base, "#f6f1e4", .6);
    for(let i = 0; i < 7; i++){
      const off = i * 2.6 * k;
      g.fillStyle = rgba(pale, .085 * s);
      poly(g, [[x0 + off, 0], [W, 0], [W, H], [x1 + off, H]]); g.closePath(); g.fill();
    }
    g.globalCompositeOperation = "saturation";
    g.fillStyle = "rgba(128,128,128," + (.35 * s) + ")";
    poly(g, [[x0 + 9 * k, 0], [W, 0], [W, H], [x1 + 9 * k, H]]); g.closePath(); g.fill();
  }]);

  /* ================= top（焼けの後） ================= */

  /* 蜘蛛の巣（角に） */
  E.top.push(["cobweb", (g, X, s) => {
    const { W, H, k, rand } = X;
    const all = [[0, 0], [W, 0], [0, H], [W, H]];
    const n = s > .6 ? 2 : 1;
    for(let c = 0; c < n; c++){
      const [cx, cy] = all.splice(Math.floor(rand() * all.length), 1)[0];
      const dx = cx ? -1 : 1, dy = cy ? -1 : 1, R0 = (120 + rand() * 90) * k * (.7 + s * .5);
      const m = 7 + Math.floor(rand() * 3), rad = [];
      for(let i = 0; i < m; i++){
        const t = (i + .2 + rand() * .6) / m * (Math.PI / 2), L = R0 * (.75 + rand() * .35);
        rad.push([t, L]);
      }
      const P2 = (t, r) => [cx + dx * Math.cos(t) * r, cy + dy * Math.sin(t) * r];
      g.lineCap = "round";
      const dark = isDark(X.base);
      const pairs = dark ? [["rgba(0,0,0,.12)", .9, .7], ["rgba(236,234,226," + (.4 + .2 * s) + ")", .6, 0]]
        : [["rgba(255,255,255,.35)", 1.1, -.5], ["rgba(70,64,56," + (.3 + .2 * s) + ")", .6, 0]];
      // 埃をかぶった巣は、中ほどが白く煙る
      const dust = g.createRadialGradient(cx, cy, 0, cx, cy, R0 * .8);
      dust.addColorStop(0, dark ? "rgba(220,215,200,.16)" : "rgba(120,112,98,.14)"); dust.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = dust; g.fillRect(cx - R0, cy - R0, R0 * 2, R0 * 2);
      for(const [col, w, o] of pairs){
        g.strokeStyle = col; g.lineWidth = w * k;
        g.save(); g.translate(o * k, o * k);
        for(const [t, L] of rad){ const [ex, ey] = P2(t, L); g.beginPath(); g.moveTo(cx, cy); g.lineTo(ex, ey); g.stroke(); }
        for(let j = 1; j <= 9; j++){
          const r = R0 * Math.pow(j / 10, 1.15);
          g.beginPath();
          for(let i = 0; i < rad.length - 1; i++){
            const [t1] = rad[i], [t2] = rad[i + 1];
            const [ax, ay] = P2(t1, r), [bx, by] = P2(t2, r), [mx, my] = P2((t1 + t2) / 2, r * .86);
            if(i === 0) g.moveTo(ax, ay);
            g.quadraticCurveTo(mx, my, bx, by);
          }
          g.stroke();
        }
        g.restore();
      }
    }
  }]);

  /* 煤（縁の黒ずみと指の跡） */
  E.top.push(["soot", (g, X, s) => {
    const { W, H, k, rand } = X;
    const e = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * .3, W / 2, H / 2, Math.hypot(W, H) * .58);
    e.addColorStop(0, "rgba(20,16,12,0)"); e.addColorStop(1, "rgba(20,16,12," + (.45 * s) + ")");
    g.fillStyle = e; g.fillRect(0, 0, W, H);
    const n = 2 + Math.round(3 * s);
    for(let i = 0; i < n; i++){
      const [x, y] = nearEdge(X, .12), a = rand() * TAU, rx = (8 + rand() * 4) * k, ry = (11 + rand() * 4) * k;
      g.save(); g.translate(x, y); g.rotate(a);
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, ry);
      gr.addColorStop(0, "rgba(20,16,12,.16)"); gr.addColorStop(1, "rgba(20,16,12,0)");
      g.fillStyle = gr; g.beginPath(); g.ellipse(0, 0, rx * 1.2, ry * 1.2, 0, 0, TAU); g.fill();
      g.strokeStyle = "rgba(20,16,12,.2)"; g.lineWidth = .55 * k;
      for(let r = 1.2 * k; r < ry; r += 1.15 * k){ g.beginPath(); g.ellipse((rand() - .5) * .6 * k, 0, r * rx / ry, r, 0, rand() * .5, TAU - rand() * .5); g.stroke(); }
      g.restore();
    }
  }]);

  /* テープ留め（四隅に斜めに） */
  E.top.push(["tape", (g, X, s) => {
    const { W, H, k, rand, R } = X;
    const c = R.tapeC || "#efe0a6";
    const corners = [[0, 0, 1, 1], [W, 0, -1, 1], [0, H, 1, -1], [W, H, -1, -1]];
    const n = s >= .75 ? 4 : s >= .4 ? 2 : 1;
    const order = n === 2 ? [0, 1] : n === 1 ? [Math.floor(rand() * 4)] : [0, 1, 2, 3];
    for(const i of order){
      const [cx, cy, dx, dy] = corners[i];
      const w = (78 + rand() * 30) * k, h = (24 + rand() * 6) * k;
      g.save(); g.translate(cx + dx * 26 * k, cy + dy * 26 * k); g.rotate(Math.atan2(dy, dx) + Math.PI / 2 + (rand() - .5) * .2);
      const pts = [];
      for(let y = -h / 2; y <= h / 2; y += 2.4 * k) pts.push([-w / 2 + (rand() - .5) * 2.4 * k, y]);
      for(let y = h / 2; y >= -h / 2; y -= 2.4 * k) pts.push([w / 2 + (rand() - .5) * 2.4 * k, y]);
      g.fillStyle = "rgba(0,0,0,.08)"; g.save(); g.translate(1 * k, 1.5 * k); poly(g, pts); g.closePath(); g.fill(); g.restore();
      g.fillStyle = rgba(c, .78); poly(g, pts); g.closePath(); g.fill();
      const gr = g.createLinearGradient(0, -h / 2, 0, h / 2);
      gr.addColorStop(0, "rgba(255,255,255,.3)"); gr.addColorStop(.5, "rgba(255,255,255,0)"); gr.addColorStop(1, "rgba(255,255,255,.12)");
      g.fillStyle = gr; poly(g, pts); g.closePath(); g.fill();
      g.strokeStyle = "rgba(140,120,70,.45)"; g.lineWidth = .8 * k; g.beginPath(); g.moveTo(-w / 2, -h / 2); g.lineTo(w / 2, -h / 2); g.moveTo(-w / 2, h / 2); g.lineTo(w / 2, h / 2); g.stroke();
      g.restore();
    }
  }]);

  /* 鋲・画鋲（"top" で上の真ん中だけ、ほかは四隅） */
  E.top.push(["pins", (g, X, v) => {
    const { W, H, k } = X;
    const m = 24 * k;
    const pts = v === "top" ? [[W / 2, 22 * k]] : [[m, m], [W - m, m], [m, H - m], [W - m, H - m]];
    for(const [x, y] of pts){
      const r = 7.5 * k;
      g.fillStyle = "rgba(0,0,0,.28)"; g.beginPath(); g.ellipse(x + 3 * k, y + 4 * k, r * 1.15, r, 0, 0, TAU); g.fill();
      const gr = g.createRadialGradient(x - r * .35, y - r * .4, r * .1, x, y, r);
      gr.addColorStop(0, "#fff0c0"); gr.addColorStop(.45, "#d0a050"); gr.addColorStop(1, "#5a3a10");
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
      g.strokeStyle = "rgba(60,36,8,.7)"; g.lineWidth = .8 * k; g.stroke();
      g.fillStyle = "rgba(255,255,255,.6)"; g.beginPath(); g.ellipse(x - r * .35, y - r * .4, r * .28, r * .15, -.6, 0, TAU); g.fill();
    }
  }]);

  /* 金のすやり霞（上下の帯）：平らな金箔の帯が重なる。艶は控えめに、箔の継ぎ目と砂子 */
  E.top.push(["kasumi", (g, X, s) => {
    const { W, H, k, rand, R } = X;
    const c = R.kasumiC || "#c9a14a", hi = mix(c, "#fff3c4", .4), lo = mix(c, "#6a4a18", .3);
    const band = (yc, hb) => {
      const m = 3 + Math.floor(rand() * 2);
      for(let j = 0; j < m; j++){
        const w = W * (.3 + rand() * .42), h = hb * (.3 + rand() * .32);
        const x = j % 2 ? W - w * (.7 + rand() * .35) : -w * .3 + rand() * W * .3;
        const y = yc + (rand() - .5) * hb * .8;
        const p = new Path2D(); p.roundRect(x, y - h / 2, w, h, h / 2);
        const gr = g.createLinearGradient(0, y - h / 2, 0, y + h / 2);
        gr.addColorStop(0, mix(c, hi, .35)); gr.addColorStop(.5, c); gr.addColorStop(1, mix(c, lo, .3));
        g.globalAlpha = .78 * Math.min(1, s); g.fillStyle = gr; g.fill(p);
        g.globalAlpha = .5; g.strokeStyle = rgba(lo, .6); g.lineWidth = .7 * k; g.stroke(p);
        g.globalAlpha = 1;
        g.save(); g.clip(p);
        // 箔の継ぎ目（四角い箔を貼り重ねた跡）
        const sq = (14 + rand() * 6) * k;
        g.strokeStyle = rgba(lo, .22); g.lineWidth = .6 * k;
        for(let xx = x + rand() * sq; xx < x + w; xx += sq){ g.beginPath(); g.moveTo(xx, y - h); g.lineTo(xx + (rand() - .5) * 2 * k, y + h); g.stroke(); }
        for(let q = 0; q < w * h / (60 * k * k); q++){
          g.fillStyle = rgba(rand() < .5 ? hi : lo, .3 + rand() * .4);
          g.fillRect(x + rand() * w, y - h / 2 + rand() * h, (.6 + rand() * 1.6) * k, (.6 + rand() * 1.6) * k);
        }
        g.restore();
      }
      // 霞のまわりに散らす砂子
      for(let q = 0; q < 160 * s * (W / (620 * k)); q++){
        const xx = rand() * W, yy = yc + (rand() - .5) * hb * 2.2, r = (.4 + Math.pow(rand(), 3) * 2.4) * k;
        g.fillStyle = rgba(rand() < .6 ? c : hi, .25 + rand() * .45);
        g.fillRect(xx, yy, r, r);
      }
    };
    band(H * (R.kasumiY || .055), H * .07); band(H * (1 - (R.kasumiY || .055)), H * .07);
  }]);

  /* 木の枠（蝋板の縁）：四辺に木目の帯、内側に落ちる影 */
  E.top.push(["woodRim", (g, X, s) => {
    const { W, H, k, rand, R } = X;
    const bw = (20 + 16 * Math.min(1, s)) * k, wc = R.woodC || "#6b4424";
    const sides = [
      [[0, 0], [W, 0], [W - bw, bw], [bw, bw], true],
      [[0, H], [W, H], [W - bw, H - bw], [bw, H - bw], true],
      [[0, 0], [0, H], [bw, H - bw], [bw, bw], false],
      [[W, 0], [W, H], [W - bw, H - bw], [W - bw, bw], false]
    ];
    for(const [a, b, c2, d, horiz] of sides){
      g.save();
      poly(g, [a, b, c2, d]); g.closePath(); g.clip();
      g.fillStyle = mix(wc, rand() < .5 ? "#000000" : "#ffffff", rand() * .08); g.fillRect(0, 0, W, H);
      // 木目（帯に沿った筋）
      const L = horiz ? W : H;
      for(let i = 0; i < 46; i++){
        const off = rand() * bw, amp = (1 + rand() * 4) * k, ph = rand() * TAU, fr = (.004 + rand() * .01) / k;
        g.strokeStyle = rgba(rand() < .6 ? mix(wc, "#1a0e05", .55) : mix(wc, "#e8c79a", .45), .12 + rand() * .22);
        g.lineWidth = (.5 + rand() * 1.4) * k;
        g.beginPath();
        for(let t = 0; t <= L; t += 8 * k){
          const w = off + Math.sin(ph + t * fr) * amp;
          const x = horiz ? t : (a[0] === 0 ? w : W - w), y = horiz ? (a[1] === 0 ? w : H - w) : t;
          t ? g.lineTo(x, y) : g.moveTo(x, y);
        }
        g.stroke();
      }
      // 節
      if(rand() < .6){
        const t = L * (.2 + rand() * .6), w = bw * (.3 + rand() * .4);
        const x = horiz ? t : (a[0] === 0 ? w : W - w), y = horiz ? (a[1] === 0 ? w : H - w) : t;
        for(let j = 5; j > 0; j--){ g.strokeStyle = rgba(mix(wc, "#1a0e05", .6), .18); g.lineWidth = .8 * k; g.beginPath(); g.ellipse(x, y, j * 2.6 * k * (horiz ? 1.8 : 1), j * 2.6 * k * (horiz ? 1 : 1.8), 0, 0, TAU); g.stroke(); }
        g.fillStyle = rgba(mix(wc, "#1a0e05", .7), .5); g.beginPath(); g.ellipse(x, y, 2.4 * k * (horiz ? 1.6 : 1), 2.4 * k * (horiz ? 1 : 1.6), 0, 0, TAU); g.fill();
      }
      // 面取りの明暗
      const lit = (a[1] === 0 && horiz) || (a[0] === 0 && !horiz);
      const gr = horiz ? g.createLinearGradient(0, a[1], 0, a[1] === 0 ? bw : H - bw) : g.createLinearGradient(a[0], 0, a[0] === 0 ? bw : W - bw, 0);
      gr.addColorStop(0, "rgba(255,240,210," + (lit ? .22 : .06) + ")"); gr.addColorStop(.5, "rgba(0,0,0,0)"); gr.addColorStop(1, "rgba(0,0,0," + (lit ? .18 : .3) + ")");
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
      g.restore();
      // 継ぎ目
      g.strokeStyle = "rgba(20,10,4,.45)"; g.lineWidth = 1 * k;
      g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(d[0], d[1]); g.stroke();
    }
    // 蝋の面へ落ちる影
    const sh = 16 * k;
    for(const [x0, y0, x1, y1, w, h] of [[bw, bw, bw, bw + sh, W - 2 * bw, sh], [bw, bw, bw + sh, bw, sh, H - 2 * bw]]){
      const gr = g.createLinearGradient(x0, y0, x1, y1);
      gr.addColorStop(0, "rgba(0,0,0,.42)"); gr.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = gr; g.fillRect(x0, y0, w, h);
    }
    for(const [x0, y0, x1, y1, x, y, w, h] of [[0, H - bw, 0, H - bw - sh * .5, bw, H - bw - sh * .5, W - 2 * bw, sh * .5], [W - bw, 0, W - bw - sh * .5, 0, W - bw - sh * .5, bw, sh * .5, H - 2 * bw]]){
      const gr = g.createLinearGradient(x0, y0, x1, y1);
      gr.addColorStop(0, "rgba(255,230,190,.12)"); gr.addColorStop(1, "rgba(255,230,190,0)");
      g.fillStyle = gr; g.fillRect(x, y, w, h);
    }
    g.strokeStyle = "rgba(20,10,4,.6)"; g.lineWidth = 1.2 * k; g.strokeRect(bw, bw, W - 2 * bw, H - 2 * bw);
    // 綴じ紐の穴（左の縁に二つ）
    if(R.woodHoles !== 0){
      for(const fy of [.3, .7]){
        const x = bw * .5, y = H * fy, r = 3.6 * k;
        g.fillStyle = "rgba(10,5,2,.9)"; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
        g.strokeStyle = "rgba(255,230,190,.25)"; g.lineWidth = .8 * k; g.beginPath(); g.arc(x, y + .6 * k, r + .8 * k, .2, Math.PI - .2); g.stroke();
      }
    }
  }]);

  /* 判（極秘・受付・入国の判など、紙に押されたもの） */
  const STAMP_FONT = '"Yu Mincho","Shippori Mincho B1","Noto Serif CJK JP","Noto Serif JP",serif';
  const STAMP_GO = '"Yu Gothic","Noto Sans CJK JP","Noto Sans JP",sans-serif';
  /* 判の形に「何をどう描いたか」を添える（置きものにしたとき、文字を書き換えて描き直せるように） */
  const tagStamp = (fn, spec) => { fn.spec = spec; return fn; };
  P.tagStamp = tagStamp;
  function inked(g, X, x, y, rot, alpha, w, h, draw){
    const { k, rand } = X;
    // 置きものを探るときは、描く代わりに場所と形を書き留める（乱数の進みは描くときと同じにする）
    if(X.probe) X.probe.push({ x: x / k, y: y / k, rot, alpha, w, h, spec: draw.spec || null, kind: X.probeKind || "" });
    const t = P.cv(w * k, h * k), o = t.getContext("2d");
    o.translate(t.width / 2, t.height / 2); o.scale(k, k);
    draw(o);
    o.setTransform(1, 0, 0, 1, 0, 0);
    o.globalCompositeOperation = "destination-out";
    for(let i = 0; i < w * h / 26; i++){ o.fillStyle = "rgba(0,0,0," + (.2 + rand() * .8) + ")"; o.beginPath(); o.arc(rand() * t.width, rand() * t.height, (.4 + rand() * 1.4) * k, 0, TAU); o.fill(); }
    g.save(); g.translate(x, y); g.rotate(rot); g.globalAlpha = alpha; g.globalCompositeOperation = "multiply";
    g.drawImage(t, -t.width / 2, -t.height / 2); g.restore();
  }
  const ringStamp = (top, mid, bot, c) => tagStamp(o => {
    o.strokeStyle = c; o.fillStyle = c;
    o.lineWidth = 3.4; o.beginPath(); o.arc(0, 0, 38, 0, TAU); o.stroke();
    o.lineWidth = 1.4; o.beginPath(); o.arc(0, 0, 31, 0, TAU); o.stroke();
    o.textAlign = "center"; o.textBaseline = "middle";
    o.font = "700 19px " + STAMP_FONT; o.fillText(mid, 0, 1);
    o.font = "600 9px " + STAMP_GO; o.fillText(top, 0, -20); o.fillText(bot, 0, 21);
    o.beginPath(); o.moveTo(-22, -11); o.lineTo(22, -11); o.moveTo(-22, 12); o.lineTo(22, 12); o.lineWidth = 1; o.stroke();
  }, { shape: "ring", t: [top, mid, bot], c });
  const rectStamp = (txt, c, w, h, fs) => tagStamp(o => {
    o.strokeStyle = c; o.fillStyle = c;
    o.lineWidth = 3.6; o.strokeRect(-w / 2 + 3, -h / 2 + 3, w - 6, h - 6);
    o.lineWidth = 1.2; o.strokeRect(-w / 2 + 8, -h / 2 + 8, w - 16, h - 16);
    o.textAlign = "center"; o.textBaseline = "middle"; o.font = "800 " + fs + "px " + STAMP_FONT;
    o.fillText(txt, 0, 2);
  }, { shape: "rect", t: [txt], c, w, h, fs });
  /* 判の種類の登録口（03c などが足す）。stamps には "censor,archive" のように並べて書ける */
  P.STAMP_KINDS = {};
  P.inked = inked; P.ringStamp = ringStamp; P.rectStamp = rectStamp; P.STAMP_FONT = STAMP_FONT; P.STAMP_GO = STAMP_GO;
  /* 判の形を、書き留めた中身（spec）から作り直す口。03c が足す */
  P.STAMP_SHAPES = {
    ring: q => ringStamp(q.t[0], q.t[1], q.t[2], q.c),
    rect: q => rectStamp(q.t[0], q.c, q.w, q.h, q.fs),
    sq4: q => goshuinSq(q.t, q.c),
    oval: q => goshuinOval(q.t[0], q.c)
  };
  E.top.push(["stamps", (g, X, kinds) => {
    for(const kind of String(kinds).split(",").map(x => x.trim()).filter(Boolean)){
      X.probeKind = kind;
      if(P.STAMP_KINDS[kind]){ g.save(); P.STAMP_KINDS[kind](g, X); g.restore(); }
      else oneStamp(g, X, kind);
    }
  }]);
  /* 朱印帳の形（角印・奉拝の楕円） */
  const goshuinSq = (t, c) => tagStamp(o => {
    o.strokeStyle = c; o.fillStyle = c;
    o.lineWidth = 5; o.strokeRect(-46, -46, 92, 92); o.lineWidth = 1.6; o.strokeRect(-39, -39, 78, 78);
    o.textAlign = "center"; o.textBaseline = "middle"; o.font = "800 30px " + STAMP_FONT;
    o.fillText(t[0], 17, -16); o.fillText(t[1], 17, 18); o.fillText(t[2], -17, -16); o.fillText(t[3], -17, 18);
  }, { shape: "sq4", t: Array.from(t), c });
  const goshuinOval = (t, c) => tagStamp(o => {
    o.strokeStyle = c; o.fillStyle = c; o.lineWidth = 3;
    o.beginPath(); o.ellipse(0, 0, 18, 34, 0, 0, TAU); o.stroke();
    o.textAlign = "center"; o.textBaseline = "middle"; o.font = "700 15px " + STAMP_FONT;
    for(let i = 0; i < t.length; i++) o.fillText(t[i], 0, -16 + i * 16);
  }, { shape: "oval", t: [t], c });
  function oneStamp(g, X, kind){
    const { W, H, k, rand } = X;
    const red = "#b02a22";
    if(kind === "secret"){
      inked(g, X, W * .58, 50 * k, -.12, .82, 150, 64, rectStamp("極　秘", red, 140, 54, 30));
      inked(g, X, 92 * k, H - 70 * k, .1, .6, 100, 44, rectStamp("写", red, 44, 40, 22));
    } else if(kind === "received"){
      inked(g, X, W - 74 * k, H - 74 * k, -.2, .8, 84, 84, ringStamp("冒険者組合", "受付", "第七支部", red));
    } else if(kind === "visa"){
      const kinds = [
        [84, 84, ringStamp("王都", "入国", "許可", "#2a4a8a")], [84, 84, ringStamp("北の関", "通過", "検印済", "#8a2a2a")],
        [130, 54, rectStamp("出国", "#2a6a4a", 120, 46, 24)], [84, 84, ringStamp("港町", "上陸", "許可", "#5a2a6a")],
        [130, 54, rectStamp("査証", "#8a5a1a", 120, 46, 24)], [84, 84, ringStamp("砂漠の都", "入市", "許可", "#1a5a6a")]
      ];
      const spots = [[.22, .72], [.7, .8], [.46, .9], [.8, .62], [.3, .88], [.62, .68]];
      const m = 4 + Math.floor(rand() * 2);
      for(let i = 0; i < m; i++){
        const [w, h, d] = kinds[i % kinds.length], [fx, fy] = spots[i];
        inked(g, X, W * fx + (rand() - .5) * 30 * k, H * fy + (rand() - .5) * 20 * k, (rand() - .5) * .7, .5 + rand() * .2, w, h, d);
      }
    } else if(kind === "goshuin"){
      // 朱印帳：大きな角印、丸印、小さな奉拝の印
      const sq = goshuinSq, oval = goshuinOval;
      inked(g, X, W * .72 + (rand() - .5) * 16 * k, H * .8 + (rand() - .5) * 20 * k, (rand() - .5) * .08, .58, 104, 104, sq("霊場参拝", red));
      inked(g, X, W - 46 * k, H * .17, (rand() - .5) * .2, .66, 44, 80, oval("奉拝", red));
      inked(g, X, W * .24, H * .86, (rand() - .5) * .3, .62, 90, 90, ringStamp("巡礼の道", "結願", "三十三所", red));
    } else if(kind === "guild"){
      inked(g, X, W - 84 * k, H - 96 * k, -.22, .82, 84, 84, ringStamp("冒険者組合", "受付", "依頼承認", red));
    }
  }

  /* ---------------------------------------------------------
     経年：装丁の汚れ・焼け・傷みを、新品〜朽ちたまで動かす（age：0〜2、1 が装丁のまま）
  --------------------------------------------------------- */
  const AGING = ["burn", "fox", "stains", "creases", "mildew", "scorch", "wormholes", "raindrops", "sunfade", "soot", "cobweb"];
  const SOLID = ["metal", "stone", "clay", "waxTab", "scales", "wrinkles"];
  P.aged = function(R, age){
    R = R || {};
    if(age == null || Math.abs(age - 1) < .01) return R;
    const A = Object.assign({}, R);
    if(age < 1){
      const f = lerp(.1, 1, clamp(age, 0, 1));
      for(const key of AGING) if(A[key]) A[key] = A[key] * f;
      A.mottle = (A.mottle || 0) * lerp(.55, 1, age);
      if(A.wear) A.wear *= f;
      if(age < .5 && (A.edge === "torn" || A.edge === "burnt")) A.edge = "deckle";
      return A;
    }
    const e = clamp(age - 1, 0, 1);
    const up = (v, add) => Math.min(1, (v || 0) * (1 + e * 1.2) + add * e);
    A.burn = up(A.burn, .3); A.fox = up(A.fox, .45); A.stains = up(A.stains, .3); A.creases = up(A.creases, .25);
    if(A.mildew) A.mildew = up(A.mildew, .2);
    A.wear = Math.min(.5, (A.wear || 0) * (1 + e) + .1 * e);
    A.mottle = Math.min(1, (A.mottle || 0) + .15 * e);
    const solid = SOLID.some(key => A[key]);
    if(!solid){
      if(e > .45 && (!A.edge || A.edge === "clean")) A.edge = "deckle";
      if(e > .9 && A.edge === "deckle") A.edge = "torn";
      if(e > .6 && !A.wormholes) A.wormholes = .3 * e;
    }
    return A;
  };

  /* ---------------------------------------------------------
     丁ごとに進む演出の重ね絵（透明の地に描き、丁ごとに濃さを変える）
     kind：ink（黒い染みが広がる）／water（濡れ）／burn（焦げ）／frost（霜）
  --------------------------------------------------------- */
  function progress(kind, W0, H0, seed, v){
    const W = Math.round(W0), H = Math.round(H0), k = 1;
    const c = P.cv(W, H), g = c.getContext("2d"), rand = rng((seed ^ 0x51ed) + v * 7919);
    const X = { W, H, k, rand };
    if(kind === "ink"){
      const ink = "#140c0c";
      // 染み：なめらかに揺れる輪郭。にじんだ縁、濃い縁取り、中のむら
      const mott = P.upscale(P.tintNoise(Math.max(2, Math.round(W / 10)), Math.max(2, Math.round(H / 10)), rand, [0, 0, 0], .9, .5), W, H);
      const blob = (x, y, R0, al) => {
        const f = [1 + rand() * 2, 3 + rand() * 2, 6 + rand() * 4, 11 + rand() * 6].map(Math.round), ph = f.map(() => rand() * TAU), am = [.22, .12, .06, .03];
        const pts = [];
        for(let j = 0; j < 96; j++){
          const a = j / 96 * TAU;
          let r = 1; for(let q = 0; q < 4; q++) r += am[q] * Math.sin(f[q] * a + ph[q]);
          pts.push([x + Math.cos(a) * R0 * r, y + Math.sin(a) * R0 * r]);
        }
        const path = new Path2D(); path.moveTo(pts[0][0], pts[0][1]); for(const q of pts) path.lineTo(q[0], q[1]); path.closePath();
        // 紙に吸われてにじんだ外側
        g.save(); g.filter = "blur(" + (2 + R0 * .05) + "px)"; g.globalAlpha = .28; g.fillStyle = rgba(ink, al); g.translate(x, y); g.scale(1.07, 1.07); g.translate(-x, -y); g.fill(path); g.restore();
        // 中は少し薄く、むらがある
        const gr = g.createRadialGradient(x, y, 0, x, y, R0 * 1.25);
        gr.addColorStop(0, rgba(ink, al * .62)); gr.addColorStop(.75, rgba(ink, al * .8)); gr.addColorStop(1, rgba(ink, al * .95));
        g.save(); g.filter = "blur(.8px)"; g.fillStyle = gr; g.fill(path); g.restore();
        g.save(); g.clip(path); g.globalCompositeOperation = "destination-out"; g.globalAlpha = .45; g.drawImage(mott, 0, 0, W, H); g.restore();
        // 乾いた縁の濃い輪
        g.save(); g.filter = "blur(.6px)"; g.strokeStyle = rgba(ink, Math.min(1, al * 1.05)); g.lineWidth = 1.4 + R0 * .03; g.stroke(path); g.restore();
        g.fillStyle = rgba(ink, al);
        for(let j = 0; j < 22; j++){ const a = rand() * TAU, d = R0 * (1.15 + Math.pow(rand(), 2) * 1.4), r = .6 + Math.pow(rand(), 2.4) * 4.5; g.beginPath(); g.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, r, 0, TAU); g.fill(); }
      };
      for(let i = 0; i < 9; i++){ const [x, y] = nearEdge(X, .22); blob(x, y, 14 + Math.pow(rand(), 1.4) * 70, .6 + rand() * .3); }
      for(let i = 0; i < 7; i++){
        const x = rand() * W, L = 40 + rand() * H * .5, w = 2 + rand() * 6;
        const gr = g.createLinearGradient(0, 0, 0, L);
        gr.addColorStop(0, rgba(ink, .75)); gr.addColorStop(1, rgba(ink, 0));
        g.fillStyle = gr; g.beginPath(); g.moveTo(x - w, 0); g.lineTo(x + w, 0); g.quadraticCurveTo(x + w * .5, L * .7, x, L); g.quadraticCurveTo(x - w * .5, L * .7, x - w, 0); g.fill();
        g.beginPath(); g.arc(x, L, w * .9, 0, TAU); g.fill();
      }
      g.lineCap = "round";
      for(let i = 0; i < 5; i++){
        const [x, y] = nearEdge(X, .2);
        const pts = walk(rand, x, y, rand() * TAU, 80 + rand() * 140, 6, 2.2);
        g.strokeStyle = rgba(ink, .5); g.lineWidth = 1.2 + rand() * 1.5; smooth(g, pts); g.stroke();
      }
      const e = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * .25, W / 2, H / 2, Math.hypot(W, H) * .58);
      e.addColorStop(0, rgba(ink, 0)); e.addColorStop(1, rgba(ink, .55));
      g.fillStyle = e; g.fillRect(0, 0, W, H);
    } else if(kind === "water"){
      const wc = "#3f5a55";
      const gr = g.createLinearGradient(0, H, 0, H * .35);
      gr.addColorStop(0, rgba(wc, .5)); gr.addColorStop(1, rgba(wc, 0));
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
      for(let i = 0; i < 4; i++){
        const y = H * (.55 + rand() * .35); let yy = y;
        g.strokeStyle = rgba(wc, .45); g.lineWidth = 1.6;
        g.beginPath(); g.moveTo(0, yy);
        for(let x = 0; x <= W; x += 16){ yy += (rand() - .5) * 10; yy = clamp(yy, y - 40, y + 40); g.lineTo(x, yy); }
        g.stroke();
      }
      P.stains(g, W, H, k, rand, .8, wc);
    } else if(kind === "burn"){
      const layers = [[60, .12], [36, .22], [18, .4], [7, .7]];
      for(const [depth, al] of layers){
        const p = new Path2D(); p.rect(-5, -5, W + 10, H + 10);
        const pts = []; let w = 0; const step = 6;
        for(let x = 0; x <= W; x += step){ w += (rand() - .5) * 8; w *= .9; pts.push([x, depth + w * 2 + rand() * 4]); }
        for(let y = 0; y <= H; y += step){ w += (rand() - .5) * 8; w *= .9; pts.push([W - depth - w * 2 - rand() * 4, y]); }
        for(let x = W; x >= 0; x -= step){ w += (rand() - .5) * 8; w *= .9; pts.push([x, H - depth - w * 2 - rand() * 4]); }
        for(let y = H; y >= 0; y -= step){ w += (rand() - .5) * 8; w *= .9; pts.push([depth + w * 2 + rand() * 4, y]); }
        p.moveTo(pts[0][0], pts[0][1]); for(const q of pts) p.lineTo(q[0], q[1]); p.closePath();
        g.fillStyle = "rgba(30,14,4," + al + ")"; g.fill(p, "evenodd");
      }
    } else if(kind === "frost"){
      const e = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * .2, W / 2, H / 2, Math.hypot(W, H) * .6);
      e.addColorStop(0, "rgba(220,240,255,0)"); e.addColorStop(1, "rgba(220,240,255,.85)");
      g.fillStyle = e; g.fillRect(0, 0, W, H);
      g.strokeStyle = "rgba(255,255,255,.7)"; g.lineCap = "round";
      for(let i = 0; i < 40; i++){
        const [x, y] = nearEdge(X, .12);
        const pts = walk(rand, x, y, Math.atan2(H / 2 - y, W / 2 - x) + (rand() - .5), 30 + rand() * 90, 8, .9);
        g.lineWidth = .8 + rand() * 1.4; poly(g, pts); g.stroke();
      }
    }
    return c;
  }
  const progCache = new Map();
  P.progURL = async function(kind, W, H, seed, v, asData){
    const key = [kind, W, H, seed, v, asData ? 1 : 0].join(":");
    if(progCache.has(key)) return progCache.get(key);
    const blob = await P.viaWorker("prog", [kind, W, H, seed, v]);
    let u;
    if(blob) u = asData ? await new Promise(res => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(blob); }) : URL.createObjectURL(blob);
    else { const c = progress(kind, W, H, seed, v); u = asData ? c.toDataURL("image/webp", .9) : await new Promise(r => c.toBlob(b => r(b ? URL.createObjectURL(b) : c.toDataURL()), "image/webp", .9)); }
    progCache.set(key, u);
    if(progCache.size > 24){ const first = progCache.keys().next().value; progCache.delete(first); }
    return u;
  };
  P.PROG_BLEND = { ink: "multiply", water: "multiply", burn: "multiply", frost: "screen" };
  P.progCanvas = progress;
})();
