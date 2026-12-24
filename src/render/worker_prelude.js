/* Worker の前置き */

/* Worker の画布は CPU で描く（willReadFrequently）。紙の計算は画素を何度も読み書きするので、
   GPU で描くと読み戻しのたびに GPU を占め、画面側の描画（打鍵の表示）まで待たされるため */
if(typeof OffscreenCanvas !== "undefined"){
  const gc = OffscreenCanvas.prototype.getContext;
  OffscreenCanvas.prototype.getContext = function(type, opt){
    if(type === "2d") opt = Object.assign({ willReadFrequently: true }, opt || {});
    return gc.call(this, type, opt);
  };
}
