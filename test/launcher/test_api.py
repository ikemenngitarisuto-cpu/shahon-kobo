# -*- coding: utf-8 -*-
"""ランチャーの窓口を 1 つずつ確かめる（Python の標準の試験だけで動く）
   python -m unittest test/launcher/test_api.py
   本物のフォルダを汚さないよう、一時フォルダにランチャーを写して動かす"""
import importlib.util
import json
import shutil
import sys
import tempfile
import threading
import time
import unittest
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def load_launcher(tmp: Path):
    shutil.copy2(ROOT / "launcher" / "grimoire_launcher.py", tmp / "grimoire_launcher.py")
    html = ROOT / "dist" / "grimoire_writer.html"
    (tmp / "grimoire_writer.html").write_text(html.read_text("utf-8") if html.exists() else "<html></html>", "utf-8")
    spec = importlib.util.spec_from_file_location("gl_" + str(int(time.time() * 1000)), tmp / "grimoire_launcher.py")
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    m.ensure_dirs()
    m.load_config()
    return m


class LauncherAPI(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = Path(tempfile.mkdtemp())
        cls.m = load_launcher(cls.tmp)
        sys.argv = ["x", "--port", "0"]
        cls.m.CFG["port"] = 0
        cls.srv, cls.port = cls.m.start_server()

    @classmethod
    def tearDownClass(cls):
        cls.srv.shutdown()
        shutil.rmtree(cls.tmp, ignore_errors=True)

    def call(self, method, token=None, **args):
        body = json.dumps({"token": token or self.m.TOKEN, "method": method, "args": args}).encode("utf-8")
        req = urllib.request.Request(f"http://127.0.0.1:{self.port}/api", data=body, headers={"Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=5) as r:
                return json.loads(r.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            return json.loads(e.read().decode("utf-8"))

    def get(self, path):
        try:
            with urllib.request.urlopen(f"http://127.0.0.1:{self.port}{path}", timeout=5) as r:
                return r.status, r.read()
        except urllib.error.HTTPError as e:
            return e.code, e.read()

    def test_ping(self):
        r = self.call("ping")
        self.assertTrue(r["ok"])
        self.assertIn("fonts", r["result"]["features"])

    def test_wrong_token(self):
        r = self.call("ping", token="xxx")
        self.assertFalse(r["ok"])

    def test_save_and_backup(self):
        # 形式 4（v3.2）の原稿を上書きすると「形式4の控え」が 1 つだけ残る
        f = self.m.ms_dir() / "試し.json"
        f.write_text(json.dumps({"v": 4, "flow": "<p>旧</p>"}), "utf-8")
        r1 = self.call("save_manuscript", name="試し", data={"v": 5, "flow": "<p>新</p>"})
        self.assertTrue(r1["ok"], r1)
        r2 = self.call("save_manuscript", name="試し", data={"v": 5, "flow": "<p>新2</p>"})
        self.assertTrue(r2["ok"])
        ctrl = list(self.m.BAK_DIR.glob("試し-形式4の控え-*.json"))
        self.assertEqual(len(ctrl), 1)
        self.assertEqual(json.loads(ctrl[0].read_text("utf-8"))["v"], 4)
        r = self.call("load_manuscript", name="試し")
        self.assertEqual(r["result"]["data"]["flow"], "<p>新2</p>")
        names = [x["name"] for x in self.call("list_manuscripts")["result"]]
        self.assertIn("試し", names)

    def test_safe_name(self):
        r = self.call("save_manuscript", name="../../外へ", data={"v": 5})
        self.assertTrue(r["ok"])
        self.assertTrue(Path(r["result"]["path"]).resolve().is_relative_to(self.m.ms_dir().resolve()))

    def test_watch_dirs_and_images(self):
        d1 = self.tmp / "挿絵A"
        d1.mkdir()
        (d1 / "cat.png").write_bytes(bytes.fromhex("89504e470d0a1a0a0000000d4948445200000001000000010806000000"))
        (d1 / "dog.png").write_bytes(b"\x89PNG\r\n")
        self.m.CFG["watch_dirs"] = [str(d1)]
        r = self.call("list_images", dir=str(d1), filter="cat")["result"]
        self.assertEqual([i["name"] for i in r["items"]], ["cat.png"])
        code, body = self.get(r["items"][0]["url"])
        self.assertEqual(code, 200)
        # 挿絵棚の外は読めない
        outside = self.tmp / "secret.png"
        outside.write_bytes(b"x")
        code, _ = self.get("/img?t=" + self.m.TOKEN + "&p=" + urllib.parse.quote(str(outside)))
        self.assertEqual(code, 404)
        self.assertFalse(self.call("read_image", path=str(outside))["ok"])

    def test_fonts(self):
        (self.m.FONT_DIR / "試し字体.woff2").write_bytes(b"wOF2")
        r = self.call("list_fonts")["result"]
        self.assertIn("試し字体", [i["name"] for i in r["items"]])
        it = [i for i in r["items"] if i["name"] == "試し字体"][0]
        self.assertEqual(it["families"], ["試し字体"])
        code, _ = self.get(it["url"])
        self.assertEqual(code, 200)
        code, _ = self.get("/fonts/" + urllib.parse.quote("試し字体.woff2"))
        self.assertEqual(code, 403)

    def test_font_names(self):
        # ファイル名と字体の名前が違っても、中の名前（家族名・太さ）で配る
        src = Path("/usr/share/fonts/truetype/google-fonts/Poppins-Bold.ttf")
        if not src.exists():
            self.skipTest("試しの字体がない")
        shutil.copy(src, self.m.FONT_DIR / "ぽぴんず太.ttf")
        r = self.call("list_fonts")["result"]
        it = [i for i in r["items"] if i["file"] == "ぽぴんず太.ttf"][0]
        self.assertEqual(it["families"][0], "Poppins")
        self.assertIn("ぽぴんず太", it["families"])
        self.assertEqual(it["weight"], 700)
        cjk = Path("/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc")
        if cjk.exists():
            m = self.m.font_meta(cjk)
            self.assertTrue(any("Noto Serif CJK" in f for f in m["families"]), m)

    def test_static_only(self):
        code, _ = self.get("/data/config.json?t=" + self.m.TOKEN)
        self.assertEqual(code, 404)
        code, _ = self.get("/grimoire_writer.html")
        self.assertEqual(code, 200)

    def test_drop_files(self):
        f = self.tmp / "メモ.md"
        f.write_text("# 題\n本文", "utf-8")
        self.assertFalse(self.call("read_file", path=str(f))["ok"])
        self.m.push_files([str(f)])
        r = self.call("read_file", path=str(f))["result"]
        self.assertEqual(r["kind"], "text")
        self.assertIn("本文", r["text"])

    def test_hand_to_running(self):
        self.m._write_json(self.m.LOCK_PATH, {"port": self.port, "token": self.m.TOKEN})
        f = self.tmp / "原稿.json"
        f.write_text("{}", "utf-8")
        n0 = len(self.m.EVENTS)
        self.assertTrue(self.m.hand_to_running([str(f)]))
        self.assertEqual(len(self.m.EVENTS), n0 + 1)


if __name__ == "__main__":
    import urllib.parse  # noqa
    unittest.main()
