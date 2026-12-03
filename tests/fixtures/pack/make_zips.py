"""Regenerates tests/fixtures/pack/zips.json and links.json (run by hand: python3 tests/fixtures/pack/make_zips.py).

The zips are built byte by byte so that broken and hostile files (path tricks, bombs, lying sizes, bad checksums,
encryption, odd methods) can be written. Both app/core/pack.js and tools/slk_pack.py must give the "expect" of each
case; tests/test_pack.py also compares the two languages on every case.
"""
import base64
import json
import os
import struct
import zlib

HERE = os.path.dirname(os.path.abspath(__file__))
LESSON = {"slk": 1, "kind": "lesson", "id": "xx/1/test/u1", "version": "1.0.0", "title": "الزمان",
          "lang": "ar", "skills": [{"id": "S1", "name": "الماضي"}],
          "items": [{"id": "a1", "skill": "S1", "type": "cloze", "text": "الزمان: {الماضي} ثم {الحاضر}."}]}
LJ = json.dumps(LESSON, ensure_ascii=False).encode("utf-8")
PNG = bytes(range(256)) * 4


def deflate(b, level=6):
    c = zlib.compressobj(level, zlib.DEFLATED, -15)
    return c.compress(b) + c.flush()


def zbytes(entries, eocd_count=None):
    """entries: [{name, data, method=0, flags=0x800, crc=None, usize=None, csize=None, raw=None}]"""
    out = b""
    central = b""
    for e in entries:
        name = e["name"].encode("utf-8")
        data = e["data"]
        method = e.get("method", 0)
        raw = e.get("raw", deflate(data) if method == 8 else data)
        crc = e.get("crc", zlib.crc32(data) & 0xFFFFFFFF)
        usize = e.get("usize", len(data))
        csize = e.get("csize", len(raw))
        flags = e.get("flags", 0x800)
        off = len(out)
        out += struct.pack("<IHHHHHIIIHH", 0x04034b50, 20, flags, method, 0, 0x21, crc, csize, usize, len(name), 0)
        out += name + raw
        central += struct.pack("<IHHHHHHIIIHHHHHII", 0x02014b50, 20, 20, flags, method, 0, 0x21, crc, csize, usize,
                               len(name), 0, 0, 0, 0, 0, off) + name
    n = len(entries) if eocd_count is None else eocd_count
    out_cd = len(out)
    out += central
    out += struct.pack("<IHHHHIIH", 0x06054b50, 0, 0, n, n, len(central), out_cd, 0)
    return out


def case(name, data, expect, kind="lesson", limits=None):
    return {"name": name, "kind": kind, "limits": limits, "b64": base64.b64encode(data).decode("ascii"),
            "expect": expect}


def ok(files, skipped=()):
    return {"ok": True, "files": sorted(files), "skipped": list(skipped), "errors": []}


def bad(code, path=""):
    return {"ok": False, "files": [], "errors": [[code, path]]}


cases = [
    case("store: lesson.json and a picture", zbytes([{"name": "lesson.json", "data": LJ},
                                                     {"name": "assets/clock.png", "data": PNG}]),
         ok(["lesson.json", "assets/clock.png"])),
    case("deflate: read with the pure inflate or DecompressionStream",
         zbytes([{"name": "lesson.json", "data": LJ, "method": 8}, {"name": "assets/a.webp", "data": PNG, "method": 8}]),
         ok(["lesson.json", "assets/a.webp"])),
    case("unexpected kinds are skipped (svg can hold scripts, txt, js)",
         zbytes([{"name": "lesson.json", "data": LJ}, {"name": "assets/x.svg", "data": b"<svg/>"},
                 {"name": "notes.txt", "data": b"x"}, {"name": "assets/run.js", "data": b"x"}]),
         ok(["lesson.json"], [{"path": "assets/x.svg", "code": "unexpected"},
                              {"path": "notes.txt", "code": "unexpected"},
                              {"path": "assets/run.js", "code": "unexpected"}])),
    case("system files from macOS zips are skipped; directory entries ignored",
         zbytes([{"name": "assets/", "data": b""}, {"name": "lesson.json", "data": LJ},
                 {"name": "__MACOSX/._lesson.json", "data": b"x"}]),
         ok(["lesson.json"], [{"path": "__MACOSX/._lesson.json", "code": "system"}])),
    case("path trick ../ refuses the whole file", zbytes([{"name": "lesson.json", "data": LJ},
                                                          {"name": "assets/../../evil.png", "data": PNG}]),
         bad("unsafe:dot_segment", "assets/../../evil.png")),
    case("absolute path refuses the whole file", zbytes([{"name": "/etc/passwd.png", "data": PNG}]),
         bad("unsafe:absolute", "/etc/passwd.png")),
    case("drive letter", zbytes([{"name": "C:/x.png", "data": PNG}]), bad("unsafe:absolute", "C:/x.png")),
    case("backslash", zbytes([{"name": "assets\\..\\x.png", "data": PNG}]), bad("unsafe:backslash", "assets\\..\\x.png")),
    case("same name twice (case ignored)", zbytes([{"name": "assets/A.png", "data": PNG}, {"name": "assets/a.png", "data": PNG}]),
         bad("duplicate", "assets/a.png")),
    case("encrypted entry", zbytes([{"name": "lesson.json", "data": LJ, "flags": 0x801}]), bad("encrypted", "lesson.json")),
    case("unknown method (bzip2)", zbytes([{"name": "lesson.json", "data": LJ, "method": 12, "raw": LJ}]),
         bad("method", "lesson.json")),
    case("bomb: declared size over the file limit", zbytes([{"name": "assets/z.png", "data": b"\0" * 300000, "method": 8}]),
         bad("too_big", "assets/z.png"), limits={"file": 100000}),
    case("bomb that lies: declares 1000 bytes, inflates to 300000",
         zbytes([{"name": "assets/z.png", "data": b"\0" * 300000, "method": 8, "usize": 1000}]),
         bad("size_lie", "assets/z.png")),
    case("total over the limit", zbytes([{"name": "assets/a.png", "data": PNG}, {"name": "assets/b.png", "data": PNG}]),
         bad("too_big", "assets/b.png"), limits={"total": 1500}),
    case("lesson.json over 2 MB (limit lowered)", zbytes([{"name": "lesson.json", "data": LJ}]),
         bad("too_big", "lesson.json"), limits={"lesson": 100}),
    case("too many entries", zbytes([{"name": "assets/%d.png" % i, "data": b"x"} for i in range(6)]),
         bad("too_many"), limits={"entries": 5}),
    case("bad checksum", zbytes([{"name": "lesson.json", "data": LJ, "crc": 12345}]), bad("crc", "lesson.json")),
    case("store with sizes that differ", zbytes([{"name": "lesson.json", "data": LJ, "usize": len(LJ) + 5}]),
         bad("bad_zip", "lesson.json")),
    case("deflate data that is not deflate",
         zbytes([{"name": "lesson.json", "data": LJ, "method": 8, "raw": b"\xff\xff\xff\xff" * 8}]),
         bad("bad_data", "lesson.json")),
    case("deflate stream cut short", zbytes([{"name": "lesson.json", "data": LJ, "method": 8, "raw": deflate(LJ)[:20]}]),
         bad("bad_data", "lesson.json")),
    case("not a zip", b"hello, this is not a zip at all, sorry", bad("not_zip")),
    case("cut file: directory points past the end", zbytes([{"name": "lesson.json", "data": LJ}])[:-30],
         bad("not_zip")),
    case("the same name in two Unicode forms (NFC and NFD) refuses the whole file",
         zbytes([{"name": "lesson.json", "data": LJ}, {"name": "assets/\u00e9.png", "data": b"A" * 10},
                 {"name": "assets/e\u0301.png", "data": b"B" * 10}]), bad("duplicate", "assets/e\u0301.png")),
    case("a Windows stream name (a:b) refuses the whole file",
         zbytes([{"name": "lesson.json", "data": LJ}, {"name": "assets/a:b.png", "data": PNG}]),
         bad("unsafe:reserved", "assets/a:b.png")),
    case("a Windows device name (con.png) refuses the whole file",
         zbytes([{"name": "lesson.json", "data": LJ}, {"name": "assets/con.png", "data": PNG}]),
         bad("unsafe:reserved", "assets/con.png")),
    case("a trailing dot refuses the whole file",
         zbytes([{"name": "lesson.json", "data": LJ}, {"name": "assets/x.png.", "data": PNG}]),
         bad("unsafe:reserved", "assets/x.png.")),
    case("bytes after the end of a deflate stream are refused (as browsers do)",
         zbytes([{"name": "lesson.json", "data": LJ, "method": 8, "raw": deflate(LJ) + b"junkjunk"}]),
         bad("bad_data", "lesson.json")),
    case("sync file: sync.json and photos", zbytes([{"name": "sync.json", "data": b"{\"slk\":1}"},
                                                   {"name": "photos/p1.jpg", "data": PNG},
                                                   {"name": "lesson.json", "data": LJ}]),
         ok(["sync.json", "photos/p1.jpg"], [{"path": "lesson.json", "code": "unexpected"}]), kind="sync"),
]

with open(os.path.join(HERE, "zips.json"), "w", encoding="utf-8") as fh:
    json.dump({"about": "Zip reading (contract section 8): limits against bombs and path tricks, store and deflate. "
                        "expect.errors = [[code, path]]; made by make_zips.py.", "cases": cases}, fh, indent=1,
              ensure_ascii=False)
    fh.write("\n")


def b64url(b):
    return base64.urlsafe_b64encode(b).decode("ascii").rstrip("=")


SMALL = json.dumps(LESSON, ensure_ascii=False, separators=(",", ":"))
links = [
    {"name": "A1 deflate link made by Python", "hash": "#lesson=" + b64url(deflate(SMALL.encode("utf-8"), 9)),
     "expect": {"kind": "lesson", "form": "deflate", "text": SMALL}},
    {"name": "A3 plain marked link (no CompressionStream)", "hash": "#lesson=u." + b64url(SMALL.encode("utf-8")),
     "expect": {"kind": "lesson", "form": "plain", "text": SMALL}},
    {"name": "full URL before the hash is ignored",
     "hash": "https://example.github.io/app/#lesson=u." + b64url(SMALL.encode("utf-8")),
     "expect": {"kind": "lesson", "form": "plain", "text": SMALL}},
    {"name": "standard base64 with padding is read too",
     "hash": "#lesson=u." + base64.b64encode(SMALL.encode("utf-8")).decode("ascii"),
     "expect": {"kind": "lesson", "form": "plain", "text": SMALL}},
    {"name": "#open= community lesson id", "hash": "#open=dz/3ap/history/t1-d1",
     "expect": {"kind": "open", "id": "dz/3ap/history/t1-d1"}},
    {"name": "#open= percent-encoded", "hash": "#open=dz%2F3ap%2Fhistory%2Ft1-d1",
     "expect": {"kind": "open", "id": "dz/3ap/history/t1-d1"}},
    {"name": "#open= with a path trick", "hash": "#open=../../etc", "expect": {"kind": "error", "reason": "bad_link"}},
    {"name": "not base64", "hash": "#lesson=***", "expect": {"kind": "error", "reason": "bad_link"}},
    {"name": "base64 but not deflate", "hash": "#lesson=" + b64url(b"\xff\xfe\xfd\xfc" * 4),
     "expect": {"kind": "error", "reason": "bad_link"}},
    {"name": "plain form that is not UTF-8", "hash": "#lesson=u." + b64url(b"\xff\xfe\xc0\x80"),
     "expect": {"kind": "error", "reason": "bad_link"}},
    {"name": "bomb in a link: 3 MB of spaces", "hash": "#lesson=" + b64url(deflate(b" " * (3 * 1048576), 9)),
     "expect": {"kind": "error", "reason": "too_big"}},
    {"name": "empty payload", "hash": "#lesson=", "expect": {"kind": "error", "reason": "bad_link"}},
    {"name": "bytes after the end of the deflate stream", "hash": "#lesson=" + b64url(deflate(SMALL.encode("utf-8"), 9) + b"xyz"),
     "expect": {"kind": "error", "reason": "bad_link"}},
    {"name": "another hash", "hash": "#settings", "expect": None},
]
make = [
    {"name": "H1 a small lesson fits in a link", "lesson": LESSON, "base": "https://example.github.io/app/",
     "expect": {"ok": True}},
    {"name": "H1 a lesson with pictures: use the file", "base": "",
     "lesson": dict(LESSON, items=[dict(LESSON["items"][0], media={"image": "assets/clock.png", "alt": "x"})]),
     "expect": {"ok": False, "reason": "has_assets"}},
    {"name": "H1 too long for 1800 characters: use the file", "base": "https://example.github.io/app/",
     "lesson": dict(LESSON, items=[{"id": "a%d" % i, "skill": "S1", "type": "cloze",
                                    "text": "%d %s {%d}" % (i * 7919, "ق" * 30, i * 104729)} for i in range(120)]),
     "expect": {"ok": False, "reason": "too_long"}},
]
with open(os.path.join(HERE, "links.json"), "w", encoding="utf-8") as fh:
    json.dump({"about": "Lesson links (A1, A3, H1): #lesson= (deflate-raw or the marked plain form u.), #open=. "
                        "made by make_zips.py.", "parse": links, "make": make}, fh, indent=1, ensure_ascii=False)
    fh.write("\n")
print(len(cases), "zip cases,", len(links), "links,", len(make), "link makes")
