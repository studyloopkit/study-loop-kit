"""Book pictures (contract section 8.13): the parent's photos with a crop box, in lessons and films.
Python 3.9 stdlib only.

    size(path) -> (W, H) | None                 a PNG, GIF, JPEG or WebP picture's size from its header
    fill_sizes(value, base) -> n                in place: every "media" {image, crop?} under value (lesson items, film
                                                beats, any depth) whose picture is in `base` gets "size": [W, H]; n changed
    pictures(value, base) -> [image path]       the pictures named by "media" under value (each once, in order)
    page_urls(paths, base, page_dir) -> {path: relative address from page_dir}   for the pages that show them
    safe(path) -> bool                          a relative path inside the lesson's folder (no "..", no drive, no URL)
"""
from __future__ import annotations

import os
import re
import struct
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import quote

PICTURE_EXT = {".png", ".jpg", ".jpeg", ".gif", ".webp"}
SAFE = re.compile(r"^(?![\\/])(?!.*(^|[\\/])\.\.([\\/]|$))(?!.*:)[^\x00]+$")


def safe(path: Any) -> bool:
    return isinstance(path, str) and path.strip() != "" and bool(SAFE.match(path))


def size(path: str) -> Optional[Tuple[int, int]]:
    try:
        with open(path, "rb") as fh:
            head = fh.read(256 * 1024)
    except OSError:
        return None
    if head[:8] == b"\x89PNG\r\n\x1a\n" and len(head) >= 24:
        w, h = struct.unpack(">II", head[16:24])
        return (w, h) if w and h else None
    if head[:6] in (b"GIF87a", b"GIF89a") and len(head) >= 10:
        return struct.unpack("<HH", head[6:10])
    if head[:4] == b"RIFF" and head[8:12] == b"WEBP" and len(head) >= 30:
        chunk = head[12:16]
        if chunk == b"VP8X":
            w = 1 + int.from_bytes(head[24:27], "little")
            h = 1 + int.from_bytes(head[27:30], "little")
            return (w, h)
        if chunk == b"VP8 " and len(head) >= 30:
            w, h = struct.unpack("<HH", head[26:30])
            return (w & 0x3FFF, h & 0x3FFF)
        if chunk == b"VP8L" and len(head) >= 25:
            b = head[21:25]
            w = 1 + (((b[1] & 0x3F) << 8) | b[0])
            h = 1 + (((b[3] & 0xF) << 10) | (b[2] << 2) | ((b[1] & 0xC0) >> 6))
            return (w, h)
        return None
    if head[:2] == b"\xff\xd8":
        i = 2
        while i + 9 < len(head):
            if head[i] != 0xFF:
                i += 1
                continue
            marker = head[i + 1]
            if marker in (0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7, 0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF):
                h, w = struct.unpack(">HH", head[i + 5:i + 9])
                return _exif_turn(head, (w, h))
            if marker in (0xD8, 0x01) or 0xD0 <= marker <= 0xD7:
                i += 2
                continue
            i += 2 + struct.unpack(">H", head[i + 2:i + 4])[0]
    return None


def _exif_turn(head: bytes, wh: Tuple[int, int]) -> Tuple[int, int]:
    """A phone photo stored sideways with an EXIF orientation 5-8 shows turned: the browser swaps its sides."""
    k = head.find(b"Exif\x00\x00")
    if k < 0 or k > 64 * 1024:
        return wh
    t = k + 6
    try:
        endian = "<" if head[t:t + 2] == b"II" else ">"
        ifd = t + struct.unpack(endian + "I", head[t + 4:t + 8])[0]
        n = struct.unpack(endian + "H", head[ifd:ifd + 2])[0]
        for e in range(n):
            p = ifd + 2 + 12 * e
            tag = struct.unpack(endian + "H", head[p:p + 2])[0]
            if tag == 0x0112:
                o = struct.unpack(endian + "H", head[p + 8:p + 10])[0]
                return (wh[1], wh[0]) if o in (5, 6, 7, 8) else wh
    except (struct.error, IndexError):
        return wh
    return wh


def _walk(value: Any, out: List[Dict[str, Any]]) -> None:
    if isinstance(value, dict):
        m = value.get("media")
        for x in (m if isinstance(m, list) else [m] if isinstance(m, dict) else []):
            if isinstance(x, dict) and isinstance(x.get("image"), str):
                out.append(x)
        for k, v in value.items():
            if k != "media":
                _walk(v, out)
    elif isinstance(value, list):
        for v in value:
            _walk(v, out)


def media_objects(value: Any) -> List[Dict[str, Any]]:
    out: List[Dict[str, Any]] = []
    _walk(value, out)
    return out


_NUM_LIST = re.compile(r"\[\n\s*((?:-?[0-9][0-9.eE+-]*,\n\s*)*-?[0-9][0-9.eE+-]*)\n\s*\]")


def dumps(value: Any) -> str:
    """JSON as the assistant wrote it, near enough: indented, but a list of numbers (a crop box, a size) stays on one
    line, so `"crop": [4, 46, 92, 33]` can still be found and edited after make wrote the sizes in."""
    import json
    text = json.dumps(value, ensure_ascii=False, indent=1)
    return _NUM_LIST.sub(lambda m: "[" + ", ".join(x.strip() for x in m.group(1).split(",")) + "]", text) + "\n"


def fill_sizes(value: Any, base: str) -> int:
    n = 0
    for m in media_objects(value):
        if not safe(m["image"]):
            continue
        z = size(os.path.join(base, m["image"]))
        if z and m.get("size") != [z[0], z[1]]:
            m["size"] = [z[0], z[1]]
            n += 1
    return n


def pictures(value: Any) -> List[str]:
    seen: List[str] = []
    for m in media_objects(value):
        if m["image"] not in seen:
            seen.append(m["image"])
    return seen


def page_urls(paths: List[str], base: str, page_dir: str) -> Dict[str, str]:
    out: Dict[str, str] = {}
    for p in paths:
        if not safe(p):
            continue
        full = os.path.join(base, p)
        if os.path.isfile(full):
            rel = os.path.relpath(full, page_dir).replace(os.sep, "/")
            out[p] = "/".join(quote(seg) for seg in rel.split("/"))
    return out
