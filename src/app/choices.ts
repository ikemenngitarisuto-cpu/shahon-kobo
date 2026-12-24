/* 選ぶものの名前の表（枠・頭文字・章題・飾り罫・墨の乗り・ふちの形） */
import { late } from "../base/late.js";
export const FRAME_CHOICES: [string, string][] = [["none", "なし"], ["rule", "一本罫"], ["double", "二重罫"], ["thick", "太罫（四周単辺）"], ["band", "双辺（四周双辺）"], ["bracket", "かぎ括弧"],
  ["corner", "四隅の唐草"], ["vine", "二重罫と唐草"], ["gilded", "金の飾り枠"], ["ornate", "王冠と唐草"], ["runes", "ルーンの帯"], ["stars", "星図の目盛り"],
  ["leaf", "蔓と葉"], ["crystal", "氷の結晶"], ["iron", "鉄の縁"], ["wanted", "手配書の太枠"], ["map", "地図の図郭"], ["thorn", "茨"], ["news", "新聞の罫"],
  ["knot", "ケルトの組紐"], ["hours", "時祷書の蔦と小花"], ["herbal", "薬草の小枝"], ["bones", "骨と髑髏"], ["chain", "鎖と錠前"], ["celestial", "日・月・星"],
  ["kanseki", "版本（四周双辺と魚尾）"], ["fu", "符（雷文と晴明紋）"], ["nouveau", "アール・ヌーヴォー"], ["deco", "アール・デコ"], ["plate", "博物誌の図版"],
  ["gears", "歯車と計器"], ["radiant", "天上の光"], ["guilloche", "証書の地紋"], ["mourning", "喪の黒縁"], ["form", "書式（番号と押印欄）"],
  ["letter", "便箋（薔薇とリボン）"], ["blueprint", "設計図の図枠"], ["carved", "刻んだ溝"],
  ["decree", "布告（王冠と盾の紋）"], ["charter", "勅許状（金の太枠と王冠）"], ["certificate", "証書（番号つき）"], ["bond", "証券（地紋と額面）"],
  ["notice", "告示（黒い帯）"], ["court", "法廷（天秤）"], ["heraldic", "紋章色の縁取り"], ["medal", "勲章の綬と星"],
  ["treaty", "条約（両国の紋と署名欄）"], ["ringi", "稟議書（決裁欄）"], ["memo", "用箋：宰相府"], ["minutes", "用箋：枢密院の議事録"],
  ["lords", "用箋：貴族院"], ["intel", "用箋：諜報部（極秘の帯）"], ["mage", "用箋：宮廷魔導院"], ["military", "用箋：騎士団参謀部"],
  ["treasury", "用箋：財務府"], ["binder", "綴り（綴じ代と札）"], ["telegram", "魔導電信の用紙"]];
export const DROPCAP_CHOICES: [string, string][] = [["plain", "大きな朱文字"], ["boxed", "朱の地に白抜き"], ["gilded", "金地の彩飾"], ["ornate", "唐草の枠"], ["outline", "中抜き"], ["glow", "光る"],
  ["knot", "組紐の枠"], ["floral", "小花の枠"], ["deco", "デコの枠"], ["nouveau", "ヌーヴォーの枠"], ["carved", "石に刻む"], ["seal", "朱の角印"], ["none", "飾らない"]];
export const H1_CHOICES: [string, string][] = [["center", "中央"], ["rules", "上下に二重罫"], ["left", "左寄せと下線"], ["banner", "飾り罫を添える"], ["boxed", "枠で囲む"], ["big", "大見出し（新聞）"],
  ["inverse", "白抜きの帯"], ["cartouche", "丸い札"], ["flank", "左右に飾り罫"], ["stamp", "判のような枠"], ["band", "色の帯（報告書）"], ["official", "朱の柱（公用文）"]];
export const H2_CHOICES: [string, string][] = [["", "印だけ"], ["rubric", "朱の文字"], ["rule", "下に細い罫"], ["num", "番号（1. 2. 3.）"], ["kanji", "番号（一、二、三、）"], ["article", "条文（第一条）"]];
export const DIV_CHOICES: [string, string][] = [["floral", "唐草"], ["fleur", "百合の紋"], ["stars", "星"], ["runes", "ルーン"], ["linedot", "罫と点"], ["line", "細い罫"], ["wave", "波"],
  ["diamond", "菱"], ["asterism", "三つ星（⁂）"], ["thorn", "茨"], ["leaf", "若葉"], ["snow", "雪の結晶"],
  ["sword", "剣"], ["moon", "月の満ち欠け"], ["chain", "鎖"], ["knot", "組紐"], ["gear", "歯車"], ["feather", "羽根ペン"], ["bubbles", "泡"],
  ["petals", "花びら"], ["deco", "デコの菱"], ["nouveau", "ヌーヴォーの蕾"], ["cloud", "瑞雲"], ["bones", "交差した骨"], ["seiman", "晴明紋"], ["fret", "雷文"],
  ["crown", "王冠"], ["laurel", "月桂樹"], ["rule3", "三重罫"], ["scales", "天秤"], ["cut", "切り取り線"], ["none", "なし"]];
export const MARK_PRESETS: string[] = ["❦", "❧", "✠", "⚜", "✦", "✧", "◆", "◇", "†", "§", "■", "▸", "〇", "※", "✶", "❄", "∿", "—", "☽", "☩", "✿", "⚙", "❖", ""];
export const INKFX_CHOICES: [string, string][] = [["", "くっきり"], ["bleed", "にじみ"], ["heavy", "濃くにじむ"], ["faded", "褪せた墨"], ["sumi", "墨の筆"], ["gold", "金泥"], ["glow", "光る文字"], ["engrave", "刻み込む"],
  ["woodblock", "木版の刷り"], ["carbon", "複写（カーボン）"], ["run", "濡れて流れる"], ["rubbing", "拓本の白い字"], ["typed", "タイプ打ち"], ["mimeo", "謄写版（ガリ版）"]];
export const EDGE_CHOICES: [string, string][] = [["clean", "まっすぐ"], ["deckle", "耳付き（手漉き）"], ["torn", "破れ"], ["burnt", "焼け焦げ"], ["rounded", "角を丸く"]];

Object.assign(late, { FRAME_CHOICES, DIV_CHOICES, DROPCAP_CHOICES });
