# 写本工房 取扱説明書 3.2 の差し替え頁と 19 章を組む
import json, sys, html, os
HERE = os.path.dirname(os.path.abspath(__file__))
E = html.escape

def page(n, body, cls=""):
    folio = f'<div class="folio">— {n} —</div>' if n else ""
    return f'<section class="page {cls}" data-n="{n}">{body}{folio}</section>'

def h2(num, title, side=""):
    s = f'<span class="side">{E(side)}</span>' if side else ""
    return f'<h2><span class="n">{num}</span> {E(title)}{s}</h2>'

def table(rows):
    return '<table class="t">' + "".join(f"<tr><td>{a}</td><td>{b}</td></tr>" for a, b in rows) + "</table>"

# ---------------------------------------------------------------- 表紙
def p_cover():
    return page(0, '''
<div class="gw">GRIMOIRE WRITER</div>
<div class="ttl">写本工房</div>
<div class="sub">取扱説明書 ― ファンタジー古書の文書工房</div>
<img class="pic" src="cover.jpg">
<div class="ver">3.2 ・ 2026 年 10 月</div>''', "cover")

# ---------------------------------------------------------------- 目次とはじめに
TOC = ["はじめに・3.2 で増えたこと", "置き方と起動", "画面の見方", "リボン（上の帯）", "書く", "丁の組み方（改丁と空行）", "挿絵",
       "自由配置と印", "表", "装丁と見本棚", "色違い・経年・取り合わせ・演出", "73 の装丁", "細かく整える", "字体", "書き出し",
       "保存・自動保存・旧版の原稿", "打鍵の近道", "困ったとき", "王宮と官庁の装丁（3.2）"]
def p_toc():
    rows = "".join(f'<div><b>{i + 1}</b>{E(t)}</div>' for i, t in enumerate(TOC))
    return page(2, f'''
<h2 style="letter-spacing:.06em">目次</h2>
<div class="toc" style="grid-template-rows:repeat(10,22pt)">{rows}</div>
<h2 style="margin-top:22px">{1} はじめに</h2>
<p class="body11">写本工房は、ワードのように文章を打ち込み、ファンタジー世界の古い書物の一頁として画像に書き出す道具です。羊皮紙・禁書・経巻・新聞・恋文・王の布告など 109 種の装丁を着せ替え、挿絵や表、封蝋や魔法陣を置いて、一丁ずつ（または全丁まとめて）PNG などに書き出します。</p>
<div class="box">
<h4>3.2 で増えたこと</h4>
<ul>
<li><b>装丁が 109 種に。</b>36 種を足し、王宮とその役所の文書の棚「王国の布告」「宮廷と貴族」「官庁の内部文書」ができました。布告・官報・召集令状・勅許状・親書・稟議書・諜報部の報告書など（19 章）。</li>
<li><b>公文書の部品。</b>封蝋とリボン、浮き出し印、収入印紙と消印、地紋、三つ折りの跡、クリップ・ホチキス・綴じ紐。押された判 22 種、役所の用箋や稟議書の決裁欄などの枠 19 種、タイプ打ちと謄写版の墨。</li>
<li><b>節題の番号と黒塗り。</b>節題に 1. ／ 一、／ 第一条 を自動で振れます（章題ごとに振り直し、条文は通し番号）。ホームの「黒塗」で、選んだ字を墨で消せます。</li>
</ul>
</div>
<div class="box alt">
<h4>3.1 で増えたこと</h4>
<ul>
<li><b>装丁が 73 種に。</b>48 種を足し、新しい棚「古代の記録」「手紙と証書」もできました。紙の地模様・枠・飾り罫・頭文字・墨の乗りの部品も大きく増えています。</li>
<li><b>色違い・経年・取り合わせ。</b>どの装丁も夜の色∕昼の色・褪せた色・墨一色に着せ替えられ、新品〜朽ちかけの具合をつまみで選べます。紙・飾り・字を別々の装丁から借りて組み合わせることも（11 章）。</li>
<li><b>丁ごとに進む演出。</b>頁を繰るごとに黒い染みが広がる・水に濡れる・焼け焦げる・凍りつく。見本棚の検索・お気に入り・おまかせ装丁も。</li>
</ul>
</div>
<p class="note" style="margin-top:12px">3.0 では本文がひと続きの組み方になり、丁をまたいだ入力や選択がふつうの文書と同じに動くようになりました。</p>''')

# ---------------------------------------------------------------- 4 リボン
def p_ribbon():
    secs = [
        ("ホーム", 0, "段落の型（本文・章題・節題・小見出し・引用・箇条・番号）、文字の飾り（太字・斜体・下線・朱・金・傍点・ルビ・字間・縦中横・黒塗り）、文字の大きさ（A−∕A＋）、揃え、一字下げ、段落の後ろの間、頭文字・飾り罫・改丁。"),
        ("挿入", 1, "挿絵（ファイルから）、表、印（封蝋・朱印・魔法陣など）、記号、飾り罫・改丁・ルビ。ランチャーでは「挿絵棚」も並びます。"),
        ("装丁", 2, "見本棚（109 種）、文字組みも着せ替える、紙を漉き直す、装いを登録、おまかせ装丁、経年と演出、判型、横書き∕縦書き、1 段∕2 段、細かい設定の欄を開く。"),
        ("書き出し", 3, "この丁・すべて・範囲、倍率（1〜4 倍。ランチャーでは 6・8 倍も）、背景（透過・机・白・黒）、形式（PNG・JPEG・WebP）、見開き。"),
        ("表示", 4, "倍率、版面の枠（文字の入る範囲を点線で）、改丁の印、丁の一覧と設定の欄の表示、使い方。"),
    ]
    body = h2(4, "リボン")
    for i, (name, k, d) in enumerate(secs):
        body += f'<h3 style="{"margin-top:22px" if i == 0 else ""}">{E(name)}</h3><img class="shot strip" src="ribbon_{k}.jpg"><p class="desc">{E(d)}</p>'
    return page(5, body)

# ---------------------------------------------------------------- 10 装丁と見本棚
def p_gallery():
    rows = [
        ("文字組みも着せ替える", "入れると、紙や色・飾りだけでなく、字体・文字の大きさ・行の高さ・余白・段組も装丁に合わせます。外しておけば、いまの組み方（頁の設計）はそのまま、見た目だけが変わります。"),
        ("紙を漉き直す", "同じ紙質のまま、しみ・焼け・汚れの出方を変えます。丁ごとに三通りの紙が使われ、左右を反転させて並べるので、同じ紙が続いて見えません。"),
        ("装いを登録", "いまの装い（紙・色・飾り・文字組み）に名前を付けて、見本棚の「登録した装い」に残します。同じ名前で登録すると置き換えるかを尋ねます。カードの × を二度押すと消えます。"),
    ]
    return page(11, h2(10, "装丁と見本棚") + '''
<img class="shot" src="gallery.jpg" style="margin-top:2px">
<div class="cap">見本棚。左で選ぶと右に大きな見本と、使っている字体が出る</div>
<p class="body104" style="margin-top:14px">装丁タブの「見本棚」で 109 種の書物を見比べます。棚（西方の写本・魔導と秘儀・東方の書・旅と記録・印刷の時代・朽ちた書・異種族の書・古代の記録・手紙と証書・王国の布告・宮廷と貴族・官庁の内部文書）で絞り込み、右上の欄にことば（「手紙」「金」「石」など）を入れると探せます。カードを選ぶと右に大きな見本、ダブルクリックか「この装丁にする」で決まります。カードの左上の ☆ でお気に入りに入れると、「★ お気に入り」に集まります。「おまかせ」はひとつ選んで見せます。</p>
<div style="margin-top:8px">''' + table(rows) + '''</div>
<p class="note" style="margin-top:12px">装丁を変えても Ctrl+Z で元に戻せます。装丁の字体がパソコンに入っていないときは、近い字体で表示し、見本棚にその旨が出ます（14 章）。</p>''')

# ---------------------------------------------------------------- 18 困ったとき
def p_trouble():
    rows = [
        ("丁の並びが崩れる", "ブラウザが古い可能性があります。Edge / Chrome を 145 以降に更新してください（起動時に知らせが出ます）。"),
        ("字体が変わらない", "その字体が入っていません。14 章の表から入れて、写本工房を開き直してください。右の欄「筆跡」で ✓ が付けば使われています。"),
        ("判型が変わった", "貝葉経・晩餐会の献立・参内許可証は専用の判を使います。「文字組みも着せ替える」を入れて当てるとその判になり、ほかの装丁を同じように当てると元の判型に戻ります。"),
        ("演出が濃すぎる", "右の欄「経年と演出」の「最後の濃さ」を下げるか、「演出」をなしに。"),
        ("丁の頭の空行が消える", "押し出された空行は畳む仕様です。丁の頭に間を空けたいときは、先に改丁を入れてから空行を。"),
        ("図が次の丁へ行った", "その丁の残りに入らない大きさです。小さくするか、上へ移してください。"),
        ("図を消してしまった", "Ctrl+Z で戻ります。本文から BackSpace で図に近づいたときは、一度図が選ばれるだけで、キーを離してもう一度押すまで消えません。"),
        ("背面の図が選べない", "文字の後ろの図は Alt＋クリックで選べます。"),
        ("とても長い原稿が重い", "数百丁を一つの原稿にすると、打つたびの組み直しに時間がかかります。章ごとに原稿を分けると軽くなります。"),
        ("挿絵棚が空", "挿絵棚の「フォルダを選ぶ」で画像のあるフォルダ（ComfyUI の output など）を指定します。サムネイルには Pillow が要ります（セットアップ.bat）。"),
        ("書き出しの保存先", "状態の帯の「書き出しフォルダ」「原稿フォルダ」で開けます（ランチャー）。"),
        ("判や封蝋が字に重なる", "判・封蝋・浮き出し印は紙に刷り込まれた模様で、どの丁にも同じ所に出ます。右の欄「紙質」でなしにするか、版面の余白を広げてください。"),
        ("用箋の頭に字がかかる", "役所の用箋・稟議書・電信の枠は、頭に欄が入ります。右の欄「版面」の上の余白を広げてください（文字組みも着せ替えると合わせます）。"),
        ("節題に番号が出ない", "右の欄「装飾」の「節題の形」で番号を選びます。番号は節題（Ctrl+Alt+2）にだけ付きます。"),
    ]
    return page(22, h2(18, "困ったとき") + table(rows) + '''
<p class="note" style="margin-top:14px">写本工房 3.2 ・ 組版はブラウザの段組（multi-column と段の折り返し）、紙はその場で手続き的に描き、書き出しは紙面を SVG に写して画像化しています。</p>''')

# ---------------------------------------------------------------- 19 王宮と官庁の装丁
def cards(themes):
    out = '<div class="cards">'
    for t in themes:
        tall = ' class="tall"' if t.get("tall") else ""
        out += f'<div class="card"><div class="im"><img src="thumbs/{t["id"]}.jpg"{tall}></div><div class="nm"{' style="font-size:7.1pt;letter-spacing:-.02em"' if len(t["name"]) >= 10 else ""}>{E(t["name"])}</div><div class="nt">{E(t["note"])}</div></div>'
    return out + "</div>"

def ch19(themes, groups, labels):
    by = {g[0]: [t for t in themes if t["group"] == g[0]] for g in groups}
    gname = {g[0]: (g[1], g[2]) for g in groups}
    def shelf(gid, first=False):
        n, d = gname[gid]
        return f'<div class="shelf"{" style=\"margin-top:10px\"" if first else ""}>{E(n)}<small>{E(d)}</small></div>' + cards(by[gid])
    pages = []
    pages.append(page(23, h2(19, "王宮と官庁の装丁", "3.2 で増えた 36 種") + shelf("edict", True) + shelf("nobles")))
    # 官庁の内部文書と、公文書の添え物
    desc = {
        "a_guilloche": "証券や証書の、細い線を幾重にも重ねた模様。つまみで濃さを決めます。",
        "a_trifold": "封筒に入れて届いた紙の、二本の折り目。",
        "a_emboss": "墨を使わない、紙の凹凸だけの印。右下・左下・下の中央・上の中央・右上に。",
        "a_wax": "朱・緑・黒・青・紫・金・茶。「封蝋のリボン」に色を入れると、二本のリボンが垂れます。",
        "a_revenue": "右上か左上に。財務府の消印が半分かかります。",
        "a_clip": "左上・上の中ほど・右上。",
        "a_staple": "左上の角か、左の綴じ（二か所）。",
        "a_binder": "穴か鳩目。「綴じ紐の色」を入れると紐を通して結びます。穴は「綴り」の枠の目印と同じ所に。",
    }
    ad = "".join(f'<div class="addon"><div class="im"><img src="parts/{k}.jpg"></div><div><div class="anm">{E(lb)}</div><div class="ads">{E(desc[k])}</div></div></div>' for k, lb in labels["addons"])
    pages.append(page(24, shelf("bureau", True) + f'''
<h3>公文書の添え物 <span style="font-size:8.8pt;letter-spacing:.04em;color:#6a5a44">右の欄「紙質」のいちばん下</span></h3>
<div class="addons">{ad}</div>'''))
    # 判と枠
    st = "".join(f'<div class="tile"><div class="im"><img src="parts/{k}.jpg"></div><div class="lb">{E(lb)}</div></div>' for k, lb in labels["stamps"])
    fr = "".join(f'<div class="tile ftile"><div class="im"><img src="parts/{k}.jpg"></div><div class="lb">{E(lb)}</div></div>' for k, lb in labels["frames"])
    pages.append(page(25, f'''
<h3 style="margin-top:4px">押された判 <span style="font-size:8.8pt;letter-spacing:.04em;color:#6a5a44">右の欄「紙質」の「押された判」</span></h3>
<div class="tiles" style="grid-template-columns:repeat(7,1fr);gap:8px 10px">{st}</div>
<p class="desc" style="margin-top:8px">至急は右上（左上に親展）・左上・右下の三通り。証明は右下の丸印に左上の「写」、部外秘は上に「部外秘」・左下に「控」が付きます。「検閲済＋部外秘」「至急＋極秘」「王令＋国王之璽」「部外秘＋回覧」のように重ねて押す組も選べます。判は紙に刷り込まれるので、どの丁にも同じ所に押されます。</p>
<h3>枠 <span style="font-size:8.8pt;letter-spacing:.04em;color:#6a5a44">右の欄「装飾」の「枠」</span></h3>
<div class="tiles" style="grid-template-columns:repeat(7,1fr);gap:12px 14px">{fr}</div>
<p class="desc" style="margin-top:8px">役所の用箋（宰相府・枢密院・貴族院・諜報部・宮廷魔導院・騎士団参謀部・財務府）は、頭に紋と役所の名、右上に区分の札が入ります。用箋・稟議書・電信・布告・勲章の枠は頭に欄や紋が入るので、上の余白を広めに（13 章の版面）。条約の枠は下に両国の全権の署名欄が入ります。</p>'''))
    rows2 = [
        ("節題の形", "「番号（1. 2. 3.）」「番号（一、二、三、）」「条文（第一条）」。番号は丁をまたいで続き、1. と 一、は章題が来るたびに 1 から振り直します。条文は法典のように通し番号です。"),
        ("章題の形", "「色の帯（報告書）」は薄い色の帯に上下の罫。「朱の柱（公用文）」は左に朱の柱、下に細い罫。"),
        ("墨の乗り", "「タイプ打ち」は字の縁がわずかに太り、にじみが乗ります。「謄写版（ガリ版）」は字がやわらかくにじんだ刷り。"),
        ("黒塗り", "ホームタブの「黒塗」。選んだ字を黒い帯で塗りつぶし、もう一度押すと外れます。暗い紙では字の色の帯になります。検閲された報告書に。"),
        ("飾り罫・透かし", "飾り罫に王冠・月桂樹・三重罫・天秤・切り取り線。透かしに王冠と月桂樹。"),
        ("色違い", "国債証券（藍・茶）、叙爵の勅許状（公爵の紫の綬・男爵の緑の綬）、勲章の授与証（紅・緑の綬）、参内許可証（銀・銅の札）には専用の色もあります。"),
    ]
    pages.append(page(26, f'''
<h3 style="margin-top:4px">見出しと墨</h3>
{table(rows2)}
<div style="display:flex;gap:16px;margin-top:16px;align-items:flex-start">
<img class="shot" src="ex_intel.jpg" style="width:300px;flex:none">
<div style="flex:1">
<p class="desc" style="margin-top:0">例：諜報部の報告書。上下に「極秘」の帯、頭に役所の紋と区分の札、節題に「1.」「2.」「3.」、本文の二か所に黒塗り。右下は「検閲済」の判と日付印、上にクリップ。</p>
<p class="desc" style="margin-top:10px;color:#7a2b22">役所の文書らしく見せるこつ</p>
<ul class="desc" style="padding-left:1.2em;margin-top:2px">
<li>章題は「左寄せと下線」か「色の帯」「朱の柱」。中央の大きな題より、事務の書き出しらしくなります。</li>
<li>本文の字は BIZ UD明朝 や しっぽり明朝。墨の乗りを「タイプ打ち」にすると、電信や報告書らしくなります。</li>
<li>日付や番号は王暦で（例：王暦三一二年霜月十四日、宰府第一二〇号）。判の日付も王暦です。</li>
<li>箇条の印を「☐」にすると、査察や点検の書式になります（右の欄「装飾」の「箇条の印」）。</li>
</ul>
</div>
</div>'''))
    return pages

if __name__ == "__main__":
    themes = json.load(open(os.path.join(HERE, "themes.json"), encoding="utf-8"))
    groups = json.load(open(os.path.join(HERE, "groups.json"), encoding="utf-8"))
    labels = json.load(open(os.path.join(HERE, "parts", "labels.json"), encoding="utf-8"))
    for t in themes:
        if t["id"] in ("banquet", "audience"): t["tall"] = True
    which = sys.argv[1] if len(sys.argv) > 1 else "all"
    pages = {"1": p_cover(), "2": p_toc(), "5": p_ribbon(), "11": p_gallery(), "22": p_trouble()}
    for i, pg in enumerate(ch19(themes, groups, labels)): pages[str(23 + i)] = pg
    keys = list(pages) if which == "all" else which.split(",")
    doc = '<!doctype html><html lang="ja"><head><meta charset="utf-8"><link rel="stylesheet" href="manual.css"></head><body>' + "".join(pages[k] for k in keys) + "</body></html>"
    open(os.path.join(HERE, "manual.html"), "w", encoding="utf-8").write(doc)
    print("pages:", keys)
