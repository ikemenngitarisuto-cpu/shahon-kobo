import "./worker_prelude.js";
import "../parts/paper_more.js";
import "../parts/paper_royal.js";
import { Paper } from "../parts/paper.js";
/* =========================================================
   紙を描く Worker：画面の操作を止めずに、紙・擦れ・丁ごとの演出の絵を作る
   受け取り：{ id, op, args }　返し：{ id, blob } か { id, error }
   同じ設定・大きさ・種・丁の通り番号なら、いつ描いても同じ絵になる
========================================================= */
self.onmessage = async e => {
  const { id, op, args } = e.data || {};
  try{
    let c = null, type = "image/webp", q = .9;
    if(op === "paper"){
      const [R, W, H, k, seed, v, geo, ty, qq] = args;
      c = Paper.render(R, W, H, k, seed, v, geo);
      if(ty) type = ty; if(qq) q = qq;
    } else if(op === "wear"){
      const [W, H, seed] = args;
      c = Paper.wearCanvas(W, H, seed); type = "image/jpeg"; q = .85;
    } else if(op === "prog"){
      const [kind, W, H, seed, v] = args;
      c = Paper.progCanvas(kind, W, H, seed, v);
    } else if(op === "ping"){
      self.postMessage({ id, ok: true }); return;
    } else throw new Error("知らない仕事：" + op);
    const blob = await c.convertToBlob({ type, quality: q });
    self.postMessage({ id, blob });
  }catch(err){
    self.postMessage({ id, error: String((err && err.message) || err) });
  }
};
