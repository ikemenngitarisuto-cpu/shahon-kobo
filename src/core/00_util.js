/* =========================================================
   小道具
========================================================= */
const $  = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
function h(tag, attrs, ...kids){
  const e = document.createElement(tag);
  if(attrs) for(const k in attrs){
    const v = attrs[k];
    if(v == null || v === false) continue;
    if(k === "class") e.className = v;
    else if(k === "style" && typeof v === "object") Object.assign(e.style, v);
    else if(k === "html") e.innerHTML = v;
    else if(k === "text") e.textContent = v;
    else if(k.startsWith("on") && typeof v === "function") e.addEventListener(k.slice(2), v);
    else if(k === "dataset") Object.assign(e.dataset, v);
    else e.setAttribute(k, v === true ? "" : v);
  }
  for(const c of kids.flat()){
    if(c == null || c === false) continue;
    e.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
  }
  return e;
}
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

/* ---- 字体が入っているか（ローカルの字体は document.fonts では分からないので寸法で測る） ---- */
const _fontCache = new Map();
function fontAvail(fam){
  if(!fam) return false;
  fam = fam.replace(/^["']|["']$/g, "");
  if(_fontCache.has(fam)) return _fontCache.get(fam);
  const c = fontAvail._c || (fontAvail._c = document.createElement("canvas").getContext("2d"));
  const txt = "写本工房の灰とあAa乙Wg";
  let ok = false;
  for(const base of ["monospace", "serif", "sans-serif"]){
    c.font = "40px " + base; const w0 = c.measureText(txt).width;
    c.font = '40px "' + fam + '",' + base; const w1 = c.measureText(txt).width;
    if(Math.abs(w0 - w1) > .5){ ok = true; break; }
  }
  _fontCache.set(fam, ok);
  return ok;
}
function firstFont(stack){
  const names = String(stack || "").split(",").map(s => s.trim().replace(/^["']|["']$/g, "")).filter(Boolean);
  const generic = ["serif", "sans-serif", "monospace", "cursive", "fantasy", "system-ui"];
  for(const n of names){ if(generic.includes(n)) return n; if(fontAvail(n)) return n; }
  return names[names.length - 1] || "serif";
}

/* ---- 保存場所 ---- */
function download(blob, name){
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
}
const readAsDataURL = file => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = () => rej(fr.error); fr.readAsDataURL(file); });
const readAsText = file => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = () => rej(fr.error); fr.readAsText(file); });
const blobToDataURL = readAsDataURL;

/* 小さな鍵値保管（ブラウザで開いたときの自動保存用） */
const IDB = {
  _db: null,
  open(){
    if(this._db) return Promise.resolve(this._db);
    return new Promise((res, rej) => {
      let rq;
      try{ rq = indexedDB.open("grimoire-writer", 1); }catch(e){ rej(e); return; }
      rq.onupgradeneeded = () => rq.result.createObjectStore("kv");
      rq.onsuccess = () => { this._db = rq.result; res(this._db); };
      rq.onerror = () => rej(rq.error);
    });
  },
  async get(k){
    const db = await this.open();
    return new Promise((res, rej) => { const t = db.transaction("kv").objectStore("kv").get(k); t.onsuccess = () => res(t.result); t.onerror = () => rej(t.error); });
  },
  async set(k, v){
    const db = await this.open();
    return new Promise((res, rej) => { const tx = db.transaction("kv", "readwrite"); tx.objectStore("kv").put(v, k); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); });
  },
  async del(k){
    const db = await this.open();
    return new Promise((res) => { const tx = db.transaction("kv", "readwrite"); tx.objectStore("kv").delete(k); tx.oncomplete = () => res(); tx.onerror = () => res(); });
  }
};

/* 使い手ごとの好み（ランチャーがあればそちらに保存する） */
const Prefs = {
  data: {},
  saver: null,
  load(){
    try{ const s = localStorage.getItem("grimoire.prefs"); if(s) this.data = JSON.parse(s) || {}; }catch(e){}
  },
  get(k, d){ return (k in this.data) ? this.data[k] : d; },
  set(k, v){ this.data[k] = v; this._save(); },
  merge(obj){ Object.assign(this.data, obj || {}); },
  _save: debounce(function(){
    try{ localStorage.setItem("grimoire.prefs", JSON.stringify(Prefs.data)); }catch(e){}
    if(Prefs.saver) try{ Prefs.saver(Prefs.data); }catch(e){}
  }, 400)
};
Prefs.load();

/* 小さな出来事の仕組み */
const Bus = {
  m: {},
  on(ev, fn){ (this.m[ev] || (this.m[ev] = [])).push(fn); return () => this.off(ev, fn); },
  off(ev, fn){ const a = this.m[ev]; if(a){ const i = a.indexOf(fn); if(i >= 0) a.splice(i, 1); } },
  emit(ev, ...a){ (this.m[ev] || []).slice().forEach(fn => { try{ fn(...a); }catch(e){ console.error(e); } }); }
};
