# 配布物を作る：npm run dist（先に build と、見本の絵 tools/mihon.js）
#   dist/<名前>/ に並べ、同じ中身の zip を作る。zip の中の名前は UTF-8 の印（0x800）つき（「すべて展開」でも化けない）
import json
import shutil
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"
VER = json.loads((ROOT / "package.json").read_text("utf-8"))["version"]
TRIAL = "trial" in VER
NAME = "写本工房_v5試し版" + VER.rsplit(".", 1)[1] if TRIAL else f"写本工房_{VER}"
ICON = "写本工房v5試し版" if TRIAL else "写本工房"
OUT = DIST / NAME
S = ROOT / "server"

FILES = [
    (DIST / "shahon.html", "shahon.html"),
    (S / "shahon_server.py", "shahon_server.py"),
    (S / "起動.bat", "起動.bat"),
    (S / "デスクトップにショートカットを作る.bat", "デスクトップにショートカットを作る.bat"),
    (S / "写本工房.ico", f"{ICON}.ico"),
    (S / "写本工房_icon.png", f"{ICON}_icon.png"),
]
FONTS_NOTE = """ここに字体ファイル（.ttf／.otf／.woff2）を置くと、写本工房で使えます。Windows に入れる必要はありません。
置いたら、写本工房を開き直してください。
どの字体が足りないかは、写本工房のメニュー →「装丁…」→「字体の一覧と入手先…」で見られます。
"""


def crlf(s):
    return s.replace("\r\n", "\n").replace("\n", "\r\n").encode("utf-8-sig")


def main():
    miss = [str(a) for a, _ in FILES if not a.exists()]
    pics = sorted((S / "見本").glob("*.webp"))
    if len(pics) < 109:
        miss.append(f"見本の絵が {len(pics)} 枚しかない（node tools/mihon.js）")
    if miss:
        print("足りないもの：\n  " + "\n  ".join(miss))
        sys.exit(1)
    shutil.rmtree(OUT, ignore_errors=True)
    (OUT / "見本").mkdir(parents=True)
    (OUT / "fonts").mkdir()
    for a, b in FILES:
        shutil.copyfile(a, OUT / b)
    for p in pics:
        shutil.copyfile(p, OUT / "見本" / p.name)
    (OUT / "はじめに読んでください.txt").write_bytes(crlf((S / "はじめに読んでください.txt").read_text("utf-8").replace("{{ver}}", VER)))
    (OUT / "fonts" / "ここに字体を置く.txt").write_bytes(crlf(FONTS_NOTE))
    z = DIST / f"{NAME}.zip"
    z.unlink(missing_ok=True)
    with zipfile.ZipFile(z, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for p in sorted(OUT.rglob("*")):
            arc = (Path(NAME) / p.relative_to(OUT)).as_posix() + ("/" if p.is_dir() else "")
            zi = zipfile.ZipInfo(arc) if p.is_dir() else zipfile.ZipInfo.from_file(p, arc)
            zi.flag_bits |= 0x800
            zi.compress_type = zipfile.ZIP_STORED if p.is_dir() or p.suffix in (".webp", ".png") else zipfile.ZIP_DEFLATED
            zf.writestr(zi, b"" if p.is_dir() else p.read_bytes())
    with zipfile.ZipFile(z) as zf:
        L = zf.infolist()
        bad = [i.filename for i in L if not i.flag_bits & 0x800]
        assert zf.testzip() is None
    print(f"配布物：{z.relative_to(ROOT)}（{round(z.stat().st_size / 1024)} KB、{len(L)} 個）" + ("" if not bad else "  UTF-8 の印がない：" + ", ".join(bad)))


if __name__ == "__main__":
    main()
