# -*- coding: utf-8 -*-
"""画面の試験のために、一時フォルダで裏方の受け口だけを立てる（窓は開かない）。
   使い方： python serve.py [フォルダ]   [番号]   （フォルダを渡すと、前に使った原稿をそのまま開ける）
   標準入力に 1 行の JSON で頼む：{"push":[ファイル]}（起動.bat へ落としたことにする）、{"bye":1}"""
import importlib.util
import json
import shutil
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.dont_write_bytecode = True


def load(tmp: Path):
    """裏方と本体を tmp に写して読み込む"""
    tmp.mkdir(parents=True, exist_ok=True)
    shutil.copy2(ROOT / "server" / "shahon_server.py", tmp / "shahon_server.py")
    html = ROOT / "dist" / "shahon.html"
    (tmp / "shahon.html").write_bytes(html.read_bytes() if html.exists() else b"<html></html>")
    spec = importlib.util.spec_from_file_location("shahon_%d" % abs(hash(str(tmp))), tmp / "shahon_server.py")
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    m.ensure_dirs()
    m.load_config()
    return m


if __name__ == "__main__":
    tmp = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(tempfile.mkdtemp())
    m = load(tmp)
    if not (tmp / "挿絵").exists():
        (tmp / "挿絵").mkdir()
    m.CFG["watch_dirs"] = [str(tmp / "挿絵")]
    srv, port = m.start_server(int(sys.argv[2]) if len(sys.argv) > 2 else 0)
    m.put_lock(port)
    print(json.dumps({"url": f"http://127.0.0.1:{port}/#t={m.TOKEN}", "dir": str(tmp), "token": m.TOKEN, "port": port}), flush=True)
    for line in sys.stdin:
        cmd = json.loads(line)
        if cmd.get("push"):
            print(json.dumps({"pushed": m.push_files(cmd["push"])}), flush=True)
        if cmd.get("bye"):
            break
