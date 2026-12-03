"""The app's version and the notice of a new release (plan section 6). Python 3.9, standard library only.

Twin of app/core/release.js: both run tests/fixtures/release/cases.json, and tests/test_release.py compares their
whole results (contract C5). `python3 slk.py apk` uses read_version() and version_code() for the Android build.

    parse(text) -> {major, minor, patch, pre} | None
    compare(a, b) -> -1 | 0 | 1 | None
    version_code(text) -> int | None           major*1000000 + minor*1000 + patch
    normalize_repo(text) -> "owner/name" | ""
    api_url(repo) -> str | None
    parse_latest(text, repo) -> {ok, version, tag, url} | {ok: False, reason}
    due(saved, now) -> bool                    at most once a week
    notice(current, saved) -> {version, url} | None
    active(ctx) -> bool                        only the Android app with its own copy of the app checks
    read_version(root) -> str                  SLK.version from app/core/slk.js (the one version string)
"""
from __future__ import annotations

import json
import math
import os
import re
from typing import Any, Dict, List, Optional

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

WEEK = 7 * 24 * 3600 * 1000
DAY = 24 * 3600 * 1000
VERSION_RE = re.compile(r"[vV]?([0-9]{1,4})\.([0-9]{1,4})(?:\.([0-9]{1,4}))?"
                        r"(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[0-9A-Za-z.-]*)?\Z")
REPO_RE = re.compile(r"[A-Za-z0-9][A-Za-z0-9-]{0,38}/[A-Za-z0-9._-]{1,100}\Z")
PRINTABLE_RE = re.compile(r"[\x21-\x7e]+\Z")
SLK_VERSION_RE = re.compile(r"SLK\.version\s*=\s*\"([^\"\\\n]+)\"")


def _is_num(v: Any) -> bool:
    return isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v)


def _js_trim(s: str) -> str:
    # JavaScript's trim(): white space and line terminators (enough for version texts)
    return s.strip(" \t\n\r\x0b\x0c ﻿           "
                   "     　")


def _len16(s: str) -> int:
    return len(s.encode("utf-16-le")) // 2


def parse(text: Any) -> Optional[Dict[str, Any]]:
    if not isinstance(text, str) or _len16(text) > 80:
        return None
    m = VERSION_RE.match(_js_trim(text))
    if not m:
        return None
    pre = m.group(4) or ""
    if len(pre) > 40:
        return None
    return {"major": int(m.group(1)), "minor": int(m.group(2)),
            "patch": 0 if m.group(3) is None else int(m.group(3)), "pre": pre}


def _cmp(a: Any, b: Any) -> int:
    return -1 if a < b else 1 if a > b else 0


def _cmp_pre(a: str, b: str) -> int:
    if a == b:
        return 0
    if not a:
        return 1
    if not b:
        return -1
    x, y = a.split("."), b.split(".")
    for i in range(min(len(x), len(y))):
        nx, ny = x[i].isdigit(), y[i].isdigit()
        c = _cmp(int(x[i]), int(y[i])) if nx and ny else -1 if nx else 1 if ny else _cmp(x[i], y[i])
        if c:
            return c
    return _cmp(len(x), len(y))


def compare(a: Any, b: Any) -> Optional[int]:
    x, y = parse(a), parse(b)
    if not x or not y:
        return None
    return (_cmp(x["major"], y["major"]) or _cmp(x["minor"], y["minor"]) or _cmp(x["patch"], y["patch"])
            or _cmp_pre(x["pre"], y["pre"]))


def version_code(text: Any) -> Optional[int]:
    v = parse(text)
    if not v or v["major"] > 2099 or v["minor"] > 999 or v["patch"] > 999:
        return None
    return v["major"] * 1000000 + v["minor"] * 1000 + v["patch"]


def _plain(v: Dict[str, Any]) -> str:
    return "%d.%d.%d%s" % (v["major"], v["minor"], v["patch"], "-" + v["pre"] if v["pre"] else "")


def normalize_repo(text: Any) -> str:
    if not isinstance(text, str):
        return ""
    s = re.sub(r"^https?://(www\.)?github\.com/", "", _js_trim(text), flags=re.I)
    s = re.sub(r"/+$", "", s)
    s = re.sub(r"\.git$", "", s)
    return s if REPO_RE.match(s) else ""


def api_url(repo: Any) -> Optional[str]:
    r = normalize_repo(repo)
    return "https://api.github.com/repos/" + r + "/releases/latest" if r else None


def parse_latest(text: Any, repo: Any) -> Dict[str, Any]:
    r = normalize_repo(repo)
    if not r:
        return {"ok": False, "reason": "repo"}
    if isinstance(text, str):
        try:
            v = json.loads(text)
        except ValueError:
            return {"ok": False, "reason": "json"}
    else:
        v = text
    if not isinstance(v, dict) or not isinstance(v.get("tag_name"), str):
        return {"ok": False, "reason": "shape"}
    if v.get("draft") is True or v.get("prerelease") is True:
        return {"ok": False, "reason": "draft"}
    p = parse(v["tag_name"])
    if not p:
        return {"ok": False, "reason": "tag"}
    page = "https://github.com/" + r + "/releases/"
    h = v.get("html_url")
    good = (isinstance(h, str) and _len16(h) <= 300 and PRINTABLE_RE.match(h) is not None
            and h.lower().startswith(page.lower()))
    out = {"ok": True, "version": _plain(p), "tag": _js_trim(v["tag_name"]), "url": h if good else page + "latest"}
    # the release's .apk itself (not a debug build): the parent's tap downloads the app
    dl = "https://github.com/" + r + "/releases/download/"
    for a in v.get("assets") if isinstance(v.get("assets"), list) else []:
        if not isinstance(a, dict) or not isinstance(a.get("name"), str) or not isinstance(a.get("browser_download_url"), str):
            continue
        u = a["browser_download_url"]
        if (not re.search(r"\.apk\Z", a["name"], re.I) or re.search("debug", a["name"], re.I) or _len16(u) > 300
                or PRINTABLE_RE.match(u) is None or not u.lower().startswith(dl.lower()) or not re.search(r"\.apk\Z", u, re.I)):
            continue
        out["apk"] = u
        break
    return out


def due(saved: Any, now: Any) -> bool:
    if not _is_num(now):
        return False
    c = saved.get("checked") if isinstance(saved, dict) else None
    if not _is_num(c):
        return True
    return now - c >= WEEK or c - now > DAY


def notice(current: Any, saved: Any) -> Optional[Dict[str, str]]:
    latest = saved.get("latest") if isinstance(saved, dict) else None
    if not isinstance(latest, dict):
        return None
    ver, url = latest.get("version"), latest.get("url")
    if not isinstance(ver, str) or not isinstance(url, str) or not url.startswith("https://github.com/"):
        return None
    if compare(ver, current) != 1:
        return None
    n = {"version": ver, "url": url}
    apk = latest.get("apk")
    if isinstance(apk, str) and re.match(r"https://github\.com/[\x21-\x7e]+\.apk\Z", apk, re.I):
        n["apk"] = apk
    return n


def active(ctx: Any) -> bool:
    return (isinstance(ctx, dict) and ctx.get("native") is True and ctx.get("bundled") is True
            and bool(normalize_repo(ctx.get("repo"))))


def read_version(root: str = ROOT) -> str:
    """SLK.version from app/core/slk.js; "" when it cannot be read."""
    try:
        with open(os.path.join(root, "app", "core", "slk.js"), encoding="utf-8") as fh:
            m = SLK_VERSION_RE.search(fh.read())
    except OSError:
        return ""
    return m.group(1) if m and parse(m.group(1)) else ""


def run_cases(cases: Dict[str, List[Dict[str, Any]]]) -> Dict[str, List[Any]]:
    """The results for tests/fixtures/release/cases.json (the same shape as the JS runner's)."""
    out: Dict[str, List[Any]] = {}
    out["parse"] = [parse(c["in"]) for c in cases.get("parse", [])]
    out["compare"] = [compare(c["a"], c["b"]) for c in cases.get("compare", [])]
    out["versionCode"] = [version_code(c["in"]) for c in cases.get("versionCode", [])]
    out["normalizeRepo"] = [normalize_repo(c["in"]) for c in cases.get("normalizeRepo", [])]
    out["apiUrl"] = [api_url(c["in"]) for c in cases.get("apiUrl", [])]
    out["parseLatest"] = [parse_latest(c["text"], c["repo"]) for c in cases.get("parseLatest", [])]
    out["due"] = [due(c.get("saved"), c.get("now")) for c in cases.get("due", [])]
    out["notice"] = [notice(c.get("current"), c.get("saved")) for c in cases.get("notice", [])]
    out["active"] = [active(c.get("ctx")) for c in cases.get("active", [])]
    return out
