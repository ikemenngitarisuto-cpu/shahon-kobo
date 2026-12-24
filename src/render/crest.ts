/* 封蝋の彫り。黒い地に白で描く（白いほど高い）。大きさは n×n */
type G2 = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
export const CRESTS: [string, string][] = [["shield", "剣と盾"], ["crown", "王冠"], ["star", "星"], ["rose", "薔薇"], ["moon", "三日月"], ["key", "鍵"], ["tree", "樹"], ["letter", "文字"]];

function star(g: G2, x: number, y: number, r: number, inner = .42, n = 5){ g.beginPath(); for(let i = 0; i < n * 2; i++){ const rr = i % 2 ? r * inner : r, t = -Math.PI / 2 + i * Math.PI / n; g[i ? "lineTo" : "moveTo"](x + Math.cos(t) * rr, y + Math.sin(t) * rr); } g.closePath(); g.fill(); }
function crown(g: G2, x: number, y: number, s: number){ g.save(); g.translate(x, y); g.scale(s, s); g.beginPath(); g.moveTo(-27, 14); g.lineTo(-31, -10); g.lineTo(-15, 2); g.lineTo(0, -17); g.lineTo(15, 2); g.lineTo(31, -10); g.lineTo(27, 14); g.closePath(); g.fill(); g.fillRect(-27, 17, 54, 5); for(const [a, b] of [[-31, -13], [0, -21], [31, -13]] as const){ g.beginPath(); g.arc(a, b, 4, 0, TAU); g.fill(); } g.restore(); }
function laurel(g: G2, r: number, n = 7){ for(const sd of [-1, 1]) for(let k = 0; k < n; k++){ const t = Math.PI * .5 - sd * (.35 + k * .27); g.save(); g.translate(Math.cos(t) * r, Math.sin(t) * r * .96 + 2); g.rotate(t + sd * -1.05); g.beginPath(); g.ellipse(0, 0, 7.2, 2.7, 0, 0, TAU); g.fill(); g.restore(); } }

export function drawCrest(g: G2, n: number, id: string, legend: string, letter: string){
  g.save(); g.translate(n / 2, n / 2); g.scale(n / 200, n / 200);
  g.fillStyle = g.strokeStyle = "#fff"; g.lineJoin = g.lineCap = "round";
  // 銘（外まわり）。短いときは繰り返して輪を埋める
  const lg = (legend || "").trim();
  if(lg){
    const jp = /[\u3040-\u9fff]/.test(lg), fs = jp ? 13 : 14.5; g.font = (jp ? "700 " : "") + fs + "px " + (jp ? '"Yu Mincho","Noto Serif CJK JP","Noto Serif JP",serif' : 'Cinzel,"Trajan Pro","Palatino Linotype",Palatino,Georgia,serif'); g.textAlign = "center"; g.textBaseline = "middle";
    let unit = Array.from("✦ " + lg + " "); const wid = (c: string) => g.measureText(c).width + (jp ? 1.6 : 2.6), sum = (a: string[]) => a.reduce((p, c) => p + wid(c), 0), full = TAU * 79, one = sum(unit), rep = Math.max(1, Math.round(full / one)); const chars: string[] = []; for(let i = 0; i < rep; i++) chars.push(...unit);
    const tot = sum(chars), sq = Math.min(1, full / tot); let acc = 0; for(const c of chars){ const w = wid(c), th = -Math.PI / 2 + (acc + w / 2) / tot * TAU; acc += w; g.save(); g.rotate(th + Math.PI / 2); g.translate(0, -79); g.scale(sq, 1); g.fillText(c, 0, 0); g.restore(); }
  }
  switch(id){
    case "crown": crown(g, 0, 2, 1.18); laurel(g, 51); break;
    case "star": star(g, 0, 2, 44, .40, 5); g.lineWidth = 2.4; g.beginPath(); g.arc(0, 0, 55, 0, TAU); g.stroke(); break;
    case "rose": {
      g.lineWidth = 3.6; for(let k = 0; k < 5; k++){ const a = -Math.PI / 2 + k * TAU / 5; g.save(); g.rotate(a); g.beginPath(); g.moveTo(9, 0); g.bezierCurveTo(16, -24, 46, -24, 48, 0); g.bezierCurveTo(46, 24, 16, 24, 9, 0); g.stroke(); g.beginPath(); g.moveTo(24, 0); g.lineTo(38, 0); g.stroke(); g.restore(); g.save(); g.rotate(a + TAU / 10); g.beginPath(); g.moveTo(40, 0); g.quadraticCurveTo(50, -7, 57, 0); g.quadraticCurveTo(50, 7, 40, 0); g.fill(); g.restore(); }
      g.beginPath(); g.arc(0, 0, 8.5, 0, TAU); g.fill(); break; }
    case "moon": g.beginPath(); g.arc(-3, 0, 42, .62, TAU - .62); g.bezierCurveTo(4, -30, 4, 30, Math.cos(.62) * 42 - 3, Math.sin(.62) * 42); g.fill(); star(g, 22, -2, 12); star(g, 34, -26, 5.5); star(g, 34, 22, 5.5); break;
    case "key": g.lineWidth = 6; g.beginPath(); g.arc(0, -26, 15, 0, TAU); g.stroke(); g.beginPath(); g.moveTo(0, -11); g.lineTo(0, 46); g.stroke(); g.lineWidth = 5.4; g.beginPath(); g.moveTo(2, 28); g.lineTo(17, 28); g.moveTo(2, 42); g.lineTo(20, 42); g.stroke(); laurel(g, 54, 5); break;
    case "tree": g.lineWidth = 5; g.beginPath(); g.moveTo(0, 48); g.lineTo(0, -4); g.stroke(); g.lineWidth = 3.4; for(const [x, y, r] of [[-22, -8, 26], [22, -8, 26], [-13, -28, 20], [13, -28, 20], [0, -42, 14]] as const){ g.beginPath(); g.moveTo(0, y + 26); g.quadraticCurveTo(x * .5, y + 12, x, y); g.stroke(); for(let k = 0; k < 5; k++){ const a = k / 5 * TAU; g.beginPath(); g.ellipse(x + Math.cos(a) * r * .42, y + Math.sin(a) * r * .42, 6.2, 3.8, a, 0, TAU); g.fill(); } } g.lineWidth = 3.6; g.beginPath(); g.moveTo(-26, 50); g.quadraticCurveTo(0, 40, 26, 50); g.stroke(); break;
    case "letter": { const t = Array.from(letter || "G").slice(0, 2).join(""), jp = /[\u3040-\u9fff]/.test(t); let fs = jp ? 78 : 92; g.textAlign = "center"; g.textBaseline = "alphabetic"; const font = () => { g.font = "700 " + fs + "px " + (jp ? '"Yu Mincho","Noto Serif CJK JP","Noto Serif JP",serif' : 'Cinzel,"Palatino Linotype",Palatino,Georgia,serif'); }; font(); const m0 = g.measureText(t).width; if(m0 > 88){ fs *= 88 / m0; font(); } const m = g.measureText(t); g.fillText(t, (m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2, (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2); break; }
    default: {   // 剣と盾、冠、月桂
      g.lineWidth = 3.4; g.beginPath(); g.moveTo(-25, -22); g.lineTo(25, -22); g.lineTo(25, 6); g.bezierCurveTo(25, 30, 10, 42, 0, 48); g.bezierCurveTo(-10, 42, -25, 30, -25, 6); g.closePath(); g.stroke();
      g.lineWidth = 4.2; g.beginPath(); g.moveTo(0, -13); g.lineTo(0, 34); g.stroke(); g.lineWidth = 3.6; g.beginPath(); g.moveTo(-11, 14); g.lineTo(11, 14); g.stroke(); g.beginPath(); g.arc(0, 36, 3.2, 0, TAU); g.fill(); star(g, -13, 0, 5.6); star(g, 13, 0, 5.6);
      g.beginPath(); g.moveTo(-27, -30); g.lineTo(-31, -52); g.lineTo(-15, -41); g.lineTo(0, -58); g.lineTo(15, -41); g.lineTo(31, -52); g.lineTo(27, -30); g.closePath(); g.fill(); for(const [x, y] of [[-31, -54], [0, -61], [31, -54]] as const){ g.beginPath(); g.arc(x, y, 4, 0, TAU); g.fill(); } laurel(g, 50); }
  }
  g.restore();
}
