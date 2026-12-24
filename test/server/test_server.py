# -*- coding: utf-8 -*-
"""裏方（server/shahon_server.py）の試験：python3 -B test/server/test_server.py"""
import http.client
import json
import os
import shutil
import sys
import tempfile
import threading
import time
import unittest
import urllib.parse
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from serve import load  # noqa: E402

BASE = b'{"k":"base","v":6,"n":1,"s":[],"f":[]}\n'


def op(n, t="x"):
    return json.dumps({"k": "op", "n": n, "t": t}, ensure_ascii=False).encode("utf-8") + b"\n"


class T(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.m = load(self.tmp)
        self.srv, self.port = self.m.start_server(0)
        self.docs = self.tmp / "原稿"

    def tearDown(self):
        self.srv.shutdown()
        self.srv.server_close()
        shutil.rmtree(self.tmp, ignore_errors=True)

    # ---------- 頼み方 ----------
    def ask(self, method, path, q=None, body=b"", **h):
        c = http.client.HTTPConnection("127.0.0.1", self.port, timeout=10)
        head = {"Host": f"127.0.0.1:{self.port}", "Origin": f"http://127.0.0.1:{self.port}", "X-Aikotoba": self.m.TOKEN}
        head.update({k.replace("_", "-"): v for k, v in h.items()})
        head = {k: v for k, v in head.items() if v is not None}
        url = path + ("?" + urllib.parse.urlencode(q) if q else "")
        c.putrequest(method, url, skip_host=True, skip_accept_encoding=True)
        for k, v in head.items():
            c.putheader(k, v)
        if method == "POST":
            c.putheader("Content-Length", str(len(body)))
        c.endheaders(body if method == "POST" else None)
        r = c.getresponse()
        data = r.read()
        c.close()
        return r, data

    def api(self, name, q=None, body=b"", **h):
        r, d = self.ask("POST", "/api/" + name, q, body, **h)
        if r.getheader("Content-Type", "").startswith("application/json"):
            return json.loads(d)
        return {"info": json.loads(urllib.parse.unquote(r.getheader("X-Info") or "{}")), "body": d}

    # ---------- 守り ----------
    def test_合言葉とよそのサイト(self):
        self.assertEqual(self.ask("GET", "/")[0].status, 200)
        for h in ({"X_Aikotoba": None}, {"X_Aikotoba": "x" * 32}):
            self.assertEqual(self.ask("POST", "/api/list", **h)[0].status, 403)
            self.assertEqual(self.ask("GET", "/events", **h)[0].status, 403)
        self.assertEqual(self.ask("POST", "/api/list", Host="evil.example")[0].status, 403)          # DNS の付け替え
        self.assertEqual(self.ask("GET", "/", Host="evil.example")[0].status, 403)
        self.assertEqual(self.ask("POST", "/api/list", Origin="http://evil.example")[0].status, 403)
        self.assertEqual(self.ask("POST", "/api/list", Origin=None)[0].status, 403)
        self.assertEqual(self.ask("POST", "/api/list", Sec_Fetch_Site="cross-site")[0].status, 403)
        self.assertEqual(self.ask("GET", "/thumb", {"name": "x"}, Sec_Fetch_Site="cross-site")[0].status, 403)
        self.assertEqual(self.ask("POST", "/hand", body=b"{}")[0].status, 403)                       # Origin が付いている＝ブラウザから
        self.assertEqual(self.ask("POST", "/last", body=json.dumps({"t": "x", "lines": "a"}).encode())[0].status, 403)
        r, d = self.ask("GET", "/")
        self.assertIn("default-src 'none'", r.getheader("Content-Security-Policy"))
        self.assertNotIn(self.m.TOKEN.encode(), d)

    def test_場所は受け取らない(self):
        (self.tmp / "秘密.json").write_text("{}", "utf-8")
        for bad in ("../秘密", "..\\秘密", "/etc/passwd", "C:\\Windows\\win", "原稿/../../秘密"):
            self.assertFalse(self.api("open", {"name": bad, "ext": ".json"})["ok"], bad)
        self.assertFalse(self.api("open", {"name": "x", "ext": ".py"})["ok"])
        r = self.api("create", {"name": "../../外へ"}, BASE)
        self.assertEqual(Path(r["place"]).parent, self.docs)
        r = self.api("export", {"folder": "../../外", "name": "..\\a.exe"}, b"x")
        self.assertEqual(Path(r["place"]).parent.parent, self.tmp / "書き出し")
        self.assertTrue(r["place"].endswith(".png"))
        self.assertFalse(self.api("reveal", {"what": "folder", "i": 999})["ok"])
        self.assertEqual(self.ask("GET", "/img", {"i": 999})[0].status, 404)
        self.assertNotEqual(self.ask("GET", "/mihon/..%2f..%2fdata.webp")[0].status, 200)

    def test_Windowsの使えない名前(self):
        for a, b in (("CON", "_CON"), ("a:b*c?", "a_b_c_"), ("末尾の点.", "末尾の点"), ("  ", "名前のない原稿"), ("控え", "名前のない原稿"), ("あ" * 200, "あ" * 80)):
            self.assertEqual(self.m.safe_name(a), b)

    # ---------- 書き足す ----------
    def test_書き足しと送り直し(self):
        r = self.api("create", {"name": "灰の書"}, BASE)
        f = self.docs / "灰の書.shahon"
        self.assertEqual(f.read_bytes(), BASE)
        self.assertTrue(self.api("append", {"doc": r["doc"]}, op(2) + op(3))["ok"])
        self.assertTrue(self.api("append", {"doc": r["doc"]}, op(2) + op(3) + op(4))["ok"])          # 返事が届かず、まとめて送り直した
        self.assertEqual(f.read_bytes(), BASE + op(2) + op(3) + op(4))
        self.assertFalse(self.api("append", {"doc": r["doc"]}, b"{broken\n")["ok"])
        self.assertEqual(f.read_bytes(), BASE + op(2) + op(3) + op(4))
        # 作る頼みの返事が届かず、もう一度頼まれても 2 つできない
        a = self.api("create", {"name": "二度", "key": "k1"}, BASE)
        b = self.api("create", {"name": "二度", "key": "k1"}, BASE + op(2))
        self.assertEqual((a["doc"], a["name"]), (b["doc"], b["name"]))
        self.assertEqual((self.docs / "二度.shahon").read_bytes(), BASE + op(2))
        self.assertEqual(self.api("create", {"name": "二度"}, BASE)["name"], "二度（2）")

    def test_同時に来ても行が混ざらない(self):
        r = self.api("create", {"name": "同時"}, BASE)
        big = [op(i, "字" * 3000) for i in range(2, 42)]
        done = []

        def go(i):
            # 番号順に着くまで待つ（画面は 1 つずつ送るが、送り直しと重なることはある）
            for _ in range(400):
                if self.m.DOCS[r["doc"]].last_n >= i + 1:
                    done.append(self.api("append", {"doc": r["doc"]}, big[i])["ok"])
                    return
                time.sleep(.005)
        ts = [threading.Thread(target=go, args=(i,)) for i in range(40) for _ in (0, 1)]
        [t.start() for t in ts]
        [t.join() for t in ts]
        self.assertTrue(all(done))
        self.assertEqual((self.docs / "同時.shahon").read_bytes(), BASE + b"".join(big))

    def test_途中で切れた行は捨てて続きを書ける(self):
        f = self.docs / "切れた.shahon"
        f.write_bytes(BASE + op(2) + b'{"k":"op","n":3,"t":"\xe9')
        r = self.api("open", {"name": "切れた"})
        self.assertEqual(r["body"], BASE + op(2))
        self.assertTrue(r["info"]["cut"])
        self.assertTrue(self.api("append", {"doc": r["info"]["doc"]}, op(3))["ok"])
        self.assertEqual(f.read_bytes(), BASE + op(2) + op(3))

    def test_よそで変わったら上書きしない(self):
        r = self.api("create", {"name": "よそ"}, BASE)
        f = self.docs / "よそ.shahon"
        time.sleep(.01)
        f.write_bytes(BASE + op(2, "ほかの PC で書いた"))
        a = self.api("append", {"doc": r["doc"]}, op(2))
        self.assertEqual((a["ok"], a["code"]), (False, "changed"))
        self.assertEqual(f.read_bytes(), BASE + op(2, "ほかの PC で書いた"))
        # 時刻だけが変わった（同期ソフトなどが触った）ときは、中身を見て、そのまま続ける
        r0 = self.api("open", {"name": "よそ"})["info"]
        os.utime(f, (time.time() + 50, time.time() + 50))
        self.assertTrue(self.api("append", {"doc": r0["doc"]}, op(3))["ok"])
        # 大きさが同じでも、中身が違えば止める
        b = f.read_bytes()
        f.write_bytes(b.replace(b"PC", b"XY"))
        os.utime(f, (time.time() + 99, time.time() + 99))
        self.assertEqual(self.api("append", {"doc": r0["doc"]}, op(4))["code"], "changed")
        f.write_bytes(BASE + op(2))
        # 同じ原稿を別の窓で開いた：前の窓は書けない
        r1 = self.api("open", {"name": "よそ"})["info"]
        r2 = self.api("open", {"name": "よそ"})["info"]
        self.assertEqual(self.api("append", {"doc": r1["doc"]}, op(3))["code"], "taken")
        self.assertTrue(self.api("append", {"doc": r2["doc"]}, op(3))["ok"])
        f.unlink()
        self.assertEqual(self.api("append", {"doc": r2["doc"]}, op(4))["code"], "changed")

    def test_まとめ直し(self):
        r = self.api("create", {"name": "束"}, BASE + op(2) + op(3))
        small = b'{"k":"base","v":6,"n":3}\n'
        self.assertEqual(self.api("pack", {"doc": r["doc"], "upto": 2}, small)["code"], "later")
        self.assertTrue(self.api("pack", {"doc": r["doc"], "upto": 3}, small)["ok"])
        self.assertEqual((self.docs / "束.shahon").read_bytes(), small)
        self.assertTrue(self.api("append", {"doc": r["doc"]}, op(4))["ok"])
        self.assertFalse(self.api("pack", {"doc": r["doc"], "upto": 4}, b'{"half')["ok"])
        self.assertEqual((self.docs / "束.shahon").read_bytes(), small + op(4))

    # ---------- 名前・控え・消す ----------
    def test_名前を変えると控えも付いてくる(self):
        r = self.api("create", {"name": "旧"}, BASE)
        self.api("backup", {"doc": r["doc"]})
        self.assertEqual(self.api("rename", {"doc": r["doc"], "name": "新"})["name"], "新")
        self.assertFalse((self.docs / "旧.shahon").exists())
        self.assertEqual(len(self.api("backups", {"name": "新"})["items"]), 1)
        self.assertTrue(self.api("append", {"doc": r["doc"]}, op(2))["ok"])
        self.api("create", {"name": "先客"}, BASE)
        self.assertEqual(self.api("rename", {"doc": r["doc"], "name": "先客"})["code"], "exists")
        self.assertTrue((self.docs / "新.shahon").exists())

    def test_控えは20個まで_その日の初めに取る(self):
        (self.docs / "日.shahon").write_bytes(BASE)
        r = self.api("open", {"name": "日"})["info"]
        self.api("append", {"doc": r["doc"]}, op(2))
        L = self.api("backups", {"name": "日"})["items"]
        self.assertEqual(len(L), 1)
        self.assertEqual(self.api("open_backup", {"name": "日", "file": L[0]["file"]})["body"], BASE)     # 直す前の姿
        self.api("append", {"doc": r["doc"]}, op(3))
        self.assertEqual(len(self.api("backups", {"name": "日"})["items"]), 1)
        f = self.docs / "控え" / "日"
        for i in range(25):
            (f / f"2026-01-{i + 1:02d} 000000.shahon").write_bytes(BASE)
        self.api("backup", {"doc": r["doc"]})
        self.assertEqual(len(list(f.iterdir())), 20)
        self.assertTrue((f / (L[0]["file"] + ".shahon")).exists())

    def test_消して戻す(self):
        r = self.api("create", {"name": "消す"}, BASE)
        self.api("trash", {"name": "消す", "ext": ".shahon"})
        self.assertFalse((self.docs / "消す.shahon").exists())
        self.assertEqual(self.api("append", {"doc": r["doc"]}, op(2))["code"], "gone")
        t = self.api("list")["trash"]
        self.assertEqual([x["name"] for x in t], ["消す"])
        self.api("create", {"name": "消す"}, BASE)
        self.assertEqual(self.api("untrash", {"file": t[0]["file"]})["name"], "消す（2）")
        self.assertEqual((self.docs / "消す（2）.shahon").read_bytes(), BASE)

    def test_一覧(self):
        (self.docs / "前の版.json").write_text("{}", "utf-8")
        self.api("create", {"name": "今の版"}, BASE)
        self.api("thumb", {"doc": 1}, b"\xff\xd8abc")
        L = {x["name"]: x for x in self.api("list")["items"]}
        self.assertEqual((L["前の版"]["ext"], L["今の版"]["ext"], L["今の版"]["thumb"]), (".json", ".shahon", True))
        self.assertEqual(self.ask("GET", "/thumb", {"name": "今の版"})[1], b"\xff\xd8abc")
        self.assertFalse(self.api("thumb", {"doc": 1}, b"<svg>")["ok"])

    # ---------- 閉じる瞬間・ふたつ目 ----------
    def test_閉じる瞬間の分(self):
        r = self.api("create", {"name": "閉じる"}, BASE)
        j = self.ask("POST", "/last", body=json.dumps({"t": self.m.TOKEN, "doc": r["doc"], "lines": op(2).decode()}).encode(), X_Aikotoba=None)
        self.assertTrue(json.loads(j[1])["ok"])
        self.assertEqual((self.docs / "閉じる.shahon").read_bytes(), BASE + op(2))
        # まだファイルが無い原稿でも作る
        self.ask("POST", "/last", body=json.dumps({"t": self.m.TOKEN, "doc": 0, "name": "初めて", "key": "z", "lines": (BASE + op(2)).decode()}).encode(), X_Aikotoba=None)
        self.assertEqual((self.docs / "初めて.shahon").read_bytes(), BASE + op(2))

    def test_ふたつ目の起動は渡して終わる(self):
        f = self.tmp / "渡す.txt"
        f.write_bytes("霧".encode("cp932"))
        self.m.write_json(self.m.LOCK_PATH, {"port": self.port, "token": self.m.TOKEN})
        opened = []
        self.m.open_window = lambda url, *a: opened.append(url)
        self.assertTrue(self.m.hand_to_running([str(f)]))
        self.assertEqual(len(opened), 1)                       # 窓が無いので、開き直す
        self.assertIn(self.m.TOKEN, opened[0])
        c = http.client.HTTPConnection("127.0.0.1", self.port, timeout=10)
        c.request("GET", "/events", headers={"X-Aikotoba": self.m.TOKEN})
        r, ev = c.getresponse(), None
        while not ev:
            line = r.fp.readline().strip()
            ev = json.loads(line) if line else None
        self.assertTrue(self.m.window_alive())
        self.assertTrue(self.m.hand_to_running([]))
        self.assertEqual(len(opened), 1)                       # 窓があるので、開かない
        r.close()
        c.close()
        self.assertFalse(self.m.window_alive())                # 閉じた窓は、すぐ分かる
        t = self.api("take", {"i": ev["files"][0]["i"]})
        self.assertEqual((t["info"]["name"], t["body"].decode("utf-8")), ("渡す", "霧"))
        self.m.write_json(self.m.LOCK_PATH, {"port": 1, "token": "古い"})
        self.assertFalse(self.m.hand_to_running([]))

    def test_前の版から持ってくる(self):
        old = self.tmp / "前"
        (old / "原稿").mkdir(parents=True)
        (old / "data" / "autosave").mkdir(parents=True)
        (old / "fonts").mkdir()
        (old / "原稿" / "甲.json").write_text('{"v":5}', "utf-8")
        (old / "原稿" / "乙.json").write_text('{"v":5}', "utf-8")
        time.sleep(.01)
        for n in ("甲", "名前のない原稿 12-01 0900"):
            p = old / "data" / "autosave" / (n + ".json")
            p.write_text('{"v":5,"new":1}', "utf-8")
            os.utime(p, (time.time() + 100, time.time() + 100))
        (old / "data" / "themes.json").write_text('[{"id":"m1"}]', "utf-8")
        (old / "fonts" / "a.ttf").write_bytes(b"x")
        self.api("create", {"name": "乙"}, BASE)
        before = {p: p.read_bytes() for p in old.rglob("*") if p.is_file()}
        n = self.m.bring_from(old)
        self.assertEqual(n, {"原稿": 1, "下書き": 2, "装い": 1, "字体": 1})
        self.assertTrue((self.docs / "甲（保存していない続き）.json").exists())
        self.assertFalse((self.docs / "乙.json").exists())
        self.assertEqual(before, {p: p.read_bytes() for p in old.rglob("*") if p.is_file()})
        self.assertEqual(self.m.bring_from(old), {"原稿": 0, "下書き": 0, "装い": 0, "字体": 0})

    def test_書き出しは上書きしない(self):
        a = self.api("export", {"folder": "灰の書", "name": "p1.png"}, b"1")
        b = self.api("export", {"folder": "灰の書", "name": "p1.png"}, b"2")
        self.assertNotEqual(a["place"], b["place"])
        self.assertEqual(Path(a["place"]).read_bytes(), b"1")

    def test_字体の名前(self):
        shutil.copy2(Path(__file__).resolve().parents[1] / "fixtures" / "shikaku.ttf", self.tmp / "fonts" / "abc.ttf")
        L = self.api("fonts")["items"]
        self.assertEqual(len(L), 1)
        self.assertGreater(len(L[0]["families"]), 1)
        self.assertEqual(self.ask("GET", "/font", {"i": L[0]["i"]})[0].status, 200)
        self.assertEqual(self.ask("GET", "/img", {"i": L[0]["i"]})[0].status, 404)       # 種類の違う番号では取れない


if __name__ == "__main__":
    sys.dont_write_bytecode = True
    unittest.main(verbosity=1)
