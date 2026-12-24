#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
写本工房 裏方（v5）
------------------------------------------------------------------
shahon.html を Edge か Chrome のアプリ窓で開き、原稿・控え・書き出し・字体・挿絵棚を
PC のフォルダにつなぎます。Python の標準部品だけで動きます。

  受け付け  : この PC の中（127.0.0.1）だけ。起動ごとの合言葉を、どの頼みでも確かめる
  場所      : 画面から PC の場所（パス）は受け取らない。受けるのは原稿の名前と、ここが配った番号だけ
  原稿      : 1 行に 1 つの出来事を書き足すだけのファイル（.shahon）。書くたびにディスクへ確定する
  ファイル  : 起動.bat やショートカットへ落とすと開く
  ふたつ目  : すでに窓が開いていれば、新しい窓は開かずにそちらへ渡す

  python shahon_server.py [ファイル…] [--browser] [--port N]
"""

import base64
import gc
import hashlib
import json
import mimetypes
import os
import re
import secrets
import shutil
import socket
import socketserver
import subprocess
import sys
import threading
import time
import urllib.parse
import urllib.request
import webbrowser
import zlib
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

APP_NAME = "写本工房"
VERSION = "5.0.0-trial.3"
APP_DIR = Path(__file__).resolve().parent
INDEX = "shahon.html"
PORT = 47325

MS_DIR = APP_DIR / "原稿"
EX_DIR = APP_DIR / "書き出し"
DATA_DIR = APP_DIR / "data"
FONT_DIR = APP_DIR / "fonts"
MIHON_DIR = APP_DIR / "見本"
CFG_PATH = DATA_DIR / "config.json"
PREFS_PATH = DATA_DIR / "prefs.json"
THEMES_PATH = DATA_DIR / "themes.json"
BUNREI_PATH = DATA_DIR / "bunrei.json"
LOCK_PATH = DATA_DIR / "launcher.json"
THUMB_DIR = DATA_DIR / "縮小図"
PROFILE_DIR = DATA_DIR / "window"

TOKEN = secrets.token_urlsafe(24)
IMG_EXT = {".png", ".jpg", ".jpeg", ".webp", ".bmp", ".gif"}
TEXT_EXT = {".txt", ".md", ".markdown"}
FONT_EXT = {".ttf": "font/ttf", ".otf": "font/otf", ".woff": "font/woff", ".woff2": "font/woff2"}
DOC_EXT = {".shahon", ".json"}
KEEP = 20                     # 控えは原稿ごとに 20 個まで
TRASH = "消した原稿"

CFG = {"watch_dirs": [], "export_dir": "", "manuscript_dir": "", "insert_max_edge": 2000, "port": PORT}


class Refuse(Exception):
    """画面へ、そのまま見せる断り。code は画面の側が場合分けに使う"""
    def __init__(self, msg, code=""):
        super().__init__(msg)
        self.code = code


# ------------------------------------------------------------------
# 設定と下ごしらえ
# ------------------------------------------------------------------
def ensure_dirs():
    for d in (MS_DIR, EX_DIR, DATA_DIR, FONT_DIR, THUMB_DIR):
        d.mkdir(parents=True, exist_ok=True)


def read_json(path, default):
    try:
        if path.exists():
            return json.loads(path.read_text("utf-8"))
    except Exception:
        pass
    return default


def replace_safe(path: Path, data: bytes):
    """途中で止まっても元のファイルが壊れないように書く：別名に書き、ディスクへ確定させてから置き換える"""
    tmp = path.with_name(path.name + ".tmp")
    with open(tmp, "wb") as fp:
        fp.write(data)
        fp.flush()
        os.fsync(fp.fileno())
    stubborn(lambda: tmp.replace(path))


def stubborn(fn):
    """Windows では、ウイルス対策などがファイルをつかんでいる間は書けない。少し待ってやり直す"""
    for i in range(8):
        try:
            return fn()
        except PermissionError:
            if i == 7:
                raise
            time.sleep(.05 * (i + 1))


WRITE_LOCK = threading.Lock()


def write_json(path, obj):
    with WRITE_LOCK:                           # 同じファイルを 2 か所から同時に書くと、別名のファイルを取り合う
        replace_safe(path, json.dumps(obj, ensure_ascii=False, indent=1).encode("utf-8"))


def load_config():
    CFG.update(read_json(CFG_PATH, {}))
    save_config()


def save_config():
    try:
        write_json(CFG_PATH, CFG)
    except Exception:
        pass


def ms_dir() -> Path:
    p = Path(CFG.get("manuscript_dir") or MS_DIR)
    p.mkdir(parents=True, exist_ok=True)
    return p


def bak_dir() -> Path:
    return ms_dir() / "控え"


def ex_dir() -> Path:
    p = Path(CFG.get("export_dir") or EX_DIR)
    p.mkdir(parents=True, exist_ok=True)
    return p


def watch_dirs():
    return [d for d in dict.fromkeys(CFG.get("watch_dirs") or []) if d and Path(d).is_dir()]


RESERVED = re.compile(r"(con|prn|aux|nul|com[0-9]|lpt[0-9])(\..*)?", re.I)


def safe_name(name, default="名前のない原稿") -> str:
    name = re.sub(r'[<>:"/\\|?*\x00-\x1f]', "_", str(name or ""))
    name = re.sub(r"\s+", " ", name).strip(" .")[:80].strip(" .")
    if not name or name == "控え":
        name = default
    return "_" + name if RESERVED.fullmatch(name) else name


def stamp() -> str:
    return datetime.now().strftime("%Y-%m-%d %H%M%S")


def when(ts) -> str:
    return datetime.fromtimestamp(ts).strftime("%Y-%m-%d %H:%M")


# ------------------------------------------------------------------
# 配った番号（画面に場所を見せないため）
# ------------------------------------------------------------------
class Tickets:
    def __init__(self):
        self.n, self.m, self.back, self.lock = 0, {}, {}, threading.Lock()

    def give(self, kind, path) -> int:
        key = (kind, str(path))
        with self.lock:
            if key not in self.back:
                self.n += 1
                self.back[key] = self.n
                self.m[self.n] = key
            return self.back[key]

    def take(self, kind, i) -> Path:
        k = self.m.get(int(i or 0))
        if not k or k[0] != kind:
            raise Refuse("その番号のものはありません")
        return Path(k[1])


TICKET = Tickets()


# ------------------------------------------------------------------
# 原稿
# ------------------------------------------------------------------
class Doc:
    """開いている原稿。最後に書いた時の大きさ・時刻・中身の和を覚え、よそで変わっていたら上書きしない"""
    def __init__(self, path: Path, last_n: int, crc: int, new=False):
        self.path, self.last_n, self.crc, self.new, self.lock, self.taken = path, last_n, crc, new, threading.Lock(), False
        self.mark()

    def mark(self):
        s = self.path.stat()
        self.size, self.mtime = s.st_size, s.st_mtime_ns

    def same(self) -> bool:
        try:
            s = self.path.stat()
        except FileNotFoundError:
            return False
        if s.st_size != self.size:
            return False
        if s.st_mtime_ns == self.mtime:
            return True
        # 時刻だけが違う：同期ソフトなどが触っただけかもしれないので、中身で確かめる
        if zlib.crc32(self.path.read_bytes()) != self.crc:
            return False
        self.mark()
        return True


DOCS = {}
DOC_LOCK = threading.Lock()


def doc_path(name, ext=".shahon") -> Path:
    if ext not in DOC_EXT:
        raise Refuse("開けない種類のファイルです")
    return ms_dir() / (safe_name(name) + ext)


def free_name(name) -> str:
    """まだ使っていない名前（前の版の .json とも重ならないように）"""
    base = name
    for i in range(2, 1000):
        if not any((ms_dir() / (name + e)).exists() for e in DOC_EXT):
            return name
        name = f"{base}（{i}）"
    raise Refuse("名前を決められません")


def last_number(data: bytes) -> int:
    """最後の行の通し番号"""
    for line in reversed(data.rstrip(b"\n").rsplit(b"\n", 40)):
        try:
            return int(json.loads(line).get("n") or 0)
        except Exception:
            continue
    return 0


def register(path: Path, data: bytes, new=False) -> int:
    with DOC_LOCK:
        for d in DOCS.values():
            if d.path == path:
                d.taken = True                 # 同じ原稿を開き直した：前の窓からは、もう書けない
        i = max(DOCS, default=0) + 1
        DOCS[i] = Doc(path, last_number(data), zlib.crc32(data), new)
        return i


def doc_of(i) -> Doc:
    d = DOCS.get(int(i or 0))
    if not d:
        raise Refuse("この原稿は開き直しが要ります", "gone")
    if d.taken:
        raise Refuse("この原稿を、ほかの窓で開いています", "taken")
    return d


def info_of(i: int):
    d = DOCS[i]
    return {"doc": i, "name": d.path.stem, "place": str(d.path), "at": when(d.mtime / 1e9)}


def api_open(q, body):
    """原稿を読む。.shahon は続きから書けるように番号を付けて返す。.json（前の版）は読むだけ"""
    name, ext = q.get("name", ""), q.get("ext", ".shahon")
    p = doc_path(name, ext)
    if not p.exists():
        raise Refuse("原稿が見つかりません：" + p.name)
    data = stubborn(p.read_bytes)
    if ext == ".json":
        return {"name": p.stem, "ext": ext, "place": str(p)}, data
    cut = False
    if data and not data.endswith(b"\n"):       # 書いている途中で電源が切れた最後の 1 行は捨てる
        keep = data.rfind(b"\n") + 1
        cut = True
        if keep:
            data = data[:keep]
            cut_to(p, keep)
    i = register(p, data)
    return dict(info_of(i), cut=cut), data


MADE = {}                     # 作るときの合札 → 番号（返事が届かずにもう一度頼まれても、2 つ作らない）


def api_create(q, body):
    """新しい原稿を作る。名前がなければ「名前のない原稿 月-日 時分」"""
    key = q.get("key")
    if key and key in MADE and MADE[key] in DOCS:
        append_to(DOCS[MADE[key]], body)
        return info_of(MADE[key])
    name = safe_name(q.get("name")) if q.get("name") else "名前のない原稿 " + datetime.now().strftime("%m-%d %H%M")
    if not body.endswith(b"\n"):
        raise Refuse("原稿の中身が途中で切れています")
    with DOC_LOCK:
        p = ms_dir() / (free_name(name) + ".shahon")
        with open(p, "xb") as fp:
            fp.write(body)
            fp.flush()
            os.fsync(fp.fileno())
    i = register(p, body, True)
    if key:
        MADE[key] = i
    return info_of(i)


def cut_to(path, size):
    """size より後ろを切り落とす"""
    try:
        if path.stat().st_size > size:
            with open(path, "r+b") as fp:
                fp.truncate(size)
                fp.flush()
                os.fsync(fp.fileno())
    except OSError:
        pass


def append_to(d: Doc, body: bytes):
    with d.lock:
        if not d.same():
            raise Refuse("この原稿は、ほかの所で書き換わっています", "changed")
        fresh, last = [], d.last_n
        for line in body.split(b"\n"):
            if not line.strip():
                continue
            n = int(json.loads(line).get("n") or 0)
            if n > last:                       # もう書いてある行（返事が届かずに送り直された分）は捨てる
                fresh.append(line)
                last = n
        if not fresh:
            return
        daily_backup(d)
        size, add = d.size, b"\n".join(fresh) + b"\n"

        def go():
            try:
                with open(d.path, "ab") as fp:
                    fp.write(add)
                    fp.flush()
                    os.fsync(fp.fileno())
            except OSError:
                cut_to(d.path, size)           # 途中までしか書けなかったら、書く前の姿へ戻す
                raise
        stubborn(go)
        d.last_n, d.crc = last, zlib.crc32(add, d.crc)
        d.mark()


def api_append(q, body):
    append_to(doc_of(q.get("doc")), body)
    return {"at": datetime.now().strftime("%H:%M")}


def api_pack(q, body):
    """まとめ直した原稿で置き換える"""
    d = doc_of(q.get("doc"))
    if not body.endswith(b"\n"):
        raise Refuse("原稿の中身が途中で切れています")
    with d.lock:
        if not d.same():
            raise Refuse("この原稿は、ほかの所で書き換わっています", "changed")
        if d.last_n != int(q.get("upto") or -1):
            raise Refuse("まとめ直している間に、続きが書かれました", "later")
        replace_safe(d.path, body)
        d.last_n, d.crc = last_number(body), zlib.crc32(body)
        d.mark()
    return {"kb": round(d.size / 1024)}


# ---------- 控え ----------
def backups_in(name):
    f = bak_dir() / name
    return sorted((p for p in f.iterdir() if p.suffix == ".shahon"), key=lambda p: p.name) if f.is_dir() else []


def backup(d: Doc) -> str:
    f = bak_dir() / d.path.stem
    f.mkdir(parents=True, exist_ok=True)
    to = f / (stamp() + ".shahon")
    if not to.exists():
        shutil.copyfile(d.path, to)
    for old in backups_in(d.path.stem)[:-KEEP]:
        old.unlink(missing_ok=True)
    return to.stem


def daily_backup(d: Doc):
    """その日に初めて直すとき、直す前の姿を控えに取る"""
    if d.new:
        return
    try:
        today = datetime.now().strftime("%Y-%m-%d")
        if not any(p.name.startswith(today) for p in backups_in(d.path.stem)):
            backup(d)
        d.new = True                           # 1 度見れば、この窓ではもう見なくてよい
    except OSError:
        pass


def api_backup(q, body):
    d = doc_of(q.get("doc"))
    with d.lock:
        return {"name": backup(d)}


def api_backups(q, body):
    name = safe_name(q.get("name"))
    return {"items": [{"file": p.stem, "at": p.stem[:10] + " " + p.stem[11:13] + ":" + p.stem[13:15], "kb": max(1, round(p.stat().st_size / 1024))} for p in reversed(backups_in(name))]}


def api_open_backup(q, body):
    p = bak_dir() / safe_name(q.get("name")) / (safe_name(q.get("file")) + ".shahon")
    if not p.is_file():
        raise Refuse("その控えは見つかりません")
    data = p.read_bytes()
    return {"name": p.parent.name, "file": p.stem}, data[:data.rfind(b"\n") + 1]


# ---------- 一覧・名前・消す ----------
def thumb_path(name) -> Path:
    return THUMB_DIR / (hashlib.sha1(name.encode("utf-8")).hexdigest()[:20] + ".jpg")


def api_list(q, body):
    seen, out = set(), []
    files = [p for p in ms_dir().iterdir() if p.is_file() and p.suffix in DOC_EXT]
    for p in sorted(files, key=lambda p: p.suffix, reverse=True):      # 同じ名前なら .shahon を優先
        if p.stem in seen:
            continue
        seen.add(p.stem)
        s = p.stat()
        out.append({"name": p.stem, "ext": p.suffix, "at": when(s.st_mtime), "t": s.st_mtime, "kb": max(1, round(s.st_size / 1024)), "thumb": thumb_path(p.stem).exists()})
    out.sort(key=lambda x: x["t"], reverse=True)
    tr = bak_dir() / TRASH
    gone = [{"file": p.name, "name": p.stem[:-18].rstrip() or p.stem, "at": when(p.stat().st_mtime)} for p in sorted(tr.iterdir(), key=lambda p: p.stat().st_mtime, reverse=True) if p.suffix in DOC_EXT] if tr.is_dir() else []
    return {"items": out, "trash": gone[:40]}


def api_rename(q, body):
    d, name = doc_of(q.get("doc")), safe_name(q.get("name"))
    with d.lock:
        old = d.path.stem
        if name == old:
            return info_of(int(q["doc"]))
        for e in DOC_EXT:
            t = ms_dir() / (name + e)
            if t.exists() and not (name.lower() == old.lower() and t.suffix == d.path.suffix):
                raise Refuse(f"「{name}」という原稿が、もうあります", "exists")
        to = d.path.with_name(name + d.path.suffix)
        stubborn(lambda: d.path.rename(to))
        d.path = to
        d.mark()
    for a, b in ((bak_dir() / old, bak_dir() / name), (thumb_path(old), thumb_path(name))):
        try:
            if a.exists() and not b.exists():
                a.rename(b)
        except OSError:
            pass
    return info_of(int(q["doc"]))


def api_trash(q, body):
    p = doc_path(q.get("name"), q.get("ext", ".shahon"))
    if not p.exists():
        raise Refuse("原稿が見つかりません：" + p.name)
    tr = bak_dir() / TRASH
    tr.mkdir(parents=True, exist_ok=True)
    stubborn(lambda: p.replace(tr / f"{p.stem} {stamp()}{p.suffix}"))
    with DOC_LOCK:
        for i in [i for i, d in DOCS.items() if d.path == p]:
            del DOCS[i]
    return {}


def api_untrash(q, body):
    p = bak_dir() / TRASH / Path(str(q.get("file") or "")).name
    if not p.is_file():
        raise Refuse("見つかりません")
    name = free_name(p.stem[:-18].rstrip() or p.stem)
    stubborn(lambda: p.rename(ms_dir() / (name + p.suffix)))
    return {"name": name, "ext": p.suffix}


def api_thumb(q, body):
    if len(body) > 400_000 or not body.startswith(b"\xff\xd8"):
        raise Refuse("縮小図の形式が違います")
    replace_safe(thumb_path(doc_of(q.get("doc")).path.stem), body)
    return {}


# ---------- 書き出し ----------
def api_export(q, body):
    d = ex_dir() / safe_name(q.get("folder"), stamp())
    d.mkdir(parents=True, exist_ok=True)
    want = Path(safe_name(q.get("name"), "絵.png"))
    ext = want.suffix.lower() if want.suffix.lower() in {".png", ".jpg", ".webp", ".psd", ".txt", ".md", ".json", ".zip"} else ".png"
    for i in range(1, 1000):
        p = d / (want.stem + ("" if i == 1 else f"（{i}）") + ext)
        try:
            with open(p, "xb") as fp:
                fp.write(body)
            break
        except FileExistsError:
            continue
    return {"place": str(p), "folder": str(d), "id": TICKET.give("folder", d), "kb": max(1, round(len(body) / 1024))}


# ---------- 挿絵棚 ----------
def api_shelf(q, body):
    dirs = watch_dirs()
    k = int(q.get("dir") or 0)
    d = Path(dirs[k]) if k < len(dirs) else None
    items = []
    if d:
        flt = (q.get("filter") or "").lower()
        files = [p for p in d.iterdir() if p.suffix.lower() in IMG_EXT and flt in p.name.lower()]
        files.sort(key=lambda p: p.stat().st_mtime, reverse=True)
        items = [{"i": TICKET.give("img", p), "name": p.name, "at": datetime.fromtimestamp(p.stat().st_mtime).strftime("%m/%d %H:%M")} for p in files[:int(q.get("limit") or 120)]]
    return {"dir": k, "dirs": [{"name": Path(x).name or x, "place": x} for x in dirs], "items": items}


def api_shelf_remove(q, body):
    dirs = watch_dirs()
    k = int(q.get("dir") or 0)
    CFG["watch_dirs"] = [d for i, d in enumerate(dirs) if i != k]
    save_config()
    return api_shelf({}, b"")


# ---------- 字体 ----------
def font_meta(path):
    """字体ファイルの中の名前（家族名・日本語名）と太さ・斜体を読む。TTF／OTF／TTC（最初の 1 つ）／WOFF。
    WOFF2 は中が圧縮されていて標準部品では読めないので、ファイル名だけを使う。"""
    import struct
    import zlib
    meta = {"families": [], "weight": 400, "italic": False}
    try:
        with open(path, "rb") as f:
            head = f.read(12)
            tag = head[:4]
            if tag == b"wOF2":
                return meta
            woff = tag == b"wOFF"
            base = 0
            if tag == b"ttcf":
                f.seek(12)
                base = struct.unpack(">I", f.read(4))[0]
                f.seek(base)
                head = f.read(12)
            if woff:
                f.seek(0)
                h = f.read(44)
                num = struct.unpack(">H", h[12:14])[0]
                tables = {}
                for _ in range(num):
                    t, off, clen, olen, _cs = struct.unpack(">4sIIII", f.read(20))
                    tables[t] = (off, clen, olen)
            else:
                num = struct.unpack(">H", head[4:6])[0]
                tables = {}
                for _ in range(num):
                    t, _cs, off, ln = struct.unpack(">4sIII", f.read(16))
                    tables[t] = (off, ln, ln)

            def table(t):
                if t not in tables:
                    return None
                off, clen, olen = tables[t]
                if clen > 8 * 1024 * 1024:
                    return None
                f.seek(off)
                d = f.read(clen)
                return zlib.decompress(d) if woff and clen < olen else d

            nm = table(b"name")
            if nm:
                _fmt, count, soff = struct.unpack(">HHH", nm[:6])
                names = []
                for i in range(count):
                    pid, eid, lid, nid, ln, off = struct.unpack(">HHHHHH", nm[6 + i * 12: 18 + i * 12])
                    if nid not in (1, 16):
                        continue
                    raw = nm[soff + off: soff + off + ln]
                    if pid == 3 or pid == 0:
                        v = raw.decode("utf-16-be", "ignore")
                    elif pid == 1 and eid == 0:
                        v = raw.decode("latin-1", "ignore")
                    else:
                        continue
                    v = v.strip("\x00 ").strip()
                    # 型の名前（nameID 16）を先に、家族名（1）を後に
                    if v:
                        names.append((0 if nid == 16 else 1, v))
                for _, v in sorted(names, key=lambda x: x[0]):
                    if v not in meta["families"]:
                        meta["families"].append(v)
            os2 = table(b"OS/2")
            if os2 and len(os2) >= 64:
                meta["weight"] = max(100, min(900, struct.unpack(">H", os2[4:6])[0] or 400))
                meta["italic"] = bool(struct.unpack(">H", os2[62:64])[0] & 1)
    except Exception:
        pass
    return meta


def api_fonts(q, body):
    out = []
    for f in sorted(FONT_DIR.iterdir()) if FONT_DIR.exists() else []:
        if f.suffix.lower() in FONT_EXT and f.is_file():
            m = font_meta(f)
            out.append({"i": TICKET.give("font", f), "file": f.name, "families": m["families"] + ([f.stem] if f.stem not in m["families"] else []), "weight": m["weight"], "italic": m["italic"]})
    return {"place": str(FONT_DIR), "items": out}


# ---------- フォルダを選ぶ・開く ----------
ASK_LOCK = threading.Lock()


def ask_dir(title):
    if not ASK_LOCK.acquire(blocking=False):
        raise Refuse("フォルダを選ぶ窓が、もう開いています。ほかの窓の後ろに隠れているかもしれません")
    root = None
    try:
        import tkinter as tk
        from tkinter import filedialog
        root = tk.Tk()
        root.withdraw()
        root.attributes("-topmost", True)
        d = filedialog.askdirectory(title=title)
        root.destroy()
        return d or ""
    except Exception:
        return ""
    finally:
        root = None
        gc.collect()                           # 窓の後片付けは、開いた糸の中で済ませる（ほかの糸で片付くと、Python ごと落ちることがある）
        ASK_LOCK.release()


def api_pick(q, body):
    what = q.get("what")
    titles = {"watch": "挿絵棚に足すフォルダ", "export_dir": "画像の書き出し先", "manuscript_dir": "原稿の置き場所"}
    if what not in titles:
        raise Refuse("選べないものです")
    d = ask_dir(titles[what])
    if d:
        if what == "watch":
            CFG["watch_dirs"] = [d] + [x for x in CFG.get("watch_dirs") or [] if x != d]
        else:
            CFG[what] = d
        save_config()
    return dict(api_ping({}, b""), picked=bool(d))


def bring_from(old: Path):
    """前の写本工房（4.2 と、前の試し版）のフォルダから、原稿・下書き・装い・文例・字体を写す。前のフォルダは読むだけ"""
    if not (old / "data").is_dir() and not (old / "原稿").is_dir():
        raise Refuse("写本工房のフォルダではないようです。起動.bat のあるフォルダを選んでください")
    if old.resolve() == APP_DIR:
        raise Refuse("それは、いま開いている写本工房のフォルダです")
    n = {"原稿": 0, "下書き": 0, "装い": 0, "文例": 0, "字体": 0}
    cfg = read_json(old / "data" / "config.json", {})
    src = Path(cfg.get("manuscript_dir") or old / "原稿")
    if not src.is_dir():
        src = old / "原稿"
    have = {p.stem.lower() for p in ms_dir().iterdir() if p.suffix in DOC_EXT}
    names = [p for p in sorted(src.iterdir()) if p.is_file() and p.suffix in DOC_EXT and p.stem.lower() not in have] if src.is_dir() else []
    for p in names:                            # 同じ名前の .json（前の形）と .shahon（その続き）は、両方とも写す
        shutil.copy2(p, ms_dir() / p.name)
    n["原稿"] = len({p.stem for p in names})
    auto = old / "data" / "autosave"
    for p in sorted(auto.glob("*.json")) if auto.is_dir() else []:
        ms = src / p.name
        if ms.exists() and p.stat().st_mtime <= ms.stat().st_mtime + 2:
            continue
        name = p.stem if p.stem.startswith("名前のない原稿") else p.stem + "（保存していない続き）"
        t = ms_dir() / (name + ".json")
        if not t.exists() and not t.with_suffix(".shahon").exists():
            shutil.copy2(p, t)
            n["下書き"] += 1
    for path, what in ((THEMES_PATH, "装い"), (BUNREI_PATH, "文例")):
        theirs = read_json(old / "data" / path.name, [])
        if isinstance(theirs, list) and theirs:
            mine = read_json(path, [])
            known = {json.dumps(x, sort_keys=True) for x in mine}
            fresh = [x for x in theirs if json.dumps(x, sort_keys=True) not in known]
            if fresh:
                write_json(path, mine + fresh)
                n[what] = len(fresh)
    fd = old / "fonts"
    for p in sorted(fd.iterdir()) if fd.is_dir() else []:
        if p.suffix.lower() in FONT_EXT and not (FONT_DIR / p.name).exists():
            shutil.copy2(p, FONT_DIR / p.name)
            n["字体"] += 1
    dirs = [d for d in (cfg.get("watch_dirs") or [cfg.get("watch_dir")]) if d]
    CFG["watch_dirs"] = list(dict.fromkeys((CFG.get("watch_dirs") or []) + dirs))
    save_config()
    return n


def api_bring(q, body):
    d = ask_dir("前の写本工房のフォルダ（起動.bat のある所）")
    return {"n": bring_from(Path(d))} if d else {"n": None}


def api_reveal(q, body):
    what = q.get("what")
    p = {"manuscripts": ms_dir, "exports": ex_dir, "fonts": lambda: FONT_DIR, "backups": bak_dir}.get(what, lambda: None)()
    if what == "folder":
        p = TICKET.take("folder", q.get("i"))
    elif what == "shelf":
        p = Path(watch_dirs()[int(q.get("i") or 0)])
    if p is None:
        raise Refuse("開けないフォルダです")
    if what == "backups":
        p.mkdir(parents=True, exist_ok=True)
    if sys.platform.startswith("win"):
        os.startfile(str(p))
    else:
        subprocess.Popen(["open" if sys.platform == "darwin" else "xdg-open", str(p)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    return {}


# ---------- 好み・登録した装い ----------
def api_prefs(q, body):
    if body:
        v = json.loads(body)
        if not isinstance(v, dict):
            raise Refuse("好みの形式が違います")
        write_json(PREFS_PATH, v)
        return {}
    return {"prefs": read_json(PREFS_PATH, {})}


def keep_list(path, key, body):
    """一覧を 1 つのファイルに持つ。中身が付いていれば書き、無ければ読む"""
    if not body:
        return {key: read_json(path, [])}
    v = json.loads(body)
    if not isinstance(v, list):
        raise Refuse("一覧の形式が違います")
    write_json(path, v)
    return {}


def api_themes(q, body):
    return keep_list(THEMES_PATH, "themes", body)


def api_bunrei(q, body):
    """自分で残した文例"""
    return keep_list(BUNREI_PATH, "bunrei", body)


def disk_speed():
    """1 行を書いてディスクへ確定するのにかかる時間（ミリ秒）。12 回の真ん中"""
    p, ts = DATA_DIR / "速さを測る.tmp", []
    try:
        for _ in range(12):
            t = time.perf_counter()
            with open(p, "ab") as fp:
                fp.write(b"x" * 120 + b"\n")
                fp.flush()
                os.fsync(fp.fileno())
            ts.append((time.perf_counter() - t) * 1000)
    finally:
        p.unlink(missing_ok=True)
    return round(sorted(ts)[len(ts) // 2], 2)


def api_ping(q, body):
    return {"app": APP_NAME, "version": VERSION, "window": WINDOW_KIND, "insert_max_edge": CFG.get("insert_max_edge", 2000),
            "manuscripts": str(ms_dir()), "exports": str(ex_dir()), "fonts": str(FONT_DIR), "watch": len(watch_dirs()), "mihon": MIHON_DIR.is_dir()}


def api_check(q, body):
    """「この PC で動くか調べる」の、裏方の分"""
    import platform
    return {"python": platform.python_version(), "os": platform.platform(), "fsync_ms": disk_speed(), "window": WINDOW_KIND, "place": str(APP_DIR)}


# ---------- 落とされたファイル ----------
EVENTS = []
EVENT_LOCK = threading.Condition()

# 窓の出入り。時刻は time.monotonic()
WINDOWS = []                  # つながっている窓の番号。後ろほど新しい
HEARING = [0]                 # そのうち、いちばん新しい窓。窓が無ければ 0
NUMBER = [0]                  # 窓に配った番号
CAME = [0.0]                  # 最後に窓がつながった時刻
LEFT = [0.0]                  # 最後の窓がいなくなった時刻
SAID = [False]                # いなくなるとき、窓が「閉じる」と知らせてきたか
ASKED = [0.0]                 # 窓から最後に頼みが来た時刻
EXPECT = [0.0]                # 窓を開いたところ。この時刻までは、つながるのを待つ
CLOSING = [False]             # 終わると決めた。ここから先は、ふたつ目の起動を受けない
SENT = {}                     # 閉じる瞬間の分：窓の番号 → [届いた数, 窓が「送った」と言った数]
OLD = [""]                    # いきなり止められた、前の裏方の合言葉
COMING = 30                   # 開いた窓がつながるまで、長くてもこの秒数を待つ
GRACE = 12                    # 読み直し（F5）の間は窓が消えて見えるので、この秒数は待つ
LOST = 6                      # 開いたものがすぐ終わり、この秒数がたっても窓が来なければ、開き直す


def window_came() -> int:
    with EVENT_LOCK:
        NUMBER[0] += 1
        WINDOWS.append(NUMBER[0])
        HEARING[0], CAME[0], LEFT[0], SAID[0], EXPECT[0] = NUMBER[0], time.monotonic(), 0.0, False, 0.0
        return NUMBER[0]


def window_gone(me, said=False):
    """窓がいなくなった。said：窓から「閉じる」と知らせてきた（つながりが切れるのを待たない）"""
    with EVENT_LOCK:
        if me in WINDOWS:
            WINDOWS.remove(me)
            HEARING[0] = WINDOWS[-1] if WINDOWS else 0
            if not WINDOWS:
                LEFT[0], SAID[0] = time.monotonic(), said
            EVENT_LOCK.notify_all()


def window_alive() -> bool:
    """窓がつながっているか。閉じた窓は、2 度目に書いたときに切れたと分かる"""
    for _ in range(3):
        if not HEARING[0]:
            return False
        with EVENT_LOCK:
            EVENT_LOCK.notify_all()
        time.sleep(.12)
    return bool(HEARING[0])


def push_files(paths):
    """開いている窓へ「このファイルを開いて」と渡す"""
    out = []
    for s in paths:
        p = Path(s)
        ext = p.suffix.lower()
        if p.is_file() and ext in DOC_EXT | TEXT_EXT | IMG_EXT:
            at_home = ext in DOC_EXT and p.resolve().parent == ms_dir().resolve()
            out.append({"i": TICKET.give("drop", p), "name": p.stem, "ext": ext, "home": at_home})
    if out:
        with EVENT_LOCK:
            EVENTS.append({"type": "files", "files": out})
            EVENT_LOCK.notify_all()
    return len(out)


def api_take(q, body):
    p = TICKET.take("drop", q.get("i"))
    raw = p.read_bytes()
    if p.suffix.lower() in TEXT_EXT:
        for enc in ("utf-8-sig", "cp932", "utf-16"):
            try:
                raw = raw.decode(enc).encode("utf-8")
                break
            except Exception:
                continue
        else:
            raise Refuse("文字コードが分かりません：" + p.name)
    return {"name": p.stem, "ext": p.suffix.lower(), "mime": mimetypes.guess_type(p.name)[0] or "application/octet-stream"}, raw


API = {k[4:]: v for k, v in list(globals().items()) if k.startswith("api_")}


class Busy:
    """いま受け取っている仕事の数（書いている途中で終わらないように）"""
    def __init__(self):
        self.n, self.lock = 0, threading.Lock()

    def __enter__(self):
        with self.lock:
            self.n += 1

    def __exit__(self, *a):
        with self.lock:
            self.n -= 1


BUSY = Busy()


# ------------------------------------------------------------------
# HTTP
# ------------------------------------------------------------------
def csp(html: bytes) -> str:
    """この HTML に書いてある script だけを動かし、外との通信はブラウザの側でも止める"""
    hs = " ".join("'sha256-" + base64.b64encode(hashlib.sha256(s).digest()).decode() + "'" for s in re.findall(rb"<script[^>]*>(.*?)</script>", html, re.S))
    return ("default-src 'none'; script-src " + hs + "; style-src 'unsafe-inline'; img-src 'self' data: blob:; font-src data: blob:; "
            "connect-src 'self' data: blob:; worker-src blob:; frame-src 'self'; frame-ancestors 'self'; base-uri 'none'; form-action 'none'")


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    disable_nagle_algorithm = True             # 小さな返事をためずに、すぐ送る（Windows では、ためると 1 回ごとに 0.2 秒待つことがある）

    def log_message(self, *a):
        pass

    def _send(self, code, body: bytes, ctype, extra=None):
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        if "Cache-Control" not in (extra or {}):
            self.send_header("Cache-Control", "no-store")
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(body)

    def _json(self, obj, code=200):
        self._send(code, json.dumps(obj, ensure_ascii=False).encode("utf-8"), "application/json; charset=utf-8")

    def _no(self, code, msg, why=""):
        self._json({"ok": False, "error": msg, "code": why}, code)

    def _home(self) -> str:
        return "127.0.0.1:%d" % self.server.server_address[1]

    def _guard(self, write) -> bool:
        """宛先（Host）と、書く頼みの出どころ（Origin）を確かめる。よそのサイトからの頼みは受けない"""
        if self.headers.get("Host") != self._home():
            self._no(403, "宛先が違います")
            return False
        site = self.headers.get("Sec-Fetch-Site")
        if site and site not in ("same-origin", "none"):
            self._no(403, "よそのサイトからの頼みは受けません")
            return False
        if write and self.headers.get("Origin") != "http://" + self._home():
            self._no(403, "出どころが違います")
            return False
        return True

    def _token(self, given) -> bool:
        return secrets.compare_digest(str(given or "").encode("utf-8"), TOKEN.encode("utf-8"))

    def _stranger(self):
        """合言葉が違う。ただし、いきなり止められた前の裏方の合言葉を知っている窓には、いまの合言葉を教える。
        黒い窓だけを閉じてしまっても、起動.bat をもう一度開けば、開いたままの窓がそのまま使えるように"""
        given = str(self.headers.get("X-Aikotoba") or "").encode("utf-8")
        if OLD[0] and secrets.compare_digest(given, OLD[0].encode("utf-8")):
            return self._json({"ok": False, "error": "裏方が入れ替わりました", "code": "old", "t": TOKEN}, 403)
        return self._no(403, "合言葉が違います")

    def do_GET(self):
        if not self._guard(False):
            return
        u = urllib.parse.urlparse(self.path)
        path = urllib.parse.unquote(u.path)
        # 合言葉なしで渡すのは、本体の HTML・アイコン・見本の絵だけ（どれも中に秘密は無い）
        if path in ("/", "/" + INDEX):
            html = (APP_DIR / INDEX).read_bytes()
            return self._send(200, html, "text/html; charset=utf-8", {"Content-Security-Policy": csp(html)})
        if path in ("/favicon.ico", "/icon.png"):
            f = next(iter(sorted(APP_DIR.glob("*.ico" if path == "/favicon.ico" else "*_icon.png"))), None)
            return self._send(200, f.read_bytes(), "image/x-icon" if path == "/favicon.ico" else "image/png") if f else self._send(404, b"", "text/plain")
        m = re.fullmatch(r"/mihon/([a-z0-9]+)\.webp", path)
        if m:
            f = MIHON_DIR / (m.group(1) + ".webp")
            return self._send(200, f.read_bytes(), "image/webp", {"Cache-Control": "max-age=86400"}) if f.is_file() else self._send(404, b"", "text/plain")
        if not self._token(self.headers.get("X-Aikotoba")):
            return self._stranger()
        q = dict(urllib.parse.parse_qsl(u.query))
        try:
            if path == "/img":
                f = TICKET.take("img", q.get("i"))
                return self._send(200, f.read_bytes(), mimetypes.guess_type(f.name)[0] or "image/png", {"Cache-Control": "private, max-age=600"})
            if path == "/font":
                f = TICKET.take("font", q.get("i"))
                return self._send(200, f.read_bytes(), FONT_EXT[f.suffix.lower()])
            if path == "/thumb":
                f = thumb_path(safe_name(q.get("name")))
                return self._send(200, f.read_bytes(), "image/jpeg") if f.is_file() else self._send(404, b"", "text/plain")
        except (Refuse, OSError) as e:
            return self._no(404, str(e))
        if path == "/events":
            return self._events()
        return self._no(404, "ありません")

    def _events(self):
        """開いている窓へ、落とされたファイルを渡す。1 行に 1 つ"""
        self.send_response(200)
        self.send_header("Content-Type", "application/x-ndjson; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Connection", "close")
        self.end_headers()
        self.close_connection = True
        me = window_came()
        try:
            self.wfile.write(json.dumps({"type": "you", "id": me}).encode("utf-8") + b"\n")      # 窓に番号を教える（閉じるとき、この番号で知らせてくる）
            self.wfile.flush()
            while True:
                with EVENT_LOCK:
                    if not (EVENTS and HEARING[0] == me):
                        EVENT_LOCK.wait(timeout=10)
                    if me not in WINDOWS:                 # 「閉じる」と知らせてきた。まだ生きている窓なら、つなぎ直してくる
                        return
                    fresh = []
                    if HEARING[0] == me:                  # 渡すのは、いちばん新しい窓だけ
                        fresh, EVENTS[:] = EVENTS[:], []  # 渡したものは忘れる（読み直した窓が、もう一度開かないように）
                try:
                    self.wfile.write(b"".join(json.dumps(e, ensure_ascii=False).encode("utf-8") + b"\n" for e in fresh) or b"\n")
                    self.wfile.flush()
                except Exception:
                    with EVENT_LOCK:
                        EVENTS[:0] = fresh       # 渡せなかったものは、次の窓のために戻す
                    raise
        except Exception:
            return
        finally:
            window_gone(me)

    def do_POST(self):
        with BUSY:                             # 受け取っている間は、窓が閉じても裏方を終わらせない
            self._post()

    def _post(self):
        u = urllib.parse.urlparse(self.path)
        try:
            body = self.rfile.read(int(self.headers.get("Content-Length") or 0))
        except Exception:
            return self._no(400, "頼みを読めません")
        if u.path == "/hand":                  # ふたつ目の起動から：ファイルを渡す（ブラウザからではないので Origin は無い）
            if self.headers.get("Host") != self._home() or self.headers.get("Origin") or not self._token(self.headers.get("X-Aikotoba")):
                return self._no(403, "受けられません")
            j = json.loads(body or b"{}")
            if j.get("ask"):                   # 開き直した窓が来たか
                return self._json({"ok": True, "window": bool(HEARING[0])})
            there = window_alive()             # 先に確かめる（閉じた窓に渡してしまわないように）
            with EVENT_LOCK:
                if CLOSING[0]:
                    return self._no(503, "終わるところです")
                there = there or time.monotonic() < EXPECT[0]             # いま開きかけの窓があれば、もう 1 つは開かせない
                if not there:
                    EXPECT[0] = time.monotonic() + COMING
            return self._json({"ok": True, "window": there, "n": push_files(j.get("paths") or [])})
        if not self._guard(True):
            return
        if u.path == "/last":                  # 窓を閉じる瞬間の分。ヘッダーを付けられないので、合言葉は中身に入る
            try:
                j = json.loads(body)
                if not self._token(j.get("t")):
                    return self._no(403, "合言葉が違います")
                if j.get("bye"):
                    SENT.setdefault(int(j["bye"]), [0, 0])[1] = int(j.get("sent") or 0)
                    window_gone(int(j["bye"]), True)
                    return self._json({"ok": True})
                SENT.setdefault(int(j.get("w") or 0), [0, 0])[0] += 1
                lines = str(j.get("lines") or "").encode("utf-8")
                if j.get("doc"):
                    append_to(doc_of(j["doc"]), lines)
                else:
                    api_create({"name": j.get("name") or "", "key": j.get("key") or ""}, lines)
                return self._json({"ok": True})
            except Refuse as e:
                return self._no(200, str(e), e.code)
            except Exception as e:
                return self._no(200, "%s: %s" % (type(e).__name__, e))
        if not self._token(self.headers.get("X-Aikotoba")):
            return self._stranger()
        ASKED[0] = time.monotonic()
        fn = API.get(u.path[5:]) if u.path.startswith("/api/") else None
        if not fn:
            return self._no(404, "ありません")
        try:
            r = fn(dict(urllib.parse.parse_qsl(u.query, keep_blank_values=True)), body)
        except Refuse as e:
            return self._no(200, str(e), e.code)
        except Exception as e:
            return self._no(200, "%s: %s" % (type(e).__name__, e), "error")
        if isinstance(r, tuple):               # 中身（原稿・絵）はそのまま、添え書きはヘッダーで
            return self._send(200, r[1], "application/octet-stream", {"X-Info": urllib.parse.quote(json.dumps(r[0], ensure_ascii=False))})
        return self._json(dict(r, ok=True))


# ------------------------------------------------------------------
# ひとつだけ開く
# ------------------------------------------------------------------
def tell(info, what):
    """動いている裏方へ、ふたつ目の起動から話しかける。返事が無ければ None"""
    try:
        req = urllib.request.Request(f"http://127.0.0.1:{info['port']}/hand", data=json.dumps(what).encode("utf-8"), headers={"X-Aikotoba": info["token"]})
        with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(req, timeout=3) as r:
            ans = json.loads(r.read().decode("utf-8"))
        return ans if ans.get("ok") else None
    except Exception:
        return None


def hand_to_running(paths):
    """すでに動いていれば、ファイルを渡して True"""
    info = read_json(LOCK_PATH, None)
    if not info or not info.get("port") or not info.get("token"):
        return False
    ans = tell(info, {"paths": [str(Path(p).resolve()) for p in paths]})
    if not ans:
        return False
    if ans.get("window"):
        raise_window()
    else:                                      # 裏方だけが残っていて、窓が無い：窓を開き直す
        url = f"http://127.0.0.1:{info['port']}/#t={info['token']}" + ("&open=1" if paths else "")
        see(open_window(url), url, lambda: bool((tell(info, {"ask": 1}) or {}).get("window")))
    return True


def raise_window():
    """開いている写本工房の窓を手前に出す（Windows だけ。出せなくても困らない）"""
    if os.name != "nt":
        return
    try:
        import ctypes
        from ctypes import wintypes
        u, found = ctypes.windll.user32, []
        for f, a in ((u.GetWindowTextW, [wintypes.HWND, wintypes.LPWSTR, ctypes.c_int]), (u.IsWindowVisible, [wintypes.HWND]), (u.IsIconic, [wintypes.HWND]), (u.ShowWindow, [wintypes.HWND, ctypes.c_int]), (u.SetForegroundWindow, [wintypes.HWND])):
            f.argtypes = a

        def each(h, _):
            t = ctypes.create_unicode_buffer(400)
            if u.IsWindowVisible(h) and u.GetWindowTextW(h, t, 400) and t.value.endswith("— " + APP_NAME):
                found.append(h)
            return True
        kind = ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)
        u.EnumWindows.argtypes = [kind, wintypes.LPARAM]
        u.EnumWindows(kind(each), 0)
        for h in found[:1]:
            if u.IsIconic(h):
                u.ShowWindow(h, 9)
            u.SetForegroundWindow(h)
    except Exception:
        pass


# ------------------------------------------------------------------
# 窓
# ------------------------------------------------------------------
WINDOW_KIND = ""


def find_browser():
    """Edge → Chrome の順に探す（Windows 以外では PATH から）"""
    cands = []
    if sys.platform.startswith("win"):
        env = os.environ.get
        for base in (env("ProgramFiles(x86)"), env("ProgramFiles"), env("LOCALAPPDATA")):
            if base:
                cands.append(("edge", Path(base) / "Microsoft" / "Edge" / "Application" / "msedge.exe"))
        for base in (env("ProgramFiles"), env("ProgramFiles(x86)"), env("LOCALAPPDATA")):
            if base:
                cands.append(("chrome", Path(base) / "Google" / "Chrome" / "Application" / "chrome.exe"))
    else:
        for kind, names in (("edge", ["microsoft-edge", "microsoft-edge-stable"]), ("chrome", ["google-chrome", "chromium", "chromium-browser"])):
            cands += [(kind, Path(w)) for w in (shutil.which(n) for n in names) if w]
    for kind, p in cands:
        if p.exists():
            return kind, str(p)
    return "", ""


def open_window(url, force_browser=False):
    """アプリ窓を開き、閉じるまで待てる Popen を返す（待てないときは None）"""
    global WINDOW_KIND
    if not force_browser:
        kind, exe = find_browser()
        if exe:
            PROFILE_DIR.mkdir(parents=True, exist_ok=True)
            args = [exe, f"--app={url}", f"--user-data-dir={PROFILE_DIR}", "--window-size=1600,1020", "--no-first-run",
                    "--no-default-browser-check", "--disable-features=Translate,msEdgeShopping", "--ignore-gpu-blocklist"]
            try:
                WINDOW_KIND = kind
                return subprocess.Popen(args)
            except Exception:
                pass
    WINDOW_KIND = "browser"
    webbrowser.open(url)
    return None


def see(proc, url, there):
    """開いた窓がつながるのを見届ける。返りは、見張る相手（開き直したら新しいほう）。
    閉じかけの Edge／Chrome に窓を頼むと、窓が出ないまま終わることがある。そのときは 1 度だけ開き直す"""
    if proc is None:
        return None
    t0, over = time.monotonic(), 0.0
    while time.monotonic() - t0 < COMING:
        if there():
            break
        now = time.monotonic()
        if proc.poll() is not None:
            over = over or now
            if over - t0 > 3:                  # しばらく動いてから終わった：使う人が、すぐに閉じた
                break
            if now - over > LOST:
                EXPECT[0] = now + COMING
                return open_window(url) or proc
        time.sleep(.3)
    return proc


def stay(proc):
    """窓が全部閉じるまで待つ。
      ・開いた Edge／Chrome（proc）が終わったら、窓はもう無い
      ・ただし、すでに動いていた Edge／Chrome に窓を渡して、proc はすぐ終わることがある。そのときは、窓とのつながりだけで見分ける
      ・逆に、窓を閉じても proc だけが残ることがある。そのときは、窓からの「閉じる」の知らせで見分ける"""
    own = False                                # proc が、窓を持っている本人か
    while True:
        gone, now = proc.poll() is not None, time.monotonic()
        on = window_alive() if gone else bool(HEARING[0])
        if on and gone:
            own = False                        # あとから開き直した窓は、proc のものではない
        elif on and now - CAME[0] > 3:
            own = True
        quiet = now - max(LEFT[0], ASKED[0]) > GRACE
        over = (own or quiet) if gone else (SAID[0] and quiet)
        if on or now < EXPECT[0] or not over:
            time.sleep(2 if on and gone else .25)
            continue
        time.sleep(1.0)                        # 閉じる瞬間の分が届くのを待つ
        for _ in range(100):                   # まだ届いていない分や、受け取っている途中のものがあれば、書き終わるまで（長くて 10 秒）
            if BUSY.n == 0 and all(got >= said for got, said in list(SENT.values())):
                break
            time.sleep(.1)
        with EVENT_LOCK:                       # その間に、開き直した窓が来ているかもしれない
            if not HEARING[0] and time.monotonic() >= EXPECT[0]:
                CLOSING[0] = True
                return


class Server(ThreadingHTTPServer):
    strict = True                              # この番号を独り占めする（Windows）
    daemon_threads = True
    request_queue_size = 64
    # Windows では、この印があると、ほかのプログラムが同じ番号を横取りできてしまう
    allow_reuse_address = os.name != "nt"
    allow_reuse_port = False                   # 同じ番号を 2 つの裏方で分け合わない

    def server_bind(self):
        if self.strict and os.name == "nt" and hasattr(socket, "SO_EXCLUSIVEADDRUSE"):
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        # 標準の server_bind は PC の名前を調べに行くので、環境によって何秒も待たされる
        socketserver.TCPServer.server_bind(self)
        self.server_name, self.server_port = "127.0.0.1", self.server_address[1]

    def handle_error(self, request, client_address):
        if not isinstance(sys.exc_info()[1], (ConnectionError, TimeoutError)):      # 画面が先に切っただけなら、黙っている
            super().handle_error(request, client_address)


class Loose(Server):
    """Windows では、前の裏方のつながりが片付くまで、独り占めの印を付けると同じ番号を取れないことがある。そのときは印なしで取る
    （ほかのプログラムが使っている番号は、印が無くても取れない）"""
    strict = False


def start_server(port=None, busy=None):
    """受け口を立てる。いつもの番号がふさがっていたら busy を呼び、True が返れば何もせずに終わる"""
    want = [port] if port is not None else [int(p) for p in dict.fromkeys([(read_json(LOCK_PATH, None) or {}).get("port"), CFG.get("port") or PORT]) if p]
    srv = None
    for kind, p in [(k, p) for p in want for k in ([Server, Loose] if os.name == "nt" else [Server])]:
        try:
            srv = kind(("127.0.0.1", p), Handler)
            break
        except OSError:
            continue
    if srv is None:
        if busy and busy():
            return None, 0
        srv = Server(("127.0.0.1", 0), Handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, srv.server_address[1]


def put_lock(port):
    """札を置く（ふたつ目の起動が、ここへ話しかけられるように）。ふつうに終われば片付けるので、
    同じ番号の札が残っていたら、前の裏方はいきなり止められた。その合言葉を覚えておく"""
    old = read_json(LOCK_PATH, None) or {}
    if old.get("port") == port and old.get("token"):
        OLD[0] = str(old["token"])
    write_json(LOCK_PATH, {"port": port, "token": TOKEN, "pid": os.getpid(), "at": stamp()})


class Kept:
    """前から開いていた窓。見張る相手（自分が開いた Edge／Chrome）は無い"""
    def poll(self):
        return 0


def old_window() -> bool:
    """黒い窓だけが閉じて、写本工房の窓が開いたままか。開いたままなら、窓のほうからつなぎ直してくる"""
    if not OLD[0] or not any(os.path.lexists(PROFILE_DIR / n) for n in ("lockfile", "SingletonLock")):       # Edge／Chrome が動いている間だけあるファイル
        return False
    print("前の窓が開いたままか、確かめています…")
    t = time.monotonic() + 5
    while not HEARING[0] and time.monotonic() < t:
        time.sleep(.1)
    return bool(HEARING[0])


def main():
    for f in (sys.stdout, sys.stderr):
        try:
            f.reconfigure(errors="replace")    # 黒い窓に出せない字が置き場所の名前にあっても、止まらないように
        except Exception:
            pass
    args = sys.argv[1:]
    port = int(args[args.index("--port") + 1]) if "--port" in args[:-1] else None
    files = [a for a in args if not a.startswith("--") and Path(a).is_file()]
    ensure_dirs()
    opened = "写本工房は、もう開いています。その窓を使います。"
    if hand_to_running(files):
        print(opened)
        return 0
    load_config()
    if not (APP_DIR / INDEX).exists():
        print(f"[エラー] {INDEX} が {APP_DIR} にありません。zip の中身を、同じフォルダに置いてください。")
        input("Enter で終了します...")
        return 1

    def twin():
        """いつもの番号がふさがっている：ほんの少し先に起動した写本工房かもしれない（続けて 2 回押したとき）。少し待って確かめる"""
        t = time.monotonic() + 2.4
        while time.monotonic() < t:
            time.sleep(.3)
            if hand_to_running(files):
                return True
        return False
    srv, port = start_server(port, twin)
    if srv is None:
        print(opened)
        return 0
    EXPECT[0] = time.monotonic() + COMING
    put_lock(port)
    if files:
        push_files(files)
    url = f"http://127.0.0.1:{port}/#t={TOKEN}" + ("&open=1" if files else "")
    print(f"{APP_NAME} {VERSION} を起動しました")
    print(f"  原稿    : {ms_dir()}")
    print(f"  書き出し: {ex_dir()}")
    try:
        if old_window():
            print("開いたままの窓に、つなぎ直しました。")
            raise_window()
            proc = Kept()
        else:
            proc = open_window(url, "--browser" in args)
        if proc is not None:
            print("\n  写本工房の窓を閉じると、この黒い窓も自動で閉じます。\n  先にこちらを閉じないでください。閉じてしまったら、起動.bat をもう一度開いてください。")
            stay(see(proc, url, lambda: bool(HEARING[0])))
        else:
            print(f"\n  {url}\n  終了するには、この画面で Ctrl+C を押してください。")
            while True:
                time.sleep(1)
    except KeyboardInterrupt:
        pass
    finally:
        # 窓が残っているのに終わるとき（黒い窓で Ctrl+C を押した など）は、札を残す。次の起動で、その窓がつなぎ直せるように
        if not HEARING[0] and read_json(LOCK_PATH, {}).get("token") == TOKEN:
            LOCK_PATH.unlink(missing_ok=True)
    return 0


if __name__ == "__main__":
    sys.exit(main() or 0)
