/* 小道具（画面に触れないもの。Worker でも使う） */

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const r2 = v => Math.round(v * 100) / 100;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const nextFrame = () => new Promise(r => requestAnimationFrame(() => r()));
let _uid = 0;
const uid = p => (p || "u") + (++_uid).toString(36) + Math.floor(Math.random() * 1e6).toString(36);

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

function debounce(fn, ms){
  let t = null;
  const d = (...a) => { clearTimeout(t); t = setTimeout(() => { t = null; fn(...a); }, ms); };
  d.flush = (...a) => { if(t){ clearTimeout(t); t = null; } fn(...a); };
  d.cancel = () => { clearTimeout(t); t = null; };
  d.pending = () => !!t;
  return d;
}
function rafOnce(fn){
  let q = false;
  return () => { if(q) return; q = true; requestAnimationFrame(() => { q = false; fn(); }); };
}

/* ---- 数字 ---- */
function roman(n){
  const t = [[1000, "m"], [900, "cm"], [500, "d"], [400, "cd"], [100, "c"], [90, "xc"], [50, "l"], [40, "xl"], [10, "x"], [9, "ix"], [5, "v"], [4, "iv"], [1, "i"]];
  let o = ""; for(const [v, s] of t){ while(n >= v){ o += s; n -= v; } } return o;
}
function kanji(n){
  const d = "〇一二三四五六七八九";
  if(n < 10) return d[n];
  if(n < 20) return "十" + (n % 10 ? d[n % 10] : "");
  if(n < 100) return d[Math.floor(n / 10)] + "十" + (n % 10 ? d[n % 10] : "");
  if(n < 1000){
    const hnd = Math.floor(n / 100), rest = n % 100;
    return (hnd > 1 ? d[hnd] : "") + "百" + (rest ? kanji(rest) : "");
  }
  return String(n).split("").map(c => d[+c]).join("");
}

export { clamp, lerp, r2, sleep, nextFrame, uid, rng, hashStr, hexRgb, rgbHex, rgba, mix, lum, isDark, esc, debounce, rafOnce, roman, kanji };
