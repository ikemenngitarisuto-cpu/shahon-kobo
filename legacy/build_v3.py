#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""src/ の部品を組み立てて grimoire_writer.html を作る。"""
import re, subprocess, sys, tempfile, os
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "src"
OUT = ROOT / "grimoire_writer.html"

def read(p): return (SRC / p).read_text("utf-8")

def main():
    head = read("head.html")
    page_css = read("page.css")
    app_css = read("app.css")
    body = read("body.html")
    js_files = sorted((SRC / "js").glob("*.js"))
    js = "\n".join(f"/* ---- {f.name} ---- */\n" + f.read_text("utf-8") for f in js_files)

    # 書き出し用 CSS は SVG の CDATA に入るため、CDATA の終わりと style の閉じを禁止する
    for bad in ("]]>", "</style"):
        i = page_css.find(bad)
        if i >= 0:
            ln = page_css[:i].count("\n") + 1
            sys.exit(f"page.css の {ln} 行目に {bad} があります（書き出しで壊れます）")

    # JS の構文検査
    with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False, encoding="utf-8") as t:
        t.write(js); tmp = t.name
    r = subprocess.run(["node", "--check", tmp], capture_output=True, text=True)
    os.unlink(tmp)
    if r.returncode != 0:
        sys.exit("JS 構文エラー:\n" + r.stderr)

    html = (head
            + '<style id="pagecss">\n' + page_css + '\n</style>\n'
            + '<style id="appcss">\n' + app_css + '\n</style>\n'
            + '</head>\n<body>\n' + body
            + '\n<script>\n"use strict";\n' + js + '\n</script>\n'
            + '<!-- ランチャー経由のときだけ読み込まれます（単体で開いた場合は無視されます） -->\n'
            + '<script src="bridge.js"></script>\n</body>\n</html>\n')
    OUT.write_text(html, "utf-8")
    print(f"built {OUT.name}: {len(html.encode('utf-8'))//1024} KB, js {len(js)//1024} KB, {len(js_files)} modules")

if __name__ == "__main__":
    main()
