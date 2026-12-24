/* =========================================================
   字体と装丁
========================================================= */
import { late } from "../base/late.js";
import { isDark, lum, mix, rgbHex } from "../base/util.js";

const JP_TAIL = '"Yu Mincho","游明朝","YuMincho","Hiragino Mincho ProN","BIZ UDMincho","Noto Serif JP","Noto Serif CJK JP",serif';
const GO_TAIL = '"Yu Gothic","游ゴシック","YuGothic","Hiragino Sans","Noto Sans JP","Noto Sans CJK JP",sans-serif';
const LT_TAIL = '"Palatino Linotype","Book Antiqua",Palatino,Georgia,' + JP_TAIL;
const jp = (...f) => f.map(x => '"' + x + '"').join(",") + "," + JP_TAIL;
const lt = (...f) => f.map(x => '"' + x + '"').join(",") + "," + LT_TAIL;

const F = {
  yu:       JP_TAIL,
  latemin:  jp("GenEiLateMinN_v2", "源暎ラテミン v2", "源暎ラテミン", "Shippori Mincho"),
  antique:  jp("GenEiAntiqueNv5", "源暎アンチック", "Zen Antique"),
  genkai:   jp("GenkaiMincho", "源界明朝", "Shippori Mincho B1"),
  shippori: jp("Shippori Mincho", "しっぽり明朝"),
  shipB1:   jp("Shippori Mincho B1", "Shippori Mincho"),
  soukou:   jp("SoukouMincho", "装甲明朝", "Shippori Mincho B1"),
  ten:      jp("Ten Mincho", "貂明朝", "Zen Old Mincho"),
  tsukushi: jp("筑紫Aオールド明朝", "FOT-TsukuAOldMin Pr6N", "Shippori Mincho B1"),
  zenold:   jp("Zen Old Mincho", "Shippori Mincho"),
  zenant:   jp("Zen Antique", "Zen Antique Soft", "GenEiAntiqueNv5"),
  kaisei:   jp("Kaisei Tokumin", "Kaisei Opti", "Shippori Mincho B1"),
  kaiopti:  jp("Kaisei Opti", "Kaisei Tokumin", "Zen Old Mincho"),
  yuji:     jp("Yuji Syuku", "Yuji Boku", "Shippori Mincho"),
  klee:     jp("Klee One", "Zen Kurenaido", "Shippori Mincho"),
  hina:     jp("Hina Mincho", "Zen Old Mincho"),
  dela:     '"Dela Gothic One","Zen Antique",' + GO_TAIL,
  // 欧文
  fell:     lt("IM FELL English", "IM FELL DW Pica"),
  cinzel:   lt("Cinzel", "Trajan Pro"),
  cinzelD:  lt("Cinzel Decorative", "Cinzel"),
  fraktur:  lt("UnifrakturMaguntia", "UnifrakturCook", "Old English Text MT"),
  palatino: LT_TAIL,
  garamond: lt("EB Garamond", "Garamond", "Adobe Garamond Pro"),
  uncial:   lt("Uncial Antiqua", "Cinzel"),
  almendra: lt("Almendra", "IM FELL English"),
  rye:      lt("Rye", "Pirata One"),
  grenze:   lt("Grenze Gotisch", "UnifrakturMaguntia"),
  cormorant:lt("Cormorant Garamond", "Cormorant", "EB Garamond"),
  marcellus:lt("Marcellus SC", "Marcellus", "Cinzel"),
  playfair: lt("Playfair Display SC", "Playfair Display"),
  pirata:   lt("Pirata One", "UnifrakturMaguntia"),
  // 追補の和文
  kdecol:   jp("Kaisei Decol", "Kaisei Tokumin", "Shippori Mincho B1"),
  tegomin:  jp("New Tegomin", "Zen Old Mincho"),
  kurenaido:jp("Zen Kurenaido", "Klee One"),
  kiwi:     jp("Kiwi Maru", "Zen Maru Gothic", "Klee One"),
  yujiboku: jp("Yuji Boku", "Yuji Syuku", "Shippori Mincho B1"),
  shipant:  jp("Shippori Antique B1", "Shippori Antique", "Zen Antique"),
  bizmin:   jp("BIZ UDMincho", "BIZ UDMincho Medium", "BIZ UD明朝 Medium", "Zen Old Mincho"),
  stick:    '"Stick","Dela Gothic One",' + GO_TAIL,
  udgo:     '"BIZ UDGothic","BIZ UDゴシック",' + GO_TAIL,
  // 追補の欧文
  medieval: lt("MedievalSharp", "Almendra"),
  metamorph:lt("Metamorphous", "Cinzel Decorative"),
  pinyon:   lt("Pinyon Script", "Great Vibes", "Italianno"),
  poiret:   lt("Poiret One", "Josefin Sans"),
  elite:    '"Special Elite","Courier Prime","Courier New",Courier,' + JP_TAIL,
  oldstd:   lt("Old Standard TT", "Playfair Display"),
  marcell:  lt("Marcellus", "Marcellus SC", "Cinzel"),
  fondamento: lt("Fondamento", "IM FELL English"),
  techsans: '"Bahnschrift","DIN Alternate","Arial Narrow",' + GO_TAIL
};
/* 字体の出どころ（見本棚と説明書で案内する） */
const FONT_INFO = {
  "GenEiLateMinN_v2": ["源暎ラテミン", "無料・源暎フォント"],
  "GenEiAntiqueNv5": ["源暎アンチック", "無料・源暎フォント"],
  "GenkaiMincho": ["源界明朝", "無料・フリーフォント"],
  "Shippori Mincho": ["しっぽり明朝", "無料・Google Fonts"],
  "Shippori Mincho B1": ["しっぽり明朝 B1", "無料・Google Fonts"],
  "SoukouMincho": ["装甲明朝", "無料・フリーフォント"],
  "Ten Mincho": ["貂明朝", "Adobe Fonts"],
  "筑紫Aオールド明朝": ["筑紫Aオールド明朝", "有償・フォントワークス"],
  "Zen Old Mincho": ["Zen Old Mincho", "無料・Google Fonts"],
  "Zen Antique": ["Zen Antique", "無料・Google Fonts"],
  "Kaisei Tokumin": ["解星 特ミン", "無料・Google Fonts"],
  "Kaisei Opti": ["解星 オプティ", "無料・Google Fonts"],
  "Yuji Syuku": ["佑字 肅", "無料・Google Fonts"],
  "Klee One": ["クレー One", "無料・Google Fonts"],
  "Hina Mincho": ["ひな明朝", "無料・Google Fonts"],
  "Dela Gothic One": ["デラゴシック", "無料・Google Fonts"],
  "IM FELL English": ["IM FELL English", "無料・Google Fonts"],
  "Cinzel": ["Cinzel", "無料・Google Fonts"],
  "Cinzel Decorative": ["Cinzel Decorative", "無料・Google Fonts"],
  "UnifrakturMaguntia": ["UnifrakturMaguntia", "無料・Google Fonts"],
  "EB Garamond": ["EB Garamond", "無料・Google Fonts"],
  "Uncial Antiqua": ["Uncial Antiqua", "無料・Google Fonts"],
  "Almendra": ["Almendra", "無料・Google Fonts"],
  "Rye": ["Rye", "無料・Google Fonts"],
  "Grenze Gotisch": ["Grenze Gotisch", "無料・Google Fonts"],
  "Cormorant Garamond": ["Cormorant Garamond", "無料・Google Fonts"],
  "Marcellus SC": ["Marcellus SC", "無料・Google Fonts"],
  "Playfair Display SC": ["Playfair Display SC", "無料・Google Fonts"],
  "Pirata One": ["Pirata One", "無料・Google Fonts"],
  "Kaisei Decol": ["解星 デコール", "無料・Google Fonts"],
  "New Tegomin": ["ニューテゴミン", "無料・Google Fonts"],
  "Zen Kurenaido": ["Zen 紅道", "無料・Google Fonts"],
  "Kiwi Maru": ["キウイ丸", "無料・Google Fonts"],
  "Yuji Boku": ["佑字 朴", "無料・Google Fonts"],
  "Shippori Antique B1": ["しっぽりアンチック B1", "無料・Google Fonts"],
  "BIZ UDMincho": ["BIZ UD明朝", "Windows 標準／無料・Google Fonts"],
  "BIZ UDGothic": ["BIZ UDゴシック", "Windows 標準／無料・Google Fonts"],
  "Stick": ["ステッキ", "無料・Google Fonts"],
  "MedievalSharp": ["MedievalSharp", "無料・Google Fonts"],
  "Metamorphous": ["Metamorphous", "無料・Google Fonts"],
  "Pinyon Script": ["Pinyon Script（花文字）", "無料・Google Fonts"],
  "Poiret One": ["Poiret One", "無料・Google Fonts"],
  "Special Elite": ["Special Elite（タイプライター）", "無料・Google Fonts"],
  "Old Standard TT": ["Old Standard TT", "無料・Google Fonts"],
  "Marcellus": ["Marcellus", "無料・Google Fonts"],
  "Fondamento": ["Fondamento", "無料・Google Fonts"],
  "Bahnschrift": ["Bahnschrift", "Windows 標準"],
  "Yu Mincho": ["游明朝", "Windows 標準"],
  "Palatino Linotype": ["Palatino Linotype", "Windows 標準"]
};
/* 字体の選択肢（パネル） */
const FONT_CHOICES_JP = [
  ["游明朝（標準）", F.yu], ["源暎ラテミン", F.latemin], ["源暎アンチック", F.antique], ["源界明朝", F.genkai],
  ["しっぽり明朝", F.shippori], ["しっぽり明朝 B1", F.shipB1], ["装甲明朝", F.soukou], ["貂明朝", F.ten],
  ["筑紫Aオールド明朝", F.tsukushi], ["Zen Old Mincho", F.zenold], ["Zen Antique", F.zenant],
  ["解星 特ミン", F.kaisei], ["解星 オプティ", F.kaiopti], ["佑字 肅（筆）", F.yuji], ["クレー（手書き）", F.klee],
  ["ひな明朝", F.hina], ["デラゴシック（太）", F.dela],
  ["解星 デコール", F.kdecol], ["ニューテゴミン（古い活字）", F.tegomin], ["Zen 紅道（筆ペン）", F.kurenaido], ["キウイ丸", F.kiwi],
  ["佑字 朴（太い筆）", F.yujiboku], ["しっぽりアンチック B1", F.shipant], ["BIZ UD明朝", F.bizmin], ["BIZ UDゴシック", F.udgo], ["ステッキ（棒の字）", F.stick]
];
const FONT_CHOICES_LT = [
  ["Palatino（標準）", F.palatino], ["IM FELL English", F.fell], ["Cinzel", F.cinzel], ["Cinzel Decorative", F.cinzelD],
  ["Fraktur（ひげ文字）", F.fraktur], ["EB Garamond", F.garamond], ["Uncial Antiqua", F.uncial], ["Almendra", F.almendra],
  ["Rye（西部）", F.rye], ["Grenze Gotisch", F.grenze], ["Cormorant Garamond", F.cormorant], ["Marcellus SC", F.marcellus],
  ["Playfair Display SC", F.playfair], ["Pirata One", F.pirata],
  ["MedievalSharp", F.medieval], ["Metamorphous", F.metamorph], ["Pinyon Script（花文字）", F.pinyon], ["Poiret One（デコ）", F.poiret],
  ["Special Elite（タイプライター）", F.elite], ["Old Standard TT", F.oldstd], ["Marcellus", F.marcell], ["Fondamento", F.fondamento], ["Bahnschrift（製図）", F.techsans]
];

/* ---------------------------------------------------------
   原稿の設定（保存される）
--------------------------------------------------------- */
const PAGE_SIZES = [
  ["a5", "A5 縦", 620, 877], ["b6", "B6 縦", 580, 825], ["46", "四六判", 560, 829], ["bunko", "文庫", 520, 740],
  ["shinsho", "新書", 500, 884], ["pocket", "手帳", 470, 720], ["card", "札（カード）", 480, 800],
  ["square", "正方形", 780, 780], ["a5l", "A5 横", 877, 620], ["wide", "横長（巻物）", 1040, 620]
];
const DEF = {
  w: 620, h: 877, size: "a5", dir: "h", bind: "left",
  mx: 64, mt: 64, mb: 72, cols: 1, colgap: 1.8, colrule: false, gap: 44,
  jp: F.latemin, lt: F.fell, fh: "", fs: 17, lh: 2.05, ls: .04, pgap: .35, indent: true,
  ink: "#3a2c1c", rubric: "#7a2b22", accent: "#8a6b3a", frameC: "#8a6b3a", halo: "",
  inkfx: "bleed", hdfx: "", glow: "#b48cff",
  paper: {},
  frame: "double", dropcap: "plain", h1s: "center", h2s: "", h2mark: "❦", divider: "floral", bullet: "◆",
  folio: "roman", folioDeco: "plain", folioPos: "bc", folioStart: 1, folioSkip: 0, runhead: "none", gutter: .35,
  age: 1, prog: null, way: "",
  theme: "parchment", seed: 20240611, title: "",
  // v4：頭書き・脚・枠を出す丁、余白の自動（v3.2 の原稿では切る）
  head: null, foot: null, framePages: "all", autoInset: true
};
const S = JSON.parse(JSON.stringify(DEF));

const TYPE_KEYS = ["jp", "lt", "fh", "fs", "lh", "ls", "pgap", "mx", "mt", "mb", "cols", "colgap", "colrule", "indent"];
const LOOK_KEYS = ["paper", "ink", "rubric", "accent", "frameC", "halo", "inkfx", "hdfx", "glow", "frame", "dropcap", "h1s", "h2s",
  "h2mark", "divider", "bullet", "folio", "folioDeco", "folioPos", "runhead", "gutter", "age", "prog", "way"];

/* ---------------------------------------------------------
   装丁（ここに 25 種、02b に 48 種）
--------------------------------------------------------- */
const GROUPS = [
  ["west", "西方の写本", "羊皮紙と修道院、王の文書。"],
  ["arcane", "魔導と秘儀", "禁じられた書、光る文字、星と血。"],
  ["east", "東方の書", "経巻、和紙、紺紙金泥。"],
  ["travel", "旅と記録", "手帳、航海日誌、地図、手配書。"],
  ["print", "印刷の時代", "活版の古書、教本、新聞。"],
  ["decay", "朽ちた書", "焼け、黴び、砂にさらされた書。"],
  ["folk", "異種族の書", "エルフ、氷の民、ドワーフ。"],
  ["mine", "登録した装い", "自分で整えた装丁を残しておけます。"]
];
const T = (id, group, name, note, look, type) => ({ id, group, name, note, look, type });
const THEMES = [
  /* ---- 西方の写本 ---- */
  T("parchment", "west", "古い羊皮紙", "手写しの写本。焼けた縁と朱の見出し。いちばん基本の装丁です。",
    { paper: { base: "#e7dab9", tint: "#c9ad7c", mottle: .45, grain: .35, fibers: .22, veins: .22, burn: .55, burnC: "#6b4a1e", fox: .5, stains: .1, creases: .08, edge: "deckle", wear: .10 },
      ink: "#3a2c1c", rubric: "#7a2b22", accent: "#8a6b3a", frameC: "#8a6b3a", inkfx: "bleed", frame: "double",
      dropcap: "plain", h1s: "center", h2mark: "❦", divider: "floral", folio: "roman", folioDeco: "plain", folioPos: "bc", gutter: .35 },
    { jp: F.latemin, lt: F.fell, fh: "", fs: 17, lh: 2.05, ls: .04, mx: 64, mt: 64, mb: 72, cols: 1 }),
  T("illuminated", "west", "修道院の彩飾写本", "上質な仔牛皮紙に金の飾り枠。余白を広く取った荘重な組み。",
    { paper: { base: "#f3ead2", tint: "#dcc79c", mottle: .3, grain: .22, fibers: .14, veins: .16, burn: .28, burnC: "#8a6a3a", fox: .16, edge: "clean", wear: .05 },
      ink: "#33291c", rubric: "#9c2b1f", accent: "#b08a35", frameC: "#b08a35", inkfx: "bleed", hdfx: "gold", frame: "gilded",
      dropcap: "gilded", h1s: "rules", h2mark: "✠", divider: "floral", folio: "roman", folioDeco: "dots", gutter: .25 },
    { jp: F.tsukushi, lt: F.cinzel, fh: "", fs: 17.5, lh: 2.2, ls: .06, mx: 84, mt: 82, mb: 96, cols: 1 }),
  T("royal", "west", "王国の勅書", "簀の目の厚紙に紋章の透かし。唐草の四隅と王冠の頭飾り。",
    { paper: { base: "#efe2c2", tint: "#d6c08f", mottle: .3, grain: .25, laid: .45, burn: .32, burnC: "#7a5a2a", fox: .14, watermark: "crest", edge: "deckle", wear: .04 },
      ink: "#2a2118", rubric: "#6b1f1a", accent: "#a8832e", frameC: "#8c6a2a", inkfx: "bleed", frame: "ornate",
      dropcap: "ornate", h1s: "banner", h2mark: "⚜", divider: "fleur", folio: "roman", folioDeco: "brackets", gutter: .2 },
    { jp: F.shipB1, lt: F.cinzelD, fh: lt("Cinzel", "Shippori Mincho B1"), fs: 17, lh: 2.15, ls: .08, mx: 80, mt: 88, mb: 90, cols: 1 }),
  T("scripture", "west", "聖典", "薄い聖書紙に二段組。朱の章題と柱、細い段間罫。",
    { paper: { base: "#f1e8d3", tint: "#e0d0ab", mottle: .18, grain: .16, fibers: .08, ghost: .8, burn: .3, burnC: "#8c6d3f", fox: .12, edge: "clean", gloss: .2, wear: .03 },
      ink: "#221c15", rubric: "#a02a1e", accent: "#a02a1e", frameC: "#7b5e34", inkfx: "", frame: "rule",
      dropcap: "boxed", h1s: "rules", h2s: "rubric", h2mark: "", divider: "linedot", folio: "arabic", folioPos: "to", runhead: "chapter", gutter: .3 },
    { jp: F.ten, lt: F.garamond, fh: "", fs: 14.5, lh: 1.82, ls: .02, pgap: .15, mx: 54, mt: 70, mb: 58, cols: 2, colgap: 1.6, colrule: true }),

  /* ---- 魔導と秘儀 ---- */
  T("forbidden", "arcane", "黒革の禁書", "黒くなめした頁に褪せた金の文字。太い枠と中抜きの頭文字。",
    { paper: { base: "#241d1a", tint: "#0f0b09", mottle: .5, grain: .4, leather: .5, burn: .7, burnC: "#000000", fox: .25, foxC: "#000000", edge: "rounded", wear: .06 },
      ink: "#dcc89c", rubric: "#c9745a", accent: "#a98c4e", frameC: "#a98c4e", halo: "rgba(0,0,0,.6)", inkfx: "gold", hdfx: "gold", frame: "thick",
      dropcap: "outline", h1s: "rules", h2mark: "✧", divider: "stars", folio: "roman", folioDeco: "dashes", gutter: .5 },
    { jp: F.soukou, lt: F.fraktur, fh: "", fs: 18, lh: 2.15, ls: .08, mx: 70, mt: 72, mb: 80, cols: 1 }),
  T("violet", "arcane", "紫燐の魔導書", "闇色の紙に淡く光る文字。縁をめぐるルーンと燐光の粒。",
    { paper: { base: "#1f1831", tint: "#0b0816", mottle: .55, grain: .28, speckle: .3, speckleC: "#b99cff", stars: .18, nebula: .9, nebulaC: "#8a5cff,#ff6ad5,#4a6dff", burn: .6, burnC: "#05030a", edge: "clean", wear: .05 },
      ink: "#ddd2ff", rubric: "#ffa6e4", accent: "#a88bff", frameC: "#8f76e6", glow: "#9d78ff", halo: "rgba(157,120,255,.35)", inkfx: "glow", hdfx: "glow", frame: "runes",
      dropcap: "glow", h1s: "center", h2mark: "✦", divider: "runes", folio: "roman", folioDeco: "stars", gutter: .3 },
    { jp: F.kaisei, lt: F.cinzelD, fh: "", fs: 17, lh: 2.2, ls: .1, mx: 76, mt: 80, mb: 86, cols: 1 }),
  T("alchemist", "arcane", "錬金術師の手記", "方眼の薄い写しに、しみと焦げ。詰めて書き込まれた私記。",
    { paper: { base: "#e3d2a6", tint: "#c2a36a", mottle: .5, grain: .5, fibers: .28, grid: .13, gridC: "#8a6a3a", burn: .6, burnC: "#6a4718", fox: .8, stains: .55, stainC: "#6a4a20", creases: .22, edge: "deckle", wear: .16 },
      ink: "#402c18", rubric: "#7d3b18", accent: "#7a5c30", frameC: "#7a5c30", inkfx: "heavy", frame: "rule",
      dropcap: "none", h1s: "left", h2mark: "◆", divider: "linedot", folio: "arabic", folioPos: "bo", gutter: .35 },
    { jp: F.genkai, lt: F.fell, fh: "", fs: 15, lh: 1.85, ls: .02, mx: 42, mt: 46, mb: 52, cols: 1 }),
  T("starchart", "arcane", "星図の書", "夜空の紙に星々と天の格子。目盛りの枠と金の見出し。",
    { paper: { base: "#18233a", tint: "#08101f", mottle: .45, grain: .24, stars: .75, nebula: .6, nebulaC: "#3a6aff,#7a4cff,#1fb8ff", speckle: .18, speckleC: "#e9d9a4", grid: .1, gridC: "#6f86b8", burn: .5, burnC: "#02050c", edge: "clean", wear: .04 },
      ink: "#ece3c8", rubric: "#e8c46a", accent: "#d9b35c", frameC: "#c8a458", glow: "#ffe6a0", halo: "rgba(0,0,0,.5)", inkfx: "", hdfx: "gold", frame: "stars",
      dropcap: "gilded", h1s: "center", h2mark: "✶", divider: "stars", folio: "roman", folioDeco: "stars", gutter: .25 },
    { jp: F.zenold, lt: F.cinzel, fh: "", fs: 16.5, lh: 2.15, ls: .08, mx: 76, mt: 80, mb: 86, cols: 1 }),
  T("bloodpact", "arcane", "血の契約書", "裂けた獣皮紙に赤黒い染み。茨の枠と、署名のための余白。",
    { paper: { base: "#e6d5b7", tint: "#c2a37a", mottle: .35, grain: .3, veins: .2, burn: .45, burnC: "#5a2414", fox: .32, foxC: "#7a2e1c", stains: .5, stainC: "#7b1a12", edge: "torn", wear: .08 },
      ink: "#3b1410", rubric: "#8e1414", accent: "#6e1010", frameC: "#7a1a14", halo: "rgba(110,16,16,.3)", inkfx: "heavy", frame: "thorn",
      dropcap: "boxed", h1s: "banner", h2mark: "†", divider: "thorn", folio: "roman", folioDeco: "dashes", gutter: .3 },
    { jp: F.genkai, lt: F.grenze, fh: "", fs: 17, lh: 2.1, ls: .06, mx: 68, mt: 72, mb: 78, cols: 1 }),

  /* ---- 東方の書 ---- */
  T("sutra", "east", "東方の経巻", "淡い生成りの紙に太い四周単辺。漢数字の丁付。",
    { paper: { base: "#ece0c6", tint: "#d3bd90", mottle: .3, grain: .26, fibers: .2, kozo: .2, burn: .34, burnC: "#7a6134", fox: .26, edge: "clean", wear: .08 },
      ink: "#2b2419", rubric: "#8c3a22", accent: "#6f5a34", frameC: "#6f5a34", inkfx: "sumi", frame: "thick",
      dropcap: "none", h1s: "center", h2mark: "〇 ", divider: "diamond", folio: "kanji", gutter: .25 },
    { jp: F.shippori, lt: F.palatino, fh: "", fs: 17, lh: 2.35, ls: .1, mx: 72, mt: 74, mb: 80, cols: 1 }),
  T("washi", "east", "和紙の古文書", "楮の繊維が浮く和紙に墨の筆致。四周双辺と朱の見出し。",
    { paper: { base: "#efe6d0", tint: "#d7c9a8", mottle: .2, grain: .18, kozo: .8, fibers: .3, burn: .22, burnC: "#8a744a", fox: .2, creases: .28, edge: "deckle", wear: .05 },
      ink: "#1e1a16", rubric: "#b0352a", accent: "#8a3a2a", frameC: "#5a4a3a", inkfx: "sumi", frame: "band",
      dropcap: "none", h1s: "center", h2s: "rubric", h2mark: "◇ ", divider: "wave", folio: "kanji", folioDeco: "kakko", gutter: .2 },
    { jp: F.yuji, lt: F.palatino, fh: "", fs: 17, lh: 2.2, ls: .08, mx: 70, mt: 74, mb: 78, cols: 1 }),
  T("konshi", "east", "紺紙金泥", "藍で染めた紙に金泥の文字。金の砂子がきらめく写経。",
    { paper: { base: "#1c2a4c", tint: "#0d1731", mottle: .5, grain: .3, fibers: .18, speckle: .32, flakes: .28, speckleC: "#d8b766", burn: .35, burnC: "#050a18", edge: "clean", wear: .04 },
      ink: "#d8b766", rubric: "#f0d68a", accent: "#d8b766", frameC: "#c9a54f", glow: "#f0d68a", halo: "rgba(0,0,0,.45)", inkfx: "gold", hdfx: "gold", frame: "double",
      dropcap: "none", h1s: "center", h2mark: "◆ ", divider: "diamond", folio: "kanji", gutter: .25 },
    { jp: F.shipB1, lt: F.cinzel, fh: "", fs: 17.5, lh: 2.3, ls: .12, mx: 74, mt: 78, mb: 84, cols: 1 }),

  /* ---- 旅と記録 ---- */
  T("adventurer", "travel", "冒険者の手帳", "罫線の入った革表紙の手帳。折れ跡と泥はね、青インクの走り書き。",
    { paper: { base: "#e9dab6", tint: "#cbb385", mottle: .35, grain: .35, ruled: .5, ruledC: "#6f8aa6", creases: .6, stains: .35, stainC: "#6b4a26", fox: .3, burn: .35, burnC: "#6a4a22", edge: "rounded", wear: .14 },
      ink: "#2c3a4a", rubric: "#8b3a2a", accent: "#6b5236", frameC: "#6b5236", halo: "rgba(40,60,90,.22)", inkfx: "bleed", frame: "none",
      dropcap: "none", h1s: "left", h2mark: "▸ ", divider: "linedot", folio: "arabic", folioPos: "bo", gutter: .3 },
    { jp: F.klee, lt: F.almendra, fh: "", fs: 16, lh: 2.0, ls: .03, pgap: 0, mx: 50, mt: 56, mb: 58, cols: 1 }),
  T("drowned", "travel", "水没した航海日誌", "潮に浸かった帳面。青みの染み、波打った紙、薄れた字。",
    { paper: { base: "#c8cfc2", tint: "#94a796", mottle: .6, grain: .44, burn: .6, burnC: "#3a4f44", fox: .9, foxC: "#46584a", stains: .6, stainC: "#3f5a55", mildew: .3, edge: "deckle", wear: .26 },
      ink: "rgba(52,74,74,.9)", rubric: "#6b7d63", accent: "#5a6b58", frameC: "#5a6b58", halo: "rgba(40,70,70,.3)", inkfx: "faded", frame: "rule",
      dropcap: "plain", h1s: "center", h2mark: "∿ ", divider: "wave", folio: "arabic", gutter: .3 },
    { jp: F.antique, lt: F.palatino, fh: "", fs: 16, lh: 2.0, ls: .03, mx: 52, mt: 58, mb: 62, cols: 1 }),
  T("cartographer", "travel", "地図職人の手稿", "経緯線の方眼と羅針図の透かし。目盛りのついた図郭。",
    { paper: { base: "#eadcb8", tint: "#c9b07a", mottle: .4, grain: .3, grid: .3, gridC: "#7d6a44", burn: .42, burnC: "#6e5020", fox: .3, watermark: "compass", edge: "deckle", wear: .07 },
      ink: "#3a2e22", rubric: "#2f5a6e", accent: "#8a6b3a", frameC: "#4a3c2a", inkfx: "bleed", frame: "map",
      dropcap: "plain", h1s: "rules", h2mark: "✧ ", divider: "wave", folio: "roman", folioDeco: "brackets", gutter: .25 },
    { jp: F.zenold, lt: F.cormorant, fh: "", fs: 16.5, lh: 2.05, ls: .05, mx: 72, mt: 76, mb: 82, cols: 1 }),
  T("wanted", "travel", "酒場の手配書", "破れた粗紙に大きな見出し。釘の跡と折り目、太い罫。",
    { paper: { base: "#dcc49a", tint: "#b3905a", mottle: .55, grain: .5, fibers: .25, burn: .65, burnC: "#5e3a14", fox: .6, stains: .45, creases: .7, nail: 1, edge: "torn", wear: .18 },
      ink: "#2a1d12", rubric: "#7a2014", accent: "#5a3a1a", frameC: "#3a2616", inkfx: "heavy", frame: "wanted",
      dropcap: "none", h1s: "big", h2mark: "★ ", divider: "stars", folio: "none", gutter: 0 },
    { jp: F.zenant, lt: F.rye, fh: lt("Rye", "Dela Gothic One", "Zen Antique"), fs: 16, lh: 1.9, ls: .04, mx: 58, mt: 64, mb: 64, cols: 1 }),

  /* ---- 印刷の時代 ---- */
  T("letterpress", "print", "活版の古書", "十九世紀の印刷本。紙は素直で、罫は控えめ。柱に書名。",
    { paper: { base: "#f4eddc", tint: "#e1d3b2", mottle: .2, grain: .18, laid: .2, ghost: .7, fibers: .08, burn: .22, burnC: "#9a8354", fox: .14, edge: "clean", wear: .04 },
      ink: "#2a241d", rubric: "#8a3226", accent: "#8f7748", frameC: "#8f7748", inkfx: "", frame: "bracket",
      dropcap: "plain", h1s: "center", h2mark: "— ", divider: "asterism", folio: "arabic", runhead: "title", gutter: .3 },
    { jp: F.ten, lt: F.garamond, fh: "", fs: 16, lh: 1.95, ls: .03, mx: 66, mt: 72, mb: 72, cols: 1 }),
  T("academy", "print", "学院の教本", "学び舎の教科書。紺の見出し、節の罫線、図の説明をはっきりと。",
    { paper: { base: "#f2ecdc", tint: "#e0d5ba", mottle: .15, grain: .15, ghost: .55, burn: .18, burnC: "#8c7a52", fox: .1, edge: "clean", wear: .03 },
      ink: "#22201c", rubric: "#1f4e79", accent: "#1f4e79", frameC: "#6b7a8a", inkfx: "", frame: "rule",
      dropcap: "none", h1s: "left", h2s: "rule", h2mark: "§ ", divider: "line", folio: "arabic", folioPos: "bo", runhead: "chapter", gutter: .25 },
    { jp: F.zenold, lt: F.garamond, fh: "", fs: 15.5, lh: 1.9, ls: .02, mx: 60, mt: 70, mb: 66, cols: 1 }),
  T("gazette", "print", "王都新報", "ざら紙の新聞。二段組に大見出し、段間罫と黒々としたインク。",
    { paper: { base: "#e8e0cb", tint: "#cabd99", mottle: .3, grain: .5, fibers: .2, ghost: 1, burn: .36, burnC: "#8a7448", fox: .22, creases: .35, edge: "clean", wear: .1 },
      ink: "#1c1a17", rubric: "#1c1a17", accent: "#3a342a", frameC: "#2a2620", inkfx: "heavy", frame: "news",
      dropcap: "plain", h1s: "big", h2mark: "■ ", divider: "line", folio: "arabic", folioPos: "to", runhead: "title", gutter: 0 },
    { jp: F.zenant, lt: F.playfair, fh: F.dela, fs: 13.5, lh: 1.7, ls: .01, pgap: .1, mx: 44, mt: 62, mb: 44, cols: 2, colgap: 1.3, colrule: true }),

  /* ---- 朽ちた書 ---- */
  T("ashen", "decay", "灰燼の書", "火に舐められた書。縁が黒く焦げて欠け、字がかすれる。",
    { paper: { base: "#d8c092", tint: "#a5835a", mottle: .45, grain: .6, burn: .92, burnC: "#3d2409", scorch: .8, fox: .72, stains: .2, edge: "burnt", wear: .26 },
      ink: "#31241a", rubric: "#8f3417", accent: "#6b5127", frameC: "#6b5127", inkfx: "heavy", frame: "corner",
      dropcap: "plain", h1s: "center", h2mark: "✹ ", divider: "floral", folio: "roman", gutter: .3 },
    { jp: F.genkai, lt: F.fraktur, fh: "", fs: 17, lh: 2.1, ls: .05, mx: 64, mt: 66, mb: 74, cols: 1 }),
  T("mildewed", "decay", "黴びた書庫", "湿った書庫で眠っていた本。緑がかった黴と斑点、褪せた墨。",
    { paper: { base: "#d6cfb0", tint: "#a59f7a", mottle: .55, grain: .45, fibers: .2, burn: .5, burnC: "#4f4a2e", fox: .75, foxC: "#5d5a3a", mildew: .85, stains: .35, stainC: "#4f5a3a", edge: "deckle", wear: .3 },
      ink: "rgba(50,46,40,.88)", rubric: "#5d4a2c", accent: "#6a6448", frameC: "#6a6448", inkfx: "faded", frame: "corner",
      dropcap: "plain", h1s: "center", h2mark: "❧ ", divider: "floral", folio: "roman", gutter: .35 },
    { jp: F.antique, lt: F.fell, fh: "", fs: 16.5, lh: 2.05, ls: .04, mx: 60, mt: 64, mb: 70, cols: 1 }),
  T("desert", "decay", "砂漠の巻物", "陽に焼けた葦の紙。縦横に編んだ繊維と、砂に削られた縁。",
    { paper: { base: "#d9bf85", tint: "#b39058", mottle: .4, grain: .4, papyrus: .85, burn: .5, burnC: "#7a5424", fox: .22, stains: .15, edge: "torn", wear: .12 },
      ink: "#3b2a18", rubric: "#8a3b1c", accent: "#7a5a2a", frameC: "#6a4a22", inkfx: "heavy", frame: "band",
      dropcap: "plain", h1s: "banner", h2mark: "◆ ", divider: "diamond", folio: "arabic", gutter: .15 },
    { jp: F.kaiopti, lt: F.marcellus, fh: "", fs: 17, lh: 2.1, ls: .06, mx: 64, mt: 66, mb: 72, cols: 1 }),

  /* ---- 異種族の書 ---- */
  T("elven", "folk", "エルフの葉書", "若葉色の薄紙に葉脈が透ける。蔓と葉の枠、流れるような字。",
    { paper: { base: "#e3e5c6", tint: "#bfc792", mottle: .35, grain: .2, leaf: .6, burn: .3, burnC: "#56663a", fox: .08, edge: "rounded", gloss: .2, wear: .04 },
      ink: "#2d4030", rubric: "#5d7f2e", accent: "#b09a4a", frameC: "#7d8a4a", halo: "rgba(60,90,40,.22)", inkfx: "bleed", frame: "leaf",
      dropcap: "ornate", h1s: "banner", h2mark: "❦ ", divider: "leaf", folio: "roman", folioDeco: "leaves", gutter: .2 },
    { jp: F.hina, lt: F.uncial, fh: "", fs: 17, lh: 2.2, ls: .08, mx: 76, mt: 80, mb: 86, cols: 1 }),
  T("frost", "folk", "氷晶の書", "霜の結晶が縁に咲く冷たい頁。氷の色の文字と、凍てついた枠。",
    { paper: { base: "#e4edf1", tint: "#b3cad6", mottle: .35, grain: .2, frost: .8, burn: .35, burnC: "#5a7a90", speckle: .15, speckleC: "#ffffff", edge: "clean", gloss: .35, wear: .03 },
      ink: "#1f3a4d", rubric: "#2f7aa3", accent: "#7fa5bd", frameC: "#7fa5bd", glow: "#bfe6ff", halo: "rgba(80,140,180,.25)", inkfx: "bleed", hdfx: "glow", frame: "crystal",
      dropcap: "outline", h1s: "center", h2mark: "❄ ", divider: "snow", folio: "roman", folioDeco: "dots", gutter: .2 },
    { jp: F.zenold, lt: F.cormorant, fh: "", fs: 17, lh: 2.2, ls: .1, mx: 76, mt: 82, mb: 86, cols: 1 }),
  T("dwarven", "folk", "ドワーフの鉄板", "鋲打ちの鉄板に刻まれた文字。錆の流れと、磨かれた擦り跡。",
    { paper: { base: "#8d887e", tint: "#55504a", mottle: .42, grain: .3, metal: .9, rivets: 1, stains: .4, stainC: "#7a4a22", burn: .45, burnC: "#1c1a18", edge: "rounded", wear: .1 },
      ink: "#1a1917", rubric: "#6e3416", accent: "#b07a45", frameC: "#2e2b27", halo: "rgba(255,255,255,.2)", inkfx: "engrave", frame: "iron",
      dropcap: "boxed", h1s: "boxed", h2mark: "◆ ", divider: "runes", folio: "arabic", folioDeco: "brackets", gutter: 0 },
    { jp: F.soukou, lt: F.cinzel, fh: "", fs: 17, lh: 2.05, ls: .12, mx: 74, mt: 78, mb: 82, cols: 1 })
];
const THEME_MAP = Object.fromEntries(THEMES.map(t => [t.id, t]));
/* 自分で登録した装い（ランチャーまたはブラウザに保存） */
let MY_THEMES = [];

function themeById(id){
  if(!id) return null;
  if(THEME_MAP[id]) return THEME_MAP[id];
  if(String(id).startsWith("mix:")) return mixTheme(id);
  return MY_THEMES.find(t => t.id === id) || null;
}
function paperOf(t){ return JSON.parse(JSON.stringify(t.look.paper || {})); }

/* ---------------------------------------------------------
   色違い：夜（暗い紙）・昼（明るい紙）・褪せた色・墨一色、と装丁ごとの色
--------------------------------------------------------- */
const gray = c => { const v = Math.round(lum(c) ** (1 / 2.2) * 255); return rgbHex([v, v, v]); };
function waysOf(t){
  if(!t) return [["", "元の色"]];
  const dark = isDark(((t.look || {}).paper || {}).base || "#e7dab9");
  const out = [["", "元の色"], dark ? ["day", "昼の色（明るい紙）"] : ["night", "夜の色（暗い紙）"], ["faded", "褪せた色"], ["mono", "墨一色"]];
  for(const w of (t.ways || [])) out.push([w.id, w.name]);
  return out;
}
const PAPER_COLOR_KEYS = ["tint", "burnC", "stainC", "foxC", "gridC", "ruledC", "ledgerC", "ghostC", "palimC", "crackC", "barkC", "scaleC", "rainC", "weedC", "threadC", "patchC", "woodC", "cordC", "tapeC", "petalC", "rippleC", "kasumiC"];
const LOOK_COLOR_KEYS = ["ink", "rubric", "accent", "frameC", "glow"];
function applyWay(X, t, way){
  X.way = way || "";
  if(!way) return X;
  const P = X.paper = Object.assign({}, X.paper || {});
  const base = P.base || "#e7dab9";
  const own = (t.ways || []).find(w => w.id === way);
  if(own){
    for(const k in own.look){
      if(k === "paper") Object.assign(P, own.look.paper);
      else X[k] = own.look[k];
    }
    return X;
  }
  if(way === "night"){
    const nb = mix(mix(base, "#000000", .8), "#1c1712", .25);
    P.base = nb; P.tint = mix(nb, "#000000", .55); P.burnC = "#000000";
    if(P.stainC) P.stainC = mix(P.stainC, "#000000", .55);
    if(P.foxC) P.foxC = mix(P.foxC, "#000000", .5);
    for(const k of ["gridC", "ruledC", "ledgerC", "ghostC"]) if(P[k]) P[k] = mix(P[k], "#ffffff", .45);
    X.ink = mix(base, "#ffffff", .3);
    X.rubric = mix(X.rubric, "#ffd8b0", .35);
    X.accent = mix(X.accent, "#f0d68a", .35);
    X.frameC = mix(X.frameC, "#e8d8b0", .4);
    X.halo = "rgba(0,0,0,.5)";
    if(X.inkfx === "engrave" || X.inkfx === "faded") X.inkfx = "bleed";
  } else if(way === "day"){
    const db = mix(mix(base, "#efe6d0", .86), "#ffffff", .1);
    P.base = db; P.tint = mix(db, "#7a5a2a", .3); P.burnC = mix(base, "#6b4a1e", .4);
    P.nebula = (P.nebula || 0) * .35; P.stars = (P.stars || 0) * .3;
    if(P.crackGlow){ P.crackC = mix(P.crackGlow, "#3a1a0a", .55); delete P.crackGlow; }
    if(P.stainC) P.stainC = mix(P.stainC, "#6a4a20", .5);
    for(const k of ["gridC", "ruledC", "ledgerC"]) if(P[k]) P[k] = mix(P[k], "#2a3a5a", .5);
    X.ink = mix(base, "#000000", .45);
    X.rubric = mix(X.rubric, "#5a1a10", .5);
    X.accent = mix(X.accent, "#3a2808", .45);
    X.frameC = mix(X.frameC, "#3a2808", .45);
    X.glow = mix(X.glow || X.accent, "#7a5a20", .3);
    X.halo = "";
    if(X.inkfx === "glow" || X.inkfx === "gold") X.inkfx = "bleed";
  } else if(way === "faded"){
    P.base = mix(base, isDark(base) ? "#5a5650" : "#f1ece0", .3);
    P.mono = .55;
    P.mottle = Math.min(1, (P.mottle || 0) + .2); P.fox = Math.min(1, (P.fox || 0) + .2);
    const pb = P.base;
    X.ink = mix(X.ink, pb, .3);
    for(const k of ["rubric", "accent", "frameC"]) X[k] = mix(mix(X[k], gray(X[k]), .55), pb, .2);
    if(X.inkfx === "" || X.inkfx === "bleed") X.inkfx = "faded";
  } else if(way === "mono"){
    P.mono = 1;
    for(const k of PAPER_COLOR_KEYS) if(P[k]) P[k] = gray(P[k]);
    P.base = gray(base);
    if(P.nebulaC) P.nebulaC = P.nebulaC.split(",").map(c => gray(c.trim())).join(",");
    if(P.speckleC) P.speckleC = gray(P.speckleC);
    if(P.crackGlow) P.crackGlow = "#e8e8e8";
    const dark = isDark(P.base);
    X.ink = dark ? "#ece9e2" : "#1a1918";
    X.rubric = dark ? "#c8c4bc" : "#3a3836";
    X.accent = gray(X.accent); X.frameC = gray(X.frameC); X.glow = "#ffffff";
    X.halo = dark ? "rgba(0,0,0,.5)" : "rgba(40,40,40,.25)";
    if(X.hdfx === "gold") X.hdfx = "";
    if(X.inkfx === "gold") X.inkfx = "";
  }
  return X;
}

/* ---------------------------------------------------------
   取り合わせ：紙・飾り・字を別々の装丁から（id は "mix:紙+飾り+字"）
--------------------------------------------------------- */
const PAPER_PART = ["paper", "ink", "halo", "inkfx", "gutter"];
const DECO_PART = ["frame", "frameC", "rubric", "accent", "glow", "hdfx", "dropcap", "h1s", "h2s", "h2mark", "divider", "bullet", "folio", "folioDeco", "folioPos", "runhead"];
const mixCache = new Map();
function mixTheme(id){
  if(mixCache.has(id)) return mixCache.get(id);
  const ids = String(id).slice(4).split("+");
  const [a, b, c] = ids.map(x => THEME_MAP[x] || MY_THEMES.find(t => t.id === x));
  if(!a || !b || !c) return null;
  const look = {};
  for(const k of LOOK_KEYS) look[k] = JSON.parse(JSON.stringify(a.look[k] === undefined ? DEF[k] : a.look[k]));
  for(const k of DECO_PART) look[k] = b.look[k] === undefined ? DEF[k] : b.look[k];
  // 紙の明暗に合わせて、飾りの色が沈まないように
  const pb = (look.paper || {}).base || "#e7dab9", dark = isDark(pb);
  for(const k of ["frameC", "rubric", "accent"]){
    const L = lum(look[k] || "#000");
    if(dark && L < .2) look[k] = mix(look[k], "#ffffff", .5);
    if(!dark && L > .45) look[k] = mix(look[k], "#000000", .45);
  }
  const type = Object.assign({}, a.type || {});
  for(const k of ["jp", "lt", "fh"]) type[k] = (c.type || {})[k];
  const t = { id, group: "mix", name: a.name + "の紙 × " + b.name + "の飾り × " + c.name + "の字", note: "取り合わせ：紙は「" + a.name + "」、飾りは「" + b.name + "」、字は「" + c.name + "」。", look, type, parts: [a.id, b.id, c.id] };
  mixCache.set(id, t);
  return t;
}
const mixId = (a, b, c) => "mix:" + a + "+" + b + "+" + c;

/* 装丁を当てたあとの手直し（04h：枠から頭書きと脚を分ける）。部品が読み込まれてから入る */
let THEME_HOOK = null;
/* 装丁を原稿の設定へ写す。withType のときは文字組み（字体・大きさ・余白・段組）も。way は色違い */
function themeIntoS(t, withType, target, way){
  const X = target || S;
  for(const k of LOOK_KEYS){
    const v = t.look[k];
    if(k === "paper") X.paper = paperOf(t);
    else X[k] = (v === undefined) ? JSON.parse(JSON.stringify(DEF[k])) : JSON.parse(JSON.stringify(v));
  }
  if(withType && t.type){
    for(const k of TYPE_KEYS){
      const v = t.type[k];
      X[k] = (v === undefined) ? DEF[k] : v;
    }
    // 判型を決めている装丁（貝葉など）。外したら元の判型へ戻す
    const ps = t.type.size && PAGE_SIZES.find(p => p[0] === t.type.size);
    if(ps){
      if(!X.sizeFrom) X.sizeFrom = { size: X.size, w: X.w, h: X.h };
      X.size = ps[0]; X.w = ps[2]; X.h = ps[3];
    } else if(X.sizeFrom){
      X.size = X.sizeFrom.size; X.w = X.sizeFrom.w; X.h = X.sizeFrom.h; delete X.sizeFrom;
    }
  }
  X.theme = t.id;
  applyWay(X, t, way || "");
  if(THEME_HOOK) THEME_HOOK(X, t, withType);
  return X;
}
/* 最初の装丁 */
themeIntoS(THEME_MAP.parchment, true);

/* 見本に使う文章 */
const SAMPLE_HTML = `<h1>灰の書</h1>
<p class="noindent"><span class="dropcap">A</span>nno 1207、第七の月。塩の港に霧が降りた。港の者はそれを息と呼び、内陸から来た者はそれを<span class="bouten">前触れ</span>と呼んだ。</p>
<p>灯台守の娘が最初に気づいた。海鳥が一羽も鳴かない朝だった。</p>
<hr>
<h2>塩の港にて</h2>
<p>私が船を降りたのはその三日後で、桟橋にはもう誰もいなかった。石畳には白い粉が薄く積もり、踏むたびに乾いた音を立てた。</p>
<p>塩ではなかった。舐めると、遠い火の味がした。この書は、そこから先に見たものの記録である。</p>`;

const SEED_TEXT = `<h1>灰　の　書</h1>
<p class="noindent"><span class="dropcap">A</span>nno 1207、第七の月。塩の港に霧が降りた。港の者はそれを息と呼び、内陸から来た者はそれを<span class="bouten">前触れ</span>と呼んだ。どちらも正しかったのだと、後になって私は知ることになる。</p>
<p>灯台守の娘が最初に気づいた。海鳥が一羽も鳴かない朝だった。彼女は父の記録簿の余白に、震える字でこう書き残している。</p>
<blockquote><p>水平線が、少しだけ手前にある。</p></blockquote>
<h2>塩の港にて</h2>
<p>私が船を降りたのはその三日後で、桟橋にはもう誰もいなかった。石畳には白い粉が薄く積もり、踏むたびに乾いた音を立てた。塩ではなかった。舐めると、遠い火の味がした。</p>
<p>この書は、そこから先に見たものの記録である。信じる必要はない。ただ、もし貴方の街に霧が降り、鳥が鳴かなくなったなら——この頁を、もう一度開いてほしい。</p>`;

function setMyThemes(v){ MY_THEMES = v; }
function setThemeHook(v){ THEME_HOOK = v; }

Object.assign(late, { S });

export { JP_TAIL, GO_TAIL, LT_TAIL, jp, lt, F, FONT_INFO, FONT_CHOICES_JP, FONT_CHOICES_LT, PAGE_SIZES, DEF, S, TYPE_KEYS, LOOK_KEYS, GROUPS, T, THEMES, THEME_MAP, MY_THEMES, themeById, paperOf, gray, waysOf, PAPER_COLOR_KEYS, LOOK_COLOR_KEYS, applyWay, PAPER_PART, DECO_PART, mixCache, mixTheme, mixId, THEME_HOOK, themeIntoS, SAMPLE_HTML, SEED_TEXT, setMyThemes, setThemeHook };
