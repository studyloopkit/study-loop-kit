"""A headless-Chromium broker for the eval: the real browser cannot start inside Claude Code's macOS sandbox
(it needs its own Mach services, sockets and ~/Library folders), but a parent's computer runs it fine. So the
test HOME's `$SLK_CHROME` / `$CHROME` points to a tiny wrapper (`<test>/bin/chromium`) that asks this broker,
outside the sandbox, to run the real browser for one headless print or screenshot. Python 3.9 stdlib only.

What the broker accepts (anything else is refused with exit code 97 and a reason on stderr) is an ALLOWLIST:
- flags: only the exact ones the kit's slk_chromium.py passes (EXACT below), `--virtual-time-budget=<n>`,
  `--window-size=<w>,<h>`, and `--print-to-pdf=` / `--screenshot=` with an absolute path inside the test folder (the
  `=` value is required: a bare `--screenshot` would write into the working folder). `--user-data-dir=<any>` is
  accepted and dropped (the kit makes its profile in the shell's TMPDIR, which Claude Code sets itself). Any other
  argument that starts with "-" (single-dash switches too: Chromium reads them on POSIX) is refused;
- `--headless` or `--headless=new` must be among them;
- pages: `file://` inside the test folder, `http://127.0.0.1` / `localhost`, `about:blank` or `data:`; nothing else
  (no relative paths).
The client's working folder is ignored: the browser runs in the test folder. The broker replaces any
`--user-data-dir` with a fresh profile under <test>/tmp (removed after) and adds `--disable-crash-reporter
--disable-breakpad`. The connection carries a random token.
"""
from __future__ import annotations

import json
import os
import re
import secrets
import shutil
import subprocess
import tempfile
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import unquote, urlsplit

EXACT = frozenset([
    "--headless", "--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
    "--disable-extensions", "--disable-sync", "--hide-scrollbars", "--mute-audio", "--allow-file-access-from-files",
    "--no-pdf-header-footer", "--print-to-pdf-no-header", "--dump-dom", "--use-mock-keychain", "--password-store=basic",
    "--disable-background-networking", "--disable-component-update", "--disable-domain-reliability", "--no-pings",
    "--metrics-recording-only", "--disable-features=OptimizationHints,Translate",
    "--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1"])
VALUED = (re.compile(r"^--virtual-time-budget=[0-9]{1,7}$"), re.compile(r"^--window-size=[0-9]{1,5},[0-9]{1,5}$"))
PATH_FLAGS = ("--print-to-pdf=", "--screenshot=", "--user-data-dir=")


def _inside(path: str, base: str) -> bool:
    p, b = os.path.realpath(path), os.path.realpath(base)
    return p == b or p.startswith(b.rstrip(os.sep) + os.sep)


def vet(argv: List[str], cwd: str, test_dir: str) -> Tuple[bool, str]:
    """(ok, why). cwd is the client's working folder: never used (the browser runs in test_dir)."""
    if not any(a in ("--headless", "--headless=new") for a in argv):
        return False, "only headless runs are brokered"
    for a in argv:
        if not isinstance(a, str) or "\0" in a:
            return False, "argument not allowed"
        if a.startswith("-") or (os.name == "nt" and a.startswith("/")):
            if a in EXACT or any(r.match(a) for r in VALUED):
                continue
            pf = next((f for f in PATH_FLAGS if a.startswith(f)), None)
            if pf is None:
                return False, "flag not allowed in the eval: " + a.split("=")[0][:60]
            val = a[len(pf):]
            if pf == "--user-data-dir=" and val:
                continue  # never used: run() puts its own fresh profile under <test>/tmp in its place
            if not val or not os.path.isabs(val) or not _inside(val, test_dir):
                return False, "%s needs an absolute path inside the test folder" % pf.rstrip("=")
            continue
        u = urlsplit(a)
        if u.scheme == "file":
            if u.netloc not in ("", "localhost") or not _inside(unquote(u.path), test_dir):
                return False, "page outside the test folder"
        elif u.scheme in ("http", "https"):
            if (u.hostname or "") not in ("127.0.0.1", "localhost"):
                return False, "only local pages"
        elif a == "about:blank" or u.scheme == "data":
            pass
        else:
            return False, "argument not allowed: " + a[:80]
    return True, ""


class Broker:
    def __init__(self, test_dir: str, chrome: str, timeout: int = 120) -> None:
        self.test_dir, self.chrome, self.timeout = test_dir, chrome, timeout
        self.token = secrets.token_hex(16)
        self.log: List[Dict[str, Any]] = []
        broker = self

        class H(BaseHTTPRequestHandler):
            def log_message(self, *a: Any) -> None:
                pass

            def do_POST(self) -> None:  # noqa: N802
                if self.headers.get("X-Token") != broker.token:
                    self.send_response(403)
                    self.end_headers()
                    return
                n = int(self.headers.get("Content-Length") or 0)
                req = json.loads(self.rfile.read(n).decode("utf-8"))
                res = broker.run(req.get("argv") or [], req.get("cwd") or broker.test_dir)
                body = json.dumps(res).encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)

        self.server = ThreadingHTTPServer(("127.0.0.1", 0), H)
        self.port = self.server.server_address[1]
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)

    def run(self, argv: List[str], cwd: str) -> Dict[str, Any]:
        ok, why = vet(argv, cwd, self.test_dir)
        entry: Dict[str, Any] = {"argv": argv, "ok": ok, "why": why}
        self.log.append(entry)
        if not ok:
            return {"rc": 97, "stdout": "", "stderr": "eval chromium broker: " + why + "\n"}
        tmp = os.path.join(self.test_dir, "tmp")
        os.makedirs(tmp, exist_ok=True)
        prof = tempfile.mkdtemp(prefix="broker-chrome-", dir=tmp)
        args = [a for a in argv if not a.startswith("--user-data-dir=")]
        cmd = [self.chrome, "--disable-crash-reporter", "--disable-breakpad"] + args + ["--user-data-dir=" + prof]
        try:
            r = subprocess.run(cmd, cwd=self.test_dir, capture_output=True, text=True, timeout=self.timeout)
            entry["rc"] = r.returncode
            # stdout whole: --dump-dom of a film page is far over 20 kB and the kit reads its report from it (an
            # earlier cut to the last 20,000 characters lost the report: every film "drew nothing")
            return {"rc": r.returncode, "stdout": r.stdout[-64 * 1024 * 1024:], "stderr": r.stderr[-20000:]}
        except subprocess.TimeoutExpired:
            entry["rc"] = 124
            return {"rc": 124, "stdout": "", "stderr": "timed out\n"}
        finally:
            shutil.rmtree(prof, ignore_errors=True)

    def start(self) -> "Broker":
        self.thread.start()
        return self

    def stop(self) -> None:
        self.server.shutdown()
        self.server.server_close()


WRAPPER = '''#!/usr/bin/env python3
# Stand-in for Chromium in the Study Loop eval: asks the harness's broker (outside the sandbox) to run it.
import json, os, sys, urllib.request
req = urllib.request.Request("http://127.0.0.1:%d/", data=json.dumps({"argv": sys.argv[1:], "cwd": os.getcwd()}).encode(),
                             headers={"X-Token": "%s", "Content-Type": "application/json"})
try:
    res = json.loads(urllib.request.urlopen(req, timeout=180).read().decode())
except Exception as exc:
    sys.stderr.write("chromium could not start (%%s)\\n" %% exc)
    sys.exit(1)
sys.stdout.write(res.get("stdout", "")); sys.stderr.write(res.get("stderr", ""))
sys.exit(res.get("rc", 1))
'''


def write_wrapper(path: str, broker: Broker, python: str = "/usr/bin/env python3") -> str:
    text = WRAPPER % (broker.port, broker.token)
    if python != "/usr/bin/env python3":
        text = text.replace("#!/usr/bin/env python3", "#!" + python, 1)
    with open(path, "w", encoding="utf-8") as fh:
        fh.write(text)
    os.chmod(path, 0o755)
    return path


def real_chrome() -> Optional[str]:
    import sys
    here = os.path.dirname(os.path.abspath(__file__))
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(here)), "tools"))
    try:
        import slk_chromium
        return slk_chromium.find()
    except Exception:
        try:
            import common
            return common.find_chrome()
        except Exception:
            return None
