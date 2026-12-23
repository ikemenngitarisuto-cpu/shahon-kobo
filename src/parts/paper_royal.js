/* =========================================================
   紙の地模様（王宮と官庁）：浮き出し印・封蝋とリボン・収入印紙・三つ折り・地紋・
   ゼムクリップ・ホチキス・綴じ穴と紐、それと公文書の判
   どれも recipe の項目があるときだけ描く
========================================================= */
import { clamp, isDark, mix, rgba } from "../base/util.js";
import { Paper } from "./paper.js";

(() => {
  const P = Paper, E = P.EXTRA, TAU = Math.PI * 2;
  const SERIF = '"Cinzel","Trajan Pro","Palatino Linotype","Noto Serif CJK JP",serif';
  const MIN = P.STAMP_FONT, GO = P.STAMP_GO;
  /* 王冠（原点が中心、幅 2r） */
  function crown(o, r){
    const p = new Path2D();
    p.moveTo(-r * .9, r * .28); p.lineTo(-r, -r * .42); p.lineTo(-r * .52, -r * .02); p.lineTo(0, -r * .58);
    p.lineTo(r * .52, -r * .02); p.lineTo(r, -r * .42); p.lineTo(r * .9, r * .28); p.closePath();
    p.rect(-r * .9, r * .28, r * 1.8, r * .26);
    for(const [x, y] of [[-r, -r * .42], [0, -r * .58], [r, -r * .42]]){ p.moveTo(x + r * .1, y - r * .04); p.arc(x, y - r * .04, r * .1, 0, TAU); }
    return p;
  }
  P.crownPath = crown;

  /* ================= 地紋（紙幣や証券の、細い線の重なり） ================= */
  E.base.push(["guilloche", (g, X, s) => {
    const { W, H, k, R, tint } = X;
    const c = R.guiC || mix(tint, "#000000", .15);
    g.lineWidth = Math.max(.5, .55 * k);
    // 横に流れる波の帯
    const band = 54 * k, per = 70 * k, amp = 10 * k;
    for(let y0 = band / 2; y0 < H + band; y0 += band){
      for(let j = 0; j < 6; j++){
        const ph = j / 6 * TAU, a2 = amp * (j % 2 ? .62 : 1);
        g.strokeStyle = rgba(c, (.07 + (j % 3) * .02) * s);
        g.beginPath();
        for(let x = 0; x <= W; x += 3 * k){
          const y = y0 + Math.sin(x / per * TAU + ph) * a2 + Math.sin(x / (per * 2.7) * TAU) * amp * .3;
          x ? g.lineTo(x, y) : g.moveTo(x, y);
        }
        g.stroke();
      }
    }
    // 真ん中のロゼット（内サイクロイドを幾重にも）
    const cx = W / 2, cy = H / 2, R0 = Math.min(W, H) * .3;
    for(let m = 0; m < 3; m++){
      const Rr = R0 * (1 - m * .22), rr = Rr * .27, d = rr * 1.35;
      g.strokeStyle = rgba(c, (.12 - m * .025) * s);
      g.beginPath();
      for(let t = 0; t <= TAU * 11 + .01; t += .02){
        const x = cx + (Rr - rr) * Math.cos(t) + d * Math.cos((Rr - rr) / rr * t);
        const y = cy + (Rr - rr) * Math.sin(t) - d * Math.sin((Rr - rr) / rr * t);
        t ? g.lineTo(x, y) : g.moveTo(x, y);
      }
      g.stroke();
    }
  }]);

  /* ================= 三つ折りの跡 ================= */
  E.mid.push(["trifold", (g, X, s) => {
    const { W, H, k, rand } = X;
    [H / 3, H * 2 / 3].forEach((y, i) => {
      const up = i === 0;
      const a = g.createLinearGradient(0, y - 22 * k, 0, y);
      a.addColorStop(0, "rgba(0,0,0,0)"); a.addColorStop(1, "rgba(40,28,14," + ((up ? .13 : .07) * s) + ")");
      g.fillStyle = a; g.fillRect(0, y - 22 * k, W, 22 * k);
      const b = g.createLinearGradient(0, y, 0, y + 14 * k);
      b.addColorStop(0, "rgba(255,252,240," + ((up ? .16 : .24) * s) + ")"); b.addColorStop(1, "rgba(255,252,240,0)");
      g.fillStyle = b; g.fillRect(0, y, W, 14 * k);
      g.strokeStyle = "rgba(60,44,24," + (.18 * s) + ")"; g.lineWidth = Math.max(.6, .8 * k);
      g.beginPath();
      for(let x = 0, yy = y; x <= W; x += 24 * k){ yy = y + (rand() - .5) * 1.2 * k; x ? g.lineTo(x, yy) : g.moveTo(x, yy); }
      g.stroke();
    });
  }]);

  /* ================= 浮き出し印（墨を使わない、紙の凹凸だけの印） ================= */
  E.mid.push(["emboss", (g, X, s) => {
    const { k, R, base } = X;
    const D = (R.embossSize || 118) * k, r = D / 2, pad = 6 * k, S = Math.ceil(D + pad * 2);
    const at = R.embossAt || "br";
    const [x, y] = at === "tc" ? [X.W / 2, 34 * k + r] : at === "br" ? [X.W - 44 * k - r, X.H - 44 * k - r] : at === "bl" ? [44 * k + r, X.H - 44 * k - r] : at === "bc" ? [X.W / 2, X.H - (R.embossY || 40) * k - r] : at === "tr" ? [X.W - 40 * k - r, 40 * k + r] : [X.W / 2, X.H / 2];
    const m = P.cv(S, S), o = m.getContext("2d");
    o.translate(S / 2, S / 2);
    o.strokeStyle = "#000"; o.fillStyle = "#000";
    o.lineWidth = 2.6 * k; o.beginPath(); o.arc(0, 0, r - 2 * k, 0, TAU); o.stroke();
    o.lineWidth = 1.2 * k; o.beginPath(); o.arc(0, 0, r * .7, 0, TAU); o.stroke();
    o.beginPath(); o.arc(0, 0, r * .66, 0, TAU); o.stroke();
    // 環の文字
    const text = R.embossText || "SIGILLVM ✦ REGNI ✦ SIGILLVM ✦ REGNI ✦ ";
    const ch = Array.from(text), n = ch.length, rt = r * .85;
    o.font = "700 " + (r * .15) + "px " + SERIF; o.textAlign = "center"; o.textBaseline = "middle";
    ch.forEach((c, i) => {
      const a = -Math.PI / 2 + i / n * TAU;
      o.save(); o.translate(Math.cos(a) * rt, Math.sin(a) * rt); o.rotate(a + Math.PI / 2); o.fillText(c, 0, 0); o.restore();
    });
    // 真ん中の王冠と星
    o.save(); o.translate(0, -r * .08); o.lineWidth = 1.6 * k; o.stroke(crown(o, r * .34)); o.restore();
    o.font = "700 " + (r * .16) + "px " + MIN;
    o.fillText(R.embossMid || "公　印", 0, r * .32);
    const tint = col => { const t = P.cv(S, S), q = t.getContext("2d"); q.drawImage(m, 0, 0); q.globalCompositeOperation = "source-in"; q.fillStyle = col; q.fillRect(0, 0, S, S); return t; };
    const dark = isDark(base);
    // 押された円盤（ほんの少し明るい）と、まわりの影
    g.fillStyle = "rgba(255,255,255," + (.06 * s) + ")"; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    g.strokeStyle = "rgba(0,0,0," + (.07 * s) + ")"; g.lineWidth = 2 * k; g.beginPath(); g.arc(x + .8 * k, y + .8 * k, r + 1.5 * k, 0, TAU); g.stroke();
    g.globalAlpha = (dark ? .55 : .3) * s; g.drawImage(tint("#000000"), x - S / 2 + 1.2 * k, y - S / 2 + 1.2 * k);
    g.globalAlpha = (dark ? .22 : .7) * s; g.drawImage(tint("#ffffff"), x - S / 2 - 1 * k, y - S / 2 - 1 * k);
    g.globalAlpha = 1;
  }]);

  /* ================= 封蝋（とリボン） ================= */
  const WAX = { red: "#9a1c16", green: "#2c5a2e", black: "#221c1c", blue: "#1e3a6a", purple: "#4a2058", gold: "#a8822a", brown: "#5a3218" };
  E.top.push(["waxseal", (g, X, v) => {
    const { W, H, k, rand, R } = X;
    const c = WAX[v] || (String(v).startsWith("#") ? v : WAX.red);
    const r = (R.waxSize || 40) * k;
    const at = R.waxAt || "bc";
    const [x, y] = at === "bc" ? [W / 2, H - (R.waxY || 84) * k] : at === "br" ? [W - 96 * k, H - 86 * k] : at === "bl" ? [96 * k, H - 86 * k] : at === "tr" ? [W - 80 * k, 86 * k] : [W / 2, H / 2];
    // リボン（封蝋の下から垂れる二本）
    if(R.ribbon){
      const rc = R.ribbon;
      for(const sd of [-1, 1]){
        const L = (H - y) + 30 * k, w = 15 * k;
        g.save(); g.translate(x + sd * r * .25, y); g.rotate(sd * .22);
        const gr = g.createLinearGradient(-w / 2, 0, w / 2, 0);
        gr.addColorStop(0, mix(rc, "#000000", .35)); gr.addColorStop(.3, rc); gr.addColorStop(.6, mix(rc, "#ffffff", .2)); gr.addColorStop(1, mix(rc, "#000000", .3));
        g.fillStyle = "rgba(0,0,0,.22)"; g.fillRect(-w / 2 + 3 * k, 4 * k, w, L);
        g.fillStyle = gr;
        g.beginPath(); g.moveTo(-w / 2, 0); g.lineTo(w / 2, 0); g.lineTo(w / 2, L); g.lineTo(0, L - w * .7); g.lineTo(-w / 2, L); g.closePath(); g.fill();
        g.strokeStyle = rgba(mix(rc, "#ffffff", .5), .35); g.lineWidth = .8 * k;
        g.beginPath(); g.moveTo(-w * .3, 0); g.lineTo(-w * .3, L - w * .3); g.moveTo(w * .3, 0); g.lineTo(w * .3, L - w * .3); g.stroke();
        g.restore();
      }
    }
    // 影
    g.save(); g.filter = "blur(" + (3 * k) + "px)"; g.fillStyle = "rgba(0,0,0,.35)";
    g.beginPath(); g.ellipse(x + 2.5 * k, y + 3.5 * k, r * 1.05, r * 1.02, 0, 0, TAU); g.fill(); g.restore();
    // 蝋のふち（不揃い）
    const pts = [];
    for(let i = 0; i < 44; i++){ const a = i / 44 * TAU, rr = r * (1 + (rand() - .5) * .1 + (i % 9 === 0 ? .08 : 0)); pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr]); }
    const blob = new Path2D(); blob.moveTo(pts[0][0], pts[0][1]);
    for(let i = 1; i <= pts.length; i++){ const a = pts[i % pts.length], b = pts[(i + 1) % pts.length]; blob.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); }
    blob.closePath();
    const wg = g.createRadialGradient(x - r * .35, y - r * .4, r * .1, x, y, r * 1.1);
    wg.addColorStop(0, mix(c, "#ffffff", .32)); wg.addColorStop(.55, c); wg.addColorStop(1, mix(c, "#000000", .45));
    g.fillStyle = wg; g.fill(blob);
    // 押し型の窪み
    const ig = g.createRadialGradient(x + r * .2, y + r * .25, r * .1, x, y, r * .72);
    ig.addColorStop(0, mix(c, "#000000", .25)); ig.addColorStop(1, mix(c, "#000000", .05));
    g.fillStyle = ig; g.beginPath(); g.arc(x, y, r * .7, 0, TAU); g.fill();
    g.strokeStyle = rgba(mix(c, "#000000", .5), .8); g.lineWidth = 1.4 * k; g.stroke();
    g.strokeStyle = rgba(mix(c, "#ffffff", .4), .35); g.lineWidth = 1 * k; g.beginPath(); g.arc(x, y, r * .76, Math.PI * .95, Math.PI * 1.75); g.stroke();
    // 紋（王冠）を浮き彫りに
    const em = crown(g, r * .36);
    g.save(); g.translate(x + .9 * k, y + .9 * k); g.fillStyle = rgba(mix(c, "#000000", .55), .8); g.fill(em); g.restore();
    g.save(); g.translate(x - .6 * k, y - .6 * k); g.fillStyle = rgba(mix(c, "#ffffff", .35), .75); g.fill(em); g.restore();
    g.save(); g.translate(x, y); g.fillStyle = mix(c, "#000000", .12); g.fill(em); g.restore();
    // 艶
    g.fillStyle = "rgba(255,255,255,.22)"; g.beginPath(); g.ellipse(x - r * .38, y - r * .5, r * .32, r * .12, -.6, 0, TAU); g.fill();
  }]);

  /* ================= 収入印紙（消印つき） ================= */
  E.top.push(["revenue", (g, X, v) => {
    const { W, k, rand, R, base } = X;
    const w = 50 * k, h = 62 * k;
    const x = v === "tl" ? 34 * k : W - 34 * k - w, y = 30 * k;
    const c = R.revenueC || "#5a3a7a";
    g.save(); g.translate(x + w / 2, y + h / 2); g.rotate((rand() - .5) * .06); g.translate(-w / 2, -h / 2);
    g.fillStyle = "rgba(0,0,0,.18)"; g.fillRect(1.5 * k, 2 * k, w, h);
    g.fillStyle = mix(base, "#fbf8f0", .7); g.fillRect(0, 0, w, h);
    // 目打ち（切り取りの穴）
    g.fillStyle = mix(base, "#000000", .08);
    const st = 4.2 * k, rr = 1.2 * k;
    for(let t = st / 2; t < w; t += st){ g.beginPath(); g.arc(t, 0, rr, 0, TAU); g.arc(t, h, rr, 0, TAU); g.fill(); }
    for(let t = st / 2; t < h; t += st){ g.beginPath(); g.arc(0, t, rr, 0, TAU); g.arc(w, t, rr, 0, TAU); g.fill(); }
    // 刷り
    g.strokeStyle = c; g.fillStyle = c;
    g.lineWidth = 1.6 * k; g.strokeRect(4 * k, 4 * k, w - 8 * k, h - 8 * k);
    g.lineWidth = .6 * k; g.strokeRect(6.5 * k, 6.5 * k, w - 13 * k, h - 13 * k);
    for(let yy = 9 * k; yy < h - 9 * k; yy += 2 * k){ g.globalAlpha = .18; g.fillRect(7 * k, yy, w - 14 * k, .5 * k); }
    g.globalAlpha = 1;
    g.save(); g.translate(w / 2, 17 * k); g.fill(crown(g, 8 * k)); g.restore();
    g.textAlign = "center"; g.textBaseline = "middle";
    g.font = "800 " + (17 * k) + "px " + MIN; g.fillText(R.revenueVal || "拾", w / 2, 36 * k);
    g.font = "700 " + (6.5 * k) + "px " + GO; g.fillText("王 国 印 紙", w / 2, 51 * k);
    g.restore();
    // 消印（半分かかる）
    P.inked(g, X, x - 2 * k, y + h * .92, -.3, .7, 84, 84, P.ringStamp("財務府", "消印", "済", "#b02a22"));
  }]);

  /* ================= ゼムクリップ ================= */
  E.top.push(["clip", (g, X, v) => {
    const { W, k } = X;
    const x = v === "tr" ? W - 74 * k : v === "tc" ? W * .44 : 58 * k, y = -8 * k, sc = 1.7 * k;
    const p = new Path2D("M5,46 L5,12 A3.5,3.5 0 0 1 12,12 L12,60 A6,6 0 0 1 0,60 L0,6 A8,8 0 0 1 16,6 L16,40");
    g.save(); g.translate(x, y); g.rotate(-.06); g.scale(sc, sc);
    g.lineCap = "round"; g.lineJoin = "round";
    g.save(); g.translate(1.6, 2.2); g.filter = "blur(" + (1.2 * k) + "px)"; g.strokeStyle = "rgba(0,0,0,.35)"; g.lineWidth = 2.6; g.stroke(p); g.restore();
    g.strokeStyle = "#7d8288"; g.lineWidth = 2.3; g.stroke(p);
    g.strokeStyle = "#d9dde2"; g.lineWidth = 1.1; g.stroke(p);
    g.strokeStyle = "rgba(255,255,255,.9)"; g.lineWidth = .4; g.stroke(p);
    g.restore();
  }]);

  /* ================= ホチキス ================= */
  E.top.push(["staple", (g, X, v) => {
    const { k } = X;
    const put = (cx, cy, a) => {
      g.save(); g.translate(cx, cy); g.rotate(a);
      const L = 36 * k;
      g.strokeStyle = "rgba(40,30,20,.12)"; g.lineWidth = 6 * k; g.lineCap = "round";
      g.beginPath(); g.moveTo(-L / 2, 0); g.lineTo(L / 2, 0); g.stroke();
      g.save(); g.translate(.8 * k, 1.4 * k); g.strokeStyle = "rgba(0,0,0,.35)"; g.lineWidth = 2.2 * k; g.beginPath(); g.moveTo(-L / 2, 0); g.lineTo(L / 2, 0); g.stroke(); g.restore();
      const gr = g.createLinearGradient(0, -1.2 * k, 0, 1.2 * k); gr.addColorStop(0, "#eef0f2"); gr.addColorStop(.5, "#9aa0a6"); gr.addColorStop(1, "#5d6268");
      g.strokeStyle = gr; g.lineWidth = 2.1 * k; g.beginPath(); g.moveTo(-L / 2, 0); g.lineTo(L / 2, 0); g.stroke();
      g.fillStyle = "rgba(20,14,8,.55)"; for(const e of [-1, 1]){ g.beginPath(); g.arc(e * L / 2, 0, 1 * k, 0, TAU); g.fill(); }
      g.restore();
    };
    if(v === "side"){ put(30 * k, X.H * .3, Math.PI / 2); put(30 * k, X.H * .7, Math.PI / 2); }
    else put(34 * k, 34 * k, -Math.PI / 4);
  }]);

  /* ================= 綴じ穴と紐 ================= */
  E.top.push(["binder", (g, X, v) => {
    const { H, k, R, base } = X;
    // 穴は「綴り」の枠の目印と同じところ（枠の線と綴じ代の罫の間）
    const geo = X.geo, mm = geo ? Math.min(geo.mx, geo.mt, geo.mb) : 64;
    const xh = (R.binderX || (clamp(mm * .34, 12, 34) + 12 * clamp(mm / 64, .55, 1.2))) * k, ys = [H * .36, H * .64], rr = 4.6 * k;
    const eyelet = v === "eyelet";
    for(const y of ys){
      if(eyelet){
        const gr = g.createRadialGradient(xh - 2 * k, y - 2 * k, 1 * k, xh, y, rr * 1.9);
        gr.addColorStop(0, "#f3d98a"); gr.addColorStop(.6, "#b08a35"); gr.addColorStop(1, "#5a3a10");
        g.fillStyle = "rgba(0,0,0,.3)"; g.beginPath(); g.arc(xh + 1.2 * k, y + 1.6 * k, rr * 1.9, 0, TAU); g.fill();
        g.fillStyle = gr; g.beginPath(); g.arc(xh, y, rr * 1.8, 0, TAU); g.fill();
      } else {
        g.fillStyle = rgba(mix(base, "#000000", .4), .35); g.beginPath(); g.arc(xh + .8 * k, y + .9 * k, rr * 1.35, 0, TAU); g.fill();
      }
      g.fillStyle = "rgba(18,12,8,.92)"; g.beginPath(); g.arc(xh, y, rr, 0, TAU); g.fill();
      g.strokeStyle = rgba(mix(base, "#ffffff", .5), .6); g.lineWidth = .8 * k; g.beginPath(); g.arc(xh, y + .5 * k, rr + .6 * k, .2, Math.PI - .2); g.stroke();
    }
    if(R.binderCord){
      const c = R.binderCord;
      const cord = (pts, w) => {
        const p = new Path2D(); p.moveTo(pts[0][0], pts[0][1]);
        for(let i = 1; i < pts.length; i++) p.lineTo(pts[i][0], pts[i][1]);
        g.lineCap = "round"; g.lineJoin = "round";
        g.strokeStyle = "rgba(0,0,0,.3)"; g.lineWidth = w + 1.6 * k; g.save(); g.translate(1 * k, 1.4 * k); g.stroke(p); g.restore();
        g.strokeStyle = mix(c, "#000000", .3); g.lineWidth = w + .8 * k; g.stroke(p);
        g.strokeStyle = c; g.lineWidth = w; g.stroke(p);
        g.setLineDash([1.6 * k, 2.4 * k]); g.strokeStyle = rgba(mix(c, "#ffffff", .4), .6); g.lineWidth = w * .5; g.stroke(p); g.setLineDash([]);
      };
      const ym = (ys[0] + ys[1]) / 2;
      cord([[xh, ys[0]], [xh - 1 * k, ym]], 3.2 * k);
      cord([[xh, ys[1]], [xh - 1 * k, ym]], 3.2 * k);
      // 結び目と房
      cord([[xh - 1 * k, ym], [xh + 9 * k, ym + 26 * k]], 2.6 * k);
      cord([[xh - 1 * k, ym], [xh + 15 * k, ym + 18 * k]], 2.6 * k);
      g.fillStyle = mix(c, "#000000", .2); g.beginPath(); g.ellipse(xh - 1 * k, ym, 5 * k, 4 * k, .4, 0, TAU); g.fill();
    }
  }]);

  /* ================= 公文書の判 ================= */
  const K = P.STAMP_KINDS, red = "#b02a22";
  const inked = P.inked, ring = P.ringStamp, rect = P.rectStamp;
  /* 何行かの字を囲んだ判 */
  const tag = P.tagStamp;
  const lines = (ls, c, w, h, fs, lw) => tag(o => {
    o.strokeStyle = c; o.fillStyle = c;
    o.lineWidth = lw || 3; o.strokeRect(-w / 2 + 2, -h / 2 + 2, w - 4, h - 4);
    o.textAlign = "center"; o.textBaseline = "middle";
    const lh = (h - 10) / ls.length;
    ls.forEach((t, i) => {
      const y = -h / 2 + 5 + lh * (i + .5);
      o.font = (i === 0 ? "800 " : "600 ") + (fs * (i === 0 ? 1 : .62)) + "px " + (i === 0 ? MIN : GO);
      o.fillText(t, 0, y + 1);
      if(i < ls.length - 1){ o.lineWidth = 1; o.beginPath(); o.moveTo(-w / 2 + 6, y + lh / 2); o.lineTo(w / 2 - 6, y + lh / 2); o.stroke(); }
    });
  }, { shape: "lines", t: ls.slice(), c, w, h, fs, lw });
  /* 四字の角印（右上→右下→左上→左下） */
  const square = (t, c, S) => tag(o => {
    o.strokeStyle = c; o.fillStyle = c;
    o.lineWidth = S * .07; o.strokeRect(-S / 2 + 2, -S / 2 + 2, S - 4, S - 4);
    o.textAlign = "center"; o.textBaseline = "middle"; o.font = "800 " + (S * .36) + "px " + MIN;
    const q = S * .2;
    o.fillText(t[0], q, -q); o.fillText(t[1], q, q); o.fillText(t[2], -q, -q); o.fillText(t[3], -q, q);
  }, { shape: "square", t: Array.from(t), c, S });
  /* 王冠つきの丸印 */
  const crowned = (top, mid, bot, c) => tag(o => {
    ring(top, mid, bot, c)(o);
    o.save(); o.translate(0, -48); o.fillStyle = c; o.fill(crown(o, 12)); o.restore();
  }, { shape: "crowned", t: [top, mid, bot], c });
  const dateLine = "王暦三一二年 霜月十四日";

  K.decree = (g, X) => {
    const { W, H, k } = X;
    inked(g, X, W - 108 * k, H - 112 * k, -.12, .8, 104, 120, crowned("王国政府", "王令", "布告", red));
    inked(g, X, W - 190 * k, H - 76 * k, .08, .66, 80, 40, rect("公布", red, 74, 36, 20));
  };
  K.royal = (g, X) => {
    const { W, H, k } = X;
    inked(g, X, W - 104 * k, H - 104 * k, -.04, .78, 96, 96, square("国王之璽", red, 88));
  };
  K.minister = (g, X) => {
    const { W, H, k } = X;
    inked(g, X, W - 100 * k, H - 100 * k, .03, .78, 88, 88, square("宰相之印", red, 80));
  };
  K.taxpaid = (g, X) => {
    const { W, H, k } = X;
    inked(g, X, W - 96 * k, H - 104 * k, -.18, .78, 88, 88, ring("財務府", "納付済", "領収", red));
  };
  K.urgent = (g, X) => {
    const { W, k } = X;
    inked(g, X, W - 112 * k, 62 * k, -.1, .82, 130, 58, rect("至　急", red, 122, 52, 28));
    inked(g, X, 104 * k, 66 * k, .06, .7, 96, 46, rect("親展", red, 88, 40, 20));
  };
  K.copy = (g, X) => {
    const { W, H, k } = X;
    inked(g, X, W - 92 * k, H - 96 * k, -.1, .74, 86, 86, ring("王都戸籍局", "証明", "原本と相違なし", red));
    inked(g, X, 88 * k, 70 * k, .12, .62, 56, 50, rect("写", red, 50, 44, 26));
  };
  K.court = (g, X) => {
    const { W, H, k } = X;
    inked(g, X, W - 100 * k, H - 104 * k, -.15, .8, 92, 92, ring("王立裁判所", "召喚", "第三法廷", red));
  };
  K.land = (g, X) => {
    const { W, H, k } = X;
    inked(g, X, W - 98 * k, H - 100 * k, .14, .76, 90, 90, ring("土地局", "登記", "済", red));
    inked(g, X, 104 * k, H - 90 * k, -.08, .6, 128, 46, lines(["地券", dateLine], red, 124, 42, 16, 2));
  };
  K.censor = (g, X) => {
    const { W, H, k } = X;
    inked(g, X, W - 126 * k, H - 118 * k, -.14, .82, 150, 64, lines(["検 閲 済", "王国諜報部 第二課"], red, 142, 58, 26, 3.2));
    inked(g, X, W - 130 * k, H - 70 * k, .03, .55, 140, 34, lines([dateLine], "#2a3a6a", 136, 30, 11, 1.6));
  };
  K.urgentL = (g, X) => {
    const { k } = X;
    inked(g, X, 112 * k, 62 * k, -.08, .82, 130, 58, rect("至　急", red, 122, 52, 28));
  };
  K.urgentB = (g, X) => {
    const { W, H, k } = X;
    inked(g, X, W - 116 * k, H - 84 * k, -.12, .8, 130, 58, rect("至　急", red, 122, 52, 28));
  };
  K.internal = (g, X) => {
    const { W, H, k } = X;
    inked(g, X, W * .52, 52 * k, -.06, .8, 120, 52, rect("部外秘", red, 112, 46, 24));
    inked(g, X, 80 * k, H - 66 * k, .1, .58, 52, 46, rect("控", red, 46, 40, 24));
  };
  K.archive = (g, X) => {
    const { W, H, k } = X;
    const ink = "#24345a";
    inked(g, X, 120 * k, 64 * k, -.04, .7, 150, 76, lines(["永年保存", "公文書館 書庫第七", "分類　内政・財務"], ink, 146, 72, 22, 2.4));
    inked(g, X, W - 96 * k, H - 90 * k, .2, .5, 86, 86, ring("公文書館", "収蔵", "検印", red));
  };
  K.audit = (g, X) => {
    const { W, H, k } = X;
    inked(g, X, W - 96 * k, H - 100 * k, -.12, .78, 88, 88, ring("財務府", "監査済", "会計検査", red));
  };
  K.lab = (g, X) => {
    const { W, H, k } = X;
    inked(g, X, W - 98 * k, H - 100 * k, .1, .72, 90, 90, ring("宮廷魔導院", "受理", "第三研究室", "#4a2a7a"));
  };
  K.inspected = (g, X) => {
    const { W, H, k } = X;
    inked(g, X, W - 96 * k, H - 98 * k, -.2, .78, 88, 88, ring("監察院", "査察済", "指摘三件", red));
  };
  K.draft = (g, X) => {
    const { W, k } = X;
    inked(g, X, W * .5 - 50 * k, 66 * k, -.08, .78, 124, 54, rect("草　案", "#2a4a8a", 116, 48, 26));
    inked(g, X, W * .5 + 82 * k, 70 * k, .05, .7, 120, 44, rect("取扱注意", red, 112, 38, 19));
  };
  K.received2 = (g, X) => {
    const { W, H, k } = X;
    inked(g, X, W - 120 * k, H - 96 * k, -.1, .76, 154, 70, lines(["受　信", dateLine, "王都中央局"], red, 150, 66, 20, 2.4));
  };
  K.royalpass = (g, X) => {
    const { W, H, k } = X;
    inked(g, X, W - 92 * k, H - 104 * k, -.16, .78, 96, 112, crowned("王宮", "参内", "許可", red));
  };
  K.confirmed = (g, X) => {
    const { W, H, k } = X;
    inked(g, X, W - 122 * k, H - 108 * k, -.1, .78, 150, 62, lines(["確　定", "枢密院書記局"], red, 142, 56, 26, 3));
  };
  K.lords = (g, X) => {
    const { W, k } = X;
    inked(g, X, W - 96 * k, 62 * k, -.08, .7, 120, 46, rect("議事記録", red, 112, 40, 20));
  };
  /* 回覧の判：升目に、見た人の小さな印 */
  K.circulate = (g, X) => {
    const { W, k, rand } = X;
    inked(g, X, W - 150 * k, X.H - 66 * k, (rand() - .5) * .04, .8, 230, 64, gridStamp(["局長", "次長", "課長", "係長", "担当"], ["鷲", "梟", "", "狐", ""], red));
  };
  /* 升目の判：名前と、見た人の小さな印 */
  function gridStamp(names, marks, c0){
    return tag(o => {
      const c = c0, cw = 34, w = 30 + cw * names.length, h = 58;
      o.strokeStyle = c; o.fillStyle = c; o.lineWidth = 2;
      o.strokeRect(-w / 2, -h / 2, w, h);
      o.textAlign = "center"; o.textBaseline = "middle";
      o.font = "800 15px " + MIN; o.fillText("回", -w / 2 + 15, -9); o.fillText("覧", -w / 2 + 15, 11);
      o.beginPath(); o.moveTo(-w / 2 + 30, -h / 2); o.lineTo(-w / 2 + 30, h / 2); o.stroke();
      names.forEach((n, i) => {
        const x = -w / 2 + 30 + cw * i;
        o.lineWidth = 1; if(i){ o.beginPath(); o.moveTo(x, -h / 2); o.lineTo(x, h / 2); o.stroke(); }
        o.beginPath(); o.moveTo(x, -h / 2 + 16); o.lineTo(x + cw, -h / 2 + 16); o.stroke();
        o.font = "600 10px " + GO; o.fillText(n, x + cw / 2, -h / 2 + 8.5);
        if(marks[i]){ o.lineWidth = 1.6; o.beginPath(); o.arc(x + cw / 2, 8, 11, 0, TAU); o.stroke(); o.font = "800 13px " + MIN; o.fillText(marks[i], x + cw / 2, 8.5); }
      });
    }, { shape: "grid", t: names.slice(), marks: marks.slice(), c: c0 });
  }
  Object.assign(P.STAMP_SHAPES, {
    lines: q => lines(q.t, q.c, q.w, q.h, q.fs, q.lw),
    square: q => square(q.t, q.c, q.S),
    crowned: q => crowned(q.t[0], q.t[1], q.t[2], q.c),
    grid: q => gridStamp(q.t, q.marks || [], q.c)
  });
})();
