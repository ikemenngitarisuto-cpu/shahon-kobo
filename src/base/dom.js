/* 小道具（画面・保存・出来事） */
import { debounce } from "./util.js";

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

export { $, $$, h, _fontCache, fontAvail, firstFont, download, readAsDataURL, readAsText, blobToDataURL, IDB, Prefs, Bus };
