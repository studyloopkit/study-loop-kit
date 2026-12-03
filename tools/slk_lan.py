"""slk_lan.py - the one-scan exchange with a phone on the same Wi-Fi: `slk.py serve --lan` (contract section 8.4).
Python 3.9 standard library only.

The laptop listens on its private Wi-Fi address (10/8, 172.16/12, 192.168/16 only; any other address is refused)
with a fresh random token. The terminal shows a QR code holding

    slk-lan:1:<ip>:<port>:<token>            (PREFIX; the token is 128 random bits, URL-safe base64, 22 letters)

and a 10-letter code to type with the address instead (Crockford letters: no I, L, O, U; typed I/L read as 1, O
as 0). On the Wi-Fi address the server answers four things only, each request with the token (or the typed code) in
the header X-SLK-Token:

    GET  /lan/hello               {"ok": true, "app": "slk", "expires": …}   the app checks a new connection with it
    POST /lan/sync                the app's file (JSON, or a .slksync zip) -> <dir>/inbox/phone-<time>-<id>.json;
                                  a file of the same id is not written twice. {"ok": true, "id", "saved"|"duplicate"}
    GET  /lan/reply?id=s-…        the newest <dir>/outbox/reply-*.json whose in_reply_to is one of the ids (at most
                                  10): 200 with the file, 204 while there is none
    OPTIONS (the three paths)     CORS preflight, with Access-Control-Allow-Private-Network: true when asked

Everything else is 404 (no folder listing, no file of the kit). Guards: the Host header must name the Wi-Fi address
and port (no DNS rebinding); an Origin, when sent, must be one of the app's (ALLOWED_ORIGINS, this server's
127.0.0.1 page, the published site of app/config.js); token compared in constant time; a body needs a length and at
most MAX_BODY bytes; at most RATE requests a minute per address; FAIL_IP wrong tokens per address in 10 minutes,
then that address waits; after FAIL_CODE wrong tokens in all the typed code stops working (the QR still works);
the token dies when the command stops, and after LIFETIME (12 hours).

On 127.0.0.1, `serve` also shows the same code large at /lan/ (page_html).

Pure helpers shared with app/core/lan.js (fixtures tests/fixtures/lan/cases.json): is_private, parse_payload,
make_payload, normalize_code, format_code, parse_address, origin_allowed.
"""
from __future__ import annotations

import datetime as _dt
import hmac
import html
import json
import os
import re
import secrets
import socket
import sys
import threading
import time
from collections import deque
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any, Callable, Deque, Dict, List, Optional, Tuple
from urllib.parse import parse_qs, urlsplit

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)

PREFIX = "slk-lan:1:"
CODE_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"
CODE_LEN = 10
LIFETIME = 12 * 3600
MAX_BODY = 16 * 1024 * 1024     # a phone's file with photos
MAX_REPLY = 4 * 1024 * 1024     # a reply file the phone may fetch
RATE = 120                      # requests a minute per address (the app asks for the answer every 10 s at most)
FAIL_IP = 10                    # wrong tokens per address in FAIL_WINDOW, then 429 until the window passes
FAIL_WINDOW = 600
FAIL_CODE = 30                  # wrong tokens in all: the typed code stops working
TIMEOUT = 15
HEADER = "X-SLK-Token"
ALLOWED_ORIGINS = ("null", "https://localhost")   # a page opened from a file · the Android app (androidScheme https)
MIN_PORT = 1024
PATHS = {"/lan/hello": "GET", "/lan/sync": "POST", "/lan/reply": "GET"}
SYNC_ID = re.compile(r"s-[0-9a-z]{4,40}\Z")
TOKEN = re.compile(r"[A-Za-z0-9_-]{22,64}\Z")
REPLY_NAME = re.compile(r"reply-[A-Za-z0-9_.-]{1,80}\.json\Z")
_SPACES = re.compile("[\t\n\v\f\r \u00a0\u1680\u2000-\u200f\u2028\u2029\u202f\u205f\u2066-\u2069\u3000\ufeff]")
# JavaScript's trim() and \s: white space and line terminators, exactly (str.strip() also takes \x1c-\x1f and \x85)
_JS_WS = "\t\n\x0b\x0c\r \u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a" \
         "\u2028\u2029\u202f\u205f\u3000\ufeff"
_PAGES_ORIGIN = re.compile(r"(https?)://([^/?#" + re.escape(_JS_WS) + r"]+)", re.I)
_EASTERN = {0x660 + i: str(i) for i in range(10)}
_EASTERN.update({0x6F0 + i: str(i) for i in range(10)})


# ------------------------------------------------------------------ pure helpers (twins of app/core/lan.js)

def _octets(ip: Any) -> Optional[List[int]]:
    if not isinstance(ip, str) or not re.match(r"(0|[1-9][0-9]{0,2})(\.(0|[1-9][0-9]{0,2})){3}\Z", ip):
        return None
    parts = [int(p) for p in ip.split(".")]
    return parts if all(p <= 255 for p in parts) else None


def is_private(ip: Any) -> bool:
    """True only for a dotted IPv4 address in 10/8, 172.16/12 or 192.168/16 (no leading zeros, no host names)."""
    o = _octets(ip)
    if o is None:
        return False
    return o[0] == 10 or (o[0] == 172 and 16 <= o[1] <= 31) or (o[0] == 192 and o[1] == 168)


def _trim(s: str) -> str:
    return s.strip(_JS_WS)


def _port(text: Any) -> Optional[int]:
    # 1024-65535: `serve --lan` never listens below (a browser leaves ":80" out of Host, and low ports need root)
    if not isinstance(text, str) or not re.match(r"[1-9][0-9]{0,4}\Z", text):
        return None
    n = int(text)
    return n if MIN_PORT <= n <= 65535 else None


def make_payload(ip: str, port: int, token: str) -> str:
    return "%s%s:%d:%s" % (PREFIX, ip, port, token)


def parse_payload(text: Any) -> Dict[str, Any]:
    """What a QR code holds -> {ok, ip, port, token} | {ok: False, error: empty|not_ours|version|address|port|token}."""
    if not isinstance(text, str) or not _trim(text):
        return {"ok": False, "error": "empty"}
    s = _trim(text)
    if s[:8].lower() != "slk-lan:":
        return {"ok": False, "error": "not_ours"}
    parts = s.split(":")
    if len(parts) != 5 or parts[1] != "1":
        return {"ok": False, "error": "version"}
    ip, port, token = parts[2], _port(parts[3]), parts[4]
    if not is_private(ip):
        return {"ok": False, "error": "address"}
    if port is None:
        return {"ok": False, "error": "port"}
    if not TOKEN.match(token):
        return {"ok": False, "error": "token"}
    return {"ok": True, "ip": ip, "port": port, "token": token}


def normalize_code(text: Any) -> str:
    """A typed code -> its 10 letters (upper case, spaces and dashes dropped, O->0, I/L->1, Arabic digits read), or ""."""
    if not isinstance(text, str):
        return ""
    s = re.sub(r"[\-_.]", "", _SPACES.sub("", text.translate(_EASTERN))).upper()
    s = s.replace("O", "0").replace("I", "1").replace("L", "1")
    if len(s) != CODE_LEN or any(c not in CODE_ALPHABET for c in s):
        return ""
    return s


def format_code(code: str) -> str:
    return code[:5] + "-" + code[5:]


def parse_address(text: Any) -> Optional[Dict[str, Any]]:
    """A typed address "192.168.1.5:8766" (Arabic digits, http://, a final / and spaces allowed) -> {ip, port} or None."""
    if not isinstance(text, str):
        return None
    s = _SPACES.sub("", text.translate(_EASTERN)).replace("\u066b", ".").replace("\uff1a", ":")
    s = re.sub(r"^https?://", "", s, flags=re.I).rstrip("/")
    # a number keypad often has no ":": a comma (also the Arabic one) or a dash before the port does as well
    s = re.sub(r"^([0-9.]+)[,\u060c-]([0-9]+)\Z", r"\1:\2", s)
    m = re.match(r"([0-9.]+):([0-9]+)\Z", s)
    if not m or not is_private(m.group(1)):
        return None
    port = _port(m.group(2))
    return {"ip": m.group(1), "port": port} if port is not None else None


def origin_allowed(origin: Any, pages: str = "", local_port: int = 0) -> bool:
    """The app's origins: the Android app (https://localhost), a page opened from a file ("null"),
    this command's own page on 127.0.0.1, and the published site when app/config.js names one."""
    if not isinstance(origin, str):
        return False
    o = _trim(origin).lower()
    if o in ALLOWED_ORIGINS:
        return True
    if local_port and o in ("http://127.0.0.1:%d" % local_port, "http://localhost:%d" % local_port):
        return True
    if isinstance(pages, str) and _trim(pages):
        m = _PAGES_ORIGIN.match(_trim(pages))  # the same rule as app/core/lan.js (urlsplit drops \t \r \n)
        if m and o == (m.group(1) + "://" + m.group(2)).lower():
            return True
    return False


# ------------------------------------------------------------------ the session: token, code, limits

def new_code() -> str:
    return "".join(secrets.choice(CODE_ALPHABET) for _ in range(CODE_LEN))


class Session:
    """One `serve --lan` run: the secrets, the limits, and where files go. `clock` is time.time (tests pass another)."""

    def __init__(self, folder: str, host: str, port: int = 0, pages: str = "", local_port: int = 0,
                 token: Optional[str] = None, code: Optional[str] = None, lifetime: float = LIFETIME,
                 clock: Callable[[], float] = time.time, say: Optional[Callable[[str], None]] = None) -> None:
        self.folder = os.path.realpath(folder)
        self.host = host
        self.port = port
        self.pages = pages
        self.local_port = local_port
        self.token = token or secrets.token_urlsafe(16)
        self.code = code or new_code()
        # the key of the large-code page on 127.0.0.1 (/lan/?k=…): only the terminal that started the command shows it
        self.page_key = secrets.token_urlsafe(12)
        self.clock = clock
        self.started = clock()
        self.expires = self.started + lifetime
        self.say = say or (lambda line: (sys.stdout.write(line + "\n"), sys.stdout.flush()))
        self.lock = threading.Lock()
        self.hits: Dict[str, Deque[float]] = {}
        self.fails: Dict[str, Deque[float]] = {}
        self.fails_total = 0
        self.code_on = True
        self.received: List[str] = []
        self.closed = False
        self.others: List[str] = []   # other private addresses of the laptop (a VPN): shown if the phone fails

    def payload(self) -> str:
        return make_payload(self.host, self.port, self.token)

    def expired(self) -> bool:
        return self.closed or self.clock() >= self.expires

    def rate_ok(self, ip: str) -> bool:
        now = self.clock()
        with self.lock:
            q = self.hits.setdefault(ip, deque())
            while q and q[0] <= now - 60:
                q.popleft()
            if len(q) >= RATE:
                return False
            q.append(now)
            return True

    def locked_out(self, ip: str) -> bool:
        now = self.clock()
        with self.lock:
            q = self.fails.get(ip)
            while q and q[0] <= now - FAIL_WINDOW:
                q.popleft()
            return bool(q) and len(q) >= FAIL_IP

    def check(self, ip: str, given: Any) -> bool:
        """Constant-time comparison with the token and (while it works) the typed code."""
        raw = given if isinstance(given, str) else ""
        g = raw.strip().encode("utf-8", "replace")[:128]
        ok_token = hmac.compare_digest(g, self.token.encode("ascii"))
        typed = normalize_code(raw).encode("ascii")
        ok_code = hmac.compare_digest(typed or b"-", self.code.encode("ascii")) and self.code_on
        if ok_token or ok_code:
            return True
        with self.lock:
            self.fails.setdefault(ip, deque()).append(self.clock())
            self.fails_total += 1
            if self.code_on and self.fails_total >= FAIL_CODE:
                self.code_on = False
                off = True
            else:
                off = False
        if off:
            self.say("Too many wrong codes on the Wi-Fi: the typed code is now off. Scan the QR code instead.")
        return False


# ------------------------------------------------------------------ files: inbox and outbox

def _stamp(t: float) -> str:
    return _dt.datetime.utcfromtimestamp(t).strftime("%Y%m%d-%H%M%S")


def read_sync(body: bytes, ctype: str) -> Tuple[Optional[Dict[str, Any]], str]:
    """The phone's file -> (its sync object, ".json" | ".slksync"), or (None, reason)."""
    import slk_exchange as X
    import slk_pack as P
    ext = ".json"
    text: Optional[str]
    if P.is_zip(body):
        z = P.unzip(body, "sync")
        if not z.get("ok") or "sync.json" not in z.get("files", {}):
            return None, "an unreadable .slksync file"
        text = P.from_utf8(z["files"]["sync.json"])
        ext = ".slksync"
    elif ctype in ("application/json", "text/plain", ""):
        text = P.from_utf8(body)
    else:
        return None, "send JSON or a .slksync file"
    if text is None:
        return None, "not UTF-8 text"
    r = X.read(text)
    v = r.get("value") if r.get("ok") else None
    if not isinstance(v, dict) or v.get("kind") != "sync" or v.get("from") != "app" or \
            not isinstance(v.get("id"), str) or not SYNC_ID.match(v["id"]):
        return None, "not a file from the app"
    return v, ext


def _has_id(folder: str, sid: str) -> List[Tuple[str, str]]:
    """The phone files already kept for this sync id -> [(name, path)] (inbox/ and inbox/done/)."""
    out = []
    for sub in ("inbox", os.path.join("inbox", "done")):
        d = os.path.join(folder, sub)
        try:
            names = os.listdir(d)
        except OSError:
            continue
        for n in names:
            if n.startswith("phone-") and ("-" + sid + ".") in n:
                out.append((n, os.path.join(d, n)))
    return out


def _same_bytes(path: str, body: bytes) -> bool:
    try:
        if os.path.islink(path) or os.path.getsize(path) != len(body):
            return False
        with open(path, "rb") as fh:
            return hmac.compare_digest(fh.read(len(body) + 1), body)
    except OSError:
        return False


def save_sync(session: Session, body: bytes, value: Dict[str, Any], ext: str) -> Dict[str, Any]:
    sid = value["id"]
    inbox = os.path.join(session.folder, "inbox")
    with session.lock:
        known = _has_id(session.folder, sid)
        for name, path in known:
            if _same_bytes(path, body):
                return {"ok": True, "id": sid, "duplicate": True, "saved": name}
        if known:
            # another file under the same id (two phones in the same second): never dropped, never mixed up; the
            # phone sends again with a new id
            return {"ok": False, "error": "same_id", "id": sid}
        if os.path.islink(inbox):
            return {"ok": False, "error": "inbox/ is a link"}
        os.makedirs(inbox, exist_ok=True)
        name = "phone-%s-%s%s" % (_stamp(session.clock()), sid, ext)
        path = os.path.join(inbox, name)
        with open(path, "xb") as fh:
            fh.write(body)
        session.received.append(name)
    return {"ok": True, "id": sid, "saved": name}


def find_reply(folder: str, ids: List[str]) -> Optional[Tuple[str, bytes]]:
    """The newest outbox/reply-*.json from the assistant whose in_reply_to is one of `ids` -> (name, bytes)."""
    import slk_schema as S
    out = os.path.join(folder, "outbox")
    if not os.path.isdir(out) or os.path.islink(out):
        return None
    rows = []
    for n in os.listdir(out):
        p = os.path.join(out, n)
        if not REPLY_NAME.match(n) or os.path.islink(p) or not os.path.isfile(p):
            continue
        try:
            st = os.stat(p)
        except OSError:
            continue
        if st.st_size <= MAX_REPLY:
            rows.append((st.st_mtime, n, p))
    rows.sort(reverse=True)
    for _, n, p in rows[:50]:
        try:
            with open(p, "rb") as fh:
                data = fh.read(MAX_REPLY + 1)
            v = S.loads(data.decode("utf-8"))
        except (OSError, ValueError, UnicodeDecodeError):
            continue
        if isinstance(v, dict) and v.get("from") == "assistant" and v.get("in_reply_to") in ids:
            return n, data
    return None


# ------------------------------------------------------------------ the Wi-Fi server

class LanHandler(BaseHTTPRequestHandler):
    server_version = "slk-lan/1"
    sys_version = ""
    timeout = TIMEOUT
    protocol_version = "HTTP/1.0"
    session: Session = None  # type: ignore[assignment]

    def log_message(self, fmt: str, *args: Any) -> None:
        pass

    def _send(self, code: int, body: bytes = b"", ctype: str = "application/json; charset=utf-8",
              cors: Optional[str] = None, extra: Optional[Dict[str, str]] = None) -> None:
        self.send_response(code)
        if body or code not in (204,):
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        if cors is not None:
            self.send_header("Access-Control-Allow-Origin", cors)
            self.send_header("Vary", "Origin")
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.end_headers()
        if body and self.command != "HEAD":
            self.wfile.write(body)

    def _json(self, code: int, obj: Any, cors: Optional[str] = None) -> None:
        self._send(code, json.dumps(obj, ensure_ascii=False).encode("utf-8"), cors=cors)

    def _handle(self) -> None:
        s = self.session
        ip = self.client_address[0]
        if not s.rate_ok(ip):
            return self._json(429, {"error": "too many requests"})
        if (self.headers.get("Host") or "").strip().lower() != "%s:%d" % (s.host, s.port):
            return self._json(403, {"error": "wrong host"})
        url = urlsplit(self.path)
        want = PATHS.get(url.path)
        if want is None:
            return self._json(404, {"error": "not found"})
        origin = self.headers.get("Origin")
        cors = None
        if origin is not None:
            if not origin_allowed(origin, s.pages, s.local_port):
                return self._json(403, {"error": "wrong origin"})
            cors = origin.strip()
        if self.command == "OPTIONS":
            if (self.headers.get("Access-Control-Request-Method") or "").strip().upper() != want or cors is None:
                return self._json(403, {"error": "not allowed"})
            extra = {"Access-Control-Allow-Methods": want + ", OPTIONS",
                     "Access-Control-Allow-Headers": "Content-Type, " + HEADER, "Access-Control-Max-Age": "600"}
            if (self.headers.get("Access-Control-Request-Private-Network") or "").strip().lower() == "true":
                extra["Access-Control-Allow-Private-Network"] = "true"
            return self._send(204, cors=cors, extra=extra)
        if self.command != want:
            return self._json(405, {"error": "method not allowed"}, cors)
        if s.expired():
            return self._json(410, {"error": "expired"}, cors)
        if s.locked_out(ip):
            return self._json(429, {"error": "too many wrong codes, wait 10 minutes"}, cors)
        if not s.check(ip, self.headers.get(HEADER)):
            return self._json(401, {"error": "wrong code"}, cors)
        if url.path == "/lan/hello":
            return self._json(200, {"ok": True, "app": "slk", "expires": _iso(s.expires)}, cors)
        if url.path == "/lan/reply":
            return self._reply(parse_qs(url.query), cors)
        return self._sync(cors)

    def _reply(self, query: Dict[str, List[str]], cors: Optional[str]) -> None:
        ids = [i for i in (query.get("id") or [])[:10] if SYNC_ID.match(i)]
        if not ids:
            return self._json(400, {"error": "give id=s-…"}, cors)
        got = find_reply(self.session.folder, ids)
        if got is None:
            return self._send(204, cors=cors)
        name, data = got
        self.session.say("The phone took the answer outbox/%s." % name)
        return self._send(200, data, cors=cors)

    def _sync(self, cors: Optional[str]) -> None:
        if self.headers.get("Transfer-Encoding"):
            return self._json(411, {"error": "send a Content-Length"}, cors)
        try:
            n = int(self.headers.get("Content-Length") or "-1")
        except ValueError:
            n = -1
        if n < 0:
            return self._json(411, {"error": "send a Content-Length"}, cors)
        if n > MAX_BODY:
            return self._json(413, {"error": "too large"}, cors)
        body = self.rfile.read(n)
        if len(body) != n:
            return self._json(400, {"error": "the body was cut"}, cors)
        ctype = (self.headers.get("Content-Type") or "").split(";")[0].strip().lower()
        value, ext = read_sync(body, ctype)
        if value is None:
            return self._json(422, {"error": ext}, cors)
        try:
            res = save_sync(self.session, body, value, ext)
        except OSError:
            return self._json(507, {"error": "the file could not be saved"}, cors)
        if not res.get("ok"):
            return self._json(409 if res.get("error") == "same_id" else 500, res, cors)
        if not res.get("duplicate"):
            where = "inbox/" + res["saved"]
            self.session.say("")
            self.session.say("New answers from the phone are in %s." % where)
            self.session.say("Tell your assistant: answer the phone")
        return self._json(200, res, cors)

    do_GET = do_POST = do_OPTIONS = do_HEAD = do_PUT = do_DELETE = do_PATCH = _handle  # noqa: E704


def _iso(t: float) -> str:
    return _dt.datetime.utcfromtimestamp(t).strftime("%Y-%m-%dT%H:%M:%SZ")


def make_lan_server(session: Session, _any_host: bool = False) -> ThreadingHTTPServer:
    """Listen on session.host (a private address; `_any_host` only for tests on 127.0.0.1). Sets session.port."""
    if not (_any_host or is_private(session.host)):
        raise ValueError("%s is not a private Wi-Fi address (10.x, 172.16-31.x, 192.168.x)" % session.host)
    handler = type("SlkLanHandler", (LanHandler,), {"session": session})
    srv = ThreadingHTTPServer((session.host, session.port), handler)
    srv.daemon_threads = True
    session.port = srv.server_address[1]
    return srv


def _route_ip(probe: str) -> Optional[str]:
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect((probe, 9))  # no packet is sent: a UDP socket is only pointed somewhere
        return s.getsockname()[0]
    except OSError:
        return None
    finally:
        s.close()


def ip_candidates(route: Callable[[str], Optional[str]] = _route_ip) -> List[str]:
    """The laptop's private addresses, best first: the one of the default route (the home Wi-Fi or cable; a VPN
    rarely takes it), then the ones used toward each private range (a VPN may route one of them)."""
    out: List[str] = []
    for probe in ("192.0.2.1", "192.168.255.255", "10.255.255.255", "172.31.255.255"):
        ip = route(probe)
        if ip and is_private(ip) and ip not in out:
            out.append(ip)
    return out


def detect_ip(route: Callable[[str], Optional[str]] = _route_ip) -> Optional[str]:
    """The laptop's private address on the Wi-Fi (see ip_candidates)."""
    c = ip_candidates(route)
    return c[0] if c else None


# ------------------------------------------------------------------ what the parent sees on the laptop

def terminal_block(session: Session, local_url: str, color: bool) -> str:
    import slk_qr as Q
    qr = Q.to_text(Q.encode(session.payload(), "M"), quiet=4, color=color)
    hours = max(1, int(round((session.expires - session.started) / 3600)))
    return "\n".join([
        "",
        "Connect the phone (same Wi-Fi): in the app, Settings > Connect to the laptop > Scan the code.",
        qr,
        "Or type the code  %s  and the address  %s:%d" % (format_code(session.code), session.host, session.port),
        "The same code, larger: %s" % local_url,
        "It works until you stop this command (at most %d hours)." % hours,
    ] + (["If the phone cannot reach the laptop, stop and start again with --lan-host %s (another address of this "
          "laptop, for example a VPN's)." % " or ".join(session.others)] if session.others else []) + [""])


def page_html(session: Session) -> str:
    """The 127.0.0.1 page: the QR code large, the typed code and the address. Arabic first, then French, English."""
    import slk_qr as Q
    svg = Q.to_svg(Q.encode(session.payload(), "M"), quiet=4, scale=10)
    code = html.escape(format_code(session.code))
    addr = html.escape("%s:%d" % (session.host, session.port))
    state = "" if not session.expired() else \
        '<p class="warn">اِنْتَهَتْ صَلاحِيَةُ هذا الرَّمْز.</p><p class="warn" dir="ltr">Ce code a expiré. · This code has expired.</p>'
    off = "" if session.code_on else \
        '<p class="warn">الرَّمْزُ المَكْتوبُ مُتَوَقِّف: اِمْسَحوا الصّورَة.</p><p class="warn" dir="ltr">Code tapé désactivé : scannez. · Typed code off: scan.</p>'
    return """<!doctype html>
<html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:">
<meta name="referrer" content="no-referrer">
<title>Connect the phone</title>
<style>
:root { --bg: #f6f4ef; --ink: #1d1b16; --muted: #5d584c; --card: #fff; }
@media (prefers-color-scheme: dark) { :root { --bg: #16150f; --ink: #f1eee6; --muted: #b9b3a5; --card: #23211a; } }
body { margin: 0; background: var(--bg); color: var(--ink); font: 18px/1.6 system-ui, sans-serif; }
main { max-width: 560px; margin: 0 auto; padding: 16px; }
.qr { background: #fff; padding: 12px; border-radius: 12px; text-align: center; }
.qr svg { width: 100%%; max-width: 440px; height: auto; }
.code { font: 700 34px/1.3 ui-monospace, monospace; letter-spacing: 2px; direction: ltr; unicode-bidi: isolate; }
.addr { font: 600 22px/1.3 ui-monospace, monospace; direction: ltr; unicode-bidi: isolate; }
.card { background: var(--card); border-radius: 12px; padding: 12px 16px; margin: 12px 0; }
.muted { color: var(--muted); font-size: 16px; }
.warn { color: #b3261e; font-weight: 600; }
</style></head><body><main>
<h1>وَصْلُ الهاتِفِ بِالحاسوب</h1>
<p>في التَّطْبيق: الإِعْدادات ← وَصْلُ الحاسوب ← مَسْحُ الرَّمْز. يَكونُ الهاتِفُ وَالحاسوبُ عَلى شَبَكَةِ Wi-Fi نَفْسِها.</p>
<p class="muted" dir="ltr">Dans l'appli : Réglages → Relier à l'ordinateur → Scanner le code. · In the app: Settings → Connect to the laptop → Scan the code.</p>
%s%s
<div class="qr">%s</div>
<div class="card"><p>أَوِ اكْتُبوا الرَّمْزَ وَالعُنْوان:</p><p class="muted" dir="ltr">Ou tapez le code et l'adresse · Or type the code and the address:</p>
<p class="code">%s</p><p class="addr">%s</p></div>
<p class="muted">يَعْمَلُ الرَّمْزُ حَتّى إيقافِ الأَمْرِ في الحاسوب (12 ساعَةً عَلى الأَكْثَر).</p>
<p class="muted" dir="ltr">Valable jusqu'à l'arrêt de la commande (12 h au plus). · Works until the command stops (12 hours at most).</p>
</main></body></html>
""" % (state, off, svg, code, addr)


def start(folder: str, host: Optional[str], port: int, local_port: int,
          say: Optional[Callable[[str], None]] = None) -> Tuple[Optional[ThreadingHTTPServer], Optional[Session], str]:
    """Open the Wi-Fi side of `serve --lan`. -> (server, session, "") or (None, None, a message for the parent)."""
    others: List[str] = []
    if host:
        ip = host
    else:
        cands = ip_candidates()
        ip, others = (cands[0], cands[1:]) if cands else (None, [])
    if port and not MIN_PORT <= port <= 65535:
        return None, None, "--lan-port must be between %d and 65535 (or left out: a free port is chosen)." % MIN_PORT
    if not ip:
        return None, None, ("No private Wi-Fi address found. Connect the laptop to the home Wi-Fi, or give it with "
                            "--lan-host 192.168.x.y.")
    if not is_private(ip):
        return None, None, ("%s is not a private Wi-Fi address (10.x, 172.16-31.x or 192.168.x only): "
                            "the phone link never listens on a public address." % ip)
    try:
        import slk_registry as R
        pages = R.read_config().get("pages", "")
    except Exception:  # noqa: BLE001 - the published address is optional
        pages = ""
    session = Session(folder, ip, port, pages=pages, local_port=local_port, say=say)
    try:
        srv = make_lan_server(session)
    except OSError as exc:
        return None, None, "Cannot listen on %s:%d (%s)." % (ip, port, exc.strerror or exc)
    session.others = others
    threading.Thread(target=srv.serve_forever, name="slk-lan", daemon=True).start()
    return srv, session, ""
