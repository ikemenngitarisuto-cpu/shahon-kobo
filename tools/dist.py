# 配布物を作る：npm run dist（先に build、できれば manual も）
#   dist/写本工房_<版>/ に並べ、同じ中身の zip を作る。
#   zip の中の名前は UTF-8 の印（0x800）つき。Windows の「すべて展開」でも日本語の名前が化けない。
import json
import shutil
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"
VER = json.loads((ROOT / "package.json").read_text("utf-8"))["version"]
NAME = f"写本工房_{VER}"
OUT = DIST / NAME

FILES = [
    (DIST / "grimoire_writer.html", "grimoire_writer.html"),
    (ROOT / "legacy" / "grimoire_writer_v3.html", "grimoire_writer_v3.html"),
    (ROOT / "launcher" / "grimoire_launcher.py", "grimoire_launcher.py"),
    (ROOT / "launcher" / "起動.bat", "起動.bat"),
    (ROOT / "launcher" / "デスクトップにショートカットを作る.bat", "デスクトップにショートカットを作る.bat"),
    (ROOT / "launcher" / "写本工房.ico", "写本工房.ico"),
    (ROOT / "launcher" / "写本工房_icon.png", "写本工房_icon.png"),
    (ROOT / "launcher" / "README.md", "README.md"),
    (DIST / "写本工房_取扱説明書.pdf", "写本工房_取扱説明書.pdf"),
]
FONTS_NOTE = """ここに字体ファイル（.ttf／.otf／.woff2）を置くと、起動.bat から開いた写本工房で使えます。
Windows に入れる必要はありません。置いたら写本工房を開き直してください。
どの字体が足りないかは、本体の「表示」タブ →「字体の一覧」で見られます。
"""


def main():
    missing = [str(src) for src, _ in FILES if not src.exists()]
    if missing:
        print("足りないもの：\n  " + "\n  ".join(missing))
        if any("grimoire_writer.html" in m and "v3" not in m for m in missing):
            sys.exit(1)
    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir(parents=True)
    for src, name in FILES:
        if src.exists():
            shutil.copy2(src, OUT / name)
    (OUT / "fonts").mkdir()
    (OUT / "fonts" / "ここに字体を置く.txt").write_text(FONTS_NOTE, "utf-8")
    z = DIST / f"{NAME}.zip"
    if z.exists():
        z.unlink()
    with zipfile.ZipFile(z, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for p in sorted(OUT.rglob("*")):
            arc = str(Path(NAME) / p.relative_to(OUT)).replace("\\", "/")
            if p.is_dir():
                zi = zipfile.ZipInfo(arc + "/")
                zi.flag_bits |= 0x800
                zf.writestr(zi, b"")
                continue
            zi = zipfile.ZipInfo.from_file(p, arc)
            zi.flag_bits |= 0x800
            zi.compress_type = zipfile.ZIP_DEFLATED
            zf.writestr(zi, p.read_bytes())
    with zipfile.ZipFile(z) as zf:
        bad = [i.filename for i in zf.infolist() if not (i.flag_bits & 0x800)]
    print(f"配布物：{z.relative_to(ROOT)}（{round(z.stat().st_size / 1024)} KB）" + ("" if not bad else "  UTF-8 の印がない：" + ", ".join(bad)))


if __name__ == "__main__":
    main()
