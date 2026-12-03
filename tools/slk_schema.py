"""Study Loop Kit - JSON-schema subset checker (contract section 4).

Mirror of app/core/schema.js. Both are run against tests/fixtures/schema/*.json and must give the same
errors (path, rule, expected, got, fix) in the same order. Python 3.9 standard library only.

    check(schema, value, defaults=False, path="") -> {"valid": bool, "errors": [...], "value": value}

See schema.js for the list of keywords and the choices (order of checks, defaults before required,
code-point lengths, 3.0 is an integer, true/false are never numbers, JavaScript key order).
"""
from __future__ import annotations

import copy
import json
import math
import re
from typing import Any, Dict, List, Optional

TYPE_NAMES = {
    "object": "an object", "array": "a list", "string": "a text (string)",
    "integer": "a whole number", "number": "a number", "boolean": "true or false",
}

_INDEX_RE = re.compile(r"^(0|[1-9][0-9]*)$")


# ------------------------------------------------------------------ helpers shared with the other slk_* modules

def js_keys(obj: Dict[str, Any]) -> List[str]:
    """Keys in JavaScript property order: array-index-like keys ascending, then the rest in insertion order."""
    idx = []
    rest = []
    for k in obj.keys():
        if isinstance(k, str) and _INDEX_RE.match(k) and int(k) < 4294967295:
            idx.append(k)
        else:
            rest.append(k)
    idx.sort(key=int)
    return idx + rest


def is_number(v: Any) -> bool:
    """A finite JSON number. An int too large for a float (JavaScript would read Infinity) is not one."""
    if isinstance(v, bool) or not isinstance(v, (int, float)):
        return False
    try:
        f = float(v)
    except OverflowError:
        return False
    return not (math.isnan(f) or math.isinf(f))


def _parse_int(s: str) -> Any:
    # JavaScript reads every JSON number as a double: keep exact ints only where a double is exact.
    v = int(s)
    return v if -9007199254740992 <= v <= 9007199254740992 else float(s)


def _no_constants(name: str) -> Any:
    raise ValueError("not JSON: " + name)


def loads(text: str) -> Any:
    """json.loads with JavaScript's JSON.parse number rules (big ints become doubles, 1e400 becomes inf, which
    every check then treats as an unreadable value) and without NaN/Infinity literals, which JSON does not allow."""
    return json.loads(text, parse_int=_parse_int, parse_constant=_no_constants)


def fmt_num(n: Any) -> str:
    """Numbers written exactly as JavaScript's String(n) (Number.prototype.toString) writes them."""
    try:
        f = float(n)
    except OverflowError:
        return "Infinity" if n > 0 else "-Infinity"
    if math.isnan(f):
        return "NaN"
    if math.isinf(f):
        return "Infinity" if f > 0 else "-Infinity"
    if f == 0:
        return "0"
    sign = "-" if f < 0 else ""
    r = repr(abs(f))  # shortest round-trip digits, as JavaScript uses
    if "e" in r:
        mant, ex = r.split("e")
        exp = int(ex)
    else:
        mant, exp = r, 0
    if "." in mant:
        ip, fp = mant.split(".")
    else:
        ip, fp = mant, ""
    digits = ip + fp
    point = len(ip) + exp  # value = 0.<digits> x 10^point
    stripped = digits.lstrip("0")
    point -= len(digits) - len(stripped)
    digits = stripped.rstrip("0") or "0"
    k = len(digits)
    if k <= point <= 21:
        out = digits + "0" * (point - k)
    elif 0 < point <= 21:
        out = digits[:point] + "." + digits[point:]
    elif -6 < point <= 0:
        out = "0." + "0" * (-point) + digits
    else:
        e = point - 1
        es = ("+" if e >= 0 else "-") + str(abs(e))
        out = (digits[0] + ("." + digits[1:] if k > 1 else "") + "e" + es)
    return sign + out


def deep_equal(a: Any, b: Any) -> bool:
    if isinstance(a, bool) or isinstance(b, bool):
        return isinstance(a, bool) and isinstance(b, bool) and a == b
    if is_number(a) and is_number(b):
        return a == b
    if isinstance(a, list) and isinstance(b, list):
        return len(a) == len(b) and all(deep_equal(x, y) for x, y in zip(a, b))
    if isinstance(a, dict) and isinstance(b, dict):
        if len(a) != len(b):
            return False
        return all(k in b and deep_equal(a[k], b[k]) for k in a)
    if type(a) is not type(b):
        return False
    return a == b


def type_of(v: Any) -> str:
    if v is None:
        return "null"
    if isinstance(v, bool):
        return "boolean"
    if isinstance(v, (int, float)):
        return "number" if is_number(v) else "invalid"
    if isinstance(v, str):
        return "string"
    if isinstance(v, list):
        return "array"
    if isinstance(v, dict):
        return "object"
    return "invalid"


def is_type(v: Any, t: str) -> bool:
    actual = type_of(v)
    if t == "integer":
        return actual == "number" and float(v).is_integer()
    return actual == t


def quote(s: str) -> str:
    return '"' + s[:40] + ("…" if len(s) > 40 else "") + '"'


def describe(v: Any) -> str:
    t = type_of(v)
    if t == "null":
        return "null"
    if t == "string":
        return "the text " + quote(v)
    if t == "number":
        return "the number " + fmt_num(v)
    if t == "boolean":
        return "the value " + ("true" if v else "false")
    if t == "array":
        return "a list of %d item%s" % (len(v), "" if len(v) == 1 else "s")
    if t == "object":
        keys = js_keys(v)
        if not keys:
            return "an empty object"
        return "an object with " + ", ".join(keys[:5]) + (", …" if len(keys) > 5 else "")
    return "an unreadable value"


def literal(v: Any) -> str:
    t = type_of(v)
    if t == "string":
        return '"' + v + '"'
    if t == "number":
        return fmt_num(v)
    if t == "boolean":
        return "true" if v else "false"
    if t == "null":
        return "null"
    return "(a list)" if t == "array" else "(an object)"


def join_key(path: str, key: str) -> str:
    return path + "." + str(key) if path else str(key)


def join_index(path: str, i: int) -> str:
    return "%s[%d]" % (path, i)


def label(path: str, root: str = "") -> str:
    return '"' + path + '"' if path else (root or "the value")


def example(schema: Dict[str, Any]) -> str:
    """Optional "examples" keyword: the first example is quoted in type and pattern fixes."""
    ex = schema.get("examples")
    return (" For example: " + literal(ex[0]) + ".") if isinstance(ex, list) and ex else ""


def plural(n: Any, one: str, many: str) -> str:
    return "%s %s" % (fmt_num(n), one if n == 1 else many)


def _err(errors: List[dict], path: str, rule: str, expected: str, got: str, fix: str) -> None:
    errors.append({"path": path, "rule": rule, "expected": expected, "got": got, "fix": fix})


# ------------------------------------------------------------------ portable patterns (grammar of schema.js)
# The pattern is checked against the portable subset documented at the top of schema.js, then translated to a
# Python pattern with the JavaScript meanings: \d = [0-9], \w = [A-Za-z0-9_], \s = the JavaScript white-space
# set, \b on ASCII word characters, "." without line terminators, $ = the very end (\Z).

_SYNTAX = "^$\\.*+?()[]{}|/"
_SIMPLE_ESC = {"n": 10, "t": 9, "r": 13, "f": 12, "v": 11}
_MAX_REPEAT = 1000
_HEX = set("0123456789abcdefABCDEF")
_WS_CLS = "\\t\\n\\x0b\\x0c\\r\\x20\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000\\ufeff"
_W_CLS = "A-Za-z0-9_"
_CLASS_IN = {"d": "0-9", "w": _W_CLS, "s": _WS_CLS}
_CLASS_OUT = {"d": "[0-9]", "D": "[^0-9]", "w": "[" + _W_CLS + "]", "W": "[^" + _W_CLS + "]",
              "s": "[" + _WS_CLS + "]", "S": "[^" + _WS_CLS + "]"}
_WB = "[" + _W_CLS + "]"
_ASSERT_OUT = {
    "b": "(?:(?<=" + _WB + ")(?!" + _WB + ")|(?<!" + _WB + ")(?=" + _WB + "))",
    "B": "(?:(?<=" + _WB + ")(?=" + _WB + ")|(?<!" + _WB + ")(?!" + _WB + "))",
}
_DOT_OUT = "[^\\n\\r\\u2028\\u2029]"


def _char_out(cp: int) -> str:
    return "\\U%08x" % cp


def _read_escape(cs: str, i: int, in_class: bool) -> Optional[dict]:
    if i >= len(cs):
        return None
    e = cs[i]
    if e in "dDwWsS":
        if in_class and e in "DWS":
            return None
        return {"kind": "class", "name": e, "next": i + 1}
    if e in "bB":
        return None if in_class else {"kind": "assert", "name": e, "next": i + 1}
    if e in _SIMPLE_ESC:
        return {"kind": "char", "cp": _SIMPLE_ESC[e], "next": i + 1}
    if e in "ux":
        n = 4 if e == "u" else 2
        hx = cs[i + 1:i + 1 + n]
        if len(hx) != n or any(h not in _HEX for h in hx):
            return None
        cp = int(hx, 16)
        if 0xD800 <= cp <= 0xDFFF:
            return None
        return {"kind": "char", "cp": cp, "next": i + 1 + n}
    if e in _SYNTAX or (in_class and e == "-"):
        return {"kind": "char", "cp": ord(e), "next": i + 1}
    return None


def _class_atom(cs: str, i: int) -> Optional[dict]:
    if cs[i] == "\\":
        return _read_escape(cs, i + 1, True)
    return {"kind": "char", "cp": ord(cs[i]), "next": i + 1}


def _atom_in_class(a: dict) -> str:
    return _CLASS_IN[a["name"]] if a["kind"] == "class" else _char_out(a["cp"])


def _scan_class(cs: str, i: int, out: List[str]) -> int:
    parts = ["["]
    if i < len(cs) and cs[i] == "^":
        parts.append("^")
        i += 1
    if i < len(cs) and cs[i] == "]":
        return -1
    while i < len(cs) and cs[i] != "]":
        a = _class_atom(cs, i)
        if a is None:
            return -1
        i = a["next"]
        if i + 1 < len(cs) and cs[i] == "-" and cs[i + 1] != "]":
            b = _class_atom(cs, i + 1)
            if b is None or a["kind"] != "char" or b["kind"] != "char" or a["cp"] > b["cp"]:
                return -1
            parts.append(_char_out(a["cp"]) + "-" + _char_out(b["cp"]))
            i = b["next"]
        else:
            parts.append(_atom_in_class(a))
    if i >= len(cs):
        return -1
    parts.append("]")
    out.append("".join(parts))
    return i + 1


def _scan_braces(cs: str, i: int, out: List[str]) -> int:
    lo = ""
    hi = None
    while i < len(cs) and cs[i] in "0123456789":
        lo += cs[i]
        i += 1
    if not lo:
        return -1
    if i < len(cs) and cs[i] == ",":
        i += 1
        hi = ""
        while i < len(cs) and cs[i] in "0123456789":
            hi += cs[i]
            i += 1
    if i >= len(cs) or cs[i] != "}":
        return -1
    if len(lo) > 4 or int(lo) > _MAX_REPEAT:
        return -1
    if hi and (len(hi) > 4 or int(hi) > _MAX_REPEAT or int(hi) < int(lo)):
        return -1
    out.append("{" + str(int(lo)) + ("" if hi is None else "," + (str(int(hi)) if hi else "")) + "}")
    return i + 1


def translate_pattern(p: str) -> Optional[str]:
    """The Python pattern with the same meaning as JavaScript's new RegExp(p, "u"), or None when p is not in
    the portable subset (schema.js)."""
    cs = p
    i = 0
    prev = "none"
    stack: List[str] = []
    out: List[str] = []
    n = len(cs)
    while i < n:
        c = cs[i]
        if c == "\\":
            e = _read_escape(cs, i + 1, False)
            if e is None:
                return None
            if e["kind"] == "class":
                out.append(_CLASS_OUT[e["name"]])
            elif e["kind"] == "assert":
                out.append(_ASSERT_OUT[e["name"]])
            else:
                out.append(_char_out(e["cp"]))
            prev = "none" if e["kind"] == "assert" else "atom"
            i = e["next"]
        elif c == "[":
            j = _scan_class(cs, i + 1, out)
            if j < 0:
                return None
            prev = "atom"
            i = j
        elif c == "(":
            kind = "group"
            if i + 1 < n and cs[i + 1] == "?":
                q = cs[i + 2] if i + 2 < n else ""
                if q == ":":
                    out.append("(?:")
                elif q in ("=", "!"):
                    kind = "look"
                    out.append("(?" + q)
                else:
                    return None
                i += 3
            else:
                out.append("(")
                i += 1
            stack.append(kind)
            prev = "none"
        elif c == ")":
            if not stack:
                return None
            prev = "none" if stack.pop() == "look" else "atom"
            out.append(")")
            i += 1
        elif c == "|":
            out.append("|")
            prev = "none"
            i += 1
        elif c in "*+?{":
            if prev != "atom":
                return None
            if c == "{":
                i = _scan_braces(cs, i + 1, out)
                if i < 0:
                    return None
            else:
                out.append(c)
                i += 1
            if i < n and cs[i] == "?":
                out.append("?")
                i += 1
            prev = "quant"
        elif c in "}]":
            return None
        elif c == "^":
            out.append("^")
            prev = "none"
            i += 1
        elif c == "$":
            out.append("\\Z")
            prev = "none"
            i += 1
        elif c == ".":
            out.append(_DOT_OUT)
            prev = "atom"
            i += 1
        else:
            out.append(_char_out(ord(c)))
            prev = "atom"
            i += 1
    if stack:
        return None
    return "".join(out)


_PATTERN_CACHE: Dict[str, Any] = {}


def compile_pattern(p: str) -> Any:
    if p in _PATTERN_CACHE:
        return _PATTERN_CACHE[p]
    rx = None
    tr = translate_pattern(p)
    if tr is not None:
        try:
            rx = re.compile(tr)
        except (re.error, OverflowError, RecursionError):
            rx = None
    _PATTERN_CACHE[p] = rx
    return rx


def _test_pattern(pattern: str, s: str) -> Optional[bool]:
    rx = compile_pattern(pattern)
    return None if rx is None else rx.search(s) is not None


def _type_list(t: Any) -> List[str]:
    """"type" as a list of type names; anything that is not text is ignored (same in schema.js)."""
    if isinstance(t, str):
        return [t]
    if isinstance(t, list):
        return [x for x in t if isinstance(x, str)]
    return []


# ------------------------------------------------------------------ the walk (same order as schema.js)

def _walk(schema: Any, value: Any, path: str, errors: List[dict], defaults: bool, root: str = "") -> Any:
    if not isinstance(schema, dict):
        return value

    one_of = schema.get("oneOf")
    if isinstance(one_of, list) and one_of:
        best = None
        matched = False
        for branch in one_of:
            berr: List[dict] = []
            try_value = copy.deepcopy(value) if defaults else value
            out = _walk(branch, try_value, path, berr, defaults, root)
            if not berr:
                value = out
                matched = True
                break
            if best is None or len(berr) < len(best):
                best = berr
        if not matched:
            _err(errors, path, "oneOf", "one of %d allowed shapes" % len(one_of), describe(value),
                 "Make " + label(path, root) + " match one of the allowed shapes. Closest: " + best[0]["fix"])

    types = _type_list(schema.get("type"))
    if types:
        if not any(is_type(value, t) for t in types):
            expected_t = " or ".join(TYPE_NAMES.get(t, t) for t in types)
            _err(errors, path, "type", expected_t, describe(value), "Change " + label(path, root) + " to " + expected_t + "." + example(schema))
            return value

    enum = schema.get("enum")
    if isinstance(enum, list):
        if not any(deep_equal(e, value) for e in enum):
            lst = ", ".join(literal(e) for e in enum)
            _err(errors, path, "enum", "one of: " + lst, describe(value), "Use one of: " + lst + ".")

    t = type_of(value)

    if t == "string":
        n = len(value)
        mn = schema.get("minLength")
        if is_number(mn) and n < mn:
            _err(errors, path, "minLength", "at least " + plural(mn, "character", "characters"),
                 plural(n, "character", "characters"),
                 ("Fill in " + label(path, root) + "; it must not be empty.") if mn == 1 else
                 ("Write a longer text in " + label(path, root) + " (at least " + plural(mn, "character", "characters") + ")."))
        mx = schema.get("maxLength")
        if is_number(mx) and n > mx:
            _err(errors, path, "maxLength", "at most " + plural(mx, "character", "characters"),
                 plural(n, "character", "characters"),
                 "Shorten " + label(path, root) + " to at most " + plural(mx, "character", "characters") + ".")
        pat = schema.get("pattern")
        if isinstance(pat, str):
            m = _test_pattern(pat, value)
            if m is not True:
                _err(errors, path, "pattern", "text matching the pattern " + pat, describe(value),
                     ("The schema pattern " + pat + " is not a valid portable regular expression; fix the component"
                      " (no \\p{…}, named groups, back-references, look-behind or flags; see schema.js).")
                     if m is None else ("Rewrite " + label(path, root) + " so it matches " + pat + "." + example(schema)))

    if t == "number":
        lo = schema.get("minimum")
        if is_number(lo) and value < lo:
            _err(errors, path, "minimum", "a number of at least " + fmt_num(lo), describe(value),
                 "Use a number of at least " + fmt_num(lo) + " in " + label(path, root) + ".")
        hi = schema.get("maximum")
        if is_number(hi) and value > hi:
            _err(errors, path, "maximum", "a number of at most " + fmt_num(hi), describe(value),
                 "Use a number of at most " + fmt_num(hi) + " in " + label(path, root) + ".")

    if t == "array":
        mi = schema.get("minItems")
        if is_number(mi) and len(value) < mi:
            missing = mi - len(value)
            _err(errors, path, "minItems", "at least " + plural(mi, "item", "items"), plural(len(value), "item", "items"),
                 "Add " + fmt_num(missing) + " more " + ("item" if missing == 1 else "items") + " to " + label(path, root) + ".")
        ma = schema.get("maxItems")
        if is_number(ma) and len(value) > ma:
            extra = len(value) - ma
            _err(errors, path, "maxItems", "at most " + plural(ma, "item", "items"), plural(len(value), "item", "items"),
                 "Remove " + fmt_num(extra) + " " + ("item" if extra == 1 else "items") + " from " + label(path, root) + ".")
        if isinstance(schema.get("items"), dict):
            for k in range(len(value)):
                value[k] = _walk(schema["items"], value[k], join_index(path, k), errors, defaults, root)

    if t == "object":
        props = schema.get("properties") if isinstance(schema.get("properties"), dict) else {}
        prop_keys = js_keys(props)

        if defaults:
            for pk in prop_keys:
                if pk not in value and isinstance(props[pk], dict) and "default" in props[pk]:
                    value[pk] = copy.deepcopy(props[pk]["default"])

        req = schema.get("required")
        if isinstance(req, list):
            for rk in req:
                if isinstance(rk, str) and rk not in value:
                    _err(errors, join_key(path, rk), "required", 'a "' + str(rk) + '" field', "nothing",
                         'Add "' + str(rk) + '" to ' + label(path, root) + ".")

        count = len(value)
        mp = schema.get("minProperties")
        if is_number(mp) and count < mp:
            more = mp - count
            _err(errors, path, "minProperties", "at least " + plural(mp, "entry", "entries"),
                 plural(count, "entry", "entries"),
                 "Add " + fmt_num(more) + " more " + ("entry" if more == 1 else "entries") + " to " + label(path, root) + ".")

        for pk in prop_keys:
            if pk in value:
                value[pk] = _walk(props[pk], value[pk], join_key(path, pk), errors, defaults, root)

        ap = schema.get("additionalProperties")
        if ap is False or isinstance(ap, dict):
            for vk in js_keys(value):
                if vk in props:
                    continue
                if ap is False:
                    _err(errors, join_key(path, vk), "additionalProperties",
                         ("only these fields: " + ", ".join(prop_keys)) if prop_keys else "no extra fields",
                         'an extra field "' + vk + '"',
                         'Remove "' + vk + '"' + (("; allowed fields: " + ", ".join(prop_keys) + ".") if prop_keys else "."))
                else:
                    value[vk] = _walk(ap, value[vk], join_key(path, vk), errors, defaults, root)

    return value


def check(schema: Any, value: Any, defaults: bool = False, path: str = "", root: str = "") -> Dict[str, Any]:
    """root: how messages name the value at the root path (default "the value"), e.g. "the lesson"."""
    errors: List[dict] = []
    work = copy.deepcopy(value) if defaults else value
    out = _walk(schema, work, path or "", errors, bool(defaults), root or "")
    return {"valid": not errors, "errors": errors, "value": out}
