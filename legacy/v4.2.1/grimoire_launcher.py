#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
写本工房 ランチャー（v4）
------------------------------------------------------------------
grimoire_writer.html を Edge のアプリ窓で開き、保存・書き出し・挿絵棚・字体を
PC のフォルダに直結させます。Python の標準部品だけで動きます（追加の部品は要りません）。

  窓        : Edge のアプリ窓 → なければ Chrome のアプリ窓 → なければ既定のブラウザ
  受け付け  : この PC の中（127.0.0.1）だけ。起動ごとの合言葉つき
  読み書き  : 原稿・書き出し・data・fonts のフォルダだけ。挿絵棚のフォルダは読むだけ
  ファイル  : 起動.bat やショートカットへ落とすと開く（.json は原稿、.txt/.md は流し込み、画像は挿絵）
  ふたつ目  : すでに窓が開いていれば、新しい窓は開かずにそちらへ渡す

  python grimoire_launcher.py [ファイル…] [--browser] [--port N]
"""

import base64
import json
import mimetypes
import os
import queue
import re
import secrets
import shutil
import subprocess
import sys
import threading
import time
import urllib.parse
import urllib.request
import webbrowser
from datetime import datetime
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from pathlib import Path

APP_NAME = "写本工房"
VERSION = "4.2.1"
APP_DIR = Path(__file__).resolve().parent
INDEX = "grimoire_writer.html"

MS_DIR = APP_DIR / "原稿"
EX_DIR = APP_DIR / "書き出し"
DATA_DIR = APP_DIR / "data"
BAK_DIR = DATA_DIR / "backup"
AUTO_DIR = DATA_DIR / "autosave"
FONT_DIR = APP_DIR / "fonts"
CFG_PATH = DATA_DIR / "config.json"
PREFS_PATH = DATA_DIR / "prefs.json"
THEMES_PATH = DATA_DIR / "themes.json"
LOCK_PATH = DATA_DIR / "launcher.json"
PROFILE_DIR = DATA_DIR / "window"

TOKEN = secrets.token_urlsafe(24)
IMG_EXT = {".png", ".jpg", ".jpeg", ".webp", ".bmp", ".gif"}
TEXT_EXT = {".txt", ".md", ".markdown"}
FONT_EXT = {".ttf", ".otf", ".woff", ".woff2"}
STATIC = {INDEX, "grimoire_writer_v3.html", "写本工房_icon.png", "写本工房.ico"}

CFG = {
    "watch_dir": "",          # v3.2 の挿絵棚（1 つ）
    "watch_dirs": [],         # v4：挿絵棚のフォルダ（いくつでも）
    "export_dir": "",
    "manuscript_dir": "",
    "insert_max_edge": 2000,
    "autosave_sec": 120,
    "port": 47321,
}

EVENTS = []                   # 開いている窓へ渡すもの（SSE で流す）
EVENT_LOCK = threading.Condition()


# ------------------------------------------------------------------
# 設定と下ごしらえ
# ------------------------------------------------------------------
def ensure_dirs():
    for d in (MS_DIR, EX_DIR, DATA_DIR, BAK_DIR, AUTO_DIR, FONT_DIR):
        d.mkdir(parents=True, exist_ok=True)


def load_config():
    if CFG_PATH.exists():
        try:
            CFG.update(json.loads(CFG_PATH.read_text("utf-8")))
        except Exception:
            pass
    if not CFG.get("export_dir"):
        CFG["export_dir"] = str(EX_DIR)
    if not CFG.get("manuscript_dir"):
        CFG["manuscript_dir"] = str(MS_DIR)
    # v3.2 の挿絵棚（1 つ）を、v4 の並び（いくつでも）へ
    if CFG.get("watch_dir") and CFG["watch_dir"] not in (CFG.get("watch_dirs") or []):
        CFG["watch_dirs"] = [CFG["watch_dir"]] + list(CFG.get("watch_dirs") or [])
    if int(CFG.get("cfg_v", 1) or 1) < 4:
        CFG.setdefault("port", 47321)
        CFG["cfg_v"] = 4
    # 登録した装い：初めて v4 で開いたとき、元の themes.json を別名で残す
    if THEMES_PATH.exists() and not (DATA_DIR / "themes_v3.json").exists():
        try:
            shutil.copy2(THEMES_PATH, DATA_DIR / "themes_v3.json")
        except Exception:
            pass
    save_config()


def save_config():
    try:
        CFG_PATH.write_text(json.dumps(CFG, ensure_ascii=False, indent=2), "utf-8")
    except Exception:
        pass


def ms_dir() -> Path:
    p = Path(CFG.get("manuscript_dir") or MS_DIR)
    p.mkdir(parents=True, exist_ok=True)
    return p


def ex_dir() -> Path:
    p = Path(CFG.get("export_dir") or EX_DIR)
    p.mkdir(parents=True, exist_ok=True)
    return p


def watch_dirs():
    out = []
    for d in CFG.get("watch_dirs") or []:
        if d and Path(d).is_dir() and d not in out:
            out.append(d)
    return out


def safe_name(name: str, default="無題") -> str:
    name = (name or "").strip()
    name = re.sub(r'[<>:"/\\|?*\x00-\x1f]', "_", name)
    name = name.strip(" .")
    return name or default


def stamp() -> str:
    return datetime.now().strftime("%Y%m%d-%H%M%S")


def inside(p: Path, bases) -> bool:
    """p が bases のどれかの中にあるか（決めたフォルダの外は読み書きしない）"""
    try:
        rp = p.resolve()
    except Exception:
        return False
    for b in bases:
        if not b:
            continue
        try:
            rp.relative_to(Path(b).resolve())
            return True
        except Exception:
            pass
    return False


# ------------------------------------------------------------------
# API（v3.2 の名前と動きはそのまま。v4 で足したものは末尾）
# ------------------------------------------------------------------
def api_ping():
    return {
        "mode": "native", "version": VERSION, "app": APP_NAME, "root": str(APP_DIR),
        "manuscripts": str(ms_dir()), "exports": str(ex_dir()),
        "watch": (watch_dirs() or [""])[0], "watch_dirs": watch_dirs(),
        "fonts": str(FONT_DIR),
        "pillow": False, "webview": False, "window": WINDOW_KIND,
        "autosave_sec": CFG.get("autosave_sec", 120),
        "insert_max_edge": CFG.get("insert_max_edge", 2000),
        "features": ["thumbs_url", "fonts", "watch_dirs", "events", "backup_v4", "autosave_list"],
    }


def api_config_set(**kw):
    for k in ("watch_dir", "watch_dirs", "export_dir", "manuscript_dir", "insert_max_edge", "autosave_sec"):
        if k in kw and kw[k] is not None:
            CFG[k] = kw[k]
    if "watch_dir" in kw and kw["watch_dir"]:
        CFG["watch_dirs"] = [kw["watch_dir"]] + [d for d in CFG.get("watch_dirs") or [] if d != kw["watch_dir"]]
    save_config()
    return api_ping()


def api_list_manuscripts():
    out = []
    for f in sorted(ms_dir().glob("*.json"), key=lambda p: p.stat().st_mtime, reverse=True):
        s = f.stat()
        out.append({"name": f.stem, "mtime": datetime.fromtimestamp(s.st_mtime).strftime("%Y-%m-%d %H:%M"), "kb": round(s.st_size / 1024)})
    return out


def api_load_manuscript(name):
    f = ms_dir() / (safe_name(name) + ".json")
    if not f.exists():
        raise FileNotFoundError("原稿が見つかりません: " + f.name)
    # この原稿に、保存していない続き（原稿より新しい自動保存）があれば知らせる
    a = AUTO_DIR / f.name
    info = _draft_info(a) if a.exists() else None
    return {"name": f.stem, "data": json.loads(f.read_text("utf-8")), "unsaved": info["at"] if info and info["newer"] else ""}


WRITING = threading.Lock()


def write_safe(path: Path, text: str):
    """途中で止まっても元のファイルが壊れないように書く：別名に書き、ディスクへ確定させてから置き換える"""
    with WRITING:                              # 同じ原稿の書き込みが重なっても、順に
        tmp = path.with_name(path.name + ".tmp")
        with open(tmp, "w", encoding="utf-8") as fp:
            fp.write(text)
            fp.flush()
            os.fsync(fp.fileno())
        for i in range(8):                     # Windows では、ウイルス対策などがファイルをつかんでいる間は置き換えられない。少し待ってやり直す
            try:
                tmp.replace(path)
                return
            except PermissionError:
                if i == 7:
                    raise
                time.sleep(.05 * (i + 1))


def backups_of(name, form4=False):
    """その原稿の控えだけ（名前の頭が同じ別の原稿――「第2話」と「第2話-1」など――を混ぜない）"""
    mid = "-形式4の控え" if form4 else ""
    pat = re.compile(re.escape(name) + mid + r"-\d{8}-\d{6}\.json", re.I)
    return sorted(p for p in BAK_DIR.iterdir() if pat.fullmatch(p.name))


def api_save_manuscript(name, data):
    name = safe_name(name)
    f = ms_dir() / (name + ".json")
    if f.exists():
        try:
            # v3.2 の原稿（形式 4 まで）を初めて上書きするときは、「形式 4 の控え」として消さずに残す
            try:
                old_v = int(json.loads(f.read_text("utf-8")).get("v") or 0)
            except Exception:
                old_v = 0
            if old_v and old_v < 5 and not backups_of(name, form4=True):
                shutil.copy2(f, BAK_DIR / f"{name}-形式4の控え-{stamp()}.json")
            shutil.copy2(f, BAK_DIR / f"{name}-{stamp()}.json")
            for old in backups_of(name)[:-10]:
                old.unlink(missing_ok=True)
        except Exception:
            pass
    write_safe(f, json.dumps(data, ensure_ascii=False))
    return {"name": name, "path": str(f), "kb": max(1, round(f.stat().st_size / 1024))}


AUTO_AT = {}


def api_autosave(data, name="", at=0):
    f = AUTO_DIR / (safe_name(name, "自動保存") + ".json")
    if at and at < AUTO_AT.get(f.name, 0):     # 追い越された古い分は書かない（窓を閉じるときの分と行き違ったとき）
        return {"path": str(f), "at": datetime.now().strftime("%H:%M:%S")}
    AUTO_AT[f.name] = at
    write_safe(f, json.dumps(data, ensure_ascii=False))
    if f.stem.startswith(DRAFT):          # 名前のない下書きは 30 個まで（古いものから消す）
        for old in sorted((p for p in AUTO_DIR.glob("*.json") if p.stem.startswith(DRAFT)), key=lambda p: p.stat().st_mtime)[:-30]:
            old.unlink(missing_ok=True)
    return {"path": str(f), "at": datetime.now().strftime("%H:%M:%S")}


def api_export_png(folder, name, dataurl):
    d = ex_dir() / safe_name(folder, stamp())
    d.mkdir(parents=True, exist_ok=True)
    head, _, b64 = dataurl.partition(",")
    if "base64" not in head:
        raise ValueError("画像データの形式が違います")
    ext = ".png"
    if "image/jpeg" in head:
        ext = ".jpg"
    elif "image/webp" in head:
        ext = ".webp"
    elif "application/octet-stream" in head or "image/vnd.adobe.photoshop" in head:
        ext = Path(name).suffix or ".bin"
    stem = safe_name(Path(name).stem if name else "page", "page")
    p = d / (stem + ext)
    p.write_bytes(base64.b64decode(b64))
    return {"path": str(p), "folder": str(d), "kb": round(p.stat().st_size / 1024)}


def api_list_images(limit=60, dir="", filter=""):
    dirs = watch_dirs()
    d = dir if dir in dirs else (dirs[0] if dirs else "")
    if not d:
        return {"dir": "", "dirs": dirs, "items": [], "note": "挿絵棚のフォルダが未設定です"}
    files = [p for p in Path(d).iterdir() if p.suffix.lower() in IMG_EXT and p.is_file()]
    if filter:
        files = [p for p in files if filter.lower() in p.name.lower()]
    files.sort(key=lambda p: p.stat().st_mtime, reverse=True)
    items = []
    for p in files[: int(limit)]:
        items.append({"name": p.name, "path": str(p), "at": datetime.fromtimestamp(p.stat().st_mtime).strftime("%m/%d %H:%M"),
                      "thumb": None, "url": "/img?" + urllib.parse.urlencode({"t": TOKEN, "p": str(p)})})
    return {"dir": d, "dirs": dirs, "items": items, "pillow": False}


def api_read_image(path, max_edge=None):
    p = Path(path)
    if not (inside(p, watch_dirs()) or str(p) in DROPPED):
        raise PermissionError("そのフォルダの画像は読み込めません")
    if p.suffix.lower() not in IMG_EXT:
        raise ValueError("画像ファイルではありません")
    raw = p.read_bytes()
    mime = mimetypes.guess_type(p.name)[0] or "image/png"
    # 縮めるのは画面の側（ブラウザ）で行う
    return {"dataurl": f"data:{mime};base64," + base64.b64encode(raw).decode(), "kb": round(len(raw) / 1024)}


def _read_json(path, default):
    try:
        if path.exists():
            return json.loads(path.read_text("utf-8"))
    except Exception:
        pass
    return default


def _write_json(path, obj):
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(obj, ensure_ascii=False), "utf-8")
    tmp.replace(path)


def api_prefs_get():
    return _read_json(PREFS_PATH, {})


def api_prefs_set(prefs):
    if not isinstance(prefs, dict):
        raise ValueError("好みの形式が違います")
    _write_json(PREFS_PATH, prefs)
    return {"ok": True}


def api_themes_get():
    return _read_json(THEMES_PATH, [])


def api_themes_set(themes):
    if not isinstance(themes, list):
        raise ValueError("装いの形式が違います")
    _write_json(THEMES_PATH, themes)
    return {"ok": True, "n": len(themes)}


DRAFT = "名前のない原稿 "       # 名前を付ける前の原稿の自動保存（原稿ごとに別のファイル）


def _draft_info(f: Path):
    """自動保存の 1 つ：名前（なければ空）と、原稿フォルダのものより新しいか"""
    s = f.stat()
    ms = ms_dir() / f.name
    return {"id": f.stem, "name": "" if f.stem == "自動保存" or f.stem.startswith(DRAFT) else f.stem,
            "at": datetime.fromtimestamp(s.st_mtime).strftime("%m/%d %H:%M"), "kb": max(1, round(s.st_size / 1024)),
            "newer": (not ms.exists()) or s.st_mtime > ms.stat().st_mtime + 2}


def _autosaves():
    return sorted(AUTO_DIR.glob("*.json"), key=lambda p: p.stat().st_mtime, reverse=True)


def api_autosave_latest():
    for f in _autosaves():
        try:
            info = _draft_info(f)
            if info["newer"]:
                return dict(info, data=json.loads(f.read_text("utf-8")))
        except Exception:
            continue                       # 壊れているものは飛ばして、次に新しいもの
    return None


def api_autosave_list():
    """保存していない下書き（原稿フォルダのものより新しい自動保存）の一覧。新しいほうから 12 個"""
    out = []
    for f in _autosaves():
        if len(out) >= 12:
            break
        try:
            info = _draft_info(f)
            if not info["newer"]:
                continue
            if not info["name"]:
                flow = str(json.loads(f.read_text("utf-8")).get("flow") or "")
                text = re.sub(r"\s+", " ", re.sub(r"<[^>]*>", " ", flow)).strip()
                info["title"] = (text[:18] + "…" if len(text) > 18 else text) or "（何も書いていない原稿）"
            out.append(info)
        except Exception:
            continue
    return out


def api_autosave_load(name):
    f = AUTO_DIR / (safe_name(name, "自動保存") + ".json")
    if not f.exists():
        raise FileNotFoundError("その下書きは見つかりません")
    return dict(_draft_info(f), data=json.loads(f.read_text("utf-8")))


def api_autosave_clear(name="", keep=False):
    """自動保存を片づける。keep なら、消さずに控えへ移す"""
    f = AUTO_DIR / (safe_name(name, "自動保存") + ".json")
    if f.exists():
        try:
            if keep:
                f.replace(BAK_DIR / f"{f.stem}-{stamp()}.json")
            else:
                f.unlink()
        except Exception:
            pass
    return {"ok": True}


def _ask_dir(title):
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


def api_pick_folder(which):
    labels = {"watch": "挿絵棚に足すフォルダ", "export_dir": "画像の書き出し先", "manuscript_dir": "原稿の保存先"}
    d = _ask_dir(labels.get(which, "フォルダを選ぶ"))
    if d:
        if which == "watch":
            CFG["watch_dirs"] = [d] + [x for x in CFG.get("watch_dirs") or [] if x != d]
            CFG["watch_dir"] = d
        else:
            CFG[which] = d
        save_config()
    return api_ping()


def api_watch_remove(dir):
    CFG["watch_dirs"] = [x for x in CFG.get("watch_dirs") or [] if x != dir]
    if CFG.get("watch_dir") == dir:
        CFG["watch_dir"] = (CFG["watch_dirs"] or [""])[0]
    save_config()
    return api_ping()


def api_reveal(path):
    p = Path(path)
    if not inside(p, [str(ms_dir()), str(ex_dir()), str(DATA_DIR), str(FONT_DIR)] + watch_dirs()):
        raise PermissionError("そのフォルダは開けません")
    if not p.exists():
        p = p.parent
    try:
        if sys.platform.startswith("win"):
            os.startfile(str(p))
        elif sys.platform == "darwin":
            subprocess.Popen(["open", str(p)])
        else:
            subprocess.Popen(["xdg-open", str(p)])
    except Exception as e:
        return {"ok": False, "error": str(e)}
    return {"ok": True}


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


def api_list_fonts():
    out = []
    for f in sorted(FONT_DIR.iterdir()) if FONT_DIR.exists() else []:
        if f.suffix.lower() in FONT_EXT and f.is_file():
            m = font_meta(f)
            fam = m["families"] + ([f.stem] if f.stem not in m["families"] else [])
            out.append({"name": f.stem, "file": f.name, "families": fam, "weight": m["weight"], "italic": m["italic"],
                        "url": "/fonts/" + urllib.parse.quote(f.name) + "?t=" + TOKEN, "kb": round(f.stat().st_size / 1024)})
    return {"dir": str(FONT_DIR), "items": out}


def api_read_file(path):
    """落としたファイル（原稿・テキスト・画像）を読む。落とされたものだけを受け付ける"""
    p = Path(path)
    if str(p) not in DROPPED:
        raise PermissionError("そのファイルは読めません")
    ext = p.suffix.lower()
    if ext == ".json":
        return {"kind": "json", "name": p.stem, "data": json.loads(p.read_text("utf-8"))}
    if ext in TEXT_EXT:
        raw = p.read_bytes()
        for enc in ("utf-8-sig", "cp932", "utf-16"):
            try:
                return {"kind": "text", "name": p.stem, "ext": ext, "text": raw.decode(enc)}
            except Exception:
                continue
        raise ValueError("文字コードが分かりません")
    if ext in IMG_EXT:
        mime = mimetypes.guess_type(p.name)[0] or "image/png"
        return {"kind": "image", "name": p.name, "dataurl": f"data:{mime};base64," + base64.b64encode(p.read_bytes()).decode()}
    raise ValueError("開けない種類のファイルです")


API = {
    "ping": api_ping, "config_set": api_config_set, "list_manuscripts": api_list_manuscripts,
    "load_manuscript": api_load_manuscript, "save_manuscript": api_save_manuscript, "autosave": api_autosave,
    "export_png": api_export_png, "list_images": api_list_images, "read_image": api_read_image,
    "pick_folder": api_pick_folder, "reveal": api_reveal, "prefs_get": api_prefs_get, "prefs_set": api_prefs_set,
    "themes_get": api_themes_get, "themes_set": api_themes_set, "autosave_latest": api_autosave_latest,
    "autosave_clear": api_autosave_clear, "autosave_list": api_autosave_list, "autosave_load": api_autosave_load,
    # v4
    "watch_remove": api_watch_remove, "list_fonts": api_list_fonts, "read_file": api_read_file,
}

DROPPED = set()


def push_files(paths):
    """開いている窓へ「このファイルを開いて」と渡す"""
    ok = []
    for s in paths:
        p = Path(s)
        if p.is_file() and p.suffix.lower() in ({".json"} | TEXT_EXT | IMG_EXT):
            DROPPED.add(str(p))
            ok.append(str(p))
    if ok:
        with EVENT_LOCK:
            EVENTS.append({"type": "files", "paths": ok, "at": time.time()})
            EVENT_LOCK.notify_all()
    return ok


class Busy:
    """いま受け取っている仕事の数（自動保存の途中でランチャーが終わらないように）"""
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
# HTTP（本体の HTML・アイコン・字体・挿絵の縮小表示・API・知らせの流れ）
# ------------------------------------------------------------------
class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *a):
        pass

    def _send(self, code, body: bytes, ctype, extra=None):
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(body)

    def _json(self, obj, code=200):
        self._send(code, json.dumps(obj, ensure_ascii=False).encode("utf-8"), "application/json; charset=utf-8")

    def _token_ok(self, q):
        return secrets.compare_digest((q.get("t") or [""])[0], TOKEN)

    def do_GET(self):
        u = urllib.parse.urlparse(self.path)
        path = urllib.parse.unquote(u.path)
        q = urllib.parse.parse_qs(u.query)
        if path in ("/", "/index.html"):
            self.send_response(302)
            self.send_header("Location", f"/{urllib.parse.quote(INDEX)}?t={TOKEN}")
            self.send_header("Content-Length", "0")
            self.end_headers()
            return
        if path == "/favicon.ico":
            ico = APP_DIR / "写本工房.ico"
            if ico.exists():
                return self._send(200, ico.read_bytes(), "image/x-icon")
            return self._send(404, b"", "text/plain")
        name = path.lstrip("/")
        if name in STATIC:
            f = APP_DIR / name
            if not f.exists():
                return self._send(404, "ありません".encode("utf-8"), "text/plain; charset=utf-8")
            return self._send(200, f.read_bytes(), (mimetypes.guess_type(f.name)[0] or "application/octet-stream") + ("; charset=utf-8" if f.suffix == ".html" else ""))
        if not self._token_ok(q):
            return self._send(403, "合言葉が違います".encode("utf-8"), "text/plain; charset=utf-8")
        if path == "/img":
            p = Path((q.get("p") or [""])[0])
            if not inside(p, watch_dirs()) or p.suffix.lower() not in IMG_EXT or not p.is_file():
                return self._send(404, b"", "text/plain")
            return self._send(200, p.read_bytes(), mimetypes.guess_type(p.name)[0] or "image/png", {"Cache-Control": "private, max-age=600"})
        if path.startswith("/fonts/"):
            f = FONT_DIR / Path(name).name
            if f.suffix.lower() not in FONT_EXT or not f.is_file():
                return self._send(404, b"", "text/plain")
            return self._send(200, f.read_bytes(), {"ttf": "font/ttf", "otf": "font/otf", "woff": "font/woff", "woff2": "font/woff2"}.get(f.suffix.lower()[1:], "application/octet-stream"))
        if path == "/events":
            return self._events()
        return self._send(404, b"", "text/plain")

    def _events(self):
        """開いている窓へ、落とされたファイルなどを渡す（Server-Sent Events）"""
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Connection", "keep-alive")
        self.end_headers()
        seen = len(EVENTS)
        try:
            self.wfile.write(b": hello\n\n")
            self.wfile.flush()
            while True:
                with EVENT_LOCK:
                    EVENT_LOCK.wait(timeout=15)
                    fresh = EVENTS[seen:]
                    seen = len(EVENTS)
                if fresh:
                    for ev in fresh:
                        self.wfile.write(("data: " + json.dumps(ev, ensure_ascii=False) + "\n\n").encode("utf-8"))
                else:
                    self.wfile.write(b": keep\n\n")
                self.wfile.flush()
        except Exception:
            return

    def do_POST(self):
        with BUSY:                          # 受け取っている間は、窓が閉じてもランチャーを終わらせない
            self._post()

    def _post(self):
        u = urllib.parse.urlparse(self.path)
        try:
            n = int(self.headers.get("Content-Length") or 0)
            req = json.loads(self.rfile.read(n) or b"{}")
        except Exception:
            return self._json({"ok": False, "error": "リクエストを読めません"}, 400)
        if not secrets.compare_digest(str(req.get("token", "")), TOKEN):
            return self._json({"ok": False, "error": "認証されていません"}, 403)
        if u.path == "/hand":
            # ふたつ目のランチャーから：ファイルを渡す
            return self._json({"ok": True, "result": push_files(req.get("paths") or [])})
        if u.path != "/api":
            return self._json({"ok": False, "error": "ありません"}, 404)
        fn = API.get(req.get("method"))
        if not fn:
            return self._json({"ok": False, "error": "不明な命令: %s" % req.get("method")}, 400)
        try:
            return self._json({"ok": True, "result": fn(**(req.get("args") or {}))})
        except TypeError as e:
            return self._json({"ok": False, "error": "引数が違います: %s" % e})
        except Exception as e:
            return self._json({"ok": False, "error": "%s: %s" % (type(e).__name__, e)})


# ------------------------------------------------------------------
# ひとつだけ開く
# ------------------------------------------------------------------
def hand_to_running(paths):
    """すでにランチャーが動いていれば、ファイルを渡して True"""
    info = _read_json(LOCK_PATH, None)
    if not info or not info.get("port") or not info.get("token"):
        return False
    try:
        body = json.dumps({"token": info["token"], "paths": [str(Path(p).resolve()) for p in paths]}).encode("utf-8")
        req = urllib.request.Request(f"http://127.0.0.1:{info['port']}/hand", data=body, headers={"Content-Type": "application/json"})
        with urllib.request.urlopen(req, timeout=2) as r:
            return json.loads(r.read().decode("utf-8")).get("ok", False)
    except Exception:
        return False


# ------------------------------------------------------------------
# 窓
# ------------------------------------------------------------------
WINDOW_KIND = ""


def find_browser():
    """Edge → Chrome の順に探す（Windows 以外では PATH から）"""
    cands = []
    if sys.platform.startswith("win"):
        for base in (os.environ.get("ProgramFiles(x86)"), os.environ.get("ProgramFiles"), os.environ.get("LOCALAPPDATA")):
            if not base:
                continue
            cands.append(("edge", Path(base) / "Microsoft" / "Edge" / "Application" / "msedge.exe"))
        for base in (os.environ.get("ProgramFiles"), os.environ.get("ProgramFiles(x86)"), os.environ.get("LOCALAPPDATA")):
            if not base:
                continue
            cands.append(("chrome", Path(base) / "Google" / "Chrome" / "Application" / "chrome.exe"))
    else:
        for kind, names in (("edge", ["microsoft-edge", "microsoft-edge-stable"]), ("chrome", ["google-chrome", "chromium", "chromium-browser"])):
            for n in names:
                w = shutil.which(n)
                if w:
                    cands.append((kind, Path(w)))
    for kind, p in cands:
        if p and Path(p).exists():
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
                    "--no-default-browser-check", "--disable-features=Translate,msEdgeShopping"]
            try:
                WINDOW_KIND = kind
                return subprocess.Popen(args)
            except Exception:
                pass
    WINDOW_KIND = "browser"
    webbrowser.open(url)
    return None


def start_server():
    srv = None
    port_arg = None
    if "--port" in sys.argv:
        try:
            port_arg = int(sys.argv[sys.argv.index("--port") + 1])
        except Exception:
            port_arg = None
    for port in ([port_arg] if port_arg is not None else []) + [int(CFG.get("port", 47321) or 47321), 0]:
        try:
            srv = ThreadingHTTPServer(("127.0.0.1", port), Handler)
            break
        except OSError:
            continue
    srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, srv.server_address[1]


def main():
    files = [a for a in sys.argv[1:] if not a.startswith("--") and Path(a).exists()]
    ensure_dirs()
    if hand_to_running(files or []):
        print("開いている写本工房の窓へ渡しました。")
        return 0
    load_config()
    if not (APP_DIR / INDEX).exists():
        print(f"[エラー] {INDEX} が {APP_DIR} にありません。ランチャーと同じフォルダに置いてください。")
        input("Enter で終了します...")
        return 1
    srv, port = start_server()
    _write_json(LOCK_PATH, {"port": port, "token": TOKEN, "pid": os.getpid(), "at": stamp()})
    url = f"http://127.0.0.1:{port}/{urllib.parse.quote(INDEX)}?t={TOKEN}"
    if files:
        push_files(files)
        url += "&open=1"
    print(f"{APP_NAME} {VERSION} を起動しました")
    print(f"  原稿    : {ms_dir()}")
    print(f"  書き出し: {ex_dir()}")
    print(f"  挿絵棚  : {', '.join(watch_dirs()) or '(未設定)'}")
    print(f"  字体    : {FONT_DIR}")
    proc = open_window(url, "--browser" in sys.argv)
    try:
        if proc is not None:
            print("  窓を閉じると、ランチャーも終わります。")
            proc.wait()
            time.sleep(1.2)            # 閉じる前の自動保存が届くのを待つ
            for _ in range(100):       # 大きい原稿を受け取っている途中なら、書き終わるまで（長くて 10 秒）
                if BUSY.n == 0:
                    break
                time.sleep(.1)
        else:
            print(f"\n  {url}\n  終了するには、この画面で Ctrl+C を押してください。")
            while True:
                time.sleep(1)
    except KeyboardInterrupt:
        pass
    finally:
        try:
            if _read_json(LOCK_PATH, {}).get("token") == TOKEN:
                LOCK_PATH.unlink(missing_ok=True)
        except Exception:
            pass
    return 0


if __name__ == "__main__":
    sys.exit(main() or 0)
