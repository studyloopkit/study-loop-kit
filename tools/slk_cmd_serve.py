"""slk.py serve - serve the app on 127.0.0.1 with a tiny JSON API (contract section 10). Python 3.9 stdlib only.

    python3 slk.py serve [dir] [--port N]
    python3 slk.py serve --lan [dir] [--lan-host IP] [--lan-port N]   also the phone on the same Wi-Fi (tools/slk_lan.py)

Serves the kit's app/, assets/, packs/ (the shared lessons and packs/index.json: only the files
slk_registry.allowed_pack_file() lets through, never a link) and site/ (gallery, coverage board) folders, nothing else
of the kit and no hidden (.name) file, at http://127.0.0.1:N/app/ and answers:

    GET  /app/api.json             {"ok": true, "app": "slk", "api": "/api/", …}  the page detects the API with it.
                                   The kit also ships a static app/api.json saying {"ok": false}, so a page on
                                   static hosting (GitHub Pages, http.server) gets an answer and logs no error.
    GET  /api/ping                 {"ok": true, "app": "slk", "version": …}   (same answer, kept for scripts)
    GET  /api/lessons              {"dir": …, "root_id": …, "lessons": [{path, id, title, version, lang, film?, focus?}]}  lesson
                                   files under dir; "film" / "focus": the film.json / focus.json (the film made for
                                   the child) beside a lesson.json (contract §8.13)
    GET  /api/lesson?path=REL      {"path": REL, "text": "…"}  one lesson file (lesson.json or *.lesson.json) in dir
    GET  /api/film?path=REL        {"path": REL, "text": "…"}  one film file (film.json or *.film.json) in dir
    GET  /api/asset?path=REL       one picture (png, jpg, gif, webp) inside dir, for a lesson's "media"
    POST /api/events               body {"events": [...]} (or a list). Each event keeps only the fields of contract
                                   section 5 (plus "replaces" and "note"); texts are capped (MAX_TEXT, MAX_NOTE).
                                   It is checked with tools/slk_evidence.py; valid ones are appended to
                                   dir/evidence.jsonl, skipping ids already there.
                                   Answer {received, written, duplicate, invalid: [...]}.
    POST /api/voice-key            body {"key": "AIza…"} from the app's Voice page once the key tested OK: writes
                                   GEMINI_API_KEY into KIT/.env (tools/slk_voicekey.py: that one line, mode 600,
                                   atomic), so the films use the same key. Only from a loopback client, with the
                                   Host, an Origin of this server (required here), application/json, a body of at
                                   most MAX_KEY_BODY bytes and the strict key form; never logged, never echoed.
                                   Answer {"ok": true} or {"ok": false, "error": code}. GET /app/api.json and
                                   /api/ping say "film_key": true|false (only whether a key is there).

With --lan, tools/slk_lan.py also listens on the laptop's private Wi-Fi address for the phone (token in a QR code,
sync files into dir/inbox/, replies from dir/outbox/; nothing else of the kit) and this server shows the code large at
GET /lan/?k=<key printed in the terminal> (127.0.0.1 only).

Safety: binds 127.0.0.1 only; the Host header must name this server (no DNS rebinding); POST needs
Content-Type application/json and, when the browser sends one, an Origin of this server (no cross-site writes).
A request that stops sending is dropped after TIMEOUT seconds. Child data never leaves the machine: the server
makes no outgoing request, and it stores only the event fields, so a stray name or blob is not written.
"""
from __future__ import annotations

import argparse
import json
import os
import posixpath
import sys
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from typing import Any, Dict, List, Optional
from urllib.parse import parse_qs, unquote, urlsplit

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import slk_evidence as E  # noqa: E402
import slk_schema as S  # noqa: E402

STATIC = {"app": os.path.join(ROOT, "app"), "assets": os.path.join(ROOT, "assets"),
          "packs": os.path.join(ROOT, "packs"), "site": os.path.join(ROOT, "site")}
MAX_BODY = 2 * 1024 * 1024
MAX_TEXT = 200      # longest id / lesson / skill / item / component / time text in an event
MAX_NOTE = 1000     # longest "note"
TIMEOUT = 15        # seconds a request may stay silent
IMAGE_TYPES = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif",
               ".webp": "image/webp"}
MAX_LESSONS = 500
MAX_KEY_BODY = 512  # POST /api/voice-key: {"key": "<39 characters>"} and a little room
SKIP_DIRS = {".git", "node_modules", "__pycache__", ".venv", "venv", "out", "photos", "inbox"}
VERSION = "1"


def is_lesson_name(name: str) -> bool:
    return name == "lesson.json" or name.endswith(".lesson.json")


def inside(base: str, path: str) -> bool:
    base = os.path.realpath(base)
    path = os.path.realpath(path)
    return path == base or path.startswith(base + os.sep)


def find_lessons(base: str) -> List[Dict[str, Any]]:
    out: List[Dict[str, Any]] = []
    base = os.path.realpath(base)
    for dirpath, dirnames, filenames in os.walk(base):
        dirnames[:] = sorted(d for d in dirnames if d not in SKIP_DIRS and not d.startswith("."))
        for f in sorted(filenames):
            if not is_lesson_name(f):
                continue
            full = os.path.join(dirpath, f)
            if not inside(base, full):
                continue
            rel = os.path.relpath(full, base).replace(os.sep, "/")
            entry: Dict[str, Any] = {"path": rel}
            # the lesson's film (slk.py film / make: film.json beside lesson.json), for the lesson's "Film" button
            for key, name in (("film", "film.json"), ("focus", "focus.json")):
                if f == "lesson.json" and os.path.isfile(os.path.join(dirpath, name)):
                    entry[key] = os.path.relpath(os.path.join(dirpath, name), base).replace(os.sep, "/")
            try:
                with open(full, encoding="utf-8") as fh:
                    data = S.loads(fh.read())
                if isinstance(data, dict):
                    for k in ("id", "title", "version", "lang"):
                        if isinstance(data.get(k), str):
                            entry[k] = data[k]
            except (OSError, ValueError, UnicodeDecodeError):
                entry["unreadable"] = True
            out.append(entry)
            if len(out) >= MAX_LESSONS:
                return out
    return out


def _resolve(base: str, rel: str, ok_name: Any) -> Optional[str]:
    if not rel or "\x00" in rel or rel.startswith(("/", "\\")) or ":" in rel:
        return None
    parts = [p for p in rel.replace("\\", "/").split("/") if p not in ("", ".")]
    if not parts or any(p == ".." for p in parts) or not ok_name(parts[-1]):
        return None
    full = os.path.join(os.path.realpath(base), *parts)
    if not inside(base, full) or not os.path.isfile(full):
        return None
    return os.path.realpath(full)


def resolve_lesson(base: str, rel: str) -> Optional[str]:
    """The real path of a lesson file (lesson.json or *.lesson.json) named by `rel` inside base, or None."""
    return _resolve(base, rel, is_lesson_name)


def is_film_name(name: str) -> bool:
    return name in ("film.json", "focus.json") or name.endswith(".film.json")


def resolve_film(base: str, rel: str) -> Optional[str]:
    """The real path of a film file (film.json, focus.json or *.film.json) named by `rel` inside base, or None."""
    return _resolve(base, rel, is_film_name)


def resolve_asset(base: str, rel: str) -> Optional[str]:
    """The real path of a picture (IMAGE_TYPES) named by `rel` inside base, or None."""
    return _resolve(base, rel, lambda n: os.path.splitext(n)[1].lower() in IMAGE_TYPES)


def clean_event(ev: Any) -> Any:
    """Only the contract fields of an event (section 5, plus replaces and note); anything else is not stored."""
    if not isinstance(ev, dict):
        return ev
    return {k: ev[k] for k in E.KEY_ORDER if k in ev}


def too_long(ev: Any) -> List[Dict[str, Any]]:
    out = []
    if isinstance(ev, dict):
        for k, v in ev.items():
            cap = MAX_NOTE if k == "note" else MAX_TEXT
            if isinstance(v, str) and len(v) > cap:
                out.append({"path": k, "expected": "a text of at most %d characters" % cap,
                            "got": "a text of %d characters" % len(v)})
    return out


def take_events(payload: Any, evidence_path: str) -> Dict[str, Any]:
    events = payload.get("events") if isinstance(payload, dict) else payload
    if not isinstance(events, list):
        return {"error": "send {\"events\": [ … ]}"}
    valid, invalid = [], []
    for i, raw in enumerate(events):
        ev = clean_event(raw)
        r = E.validate(ev)
        errs = [{"path": e["path"], "expected": e["expected"], "got": e["got"]} for e in r["errors"]] + too_long(ev)
        if not errs:
            valid.append(ev)
        else:
            invalid.append({"index": i, "id": ev.get("id") if isinstance(ev, dict) else None, "errors": errs})
    with _LOCK:
        written = E.append_jsonl(evidence_path, valid) if valid else 0
    return {"received": len(events), "written": written, "duplicate": len(valid) - written, "invalid": invalid}


_LOCK = threading.Lock()


class Handler(SimpleHTTPRequestHandler):
    server_version = "slk-serve/" + VERSION
    timeout = TIMEOUT  # socket timeout: a request that stops sending does not hold its thread
    lesson_dir = "."
    port = 0

    extensions_map = dict(SimpleHTTPRequestHandler.extensions_map)
    extensions_map.update({".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
                           ".css": "text/css; charset=utf-8", ".html": "text/html; charset=utf-8",
                           ".json": "application/json; charset=utf-8", ".woff2": "font/woff2",
                           ".ttf": "font/ttf", ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json"})

    def log_message(self, fmt: str, *args: Any) -> None:  # quiet unless asked
        if getattr(self.server, "verbose", False):
            sys.stderr.write("%s\n" % (fmt % args))

    def end_headers(self) -> None:
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        super().end_headers()

    # ---------------------------------------------------------------- guards

    def _host_ok(self) -> bool:
        host = (self.headers.get("Host") or "").strip().lower()
        allowed = {"127.0.0.1:%d" % self.server.server_port, "localhost:%d" % self.server.server_port}
        return host in allowed

    def _origin_ok(self) -> bool:
        origin = self.headers.get("Origin")
        if origin is None:
            return True
        return origin.lower() in ("http://127.0.0.1:%d" % self.server.server_port,
                                  "http://localhost:%d" % self.server.server_port)

    def _json(self, code: int, obj: Any) -> None:
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    # ---------------------------------------------------------------- static files: app/ and assets/ only

    def translate_path(self, path: str) -> str:
        path = unquote(urlsplit(path).path)
        parts = [p for p in posixpath.normpath(path).split("/") if p and p not in (".", "..")]
        if not parts or parts[0] not in STATIC or any(p.startswith(".") for p in parts):
            return os.path.join(STATIC["app"], "__none__")
        full = os.path.join(STATIC[parts[0]], *parts[1:])
        if parts[0] == "packs":
            # the shared lessons are data only (F30): lesson.json, index.json, pictures and wav clips, never a page,
            # a script, an SVG or a link, on the app's own address
            import slk_registry as R
            links = any(os.path.islink(os.path.join(STATIC["packs"], *parts[1:i + 1])) for i in range(1, len(parts)))
            if links or not R.allowed_pack_file("/".join(parts[1:])):
                return os.path.join(STATIC["app"], "__none__")
        return full if inside(STATIC[parts[0]], full) else os.path.join(STATIC["app"], "__none__")

    def list_directory(self, path: str) -> Any:  # no folder listings
        self.send_error(404, "Not found")
        return None

    def do_GET(self) -> None:  # noqa: N802
        if not self._host_ok():
            return self._json(403, {"error": "wrong host"})
        url = urlsplit(self.path)
        if url.path in ("/", "/index.html"):
            self.send_response(302)
            self.send_header("Location", "/app/")
            self.end_headers()
            return None
        if url.path == "/app/api.json":
            return self._json(200, self._hello())
        if url.path in ("/lan", "/lan/") and getattr(self.server, "lan", None) is not None:
            import hmac
            import slk_lan
            lan = self.server.lan  # type: ignore[attr-defined]
            # the page shows the secret: only with the key the terminal printed (another account on the laptop
            # can reach 127.0.0.1 but cannot read this terminal), never inside a frame
            given = (parse_qs(url.query).get("k") or [""])[0]
            if not hmac.compare_digest(given.encode("utf-8", "replace"), lan.page_key.encode("ascii")):
                return self._json(403, {"error": "open the address printed in the terminal"})
            body = slk_lan.page_html(lan).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Content-Security-Policy",
                             "default-src 'none'; style-src 'unsafe-inline'; img-src data:; frame-ancestors 'none'")
            self.send_header("X-Frame-Options", "DENY")
            self.send_header("Referrer-Policy", "no-referrer")
            self.end_headers()
            self.wfile.write(body)
            return None
        if url.path.startswith("/api/"):
            return self._api_get(url.path, parse_qs(url.query))
        return super().do_GET()

    def _hello(self) -> Dict[str, Any]:
        import slk_voicekey as VK
        return {"ok": True, "app": "slk", "api": "/api/", "version": VERSION, "film_key": VK.has_key(self._env_root())}

    def _env_root(self) -> str:
        return getattr(self.server, "env_root", None) or ROOT

    def _loopback_client(self) -> bool:
        import ipaddress
        try:
            ip = ipaddress.ip_address(str(self.client_address[0]).split("%", 1)[0])
        except ValueError:
            return False
        mapped = getattr(ip, "ipv4_mapped", None)
        return bool((mapped or ip).is_loopback)

    def _voice_key(self) -> None:
        """POST /api/voice-key: the Voice page's tested key into KIT/.env (the films' key). The body is never logged
        or echoed; every refusal says only why."""
        import slk_voicekey as VK
        # the main server listens on 127.0.0.1 only; with --lan the Wi-Fi server (tools/slk_lan.py) never routes
        # here, and a client that is not this computer is refused all the same
        if not self._loopback_client():
            return self._json(403, {"ok": False, "error": "only from this computer"})
        origin = self.headers.get("Origin")
        if origin is None or not self._origin_ok():
            return self._json(403, {"ok": False, "error": "wrong origin"})
        site = self.headers.get("Sec-Fetch-Site")
        if site is not None and site.strip().lower() != "same-origin":
            return self._json(403, {"ok": False, "error": "wrong origin"})
        ctype = (self.headers.get("Content-Type") or "").split(";")[0].strip().lower()
        if ctype != "application/json":
            return self._json(415, {"ok": False, "error": "send Content-Type: application/json"})
        try:
            n = int(self.headers.get("Content-Length") or "-1")
        except ValueError:
            n = -1
        if n < 0 or n > MAX_KEY_BODY:
            self.close_connection = True
            return self._json(413, {"ok": False, "error": "body too large or no length"})
        raw = self.rfile.read(n)
        try:
            payload = json.loads(raw.decode("utf-8"))
        except (ValueError, UnicodeDecodeError):
            return self._json(400, {"ok": False, "error": "the body is not JSON"})
        key = payload.get("key") if isinstance(payload, dict) else None
        if not VK.key_ok(key):
            return self._json(400, {"ok": False, "error": "not a key"})
        r = VK.save_key(self._env_root(), key)
        if not r["ok"]:
            return self._json(500, {"ok": False, "error": "the key could not be saved"})
        return self._json(200, {"ok": True})

    def do_HEAD(self) -> None:  # noqa: N802
        if not self._host_ok():
            return self._json(403, {"error": "wrong host"})
        return super().do_HEAD()

    def _api_get(self, path: str, query: Dict[str, List[str]]) -> None:
        base = self.lesson_dir
        if path == "/api/ping":
            return self._json(200, self._hello())
        if path == "/api/asset":
            full = resolve_asset(base, (query.get("path") or [""])[0])
            if full is None:
                return self._json(404, {"error": "no picture with that path inside the folder"})
            try:
                with open(full, "rb") as fh:
                    data = fh.read()
            except OSError:
                return self._json(404, {"error": "the picture cannot be read"})
            self.send_response(200)
            self.send_header("Content-Type", IMAGE_TYPES[os.path.splitext(full)[1].lower()])
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Content-Security-Policy", "default-src 'none'; sandbox")
            self.end_headers()
            self.wfile.write(data)
            return None
        if path == "/api/lessons":
            return self._json(200, {"dir": os.path.basename(os.path.realpath(base)) or base, "root_id": root_id(base),
                                    "lessons": find_lessons(base)})
        if path in ("/api/lesson", "/api/film"):
            rel = (query.get("path") or [""])[0]
            full = resolve_lesson(base, rel) if path == "/api/lesson" else resolve_film(base, rel)
            if full is None:
                return self._json(404, {"error": "no lesson file with that path inside the folder"})
            try:
                with open(full, encoding="utf-8") as fh:
                    text = fh.read()
            except (OSError, UnicodeDecodeError):
                return self._json(422, {"error": "the file is not UTF-8 text"})
            return self._json(200, {"path": rel, "text": text})
        return self._json(404, {"error": "unknown api path"})

    def do_POST(self) -> None:  # noqa: N802
        if not self._host_ok():
            return self._json(403, {"error": "wrong host"})
        if urlsplit(self.path).path == "/api/voice-key":
            return self._voice_key()
        if urlsplit(self.path).path != "/api/events":
            return self._json(404, {"error": "unknown api path"})
        if not self._origin_ok():
            return self._json(403, {"error": "wrong origin"})
        ctype = (self.headers.get("Content-Type") or "").split(";")[0].strip().lower()
        if ctype != "application/json":
            return self._json(415, {"error": "send Content-Type: application/json"})
        try:
            n = int(self.headers.get("Content-Length") or "0")
        except ValueError:
            n = -1
        if n < 0 or n > MAX_BODY:
            return self._json(413, {"error": "body too large or no length"})
        raw = self.rfile.read(n)
        try:
            payload = S.loads(raw.decode("utf-8"))
        except (ValueError, UnicodeDecodeError):
            return self._json(400, {"error": "the body is not JSON"})
        answer = take_events(payload, os.path.join(self.lesson_dir, "evidence.jsonl"))
        return self._json(400 if "error" in answer else 200, answer)


def root_id(folder: str) -> str:
    """Which folder a server serves, without saying its path: two kits (two homes) with the same subjects/<s>/<u>
    names are told apart (`slk.py make` and `slk.py app` reuse only a server of THIS folder)."""
    import hashlib
    return hashlib.sha256(os.path.realpath(folder).encode("utf-8")).hexdigest()[:16]


def make_server(lesson_dir: str, port: int = 8765, verbose: bool = False,
                timeout: float = TIMEOUT, env_root: Optional[str] = None) -> ThreadingHTTPServer:
    """env_root: the folder whose .env holds the films' key (default: this kit; tests give a temporary folder)."""
    handler = type("SlkHandler", (Handler,), {"lesson_dir": os.path.realpath(lesson_dir), "timeout": timeout})
    srv = ThreadingHTTPServer(("127.0.0.1", port), handler)
    srv.daemon_threads = True
    srv.verbose = verbose  # type: ignore[attr-defined]
    srv.lan = None  # type: ignore[attr-defined]  # the slk_lan.Session of `serve --lan`
    srv.env_root = env_root or ROOT  # type: ignore[attr-defined]
    return srv


def _add_args(p: argparse.ArgumentParser) -> None:
    p.add_argument("dir", nargs="?", default=".", help="folder with lesson files; evidence.jsonl is written here")
    p.add_argument("--port", type=int, default=8765, help="port on 127.0.0.1 (default 8765; 0 = any free port)")
    p.add_argument("--verbose", action="store_true", help="log every request")
    p.add_argument("--lan", action="store_true", help="also let the phone on the same Wi-Fi send and fetch (a QR code)")
    p.add_argument("--lan-host", default=None, help="--lan: the laptop's private Wi-Fi address (default: found)")
    p.add_argument("--lan-port", type=int, default=0, help="--lan: port on the Wi-Fi address (default: any free port)")


def run(args: argparse.Namespace) -> int:
    if not os.path.isdir(args.dir):
        sys.stderr.write("not a folder: %s\n" % args.dir)
        return 2
    try:
        srv = make_server(args.dir, args.port, args.verbose)
    except OSError as exc:
        sys.stderr.write("cannot listen on 127.0.0.1:%d (%s). Try --port %d.\n" % (args.port, exc.strerror or exc,
                                                                                  args.port + 1))
        return 2
    port = srv.server_address[1]
    lan_srv = None
    if getattr(args, "lan", False):
        import slk_lan
        lan_srv, session, problem = slk_lan.start(args.dir, args.lan_host, args.lan_port, port)
        if lan_srv is None:
            srv.server_close()
            sys.stderr.write(problem + "\n")
            return 2
        srv.lan = session  # type: ignore[attr-defined]
    print("Study Loop app: http://127.0.0.1:%d/app/" % port)
    print("Lessons and results folder: %s" % os.path.realpath(args.dir))
    if lan_srv is not None:
        print(slk_lan.terminal_block(srv.lan, "http://127.0.0.1:%d/lan/?k=%s" % (port, srv.lan.page_key),  # type: ignore[attr-defined]  # type: ignore[attr-defined]
                                     color=sys.stdout.isatty() and not os.environ.get("NO_COLOR")))
    print("Press Ctrl+C to stop.")
    sys.stdout.flush()
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        print("")
    finally:
        srv.server_close()
        if lan_srv is not None:
            srv.lan.closed = True  # type: ignore[attr-defined]  # the token dies with the command
            lan_srv.shutdown()
            lan_srv.server_close()
    return 0


COMMAND = {"name": "serve", "help": "serve the app on 127.0.0.1 with the lesson/results API: serve [dir] [--port N] [--lan]",
           "args": _add_args, "run": run}
