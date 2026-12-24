/* =========================================================
   紙を Worker で描く（画面側）
   本体の HTML に埋め込んだ WORKER_SRC を Blob URL で起こす。file:// で開いても動く。
   起こせないとき（古いブラウザなど）は、これまでどおり画面の側で描く。
========================================================= */
import { Paper } from "../parts/paper.js";

const PaperWorker = (() => {
  let w = null, ok = !!(typeof WORKER_SRC === "string" && WORKER_SRC && window.Worker && window.OffscreenCanvas), seq = 0;
  const pend = new Map();
  function get(){
    if(!ok) return null;
    if(w) return w;
    try{
      const url = URL.createObjectURL(new Blob([WORKER_SRC], { type: "text/javascript" }));
      w = new Worker(url);
      w.onmessage = e => {
        const d = e.data || {}, p = pend.get(d.id); if(!p) return;
        pend.delete(d.id);
        if(d.error) p.rej(new Error(d.error)); else p.res(d.blob);
      };
      w.onerror = ev => {
        console.warn("紙の Worker が止まりました。画面の側で描きます", ev && ev.message);
        ok = false;
        for(const p of pend.values()) p.rej(new Error("worker"));
        pend.clear();
        try{ w.terminate(); }catch(e){}
        w = null;
      };
    }catch(e){ ok = false; return null; }
    return w;
  }
  function send(op, args){
    const ww = get();
    if(!ww) return Promise.reject(new Error("Worker を使えません"));
    const id = ++seq;
    return new Promise((res, rej) => { pend.set(id, { res, rej }); ww.postMessage({ id, op, args }); });
  }
  /* 急がない仕事（見本棚や最初の画面の小さな見本）は、Worker に 1 つずつしか渡さない。
     紙面や書き出しの仕事は、その後ろに並ばずにすぐ渡す（待つのは急がない仕事 1 つ分だけ）。
     渡す前に要らなくなった（見本棚を閉じた）ものは、描かずに捨てる */
  const lowQ = [];
  let lowBusy = 0;
  function pump(){
    while(lowBusy < 1 && lowQ.length){
      const j = lowQ.shift();
      if(j.alive && !j.alive()){ j.rej(new Error("dropped")); continue; }
      lowBusy++;
      send(j.op, j.args).then(j.res, j.rej).finally(() => { lowBusy--; pump(); });
    }
  }
  function call(op, args, opt){
    if(!get()) return Promise.reject(new Error("Worker を使えません"));
    if(opt && opt.low) return new Promise((res, rej) => { lowQ.push({ op, args, res, rej, alive: opt.alive }); pump(); });
    return send(op, args);
  }
  Paper.setWorker(call);
  return { call, get available(){ return ok; } };
})();

export { PaperWorker };
