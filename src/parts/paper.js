/* =========================================================
   紙を漉く（手続き的に紙の地模様を描く）
   recipe の値はどれも 0〜1 の強さ。無い項目は描かない。
========================================================= */
import { clamp, hashStr, hexRgb, isDark, lerp, mix, rgba, rng } from "../base/util.js";

const Paper = (() => {

  /* 画布（画面では canvas、Worker では OffscreenCanvas） */
  const HAS_DOM = typeof document !== "undefined";
  function cv(w, h){
    const W = Math.max(1, Math.round(w)), H = Math.max(1, Math.round(h));
    if(!HAS_DOM) return new OffscreenCanvas(W, H);
    const c = document.createElement("canvas"); c.width = W; c.height = H; return c;
  }

  /* 灰色の雑音（小さく作って拡大すると、にじんだ斑になる） */
  function grayNoise(w, h, rand, contrast){
    const c = cv(w, h), x = c.getContext("2d"), d = x.createImageData(c.width, c.height), p = d.data;
    for(let i = 0; i < c.width * c.height; i++){
      let v = 128 + (rand() - .5) * 255 * contrast; v = v < 0 ? 0 : v > 255 ? 255 : v;
      p[i * 4] = p[i * 4 + 1] = p[i * 4 + 2] = v; p[i * 4 + 3] = 255;
    }
    x.putImageData(d, 0, 0); return c;
  }
  /* 色つきで透明度だけが揺れる雑音（斑染め用） */
  function tintNoise(w, h, rand, rgb, amp, bias){
    const c = cv(w, h), x = c.getContext("2d"), d = x.createImageData(c.width, c.height), p = d.data;
    for(let i = 0; i < c.width * c.height; i++){
      let a = (rand() + rand() + rand()) / 3;           // 中ほどに寄った値
      a = (a - .5) * 2 * amp + (bias || 0); a = a < 0 ? 0 : a > 1 ? 1 : a;
      p[i * 4] = rgb[0]; p[i * 4 + 1] = rgb[1]; p[i * 4 + 2] = rgb[2]; p[i * 4 + 3] = a * 255;
    }
    x.putImageData(d, 0, 0); return c;
  }
  /* 小さな雑音を大きく広げるときは、いったん中くらいに広げてから（安くて滑らか） */
  function upscale(tile, W, H){
    const f = Math.min(8, Math.floor(Math.min(W / tile.width, H / tile.height) / 2));
    if(f < 2) return tile;
    const mid = cv(tile.width * f, tile.height * f), m = mid.getContext("2d");
    m.imageSmoothingEnabled = true; m.imageSmoothingQuality = "high";
    m.drawImage(tile, 0, 0, mid.width, mid.height);
    return mid;
  }
  function blotch(g, W, H, rand, color, cells, amp, bias, alpha){
    const t = tintNoise(Math.max(2, W / cells), Math.max(2, H / cells), rand, hexRgb(color), amp, bias);
    g.save(); g.globalAlpha = alpha; g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "low";
    g.drawImage(upscale(t, W, H), 0, 0, W, H); g.restore();
  }
  /* 小さな画布でぼかしてから貼る（大きな画布全体にぼかしをかけない） */
  function blurTile(g, x, y, R, blur, draw, op){
    const pad = Math.ceil(blur * 3 + 2), sz = Math.ceil(R * 2 + pad * 2);
    const t = cv(sz, sz), c = t.getContext("2d");
    c.filter = "blur(" + blur + "px)";
    c.translate(sz / 2 - x, sz / 2 - y);
    draw(c);
    g.save(); if(op) g.globalCompositeOperation = op;
    g.drawImage(t, x - sz / 2, y - sz / 2); g.restore();
  }

  /* 縁の形（内側に少し入り込んだ閉路） */
  function edgePath(W, H, k, rand, kind){
    const p = new Path2D();
    if(kind === "rounded"){
      const r = 12 * k, m = 5 * k, mb = 9 * k;
      p.roundRect(m, m, W - 2 * m, H - m - mb, r); return { path: p, inset: m };
    }
    const amp = kind === "deckle" ? 2.2 : kind === "torn" ? 5 : 7.5;
    const base = kind === "deckle" ? 6 : kind === "torn" ? 9 : 12;
    const step = (kind === "deckle" ? 3 : 4) * k;
    const pts = [];
    let wave = 0;
    const side = (x0, y0, x1, y1, nx, ny) => {
      const L = Math.hypot(x1 - x0, y1 - y0), n = Math.max(2, Math.round(L / step));
      let tear = 0;
      for(let i = 0; i < n; i++){
        const t = i / n;
        wave += (rand() - .5) * .35 * amp * k; wave *= .9;
        if(kind !== "deckle" && tear <= 0 && rand() < (kind === "burnt" ? .012 : .008)) tear = 4 + Math.floor(rand() * 9);
        let d = base * k + wave + (rand() - .5) * amp * .6 * k;
        if(tear > 0){ d += Math.sin((tear / 12) * Math.PI) * amp * 2.2 * k * (kind === "burnt" ? 1.5 : 1); tear--; }
        d = Math.max(base * .45 * k, d);
        pts.push([lerp(x0, x1, t) + nx * d, lerp(y0, y1, t) + ny * d]);
      }
    };
    side(0, 0, W, 0, 0, 1);                 // 上
    side(W, 0, W, H, -1, 0);                // 右
    side(W, H, 0, H, 0, -1);                // 下
    side(0, H, 0, 0, 1, 0);                 // 左
    // 角も内側に収め、下辺は影のためにもう少し上げる
    const mn = base * .5 * k, mbot = base * .5 * k + 4 * k;
    for(const q of pts){
      q[0] = clamp(q[0], mn, W - mn);
      q[1] = clamp(q[1], mn, H - mbot);
    }
    p.moveTo(pts[0][0], pts[0][1]);
    for(let i = 1; i < pts.length; i++) p.lineTo(pts[i][0], pts[i][1]);
    p.closePath();
    return { path: p, inset: base * k };
  }

  /* ---- 描き足しの部品 ---- */
  function fibers(g, W, H, k, rand, n, dark, light){
    g.save(); g.lineCap = "round";
    for(let i = 0; i < n; i++){
      const x = rand() * W, y = rand() * H, L = (4 + rand() * 16) * k, a = rand() * Math.PI;
      const cx = x + Math.cos(a + .6) * L * .5, cy = y + Math.sin(a + .6) * L * .5;
      g.strokeStyle = rand() < .55 ? dark : light;
      g.lineWidth = (.35 + rand() * .7) * k;
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(cx, cy, x + Math.cos(a) * L, y + Math.sin(a) * L); g.stroke();
    }
    g.restore();
  }
  function kozo(g, W, H, k, rand, n, base){
    g.save(); g.lineCap = "round"; g.lineJoin = "round";
    const light = mix(base, "#ffffff", .82), dark = mix(base, "#6a5636", .45);
    // 雲肌（明るい雲のような漉きむら）
    blotch(g, W, H, rand, mix(base, "#ffffff", .7), 40 * k, .9, -.1, .45);
    for(let i = 0; i < n; i++){
      let x = rand() * W, y = rand() * H, a = rand() * Math.PI * 2;
      const L = (40 + rand() * 170) * k, seg = 8, dk = rand() < .12;
      g.strokeStyle = rgba(dk ? dark : light, dk ? .16 : (.28 + rand() * .32));
      g.lineWidth = (dk ? .35 : (.5 + rand() * 1.1)) * k;
      g.beginPath(); g.moveTo(x, y);
      for(let s = 0; s < seg; s++){ a += (rand() - .5) * .5; x += Math.cos(a) * L / seg; y += Math.sin(a) * L / seg; g.lineTo(x, y); }
      g.stroke();
    }
    g.restore();
  }

  function veins(g, W, H, k, rand, n, color, strength){
    g.save(); g.lineCap = "round"; g.lineJoin = "round";
    for(let i = 0; i < n; i++){
      let x = rand() * W, y = rand() * H, a = rand() * Math.PI * 2;
      const pts = [[x, y]], L = (120 + rand() * 360) * k;
      const seg = 14;
      for(let s = 0; s < seg; s++){ a += (rand() - .5) * .7; x += Math.cos(a) * L / seg; y += Math.sin(a) * L / seg; pts.push([x, y]); }
      for(const [wd, al] of [[7, .035], [3.5, .06], [1.4, .12]]){
        g.strokeStyle = rgba(color, al * strength * 2.2); g.lineWidth = wd * k;
        g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
        for(let s = 1; s < pts.length - 1; s++){
          const mx = (pts[s][0] + pts[s + 1][0]) / 2, my = (pts[s][1] + pts[s + 1][1]) / 2;
          g.quadraticCurveTo(pts[s][0], pts[s][1], mx, my);
        }
        g.stroke();
      }
    }
    g.restore();
  }
  function laid(g, W, H, k, rand, s, base){
    g.save();
    const d = 3.8 * k;
    for(let y = rand() * d, i = 0; y < H; y += d, i++){
      g.fillStyle = i % 2 ? rgba(mix(base, "#ffffff", .6), .12 * s) : rgba(mix(base, "#000000", .5), .08 * s);
      g.fillRect(0, y, W, Math.max(.6, .6 * k));
    }
    const cd = 96 * k;
    g.lineWidth = 1.3 * k;
    for(let x = cd * (.3 + rand() * .5); x < W; x += cd * (.95 + rand() * .1)){
      g.strokeStyle = rgba(mix(base, "#3a2a10", .6), .22 * s);
      g.beginPath(); g.moveTo(x, 0);
      for(let y = 0; y <= H; y += 40 * k) g.lineTo(x + (rand() - .5) * 1.4 * k, y);
      g.stroke();
      g.strokeStyle = rgba(mix(base, "#ffffff", .6), .14 * s);
      g.beginPath(); g.moveTo(x + 2 * k, 0); g.lineTo(x + 2 * k, H); g.stroke();
    }
    g.restore();
  }

  function grid(g, W, H, k, rand, s, color, step){
    g.save();
    const d = (step || 22) * k;
    for(let i = 0, x = (W % d) / 2; x < W; x += d, i++){
      g.fillStyle = rgba(color, (i % 5 === 0 ? .42 : .2) * s);
      g.fillRect(x, 0, Math.max(.6, (i % 5 === 0 ? .9 : .55) * k), H);
    }
    for(let i = 0, y = (H % d) / 2; y < H; y += d, i++){
      g.fillStyle = rgba(color, (i % 5 === 0 ? .42 : .2) * s);
      g.fillRect(0, y, W, Math.max(.6, (i % 5 === 0 ? .9 : .55) * k));
    }
    g.restore();
  }
  function ruled(g, W, H, k, s, color, geo, plain){
    if(!geo || !geo.lineH) return;
    g.save();
    const top = geo.mt * k, lh = geo.lineH * k, bottom = H - geo.mb * .55 * k;
    g.fillStyle = rgba(color, .5 * s);
    for(let y = top + lh * .9; y < bottom; y += lh) g.fillRect(geo.mx * .45 * k, y, W - geo.mx * .9 * k, Math.max(.7, .8 * k));
    // 余白の縦罫（赤）
    if(plain){ g.restore(); return; }
    g.fillStyle = rgba("#b0473a", .42 * s);
    g.fillRect(geo.mx * .72 * k, 0, Math.max(.8, 1 * k), H);
    g.restore();
  }
  function papyrus(g, W, H, k, rand, s, base){
    g.save();
    const dark = mix(base, "#5a3a12", .5), light = mix(base, "#fff1c8", .45);
    // 下の層（縦）は淡く
    for(let x = 0; x < W;){
      const ww = (14 + rand() * 26) * k;
      g.fillStyle = rgba(rand() < .5 ? dark : light, (.02 + rand() * .035) * s);
      g.fillRect(x, 0, ww, H); x += ww;
    }
    // 上の層（横）は境目をぼかした帯
    for(let y = 0; y < H;){
      const hh = (12 + rand() * 24) * k, c = rand() < .5 ? dark : light, a = (.04 + rand() * .07) * s;
      const gr = g.createLinearGradient(0, y, 0, y + hh);
      gr.addColorStop(0, rgba(c, 0)); gr.addColorStop(.25, rgba(c, a)); gr.addColorStop(.75, rgba(c, a)); gr.addColorStop(1, rgba(c, 0));
      g.fillStyle = gr; g.fillRect(0, y, W, hh);
      g.fillStyle = rgba(dark, .07 * s); g.fillRect(0, y + hh - .6 * k, W, .9 * k);
      y += hh;
    }
    // 繊維のすじ（ほとんど横向き）
    const n = Math.round(1800 * s * (W * H) / (620 * 877 * k * k));
    for(let i = 0; i < n; i++){
      const horiz = rand() < .85, x = rand() * W, y = rand() * H, L = (20 + rand() * 110) * k;
      g.strokeStyle = rgba(rand() < .55 ? dark : light, (horiz ? .07 : .04) + rand() * .08);
      g.lineWidth = (.4 + rand() * .7) * k;
      g.beginPath(); g.moveTo(x, y);
      g.lineTo(horiz ? x + L : x + (rand() - .5) * 2 * k, horiz ? y + (rand() - .5) * 2 * k : y + L * .6); g.stroke();
    }
    g.restore();
  }

  function leafVeins(g, W, H, k, rand, s, color){
    g.save(); g.lineCap = "round"; g.lineJoin = "round";
    const seg = (arr, w0, w1, al) => {
      for(let i = 1; i < arr.length; i++){
        const t = i / (arr.length - 1);
        g.strokeStyle = rgba(color, al); g.lineWidth = Math.max(.35 * k, lerp(w0, w1, t));
        g.beginPath(); g.moveTo(arr[i - 1][0], arr[i - 1][1]); g.lineTo(arr[i][0], arr[i][1]); g.stroke();
      }
    };
    const leaf = (x0, y0, ang, len) => {
      const bend = (rand() - .5) * .6, n = 26, pts = [];
      let x = x0, y = y0, a = ang;
      for(let i = 0; i <= n; i++){ pts.push([x, y, a]); a += bend / n; x += Math.cos(a) * len / n; y += Math.sin(a) * len / n; }
      seg(pts, 3.4 * k, .7 * k, .22 * s);
      const m = 9 + Math.floor(rand() * 4);
      for(let j = 1; j <= m; j++){
        const t = j / (m + 1), [px, py, pa] = pts[Math.floor(t * n)];
        for(const side of [-1, 1]){
          const sub = []; let sx = px, sy = py, sa = pa + side * (1.0 - t * .35);
          const sl = len * (.36 * Math.sin(Math.PI * Math.min(1, t * 1.1)) + .05);
          for(let q = 0; q <= 12; q++){ sub.push([sx, sy]); sa -= side * .07; sx += Math.cos(sa) * sl / 12; sy += Math.sin(sa) * sl / 12; }
          seg(sub, 1.7 * k, .35 * k, .16 * s);
          // 網目の細脈
          for(let q = 2; q < 11; q += 2){
            let [ux, uy] = sub[q], ta = sa + side * (rand() - .5) * 2.4;
            g.strokeStyle = rgba(color, .07 * s); g.lineWidth = .5 * k;
            g.beginPath(); g.moveTo(ux, uy);
            for(let r = 0; r < 3; r++){ ta += (rand() - .5) * 1.3; ux += Math.cos(ta) * 9 * k; uy += Math.sin(ta) * 9 * k; g.lineTo(ux, uy); }
            g.stroke();
          }
        }
      }
    };
    leaf(W * .06, H * .99, -Math.PI / 2 + .42, Math.hypot(W, H) * .82);
    leaf(W * .98, H * .3, Math.PI * .84, W * .6);
    g.restore();
  }

  function leather(g, W, H, k, rand, s, base){
    g.save();
    // 革のしぼ（細かい高コントラストの雑音）
    const t = grayNoise(Math.max(2, W / (2.2 * k)), Math.max(2, H / (2.2 * k)), rand, .9);
    g.globalCompositeOperation = "overlay"; g.globalAlpha = .5 * s; g.drawImage(t, 0, 0, W, H);
    g.globalCompositeOperation = "source-over"; g.globalAlpha = 1;
    const hi = mix(base, "#ffffff", .45);
    const n = Math.round(W * H / (260 * k * k) * s);
    for(let i = 0; i < n; i++){
      g.fillStyle = rand() < .5 ? rgba("#000000", .16 + rand() * .16) : rgba(hi, .07 + rand() * .08);
      g.beginPath(); g.arc(rand() * W, rand() * H, (.4 + rand() * 1.2) * k, 0, 6.29); g.fill();
    }
    g.lineCap = "round";
    for(let i = 0; i < 170 * s; i++){
      let x = rand() * W, y = rand() * H, a = rand() * 6.28;
      const pts = [[x, y]];
      for(let j = 0; j < 5; j++){ a += (rand() - .5) * 1.4; x += Math.cos(a) * 9 * k; y += Math.sin(a) * 9 * k; pts.push([x, y]); }
      g.strokeStyle = rgba(hi, .12); g.lineWidth = .8 * k;
      g.beginPath(); g.moveTo(pts[0][0] + .8 * k, pts[0][1] + .8 * k); for(const q of pts) g.lineTo(q[0] + .8 * k, q[1] + .8 * k); g.stroke();
      g.strokeStyle = rgba("#000000", .28 + rand() * .15); g.lineWidth = (.6 + rand()) * k;
      g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for(const q of pts) g.lineTo(q[0], q[1]); g.stroke();
    }
    g.restore();
  }

  function metal(g, W, H, k, rand, s, base, rivets){
    g.save();
    // 刷毛目
    for(let i = 0; i < 2600 * s; i++){
      const y = rand() * H, x = rand() * W, L = (40 + rand() * 280) * k;
      g.fillStyle = rand() < .5 ? rgba("#ffffff", .03 + rand() * .06) : rgba("#000000", .03 + rand() * .07);
      g.fillRect(x - L / 2, y, L, Math.max(.5, (.4 + rand() * .8) * k));
    }
    // 光の帯
    const gr = g.createLinearGradient(0, 0, W, H);
    gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(.38, "rgba(255,255,255,.10)");
    gr.addColorStop(.46, "rgba(255,255,255,.16)"); gr.addColorStop(.56, "rgba(255,255,255,.04)"); gr.addColorStop(1, "rgba(0,0,0,.10)");
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    // 引っかき傷
    g.lineCap = "round";
    for(let i = 0; i < 90 * s; i++){
      const x = rand() * W, y = rand() * H, a = rand() * 6.28, L = (8 + rand() * 60) * k;
      g.strokeStyle = rgba(rand() < .6 ? "#ffffff" : "#000000", .08 + rand() * .12); g.lineWidth = (.4 + rand() * .6) * k;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L); g.stroke();
    }
    if(rivets){
      const m = 24 * k, pts = [];
      const nx = Math.max(2, Math.round(W / (120 * k))), ny = Math.max(2, Math.round(H / (120 * k)));
      for(let i = 0; i <= nx; i++){ pts.push([lerp(m, W - m, i / nx), m]); pts.push([lerp(m, W - m, i / nx), H - m]); }
      for(let j = 1; j < ny; j++){ pts.push([m, lerp(m, H - m, j / ny)]); pts.push([W - m, lerp(m, H - m, j / ny)]); }
      for(const [x, y] of pts){
        const r = 5.5 * k;
        // 錆のにじみ
        const rs = g.createRadialGradient(x, y + 3 * k, 0, x, y + 10 * k, 26 * k);
        rs.addColorStop(0, "rgba(122,74,34,.42)"); rs.addColorStop(1, "rgba(122,74,34,0)");
        g.fillStyle = rs; g.beginPath(); g.ellipse(x, y + 12 * k, 12 * k, 26 * k, 0, 0, 6.29); g.fill();
        g.fillStyle = "rgba(0,0,0,.45)"; g.beginPath(); g.arc(x + 1.2 * k, y + 1.8 * k, r * 1.08, 0, 6.29); g.fill();
        const rg = g.createRadialGradient(x - r * .4, y - r * .45, r * .1, x, y, r);
        rg.addColorStop(0, mix(base, "#ffffff", .55)); rg.addColorStop(.55, mix(base, "#ffffff", .1)); rg.addColorStop(1, mix(base, "#000000", .55));
        g.fillStyle = rg; g.beginPath(); g.arc(x, y, r, 0, 6.29); g.fill();
      }
    }
    g.restore();
  }
  function frost(g, W, H, k, rand, s){
    g.save(); g.lineCap = "round";
    // 縁が冷えて青みを帯びる
    const e = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * .28, W / 2, H / 2, Math.max(W, H) * .72);
    e.addColorStop(0, "rgba(110,150,185,0)"); e.addColorStop(1, "rgba(110,150,185," + (.42 * s) + ")");
    g.fillStyle = e; g.fillRect(0, 0, W, H);
    const lines = [];
    const fern = (x, y, a, L, w, depth, maxd) => {
      if(depth > maxd || L < 3 * k) return;
      // 少し曲がりながら伸びる主軸
      const n = 4; let px = x, py = y, pa = a;
      const pts = [[px, py]];
      for(let i = 0; i < n; i++){ pa += (rand() - .5) * .22; px += Math.cos(pa) * L / n; py += Math.sin(pa) * L / n; pts.push([px, py]); }
      for(let i = 1; i < pts.length; i++) lines.push([pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], w * (1 - i / (n + 1) * .5), depth]);
      const br = depth === 0 ? 6 : 3;
      for(let i = 1; i <= br; i++){
        const t = (i - .3 + rand() * .6) / (br + 1), q = pts[Math.min(n, Math.floor(t * n + .5))];
        const sub = L * (.34 + rand() * .16) * (1 - t * .55), ang = Math.PI / 3 + (rand() - .5) * .35;
        if(rand() < .9) fern(q[0], q[1], a + ang, sub, w * .6, depth + 1, maxd);
        if(rand() < .9) fern(q[0], q[1], a - ang, sub, w * .6, depth + 1, maxd);
      }
    };
    const n = Math.round(16 * s);
    for(let i = 0; i < n; i++){
      const side = Math.floor(rand() * 4);
      let x, y, a;
      if(side === 0){ x = rand() * W; y = 0; a = Math.PI / 2 + (rand() - .5) * 1.2; }
      else if(side === 1){ x = W; y = rand() * H; a = Math.PI + (rand() - .5) * 1.2; }
      else if(side === 2){ x = rand() * W; y = H; a = -Math.PI / 2 + (rand() - .5) * 1.2; }
      else { x = 0; y = rand() * H; a = (rand() - .5) * 1.2; }
      fern(x, y, a, (50 + rand() * 90) * k, 1.5 * k, 0, 2);
    }
    for(const [x, y, a] of [[0, 0, .8], [W, 0, 2.35], [0, H, -.8], [W, H, -2.35]]){
      fern(x, y, a + (rand() - .5) * .3, (150 + rand() * 60) * k * s, 2.4 * k, 0, 3);
      fern(x, y, a + .5 + rand() * .2, (80 + rand() * 40) * k * s, 1.8 * k, 0, 2);
      fern(x, y, a - .5 - rand() * .2, (80 + rand() * 40) * k * s, 1.8 * k, 0, 2);
    }
    // 影を先に、白を後に
    g.strokeStyle = "rgba(70,110,145," + (.11 * s) + ")";
    for(const [x, y, x2, y2, w] of lines){ g.lineWidth = w + 1.6 * k; g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke(); }
    for(const [x, y, x2, y2, w, d] of lines){
      g.strokeStyle = "rgba(255,255,255," + ((.6 + .12 * (3 - d)) * s) + ")"; g.lineWidth = w;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke();
    }
    g.restore();
  }

  function stars(g, W, H, k, rand, s){
    g.save();
    const n = Math.round(W * H / (900 * k * k) * s);
    for(let i = 0; i < n; i++){
      const x = rand() * W, y = rand() * H, r = (.3 + Math.pow(rand(), 3) * 1.6) * k;
      g.fillStyle = "rgba(255,248,225," + (.25 + rand() * .6) + ")";
      g.beginPath(); g.arc(x, y, r, 0, 6.29); g.fill();
    }
    // 明るい星ときらめき
    const big = [];
    for(let i = 0; i < 40 * s; i++){
      const x = rand() * W, y = rand() * H, r = (1.2 + rand() * 2.2) * k;
      big.push([x, y]);
      const gl = g.createRadialGradient(x, y, 0, x, y, r * 6);
      gl.addColorStop(0, "rgba(255,244,210,.55)"); gl.addColorStop(1, "rgba(255,244,210,0)");
      g.fillStyle = gl; g.beginPath(); g.arc(x, y, r * 6, 0, 6.29); g.fill();
      g.fillStyle = "rgba(255,250,235,.95)"; g.beginPath(); g.arc(x, y, r * .7, 0, 6.29); g.fill();
      if(rand() < .35){
        g.strokeStyle = "rgba(255,246,220,.55)"; g.lineWidth = .6 * k;
        g.beginPath(); g.moveTo(x - r * 5, y); g.lineTo(x + r * 5, y); g.moveTo(x, y - r * 5); g.lineTo(x, y + r * 5); g.stroke();
      }
    }
    // 星座の線
    g.strokeStyle = "rgba(230,215,170," + (.28 * s) + ")"; g.lineWidth = .7 * k; g.setLineDash([3 * k, 3 * k]);
    for(let c = 0; c < 4; c++){
      const cx = rand() * W, cy = rand() * H, m = 4 + Math.floor(rand() * 4);
      let x = cx, y = cy; g.beginPath(); g.moveTo(x, y);
      for(let i = 0; i < m; i++){
        x += (rand() - .5) * 120 * k; y += (rand() - .5) * 120 * k; g.lineTo(x, y);
        g.save(); g.setLineDash([]); g.fillStyle = "rgba(255,248,230,.9)"; g.beginPath(); g.arc(x, y, 1.6 * k, 0, 6.29); g.fill(); g.restore();
      }
      g.stroke();
    }
    g.setLineDash([]);
    g.restore();
  }
  function speckle(g, W, H, k, rand, s, color){
    g.save();
    const n = Math.round(W * H / (1400 * k * k) * s);
    const hi = mix(color, "#ffffff", .5);
    for(let i = 0; i < n; i++){
      const x = rand() * W, y = rand() * H, r = (.4 + Math.pow(rand(), 2) * 2.2) * k;
      g.fillStyle = rgba(color, .35 + rand() * .55);
      g.beginPath();
      const m = 5; for(let j = 0; j < m; j++){ const a = j / m * 6.28 + rand(); const rr = r * (.6 + rand() * .6); j ? g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr) : g.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
      g.closePath(); g.fill();
      if(r > 1.2 * k){ g.fillStyle = rgba(hi, .6); g.fillRect(x - r * .3, y - r * .3, r * .4, r * .4); }
    }
    g.restore();
  }
  /* 金の切箔（大きめの箔片） */
  function flakes(g, W, H, k, rand, s, color){
    g.save();
    const hi = mix(color, "#ffffff", .55), lo = mix(color, "#3a2a08", .4);
    const m = Math.round(W * H / (7000 * k * k) * s);
    for(let i = 0; i < m; i++){
      const x = rand() * W, y = rand() * H, sz = (1.2 + Math.pow(rand(), 2.6) * 4.6) * k;
      g.save(); g.translate(x, y); g.rotate(rand() * Math.PI);
      const gr = g.createLinearGradient(-sz, -sz, sz, sz);
      gr.addColorStop(0, rgba(hi, .95)); gr.addColorStop(.5, rgba(color, .9)); gr.addColorStop(1, rgba(lo, .85));
      g.fillStyle = gr; g.beginPath();
      g.moveTo(-sz * (.5 + rand() * .3), -sz * (.4 + rand() * .3)); g.lineTo(sz * (.5 + rand() * .3), -sz * (.5 + rand() * .3));
      g.lineTo(sz * (.4 + rand() * .3), sz * (.5 + rand() * .3)); g.lineTo(-sz * (.5 + rand() * .3), sz * (.4 + rand() * .3));
      g.closePath(); g.fill();
      g.restore();
    }
    g.restore();
  }
  /* 星雲（ぼんやりした色の雲） */
  function nebula(g, W, H, k, rand, s, colors){
    g.save(); g.globalCompositeOperation = "screen";
    const cs = Array.isArray(colors) ? colors : String(colors || "#8a5cff").split(",");
    for(let i = 0; i < 7; i++){
      const x = rand() * W, y = rand() * H, R = (110 + rand() * 260) * k, c = cs[i % cs.length].trim();
      const gr = g.createRadialGradient(x, y, 0, x, y, R);
      gr.addColorStop(0, rgba(c, .17 * s)); gr.addColorStop(.5, rgba(c, .06 * s)); gr.addColorStop(1, rgba(c, 0));
      g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, R, R * (.5 + rand() * .6), rand() * 3, 0, 6.29); g.fill();
    }
    g.restore();
  }
  /* 裏写り（裏の頁の文字がうっすら透ける） */
  function ghost(g, W, H, k, rand, s, ink, geo){
    if(!geo || !geo.lineH) return;
    const q = .5, off = cv(W * q, H * q), o = off.getContext("2d");
    const lh = geo.lineH * k * q, fs = (geo.fs || 16) * k * q;
    const x0 = geo.mx * k * q, x1 = (W - geo.mx * k) * q, top = geo.mt * k * q, bot = (H - geo.mb * k) * q;
    const cols = geo.cols || 1, gap = (geo.colgap || 1.6) * fs, cw = (x1 - x0 - (cols - 1) * gap) / cols;
    o.fillStyle = rgba(ink, 1);
    for(let c = 0; c < cols; c++){
      const cx = x0 + c * (cw + gap);
      let head = true;
      for(let y = top + lh * .5 - fs * .32; y < bot - fs * .6; y += lh){
        const end = rand() < .13 ? cw * (.15 + rand() * .7) : cw;
        let x = head ? fs : 0;
        while(x < end){ const w = Math.min(end - x, fs * (2 + rand() * 6)); o.fillRect(W * q - (cx + x + w), y + fs * .05, w - fs * .35, fs * .56); x += w; }
        head = end < cw;
      }
    }
    const off2 = cv(off.width, off.height), o2 = off2.getContext("2d");
    o2.filter = "blur(" + Math.max(.6, 2.2 * k * q) + "px)"; o2.drawImage(off, 0, 0);
    g.save(); g.globalAlpha = .032 * s; g.globalCompositeOperation = "multiply";
    g.imageSmoothingQuality = "low"; g.drawImage(off2, 0, 0, W, H); g.restore();
  }

  function stains(g, W, H, k, rand, s, color){
    g.save();
    const n = Math.max(1, Math.round(5 * s));
    for(let i = 0; i < n; i++){
      const x = rand() * W, y = rand() * H, R = (28 + rand() * 80) * k, kind = rand();
      if(kind < .42){
        // 輪じみ（杯の跡）
        const ry = R * (.9 + rand() * .15), rot = rand() * 3;
        const arcs = [];
        for(let j = 0; j < 4; j++) arcs.push([.05 + rand() * .07, (1.4 + rand() * 3.2) * k, rand() * 6.28, 3.6 + rand() * 2.6, (rand() - .5) * 5 * k, (rand() - .5) * 5 * k, j]);
        blurTile(g, x, y, R * 1.15, 1.1 * k, c => {
          for(const [al, lw, st, sw, dx, dy, j] of arcs){
            c.strokeStyle = rgba(color, al); c.lineWidth = lw;
            c.beginPath(); c.ellipse(x + dx, y + dy, R * (1 - j * .02), ry * (1 - j * .02), rot, st, st + sw); c.stroke();
          }
        });
        g.fillStyle = rgba(color, .025); g.beginPath(); g.ellipse(x, y, R, ry, rot, 0, 6.29); g.fill();
      } else if(kind < .8){
        // 水じみ（乾いた潮の線）
        const pts = [], m = 18;
        for(let j = 0; j < m; j++){ const a = j / m * 6.28; const rr = R * (.7 + rand() * .55); pts.push([x + Math.cos(a) * rr * 1.3, y + Math.sin(a) * rr]); }
        const path = new Path2D(); path.moveTo(pts[0][0], pts[0][1]);
        for(let j = 1; j <= m; j++){ const a = pts[j % m], b = pts[(j + 1) % m]; path.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); }
        g.fillStyle = rgba(color, .04 + rand() * .045); g.fill(path);
        const al = .15 + rand() * .1;
        blurTile(g, x, y, R * 1.9, .9 * k, c => { c.strokeStyle = rgba(color, al); c.lineWidth = 1.6 * k; c.stroke(path); });
      } else {
        // 飛び散り
        for(let j = 0; j < 16; j++){
          const a = rand() * 6.28, d = Math.pow(rand(), 1.5) * R, r = (.8 + rand() * 4.5) * k;
          g.fillStyle = rgba(color, .14 + rand() * .24);
          g.beginPath(); g.ellipse(x + Math.cos(a) * d, y + Math.sin(a) * d, r, r * (.6 + rand() * .5), a, 0, 6.29); g.fill();
        }
        g.fillStyle = rgba(color, .2); g.beginPath(); g.ellipse(x, y, R * .15, R * .11, rand() * 3, 0, 6.29); g.fill();
      }
    }
    g.restore();
  }

  function mildew(g, W, H, k, rand, s, base){
    g.save();
    const dark = mix(base, "#2e3a24", .7), mid = mix(base, "#56613f", .5);
    const n = Math.round(14 * s);
    for(let i = 0; i < n; i++){
      const edge = rand() < .6;
      const x = edge ? (rand() < .5 ? rand() * W * .2 : W - rand() * W * .2) : rand() * W;
      const y = edge ? rand() * H : (rand() < .5 ? rand() * H * .2 : H - rand() * H * .2);
      const R = (20 + rand() * 70) * k;
      const bg = g.createRadialGradient(x, y, 0, x, y, R);
      bg.addColorStop(0, rgba(mid, .22)); bg.addColorStop(1, rgba(mid, 0));
      g.fillStyle = bg; g.beginPath(); g.arc(x, y, R, 0, 6.29); g.fill();
      for(let j = 0; j < 70; j++){
        const a = rand() * 6.28, d = Math.abs((rand() + rand() - 1)) * R, r = (.5 + rand() * 2.2) * k;
        g.fillStyle = rgba(rand() < .5 ? dark : mid, .18 + rand() * .3);
        g.beginPath(); g.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, r, 0, 6.29); g.fill();
      }
    }
    g.restore();
  }
  function foxing(g, W, H, k, rand, s, color){
    g.save();
    const [r, gg, b] = hexRgb(color || "#78542a");
    const n = Math.round(s * 46);
    for(let i = 0; i < n; i++){
      const x = rand() * W, y = rand() * H, rr = (6 + rand() * 46) * k * (.5 + s), a = (.05 + rand() * .16) * s;
      const gr = g.createRadialGradient(x, y, 0, x, y, rr);
      gr.addColorStop(0, `rgba(${r},${gg},${b},${a})`); gr.addColorStop(.6, `rgba(${r},${gg},${b},${a * .45})`); gr.addColorStop(1, `rgba(${r},${gg},${b},0)`);
      g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, rr, rr * (.5 + rand() * .9), rand() * 3.14, 0, 6.29); g.fill();
    }
    // 小さな点
    for(let i = 0; i < n * 3; i++){
      g.fillStyle = `rgba(${r},${gg},${b},${(.1 + rand() * .25) * s})`;
      g.beginPath(); g.arc(rand() * W, rand() * H, (.5 + rand() * 1.8) * k, 0, 6.29); g.fill();
    }
    g.restore();
  }
  function creases(g, W, H, k, rand, s){
    g.save();
    const n = Math.max(1, Math.round(4 * s));
    for(let i = 0; i < n; i++){
      let x0, y0, x1, y1;
      const t = rand();
      if(t < .4){ y0 = H * (.3 + rand() * .4); x0 = -10; x1 = W + 10; y1 = y0 + (rand() - .5) * 40 * k; }
      else if(t < .75){ x0 = W * (.3 + rand() * .4); y0 = -10; y1 = H + 10; x1 = x0 + (rand() - .5) * 40 * k; }
      else { // 角の折れ
        const c = Math.floor(rand() * 4), L = (60 + rand() * 90) * k;
        const cx = c % 2 ? W : 0, cy = c < 2 ? 0 : H;
        x0 = cx + (c % 2 ? -L : L); y0 = cy; x1 = cx; y1 = cy + (c < 2 ? L : -L);
      }
      g.lineCap = "round";
      g.strokeStyle = "rgba(60,40,20," + (.16 * s + .05) + ")"; g.lineWidth = 1.1 * k;
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
      const nx = -(y1 - y0), ny = x1 - x0, L = Math.hypot(nx, ny) || 1;
      g.strokeStyle = "rgba(255,250,235," + (.22 * s + .06) + ")"; g.lineWidth = 1 * k;
      g.beginPath(); g.moveTo(x0 + nx / L * 1.4 * k, y0 + ny / L * 1.4 * k); g.lineTo(x1 + nx / L * 1.4 * k, y1 + ny / L * 1.4 * k); g.stroke();
      // 片側に淡い影
      g.strokeStyle = "rgba(60,40,20," + (.05 * s) + ")"; g.lineWidth = 9 * k;
      g.beginPath(); g.moveTo(x0 - nx / L * 5 * k, y0 - ny / L * 5 * k); g.lineTo(x1 - nx / L * 5 * k, y1 - ny / L * 5 * k); g.stroke();
    }
    g.restore();
  }
  function watermark(g, W, H, k, kind, base){
    g.save();
    g.translate(W / 2, H / 2); g.scale(k, k);
    const c = mix(base, "#ffffff", .6), d = mix(base, "#5a4020", .5);
    g.globalAlpha = .85;
    g.lineWidth = 3; g.lineJoin = "round"; g.lineCap = "round";
    const S = Math.min(W, H) / k * .34;
    if(kind === "crest"){
      const p = new Path2D(`M${-S * .5},${-S * .55} H${S * .5} V${-S * .05} C${S * .5},${S * .42} 0,${S * .6} 0,${S * .62} C0,${S * .6} ${-S * .5},${S * .42} ${-S * .5},${-S * .05} Z`);
      g.strokeStyle = rgba(c, .55); g.lineWidth = 5; g.stroke(p);
      g.strokeStyle = rgba(d, .14); g.lineWidth = 1.6; g.stroke(p);
      // 百合の紋
      const f = new Path2D(`M0,${-S * .38} C${S * .08},${-S * .22} ${S * .08},${-S * .08} 0,${S * .05} C${-S * .08},${-S * .08} ${-S * .08},${-S * .22} 0,${-S * .38} Z M0,${-S * .02} C${S * .12},${-S * .16} ${S * .3},${-S * .12} ${S * .26},${S * .06} C${S * .18},${-S * .02} ${S * .08},${S * .02} 0,${S * .12} C${-S * .08},${S * .02} ${-S * .18},${-S * .02} ${-S * .26},${S * .06} C${-S * .3},${-S * .12} ${-S * .12},${-S * .16} 0,${-S * .02} Z M${-S * .2},${S * .14} H${S * .2}`);
      g.strokeStyle = rgba(c, .6); g.lineWidth = 3.4; g.stroke(f);
      g.strokeStyle = rgba(d, .12); g.lineWidth = 1.2; g.stroke(f);
    } else if(kind === "compass"){
      g.strokeStyle = rgba(d, .2); g.lineWidth = 2.2;
      g.beginPath(); g.arc(0, 0, S * .55, 0, 6.29); g.stroke();
      g.beginPath(); g.arc(0, 0, S * .47, 0, 6.29); g.stroke();
      for(let i = 0; i < 32; i++){ const a = i / 32 * 6.28; g.beginPath(); g.moveTo(Math.cos(a) * S * .47, Math.sin(a) * S * .47); g.lineTo(Math.cos(a) * S * (i % 4 ? .5 : .55), Math.sin(a) * S * (i % 4 ? .5 : .55)); g.stroke(); }
      const star = (r1, r2, n, rot) => { const p = new Path2D(); for(let i = 0; i < n * 2; i++){ const a = rot + i / (n * 2) * 6.283; const r = i % 2 ? r2 : r1; i ? p.lineTo(Math.cos(a) * r, Math.sin(a) * r) : p.moveTo(Math.cos(a) * r, Math.sin(a) * r); } p.closePath(); return p; };
      g.fillStyle = rgba(d, .08); g.fill(star(S * .44, S * .08, 4, -Math.PI / 2));
      g.stroke(star(S * .44, S * .08, 4, -Math.PI / 2));
      g.stroke(star(S * .3, S * .07, 4, -Math.PI / 4));
    } else if(kind === "crown"){
      // 王冠と月桂樹の環（暗い紙では浮きすぎるので控えめに）
      if(isDark(base)) g.globalAlpha = .45;
      g.strokeStyle = rgba(c, .55); g.lineWidth = 4;
      const cr = new Path2D(`M${-S * .3},${S * .1} L${-S * .34},${-S * .2} L${-S * .17},${-S * .04} L0,${-S * .28} L${S * .17},${-S * .04} L${S * .34},${-S * .2} L${S * .3},${S * .1} Z M${-S * .3},${S * .1} V${S * .2} H${S * .3} V${S * .1}`);
      g.stroke(cr); g.strokeStyle = rgba(d, .12); g.lineWidth = 1.4; g.stroke(cr);
      for(const sd of [-1, 1]){
        for(let i = 0; i < 9; i++){
          const a = Math.PI / 2 + sd * (.35 + i * .26), x = Math.cos(a) * S * .52, y = Math.sin(a) * S * .52;
          g.save(); g.translate(x, y); g.rotate(a + sd * Math.PI / 2 + sd * .5);
          const lf = new Path2D(`M0,0 Q${S * .05},${-S * .045} ${S * .12},0 Q${S * .05},${S * .045} 0,0 Z`);
          g.strokeStyle = rgba(c, .5); g.lineWidth = 2.6; g.stroke(lf); g.strokeStyle = rgba(d, .1); g.lineWidth = 1; g.stroke(lf);
          g.restore();
        }
      }
    } else if(kind === "rune"){
      g.strokeStyle = rgba(c, .55); g.lineWidth = 3;
      g.beginPath(); g.arc(0, 0, S * .5, 0, 6.29); g.stroke();
      g.beginPath(); for(let i = 0; i < 6; i++){ const a = i / 6 * 6.283 - Math.PI / 2; i ? g.lineTo(Math.cos(a) * S * .5, Math.sin(a) * S * .5) : g.moveTo(Math.cos(a) * S * .5, Math.sin(a) * S * .5); } g.closePath(); g.stroke();
    }
    g.restore();
  }
  function nailHole(g, W, H, k, rand){
    const x = W / 2 + (rand() - .5) * 20 * k, y = 34 * k;
    g.save();
    const rs = g.createLinearGradient(x, y, x, y + 140 * k);
    rs.addColorStop(0, "rgba(110,60,20,.4)"); rs.addColorStop(1, "rgba(110,60,20,0)");
    g.fillStyle = rs; g.beginPath(); g.ellipse(x, y + 60 * k, 7 * k, 70 * k, 0, 0, 6.29); g.fill();
    g.fillStyle = "rgba(40,20,5,.75)"; g.beginPath(); g.arc(x, y, 4.2 * k, 0, 6.29); g.fill();
    g.fillStyle = "rgba(0,0,0,.9)"; g.beginPath(); g.arc(x, y, 2.4 * k, 0, 6.29); g.fill();
    g.strokeStyle = "rgba(80,50,20,.4)"; g.lineWidth = .8 * k;
    for(let i = 0; i < 6; i++){ const a = rand() * 6.28; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 10 * k, y + Math.sin(a) * 10 * k); g.stroke(); }
    g.restore();
  }
  function burnEdges(g, W, H, k, rand, s, color){
    const b = cv(W, H), bg = b.getContext("2d");
    bg.fillStyle = color; bg.fillRect(0, 0, W, H);
    const r = bg.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * .62);
    r.addColorStop(0, "rgba(0,0,0,1)"); r.addColorStop(.55, "rgba(0,0,0,.92)");
    r.addColorStop(.82, "rgba(0,0,0,.35)"); r.addColorStop(1, "rgba(0,0,0,0)");
    bg.globalCompositeOperation = "destination-out"; bg.fillStyle = r; bg.fillRect(0, 0, W, H);
    const m = grayNoise(Math.max(2, W / 16), Math.max(2, H / 16), rand, 1);
    bg.globalAlpha = .55; bg.imageSmoothingEnabled = true; bg.imageSmoothingQuality = "low"; bg.drawImage(upscale(m, W, H), 0, 0, W, H);
    g.save(); g.globalCompositeOperation = "multiply"; g.globalAlpha = s * .95; g.drawImage(b, 0, 0); g.restore();
  }
  function scorch(g, W, H, k, rand, s, color){
    // 縁に沿った黒い焦げ（揺らぎのある帯）
    g.save();
    const layers = [[26, .10], [15, .2], [8, .36], [3.5, .6]];
    for(const [depth, al] of layers){
      const p = new Path2D(), step = 6 * k;
      const pts = [];
      let w = 0;
      const push = (x, y) => pts.push([x, y]);
      for(let x = 0; x <= W; x += step){ w += (rand() - .5) * 6; w *= .92; push(x, (depth * s * (1 + w * .08) + rand() * 3) * k); }
      for(let y = 0; y <= H; y += step){ w += (rand() - .5) * 6; w *= .92; push(W - (depth * s * (1 + w * .08) + rand() * 3) * k, y); }
      for(let x = W; x >= 0; x -= step){ w += (rand() - .5) * 6; w *= .92; push(x, H - (depth * s * (1 + w * .08) + rand() * 3) * k); }
      for(let y = H; y >= 0; y -= step){ w += (rand() - .5) * 6; w *= .92; push((depth * s * (1 + w * .08) + rand() * 3) * k, y); }
      p.rect(-5, -5, W + 10, H + 10);
      p.moveTo(pts[0][0], pts[0][1]); for(const q of pts) p.lineTo(q[0], q[1]); p.closePath();
      g.fillStyle = rgba(color, al * Math.min(1, s + .2));
      g.fill(p, "evenodd");
    }
    g.restore();
  }
  function gloss(g, W, H, s){
    const gr = g.createLinearGradient(0, H * .1, W, H * .9);
    gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(.42, "rgba(255,255,255," + (.10 * s) + ")");
    gr.addColorStop(.5, "rgba(255,255,255," + (.16 * s) + ")"); gr.addColorStop(.6, "rgba(255,255,255,0)");
    g.save(); g.globalCompositeOperation = "soft-light"; g.fillStyle = gr; g.fillRect(0, 0, W, H); g.restore();
  }

  /* 別の綴り（03b）で足す地模様：base は肌理の直後、mid は汚れの後、top は焼けの後に描く */
  const EXTRA = { base: [], mid: [], top: [] };
  /* 判・封蝋・浮き出し印・収入印紙・留め具は「置きもの」になったので紙には描かない。
     ただし乱数の進み方は v3.2 と同じに保つ（後に描く縁の形などが変わらないよう、捨て画布に描いて数だけ合わせる）。
     X.objInPaper のときだけ紙に刷り込む（置きものの絵を作るときに使う） */
  const OBJ_KEYS = new Set(["stamps", "waxseal", "emboss", "revenue", "clip", "staple", "binder", "pins", "tape"]);
  let sinkG = null;
  function runExtras(list, g, X){
    for(const [key, fn] of list){
      if(!X.R[key]) continue;
      if(OBJ_KEYS.has(key) && !X.objInPaper){
        // 置きものにするとき、v3.2 の紙でその絵を描き始めたときの乱数の状態を控える（同じ場所・同じ形に描くため）
        if(X.probeExtras && X.rand.state) X.probeExtras.push({ key, state: X.rand.state() });
        if(!sinkG) sinkG = cv(1, 1).getContext("2d");
        sinkG.save();
        try{ fn(sinkG, X, X.R[key]); }catch(e){ /* 数合わせなので失敗しても構わない */ }
        sinkG.restore();
        continue;
      }
      g.save();
      try{ fn(g, X, X.R[key]); }catch(e){ console.warn("paper " + key, e); }
      g.restore();
    }
  }
  /* ---------------------------------------------------------
     本体：一枚の紙を描く
     W,H は紙面の寸法（CSS px）、k は解像度倍率、v は同じ紙の別の一枚
  --------------------------------------------------------- */
  function render(R, W0, H0, k, seed, v, geo, opt){
    R = R || {};
    opt = opt || {};
    const W = Math.round(W0 * k), H = Math.round(H0 * k);
    const base = R.base || "#e7dab9", tint = R.tint || mix(base, "#7a5a2a", .35);
    const rand = rng((seed >>> 0) ^ Math.imul((v || 0) + 1, 0x9e3779b1));
    const c = cv(W, H), g = c.getContext("2d");
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "low";

    // 地の色と、中ほどがわずかに明るい揺らぎ
    g.fillStyle = base; g.fillRect(0, 0, W, H);
    const cg = g.createRadialGradient(W * (.45 + rand() * .1), H * (.42 + rand() * .1), 0, W / 2, H / 2, Math.max(W, H) * .7);
    cg.addColorStop(0, rgba(mix(base, "#ffffff", isDark(base) ? .06 : .16), .75)); cg.addColorStop(1, rgba(base, 0));
    g.fillStyle = cg; g.fillRect(0, 0, W, H);

    // 斑（まだら）
    const mt = R.mottle || 0;
    if(mt > 0){
      blotch(g, W, H, rand, tint, 70 * k, .9, .05, mt * .55);
      blotch(g, W, H, rand, tint, 26 * k, .8, 0, mt * .38);
      blotch(g, W, H, rand, mix(base, "#ffffff", .5), 34 * k, .7, 0, mt * .28);
    }
    // 肌理
    const gr = R.grain || 0;
    if(gr > 0){
      g.save();
      g.imageSmoothingQuality = "low";
      for(const [cell, con, al] of [[3, .55, .6], [9, .45, .55], [30, .4, .4]]){
        const t = grayNoise(Math.max(2, W / (cell * k)), Math.max(2, H / (cell * k)), rand, con);
        g.globalCompositeOperation = "overlay"; g.globalAlpha = gr * al; g.drawImage(upscale(t, W, H), 0, 0, W, H);
      }
      const fw = Math.max(2, Math.min(W, W / (.8 * k))), fh = Math.max(2, Math.min(H, H / (.8 * k)));
      const fine = grayNoise(fw, fh, rand, .5);
      g.globalCompositeOperation = "soft-light"; g.globalAlpha = gr * .5; g.drawImage(fine, 0, 0, W, H);
      g.restore();
    }
    const X = { W, H, k, rand, R, base, tint, geo, probe: opt.probe || null, probeExtras: opt.probeExtras || null, objInPaper: !!opt.objInPaper };
    runExtras(EXTRA.base, g, X);
    if(R.laid) laid(g, W, H, k, rand, R.laid, base);
    if(R.papyrus) papyrus(g, W, H, k, rand, R.papyrus, base);
    if(R.leather) leather(g, W, H, k, rand, R.leather, base);
    if(R.metal) metal(g, W, H, k, rand, R.metal, base, R.rivets);
    if(R.fibers) fibers(g, W, H, k, rand, Math.round(R.fibers * W * H / (1500 * k * k)), rgba(mix(tint, "#000", .3), .16), rgba(mix(base, "#fff", .6), .22));
    if(R.kozo) kozo(g, W, H, k, rand, Math.round(R.kozo * 260), base);
    if(R.veins) veins(g, W, H, k, rand, Math.round(3 + R.veins * 6), tint, R.veins);
    if(R.leaf) leafVeins(g, W, H, k, rand, R.leaf, mix(tint, "#2e4a1a", .5));
    if(R.grid) grid(g, W, H, k, rand, R.grid, R.gridC || tint, R.gridStep);
    if(R.ruled) ruled(g, W, H, k, R.ruled, R.ruledC || "#6f8aa6", geo, R.ruledStyle === "plain");
    if(R.watermark) watermark(g, W, H, k, R.watermark, base);
    if(R.stars) stars(g, W, H, k, rand, R.stars);
    if(R.nebula) nebula(g, W, H, k, rand, R.nebula, R.nebulaC);
    if(R.speckle) speckle(g, W, H, k, rand, R.speckle, R.speckleC || "#d8b766");
    if(R.flakes) flakes(g, W, H, k, rand, R.flakes, R.speckleC || "#d8b766");
    if(R.ghost) ghost(g, W, H, k, rand, R.ghost, R.ghostC || "#2a241d", geo);
    if(R.frost) frost(g, W, H, k, rand, R.frost);
    if(R.stains) stains(g, W, H, k, rand, R.stains, R.stainC || mix(tint, "#3a2410", .5));
    if(R.mildew) mildew(g, W, H, k, rand, R.mildew, base);
    runExtras(EXTRA.mid, g, X);
    if(R.fox) foxing(g, W, H, k, rand, R.fox, R.foxC);
    if(R.creases) creases(g, W, H, k, rand, R.creases);
    if(R.nail) nailHole(g, W, H, k, rand);
    if(R.gloss) gloss(g, W, H, R.gloss);
    if(R.burn) burnEdges(g, W, H, k, rand, R.burn, R.burnC || "#6b4a1e");
    if(R.scorch) scorch(g, W, H, k, rand, R.scorch, "#1a0d04");
    runExtras(EXTRA.top, g, X);
    // 墨一色：彩りを抜いて、明るさだけを残す
    if(R.mono){
      g.save(); g.globalCompositeOperation = "saturation"; g.globalAlpha = Math.min(1, R.mono); g.fillStyle = "#808080"; g.fillRect(0, 0, W, H); g.restore();
    }

    // 縁の形
    const edge = R.edge || "clean";
    if(edge === "clean") return c;
    const out = cv(W, H), o = out.getContext("2d");
    const { path } = edgePath(W, H, k, rand, edge);
    // 影は縮小して描いてから広げる（大きい紙でも軽い）
    const q = .25, sh = cv(W * q, H * q), sg = sh.getContext("2d");
    sg.filter = "blur(" + Math.max(.5, 6 * k * q) + "px)"; sg.setTransform(q, 0, 0, q, 0, 0);
    sg.fillStyle = "rgba(0,0,0,.55)"; sg.fill(path);
    o.imageSmoothingEnabled = true; o.drawImage(sh, 0, 3 * k, W, H);
    o.save(); o.clip(path); o.drawImage(c, 0, 0);
    if(edge === "torn"){
      o.strokeStyle = rgba(mix(base, "#fff8e8", .55), .7); o.lineWidth = 2.2 * k; o.stroke(path);
      o.strokeStyle = rgba(mix(base, "#3a2410", .6), .25); o.lineWidth = 5 * k; o.globalCompositeOperation = "multiply"; o.stroke(path);
    } else if(edge === "burnt"){
      for(const [wd, al] of [[26, .12], [14, .25], [7, .5], [3, .85]]){
        o.strokeStyle = "rgba(26,12,4," + al + ")"; o.lineWidth = wd * k; o.stroke(path);
      }
      o.strokeStyle = "rgba(200,120,40,.35)"; o.lineWidth = 1.2 * k; o.stroke(path);
    } else if(edge === "deckle"){
      o.strokeStyle = rgba(mix(base, "#3a2410", .5), .18); o.lineWidth = 3 * k; o.stroke(path);
    } else if(edge === "rounded"){
      o.strokeStyle = "rgba(0,0,0,.18)"; o.lineWidth = 2 * k; o.stroke(path);
    }
    o.restore();
    return out;
  }

  /* 擦れ（本文の上に screen で重ねる） */
  function wear(W0, H0, seed){
    const W = Math.round(W0), H = Math.round(H0);
    const c = cv(W, H), g = c.getContext("2d"), rand = rng(seed ^ 0x9e37);
    g.fillStyle = "#000"; g.fillRect(0, 0, W, H); g.imageSmoothingEnabled = true;
    for(const [cell, con] of [[7, .9], [22, .8], [60, .7]]){
      const t = grayNoise(Math.max(2, W / cell), Math.max(2, H / cell), rand, con);
      g.globalCompositeOperation = "lighter"; g.globalAlpha = .34; g.drawImage(t, 0, 0, W, H);
    }
    g.globalAlpha = 1; g.globalCompositeOperation = "source-over";
    return c;
  }

  /* ---- 保管 ---- */
  const live = new Map();   // key -> {url, at}
  function keyOf(R, W, H, k, seed, v, geo){ return hashStr(JSON.stringify([R, W, H, k, seed, v, geo || 0])).toString(36); }
  function toBlobURL(c, type, q){
    return new Promise(res => c.toBlob(b => res(b ? URL.createObjectURL(b) : c.toDataURL()), type || "image/webp", q || .9));
  }
  /* 別の手（Worker）で描く口。画面側の 03w が差し込む。使えなければこの場で描く */
  const P0 = { viaWorker: null };
  async function viaWorker(op, args, opt){
    if(!P0.viaWorker) return null;
    try{ return await P0.viaWorker(op, args, opt); }catch(e){ if(e && e.message === "dropped") throw e; return null; }
  }
  /* opt.low：急がない見本（opt.alive() が偽になったら描かずにやめる） */
  async function url(R, W, H, k, seed, v, geo, opt){
    const key = keyOf(R, W, H, k, seed, v, geo);
    const hit = live.get(key);
    if(hit){ hit.at = Date.now(); return hit.url; }
    const blob = await viaWorker("paper", [R, W, H, k, seed, v, geo], opt);
    const u = blob ? URL.createObjectURL(blob) : await toBlobURL(render(R, W, H, k, seed, v, geo), "image/webp", .9);
    live.set(key, { url: u, at: Date.now() });
    if(live.size > 40){
      const old = [...live.entries()].sort((a, b) => a[1].at - b[1].at).slice(0, live.size - 40);
      for(const [kk, vv] of old){ live.delete(kk); if(vv.url.startsWith("blob:")) setTimeout(() => URL.revokeObjectURL(vv.url), 4000); }
    }
    return u;
  }
  function dataURL(R, W, H, k, seed, v, geo){
    const c = render(R, W, H, k, seed, v, geo);
    return c.toDataURL((R && R.edge && R.edge !== "clean") ? "image/webp" : "image/jpeg", .92);
  }
  /* 書き出し用：Worker で描いて data: にする（描いている間も操作は止まらない） */
  async function dataURLAsync(R, W, H, k, seed, v, geo){
    const type = (R && R.edge && R.edge !== "clean") ? "image/webp" : "image/jpeg";
    const blob = await viaWorker("paper", [R, W, H, k, seed, v, geo, type, .92]);
    if(!blob) return dataURL(R, W, H, k, seed, v, geo);
    return await new Promise(res => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(blob); });
  }
  const wearCache = new Map();
  async function wearURL(W, H, seed, asData){
    const key = W + "x" + H + ":" + seed + (asData ? ":d" : "");
    if(wearCache.has(key)) return wearCache.get(key);
    const blob = await viaWorker("wear", [W, H, seed]);
    let u;
    if(blob) u = asData ? await new Promise(res => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(blob); }) : URL.createObjectURL(blob);
    else { const c = wear(W, H, seed); u = asData ? c.toDataURL("image/jpeg", .85) : await toBlobURL(c, "image/jpeg", .85); }
    wearCache.set(key, u);
    return u;
  }
  /* 紙に刷り込まれていた封蝋・添え物を描き始めるときの乱数の状態（v3.2 の 1 倍の紙と同じ並び） */
  function probeExtras(R, W, H, seed, v, geo){
    const list = [];
    if(!R || ![...OBJ_KEYS].some(k => k !== "stamps" && R[k])) return list;
    render(R, W, H, 1, seed, v, geo, { probeExtras: list });
    return list;
  }
  /* 紙に刷り込まれていた判の、場所と形を探る（その紙を描いたときと同じ乱数で） */
  function probeStamps(R, W, H, seed, v, geo){
    if(!R || !R.stamps) return [];
    const probe = [];
    render(R, W, H, .25, seed, v, geo, { probe });
    return probe;
  }
  /* 地模様の一項目だけを描く（置きものの絵を作るときに使う） */
  function runExtra(key, g, X, val){
    for(const tier of ["base", "mid", "top"]) for(const [k2, fn] of EXTRA[tier]) if(k2 === key){ g.save(); try{ fn(g, X, val); }finally{ g.restore(); } return true; }
    return false;
  }
  /* v5 の描き方が、線で描く地模様だけを取り出して使うための一覧（引数は (g, W, H, k, rand, 量, …)） */
  const PART = { leafVeins, grid, ruled, stars, nebula, ghost, frost, mildew, watermark, nailHole, speckle, flakes, stains };
  return { PART, render, url, dataURL, dataURLAsync, wearURL, keyOf, EXTRA, cv, grayNoise, tintNoise, upscale, blotch, blurTile, fibers, stains, OBJ_KEYS, probeStamps, probeExtras, runExtra,
    wearCanvas: wear, setWorker: fn => { P0.viaWorker = fn; }, viaWorker };
})();

export { Paper };
