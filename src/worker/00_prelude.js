/* Worker の前置き：紙を描く計算が使う小道具（core/00_util.js の、画面に触れない部分と同じもの） */

/* Worker の画布は CPU で描く（willReadFrequently）。紙の計算は画素を何度も読み書きするので、
   GPU で描くと読み戻しのたびに GPU を占め、画面側の描画（打鍵の表示）まで待たされるため */
if(typeof OffscreenCanvas !== "undefined"){
  const gc = OffscreenCanvas.prototype.getContext;
  OffscreenCanvas.prototype.getContext = function(type, opt){
    if(type === "2d") opt = Object.assign({ willReadFrequently: true }, opt || {});
    return gc.call(this, type, opt);
  };
}
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
function rng(seed){
  let s = (seed >>> 0) || 1;
  const f = () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  f.state = () => s;          // いまの乱数の状態（rng(state) で同じ続きを作れる）
  return f;
}
function hashStr(str){
  let x = 2166136261 >>> 0;
  for(let i = 0; i < str.length; i++){ x ^= str.charCodeAt(i); x = Math.imul(x, 16777619) >>> 0; }
  return x >>> 0;
}

/* ---- 色 ---- */
function hexRgb(hex){
  let s = String(hex || "#000").trim();
  if(s.startsWith("rgb")){
    const m = s.match(/[\d.]+/g) || [0, 0, 0];
    return [+m[0], +m[1], +m[2]];
  }
  s = s.replace("#", "");
  if(s.length === 3) s = s.split("").map(c => c + c).join("");
  const n = parseInt(s.slice(0, 6), 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const rgbHex = ([r, g, b]) => "#" + [r, g, b].map(v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, "0")).join("");
function rgba(hex, a){ const [r, g, b] = hexRgb(hex); return `rgba(${r},${g},${b},${a})`; }
function mix(a, b, t){ const A = hexRgb(a), B = hexRgb(b); return rgbHex([lerp(A[0], B[0], t), lerp(A[1], B[1], t), lerp(A[2], B[2], t)]); }
function lum(hex){ const [r, g, b] = hexRgb(hex).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * r + .7152 * g + .0722 * b; }
const isDark = hex => lum(hex) < .22;

const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
