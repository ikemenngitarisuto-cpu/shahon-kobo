/* =========================================================
   紙の部品の台帳
   v3.2 の紙は約 80 項目が 1 つの袋（平らな recipe）に並んでいた。v4 では
     base（素地）・patterns（地模様、重ねられる）・damages（傷み）・watermark（透かし）
   の 4 つに分けて持つ。描く計算は平らな recipe のままなので、ここで行き来する。
   objects は「置きもの」になった項目（紙には描かないが、乱数の進みを v3.2 と揃えるために残す）。
========================================================= */
const PaperParts = (() => {
  const BASE = [["base", "color"], ["tint", "tint"], ["mottle", "mottle"], ["grain", "grain"], ["fibers", "fibers"], ["laid", "laid"],
    ["gloss", "gloss"], ["edge", "edge"], ["wear", "wear"], ["mono", "mono"]];
  /* id：{ label 名前, group 棚の分類, color 色の項目, more ほかの項目 } */
  const PATTERN = {
    kozo: { label: "楮の繊維", group: "繊維" }, papyrus: { label: "パピルスの繊維", group: "繊維" }, silk: { label: "絹の目", group: "繊維" },
    leather: { label: "革", group: "素材" }, metal: { label: "金属板", group: "素材", more: ["rivets"] }, stone: { label: "石", group: "素材" },
    clay: { label: "粘土板", group: "素材" }, waxTab: { label: "蝋板", group: "素材" }, bark: { label: "樹皮", group: "素材", color: "barkC" },
    palm: { label: "椰子の葉", group: "素材", more: ["holes", "holeX", "cordC"] }, scales: { label: "鱗", group: "素材", color: "scaleC", more: ["scaleInner", "scaleSize"] },
    woodRim: { label: "木の枠", group: "素材", color: "woodC", more: ["woodHoles"] },
    veins: { label: "葉脈", group: "植物" }, leaf: { label: "葉の筋", group: "植物" }, petals: { label: "花びら", group: "植物", color: "petalC" },
    pressed: { label: "押し花", group: "植物" }, seaweed: { label: "海藻", group: "植物", color: "weedC" },
    grid: { label: "方眼", group: "罫", color: "gridC", more: ["gridStep"] }, ruled: { label: "罫線", group: "罫", color: "ruledC", more: ["ruledStyle"] },
    ledger: { label: "帳簿の罫", group: "罫", color: "ledgerC" }, guilloche: { label: "地紋", group: "罫", color: "guiC" },
    wedges: { label: "楔形の刻み", group: "罫" },
    stars: { label: "星", group: "空" }, nebula: { label: "星雲", group: "空", color: "nebulaC" }, frost: { label: "霜", group: "空" },
    ripples: { label: "波紋", group: "空", color: "rippleC" },
    speckle: { label: "金の砂子", group: "箔", color: "speckleC" }, flakes: { label: "箔の散らし", group: "箔", color: "speckleC" },
    kasumi: { label: "すやり霞", group: "箔", color: "kasumiC", more: ["kasumiY"] },
    ghost: { label: "裏写り", group: "写り", color: "ghostC" }, palimpsest: { label: "消し跡の写本", group: "写り", color: "palimC", more: ["palimRot"] }
  };
  const DAMAGE = {
    burn: { label: "焼け", group: "焼け", color: "burnC" }, scorch: { label: "焦げ", group: "焼け" }, sunfade: { label: "日焼け", group: "焼け" },
    soot: { label: "煤", group: "焼け" },
    fox: { label: "狐色の染み", group: "染み", color: "foxC" }, stains: { label: "汚れ", group: "染み", color: "stainC" },
    mildew: { label: "黴", group: "染み" }, raindrops: { label: "雨の跡", group: "染み", color: "rainC" }, moss: { label: "苔", group: "染み" },
    creases: { label: "折れ皺", group: "折れ" }, trifold: { label: "三つ折りの跡", group: "折れ" }, wrinkles: { label: "皺", group: "折れ" },
    cracks: { label: "ひび", group: "折れ", color: "crackC", more: ["crackGlow"] },
    wormholes: { label: "虫食い", group: "穴" }, nail: { label: "釘穴", group: "穴" },
    cobweb: { label: "蜘蛛の巣", group: "穴" }, patches: { label: "継ぎ当て", group: "穴", color: "patchC", more: ["threadC"] }
  };
  /* 置きものになった項目（紙の袋に残すのは、乱数の進みを揃えるためだけ） */
  const OBJECT = { stamps: [], waxseal: ["waxSize", "waxAt", "waxY", "ribbon"], emboss: ["embossAt", "embossMid", "embossSize", "embossText", "embossY"],
    revenue: ["revenueC", "revenueVal"], clip: [], staple: [], binder: ["binderCord", "binderX"], pins: [], tape: ["tapeC"] };

  function owned(table, id){ const d = table[id]; return [d.color, ...(d.more || [])].filter(Boolean); }
  /* 平らな recipe → 4 つの組 */
  function toGroups(R){
    R = R || {};
    const used = new Set(), out = { base: {}, patterns: [], damages: [], watermark: null, objects: {}, etc: {} };
    for(const [k, n] of BASE) if(R[k] !== undefined){ out.base[n] = R[k]; used.add(k); }
    for(const [table, list] of [[PATTERN, out.patterns], [DAMAGE, out.damages]]){
      for(const id of Object.keys(table)){
        if(R[id] === undefined) continue;
        const e = { id, amount: R[id] }; used.add(id);
        const d = table[id];
        if(d.color && R[d.color] !== undefined){ e.color = R[d.color]; used.add(d.color); }
        for(const m of d.more || []) if(R[m] !== undefined){ (e.params || (e.params = {}))[m] = R[m]; used.add(m); }
        list.push(e);
      }
    }
    if(R.watermark !== undefined){ out.watermark = { id: R.watermark }; used.add("watermark"); }
    for(const id of Object.keys(OBJECT)){
      if(R[id] !== undefined){ out.objects[id] = R[id]; used.add(id); }
      for(const m of OBJECT[id]) if(R[m] !== undefined && !used.has(m)){ out.objects[m] = R[m]; used.add(m); }
    }
    for(const k of Object.keys(R)) if(!used.has(k)) out.etc[k] = R[k];
    for(const k of ["objects", "etc"]) if(!Object.keys(out[k]).length) delete out[k];
    return out;
  }
  /* 4 つの組 → 平らな recipe（描く計算が読む形） */
  function fromGroups(G){
    if(!G || typeof G !== "object") return {};
    if(!G.base && !G.patterns && !G.damages) return Object.assign({}, G);       // すでに平らなとき
    const R = {};
    for(const [k, n] of BASE) if(G.base && G.base[n] !== undefined) R[k] = G.base[n];
    for(const e of [...(G.patterns || []), ...(G.damages || [])]){
      if(!e || !e.id) continue;
      R[e.id] = e.amount === undefined ? 1 : e.amount;
      const d = PATTERN[e.id] || DAMAGE[e.id];
      if(d && d.color && e.color !== undefined) R[d.color] = e.color;
      if(e.params) Object.assign(R, e.params);
    }
    if(G.watermark && G.watermark.id !== undefined) R.watermark = G.watermark.id;
    Object.assign(R, G.objects || {}, G.etc || {});
    return R;
  }
  /* 棚と説明書のための一覧 */
  function entries(kind){
    const table = kind === "damage" ? DAMAGE : PATTERN;
    return Object.keys(table).map(id => Object.assign({ id, kind }, table[id]));
  }
  return { toGroups, fromGroups, entries, PATTERN, DAMAGE, OBJECT, BASE };
})();

export { PaperParts };
