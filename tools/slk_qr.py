"""slk_qr.py - a small QR Code encoder (ISO/IEC 18004), Python 3.9 standard library only.

Used by `slk.py serve --lan` to show the pairing code in the terminal and on a page (contract section 8.4).

    encode(data, ecl="M", min_version=1, max_version=10, mask=None) -> QR
        byte mode only; error correction L, M, Q or H (M by default); versions 1-10; the mask with the lowest penalty
        (rules N1-N4 of the standard) unless `mask` is given. QR.version, QR.mask, QR.size, QR.modules (rows of
        bools, True = dark). Raises ValueError when the data does not fit version `max_version`.
    to_text(qr, quiet=4, color=True) -> str
        Unicode half blocks, two module rows per text line, with a quiet zone. color=True wraps every line in ANSI
        black-on-white so the code reads on light and dark terminals alike; color=False draws dark modules as ink
        (for a light background or a file).
    to_svg(qr, quiet=4, scale=8) -> str     one <svg> with a white background and one black <path>.

    python3 tools/slk_qr.py "text" [--svg] [--plain]       print a code (a quick check)

Checked against the standard's published codewords and format/version bits (tests/test_lan.py) and decoded by a
reference reader (the browser's BarcodeDetector in headless Chrome: the phase 6 browser story, run outside the repo).
"""
from __future__ import annotations

import sys
from typing import List, Optional, Union

# error correction level -> (format bits, codewords per block by version, blocks by version); index 0 unused
_ECL = {
    "L": (1, [0, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18], [0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4]),
    "M": (0, [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26], [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5]),
    "Q": (3, [0, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24], [0, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8]),
    "H": (2, [0, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28], [0, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8]),
}
_ALIGN = [[], [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]]
MAX_VERSION = 10


# ------------------------------------------------------------------ Reed-Solomon over GF(256), polynomial 0x11D

def gf_mul(x: int, y: int) -> int:
    z = 0
    for i in range(7, -1, -1):
        z = (z << 1) ^ ((z >> 7) * 0x11D)
        z ^= ((y >> i) & 1) * x
    return z & 0xFF


def rs_divisor(degree: int) -> List[int]:
    """The generator polynomial's coefficients (highest power first, the leading 1 left out)."""
    result = [0] * (degree - 1) + [1]
    root = 1
    for _ in range(degree):
        for j in range(degree):
            result[j] = gf_mul(result[j], root)
            if j + 1 < degree:
                result[j] ^= result[j + 1]
        root = gf_mul(root, 0x02)
    return result


def rs_remainder(data: List[int], divisor: List[int]) -> List[int]:
    """The error correction codewords of `data`."""
    result = [0] * len(divisor)
    for b in data:
        factor = b ^ result.pop(0)
        result.append(0)
        for i, coef in enumerate(divisor):
            result[i] ^= gf_mul(coef, factor)
    return result


# ------------------------------------------------------------------ sizes and capacities

def raw_modules(version: int) -> int:
    """Modules left for data and error correction once the function patterns are drawn."""
    result = (16 * version + 128) * version + 64
    if version >= 2:
        n = version // 7 + 2
        result -= (25 * n - 10) * n - 55
        if version >= 7:
            result -= 36
    return result


def data_codewords(version: int, ecl: str) -> int:
    _, per_block, blocks = _ECL[ecl]
    return raw_modules(version) // 8 - per_block[version] * blocks[version]


def capacity(version: int, ecl: str = "M") -> int:
    """How many bytes fit in byte mode."""
    count_bits = 8 if version <= 9 else 16
    return (data_codewords(version, ecl) * 8 - 4 - count_bits) // 8


def format_bits(ecl: str, mask: int) -> int:
    """The 15 format bits (level and mask, BCH(15,5), XOR 0x5412)."""
    data = (_ECL[ecl][0] << 3) | mask
    rem = data
    for _ in range(10):
        rem = (rem << 1) ^ ((rem >> 9) * 0x537)
    return ((data << 10) | (rem & 0x3FF)) ^ 0x5412


def version_bits(version: int) -> int:
    """The 18 version bits of versions 7 and up (BCH(18,6))."""
    rem = version
    for _ in range(12):
        rem = (rem << 1) ^ ((rem >> 11) * 0x1F25)
    return (version << 12) | (rem & 0xFFF)


# ------------------------------------------------------------------ the symbol

class QR:
    def __init__(self, version: int, ecl: str, mask: int, modules: List[List[bool]]) -> None:
        self.version = version
        self.ecl = ecl
        self.mask = mask
        self.modules = modules
        self.size = len(modules)

    def __repr__(self) -> str:
        return "QR(version=%d, ecl=%s, mask=%d)" % (self.version, self.ecl, self.mask)


class _Grid:
    def __init__(self, version: int) -> None:
        self.version = version
        self.size = version * 4 + 17
        self.m = [[False] * self.size for _ in range(self.size)]
        self.fn = [[False] * self.size for _ in range(self.size)]

    def set_fn(self, x: int, y: int, dark: bool) -> None:
        self.m[y][x] = dark
        self.fn[y][x] = True

    def draw_function_patterns(self) -> None:
        n = self.size
        for i in range(n):
            self.set_fn(6, i, i % 2 == 0)
            self.set_fn(i, 6, i % 2 == 0)
        for cx, cy in ((3, 3), (n - 4, 3), (3, n - 4)):
            for dy in range(-4, 5):
                for dx in range(-4, 5):
                    x, y = cx + dx, cy + dy
                    if 0 <= x < n and 0 <= y < n:
                        self.set_fn(x, y, max(abs(dx), abs(dy)) not in (2, 4))
        pos = _ALIGN[self.version]
        last = len(pos) - 1
        for i, cy in enumerate(pos):
            for j, cx in enumerate(pos):
                if (i, j) in ((0, 0), (0, last), (last, 0)):
                    continue
                for dy in range(-2, 3):
                    for dx in range(-2, 3):
                        self.set_fn(cx + dx, cy + dy, max(abs(dx), abs(dy)) != 1)
        self.draw_format(0, "M")  # reserves the cells; the real bits come after the mask is chosen
        if self.version >= 7:
            bits = version_bits(self.version)
            for i in range(18):
                dark = (bits >> i) & 1 == 1
                a, b = n - 11 + i % 3, i // 3
                self.set_fn(a, b, dark)
                self.set_fn(b, a, dark)

    def draw_format(self, mask: int, ecl: str) -> None:
        n = self.size
        bits = format_bits(ecl, mask)

        def bit(i: int) -> bool:
            return (bits >> i) & 1 == 1
        for i in range(6):
            self.set_fn(8, i, bit(i))
        self.set_fn(8, 7, bit(6))
        self.set_fn(8, 8, bit(7))
        self.set_fn(7, 8, bit(8))
        for i in range(9, 15):
            self.set_fn(14 - i, 8, bit(i))
        for i in range(8):
            self.set_fn(n - 1 - i, 8, bit(i))
        for i in range(8, 15):
            self.set_fn(8, n - 15 + i, bit(i))
        self.set_fn(8, n - 8, True)  # the dark module

    def draw_codewords(self, data: List[int]) -> None:
        n = self.size
        i = 0
        total = len(data) * 8
        right = n - 1
        while right >= 1:
            if right == 6:
                right = 5
            for vert in range(n):
                for j in range(2):
                    x = right - j
                    upward = ((right + 1) & 2) == 0
                    y = n - 1 - vert if upward else vert
                    if not self.fn[y][x] and i < total:
                        self.m[y][x] = (data[i >> 3] >> (7 - (i & 7))) & 1 == 1
                        i += 1
            right -= 2

    def apply_mask(self, mask: int) -> None:
        for y in range(self.size):
            for x in range(self.size):
                if self.fn[y][x]:
                    continue
                if _MASKS[mask](x, y):
                    self.m[y][x] = not self.m[y][x]


_MASKS = [
    lambda x, y: (x + y) % 2 == 0,
    lambda x, y: y % 2 == 0,
    lambda x, y: x % 3 == 0,
    lambda x, y: (x + y) % 3 == 0,
    lambda x, y: (x // 3 + y // 2) % 2 == 0,
    lambda x, y: (x * y) % 2 + (x * y) % 3 == 0,
    lambda x, y: ((x * y) % 2 + (x * y) % 3) % 2 == 0,
    lambda x, y: ((x + y) % 2 + (x * y) % 3) % 2 == 0,
]


def penalty(m: List[List[bool]]) -> int:
    """The standard's mask penalty: N1 runs of 5+, N2 2x2 blocks, N3 finder-like 1:1:3:1:1 with 4 light, N4 balance."""
    n = len(m)
    score = 0
    lines = [row for row in m] + [[m[y][x] for y in range(n)] for x in range(n)]
    pat_a = [True, False, True, True, True, False, True, False, False, False, False]
    pat_b = pat_a[::-1]
    for line in lines:
        run = 1
        for i in range(1, n):
            if line[i] == line[i - 1]:
                run += 1
            else:
                if run >= 5:
                    score += 3 + run - 5
                run = 1
        if run >= 5:
            score += 3 + run - 5
        for i in range(n - 10):
            seg = line[i:i + 11]
            if seg == pat_a or seg == pat_b:
                score += 40
    for y in range(n - 1):
        for x in range(n - 1):
            c = m[y][x]
            if c == m[y][x + 1] == m[y + 1][x] == m[y + 1][x + 1]:
                score += 3
    dark = sum(1 for row in m for c in row if c)
    total = n * n
    k = (abs(dark * 20 - total * 10) + total - 1) // total - 1
    score += max(0, k) * 10
    return score


def codewords(data: bytes, version: int, ecl: str) -> List[int]:
    """Mode, count, data, terminator and padding: the data codewords before error correction."""
    cap = data_codewords(version, ecl)
    bits: List[int] = []

    def put(value: int, length: int) -> None:
        for i in range(length - 1, -1, -1):
            bits.append((value >> i) & 1)
    put(0b0100, 4)
    put(len(data), 8 if version <= 9 else 16)
    for b in data:
        put(b, 8)
    if len(bits) > cap * 8:
        raise ValueError("too long for version %d-%s" % (version, ecl))
    put(0, min(4, cap * 8 - len(bits)))
    put(0, (8 - len(bits) % 8) % 8)
    out = [int("".join(str(b) for b in bits[i:i + 8]), 2) for i in range(0, len(bits), 8)]
    pad = 0xEC
    while len(out) < cap:
        out.append(pad)
        pad ^= 0xEC ^ 0x11
    return out


def interleave(data: List[int], version: int, ecl: str) -> List[int]:
    """Split into blocks, add each block's error correction, and interleave (short blocks first)."""
    _, per_block, nblocks = _ECL[ecl]
    ecc_len, num = per_block[version], nblocks[version]
    raw = raw_modules(version) // 8
    num_short = num - raw % num
    short_len = raw // num
    div = rs_divisor(ecc_len)
    blocks = []
    k = 0
    for i in range(num):
        take = short_len - ecc_len + (0 if i < num_short else 1)
        dat = data[k:k + take]
        k += take
        ecc = rs_remainder(dat, div)
        if i < num_short:
            dat = dat + [0]
        blocks.append(dat + ecc)
    out = []
    for i in range(len(blocks[0])):
        for j, blk in enumerate(blocks):
            if i != short_len - ecc_len or j >= num_short:
                out.append(blk[i])
    return out


def encode(data: Union[bytes, str], ecl: str = "M", min_version: int = 1, max_version: int = MAX_VERSION,
           mask: Optional[int] = None) -> QR:
    if isinstance(data, str):
        data = data.encode("utf-8")
    ecl = ecl.upper()
    if ecl not in _ECL:
        raise ValueError("error correction must be L, M, Q or H")
    if not 1 <= min_version <= max_version <= MAX_VERSION:
        raise ValueError("versions 1-%d only" % MAX_VERSION)
    if mask is not None and mask not in range(8):
        raise ValueError("mask 0-7")
    version = next((v for v in range(min_version, max_version + 1) if len(data) <= capacity(v, ecl)), None)
    if version is None:
        raise ValueError("%d bytes do not fit a version %d-%s code (at most %d)"
                         % (len(data), max_version, ecl, capacity(max_version, ecl)))
    all_cw = interleave(codewords(data, version, ecl), version, ecl)
    base = _Grid(version)
    base.draw_function_patterns()
    base.draw_codewords(all_cw)
    best = None
    for k in ([mask] if mask is not None else range(8)):
        g = _Grid(version)
        g.m = [row[:] for row in base.m]
        g.fn = [row[:] for row in base.fn]
        g.apply_mask(k)
        g.draw_format(k, ecl)
        p = penalty(g.m)
        if best is None or p < best[0]:
            best = (p, k, g)
    assert best is not None
    return QR(version, ecl, best[1], best[2].m)


# ------------------------------------------------------------------ drawing

def _padded(qr: QR, quiet: int) -> List[List[bool]]:
    n = qr.size + 2 * quiet
    out = [[False] * n for _ in range(n)]
    for y in range(qr.size):
        for x in range(qr.size):
            out[y + quiet][x + quiet] = qr.modules[y][x]
    return out


def to_text(qr: QR, quiet: int = 4, color: bool = True) -> str:
    """Two module rows per line. color: ANSI black on white (any terminal); else dark modules drawn as ink."""
    m = _padded(qr, quiet)
    n = len(m)
    rows = m + ([[False] * n] if n % 2 else [])
    lines = []
    for y in range(0, len(rows), 2):
        top, bot = rows[y], rows[y + 1]
        chars = []
        for x in range(n):
            t, b = top[x], bot[x]
            chars.append("█" if t and b else "▀" if t else "▄" if b else " ")
        line = "".join(chars)
        if color:
            line = "\x1b[38;5;16;48;5;231m" + line + "\x1b[0m"
        lines.append(line)
    return "\n".join(lines)


def to_svg(qr: QR, quiet: int = 4, scale: int = 8) -> str:
    n = qr.size + 2 * quiet
    parts = []
    for y in range(qr.size):
        for x in range(qr.size):
            if qr.modules[y][x]:
                parts.append("M%d %dh1v1h-1z" % (x + quiet, y + quiet))
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %d %d" width="%d" height="%d" '
            'shape-rendering="crispEdges" role="img"><rect width="%d" height="%d" fill="#fff"/>'
            '<path fill="#000" d="%s"/></svg>' % (n, n, n * scale, n * scale, n, n, "".join(parts)))


def main(argv: Optional[List[str]] = None) -> int:
    argv = list(sys.argv[1:] if argv is None else argv)
    svg = "--svg" in argv
    plain = "--plain" in argv
    rest = [a for a in argv if a not in ("--svg", "--plain")]
    if len(rest) != 1:
        sys.stderr.write("usage: python3 tools/slk_qr.py TEXT [--svg] [--plain]\n")
        return 2
    qr = encode(rest[0])
    print(to_svg(qr) if svg else to_text(qr, color=not plain))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
