# -*- coding: utf-8 -*-
"""画面の試験のために、一時フォルダでランチャーの受け口だけを立てる（窓は開かない）"""
import json, shutil, sys, tempfile, time, importlib.util
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]
tmp = Path(tempfile.mkdtemp())
shutil.copy2(ROOT / "launcher" / "grimoire_launcher.py", tmp / "grimoire_launcher.py")
shutil.copy2(ROOT / "dist" / "grimoire_writer.html", tmp / "grimoire_writer.html")
spec = importlib.util.spec_from_file_location("gl", tmp / "grimoire_launcher.py")
m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
m.ensure_dirs(); m.load_config(); m.CFG["port"] = 0
sys.argv = ["x", "--port", "0"]
(tmp / "挿絵").mkdir()
m.CFG["watch_dirs"] = [str(tmp / "挿絵")]
srv, port = m.start_server()
print(json.dumps({"url": f"http://127.0.0.1:{port}/grimoire_writer.html?t={m.TOKEN}", "dir": str(tmp), "token": m.TOKEN, "port": port}), flush=True)
for line in sys.stdin:
    cmd = json.loads(line)
    if cmd.get("push"):
        print(json.dumps({"pushed": m.push_files(cmd["push"])}), flush=True)
