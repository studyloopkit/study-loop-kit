"""The one-scan exchange (phase 6, contract section 8.4): tools/slk_qr.py, tools/slk_lan.py, `slk.py serve --lan`.

- the QR encoder against the standard's published numbers and frozen codes a reference reader decoded
  (tests/fixtures/lan/qr.json; the headless Chrome story outside the repo reads them again);
- the pure helpers against tests/fixtures/lan/cases.json, and the same results from app/core/lan.js (parity);
- the Wi-Fi server: token checks, refusals (no token, wrong token, public address, path tricks, big bodies, wrong
  host, wrong origin), CORS and Private Network Access preflights, rate limits, expiry;
- the whole loop: the phone's file (made by the app's own code in Node) -> inbox/ -> `slk.py sync make --reply-to`
  -> the phone fetches the reply -> applied -> a second fetch is "already added".
The server is bound to 127.0.0.1 here (make_lan_server(_any_host=True), a test-only switch): CI has no Wi-Fi.
"""
from __future__ import annotations

import http.client
import json
import os
import shutil
import subprocess
import sys
import tempfile
import threading
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, os.path.join(ROOT, "tools"))

import slk_lan as N  # noqa: E402
import slk_qr as Q  # noqa: E402

FIX = os.path.join(HERE, "fixtures", "lan")
TOKEN = "AbCdEfGhIjKlMnOpQrStUv"
CODE = "ABCDEFGHJK"


def _fixture(name):
    with open(os.path.join(FIX, name), encoding="utf-8") as fh:
        return json.load(fh)


class QrStandard(unittest.TestCase):
    def test_reed_solomon_hello_world_1m(self):
        # the data and error correction codewords of "HELLO WORLD", version 1-M (alphanumeric), from the standard's
        # worked examples: only the Reed-Solomon part is checked here
        data = [32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17]
        self.assertEqual(Q.rs_remainder(data, Q.rs_divisor(10)), [196, 35, 39, 119, 235, 215, 231, 226, 93, 23])

    def test_format_and_version_bits(self):
        m = ["101010000010010", "101000100100101", "101111001111100", "101101101001011",
             "100010111111001", "100000011001110", "100111110010111", "100101010100000"]
        self.assertEqual([format(Q.format_bits("M", k), "015b") for k in range(8)], m)
        self.assertEqual(format(Q.format_bits("L", 0), "015b"), "111011111000100")
        self.assertEqual(format(Q.format_bits("H", 0), "015b"), "001011010001001")
        self.assertEqual(format(Q.format_bits("Q", 0), "015b"), "011010101011111")
        self.assertEqual([Q.version_bits(v) for v in (7, 8, 9, 10)], [0x07C94, 0x085BC, 0x09A99, 0x0A4D3])

    def test_byte_capacities(self):
        table = {1: (17, 14, 11, 7), 2: (32, 26, 20, 14), 3: (53, 42, 32, 24), 4: (78, 62, 46, 34),
                 5: (106, 84, 60, 44), 6: (134, 106, 74, 58), 7: (154, 122, 86, 64), 8: (192, 152, 108, 84),
                 9: (230, 180, 130, 98), 10: (271, 213, 151, 119)}
        for v, caps in table.items():
            self.assertEqual(tuple(Q.capacity(v, e) for e in "LMQH"), caps, v)

    def test_padding(self):
        self.assertEqual(Q.codewords(b"x", 1, "M"), [64, 23, 128] + [236, 17] * 6 + [236])

    def test_frozen_codes(self):
        for v in _fixture("qr.json")["vectors"]:
            qr = Q.encode(v["text"], v["ecl"], mask=v["mask_given"])
            self.assertEqual((qr.version, qr.mask), (v["version"], v["mask"]), v["text"])
            self.assertEqual(["".join("1" if c else "0" for c in row) for row in qr.modules], v["rows"], v["text"])

    def test_structure(self):
        qr = Q.encode("slk-lan:1:192.168.100.200:65535:" + "A" * 64)
        n = qr.size
        self.assertEqual(n, qr.version * 4 + 17)
        self.assertLessEqual(qr.version, 6, "the longest token the app accepts still makes a small code")
        self.assertEqual(Q.encode(N.make_payload("192.168.100.200", 65535, TOKEN)).version, 4)
        for cx, cy in ((0, 0), (n - 7, 0), (0, n - 7)):  # the three finder patterns
            self.assertTrue(all(qr.modules[cy][cx + i] for i in range(7)))
            self.assertTrue(qr.modules[cy + 3][cx + 3] and not qr.modules[cy + 1][cx + 1])
        self.assertTrue(qr.modules[n - 8][8], "the dark module")
        self.assertEqual([qr.modules[6][x] for x in range(8, n - 8)], [x % 2 == 0 for x in range(8, n - 8)])
        bits = sum((1 << i) for i in range(8) if qr.modules[8][n - 1 - i]) + \
            sum((1 << i) for i in range(8, 15) if qr.modules[n - 15 + i][8])
        self.assertEqual(bits, Q.format_bits("M", qr.mask), "the second copy of the format bits")

    def test_limits(self):
        self.assertEqual(Q.encode("x" * 213).version, 10)
        with self.assertRaises(ValueError):
            Q.encode("x" * 214)
        with self.assertRaises(ValueError):
            Q.encode("x", "Z")

    def test_text_and_svg(self):
        qr = Q.encode("HELLO WORLD")
        for color in (True, False):
            text = Q.to_text(qr, quiet=4, color=color)
            rows = []
            for line in text.split("\n"):
                line = line.replace("\x1b[38;5;16;48;5;231m", "").replace("\x1b[0m", "")
                self.assertEqual(len(line), qr.size + 8)
                rows.append([c in "█▀" for c in line])
                rows.append([c in "█▄" for c in line])
            got = [r[4:4 + qr.size] for r in rows[4:4 + qr.size]]
            self.assertEqual(got, qr.modules)
            self.assertFalse(any(any(r) for r in rows[:4]), "the quiet zone is light")
        self.assertTrue(Q.to_text(qr).startswith("\x1b[38;5;16;48;5;231m"), "black on white on any terminal")
        svg = Q.to_svg(qr)
        self.assertEqual(svg.count("h1v1h-1z"), sum(c for row in qr.modules for c in row))
        self.assertIn('fill="#fff"', svg)


class Helpers(unittest.TestCase):
    def test_fixture_cases(self):
        c = _fixture("cases.json")
        for x, want in c["payload"]:
            self.assertEqual(N.parse_payload(x), want, x)
        for x, want in c["code"]:
            self.assertEqual(N.normalize_code(x), want, x)
        for x, want in c["address"]:
            self.assertEqual(N.parse_address(x), want, x)
        for x, want in c["private"]:
            self.assertEqual(N.is_private(x), want, x)
        for args, want in c["origin"]:
            self.assertEqual(N.origin_allowed(*args), want, args)

    def test_round_trip(self):
        p = N.make_payload("192.168.1.9", 8766, TOKEN)
        self.assertEqual(N.parse_payload(p), {"ok": True, "ip": "192.168.1.9", "port": 8766, "token": TOKEN})
        for _ in range(50):
            code = N.new_code()
            self.assertEqual(N.normalize_code(N.format_code(code).lower()), code)

    def test_parity_with_app(self):
        node = shutil.which("node")
        if not node:
            self.skipTest("node is not installed")
        js = r"""
const vm = require("node:vm"), fs = require("node:fs"), path = require("node:path");
const root = process.argv[1], c = {}; vm.createContext(c);
vm.runInContext(fs.readFileSync(path.join(root, "app/core/lan.js"), "utf8"), c);
const L = c.SLK.lan, f = JSON.parse(fs.readFileSync(path.join(root, "tests/fixtures/lan/cases.json"), "utf8"));
const out = {
  payload: f.payload.map(([x]) => L.parsePayload(x)), code: f.code.map(([x]) => L.normalizeCode(x)),
  address: f.address.map(([x]) => L.parseAddress(x)), private: f.private.map(([x]) => L.isPrivate(x)),
  origin: f.origin.map(([a]) => L.originAllowed(a[0], a[1], a[2])) };
process.stdout.write(JSON.stringify(out));
"""
        out = subprocess.run([node, "-e", js, ROOT], capture_output=True, text=True, timeout=60)
        self.assertEqual(out.returncode, 0, out.stderr)
        got = json.loads(out.stdout)
        c = _fixture("cases.json")
        for k in ("payload", "code", "address", "private", "origin"):
            self.assertEqual(got[k], [w for _, w in c[k]], k)


    def test_app_reads_every_code_the_laptop_makes(self):
        # F6/F13: the Android WebView has no BarcodeDetector, so the app reads the code with app/core/qrread.js;
        # every level x version x mask that tools/slk_qr.py makes must come back as the same text
        node = shutil.which("node")
        if not node:
            self.skipTest("node is not installed")
        cases = []
        for ecl in "LMQH":
            for v in range(1, Q.MAX_VERSION + 1):
                text = ("slk-lan:1:192.168.1.23:8766:" + TOKEN + " ") * 9
                text = text[:max(1, Q.capacity(v, ecl) - (0 if v < 9 else 2))]
                for mask in range(8):
                    qr = Q.encode(text, ecl, min_version=v, max_version=v, mask=mask)
                    cases.append({"text": text, "rows": ["".join("1" if b else "0" for b in r) for r in qr.modules]})
        cases.append({"text": "التلميذ(ة) · " + TOKEN, "rows": ["".join("1" if b else "0" for b in r)
                                                             for r in Q.encode("التلميذ(ة) · " + TOKEN, "M").modules]})
        js = r"""
const vm = require("node:vm"), fs = require("node:fs"), path = require("node:path");
const root = process.argv[1], c = {}; c.globalThis = c; vm.createContext(c);
vm.runInContext(fs.readFileSync(path.join(root, "app/core/qrread.js"), "utf8"), c);
const cases = JSON.parse(fs.readFileSync(0, "utf8"));
process.stdout.write(JSON.stringify(cases.map((k) => c.SLK.qrread.decodeMatrix(k.rows).text || null)));
"""
        out = subprocess.run([node, "-e", js, ROOT], input=json.dumps(cases), capture_output=True, text=True, timeout=120)
        self.assertEqual(out.returncode, 0, out.stderr)
        got = json.loads(out.stdout)
        self.assertEqual(len(got), 4 * 10 * 8 + 1)
        for k, g in zip(cases, got):
            self.assertEqual(g, k["text"])


class Clock:
    def __init__(self):
        self.t = 1_800_000_000.0

    def __call__(self):
        return self.t


class _Base(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.mkdtemp(prefix="slk-lan-")
        self.said = []
        self.clock = Clock()
        self.session = N.Session(self.dir, "127.0.0.1", 0, pages="https://owner.github.io/kit/", local_port=8765,
                                 token=TOKEN, code=CODE, clock=self.clock, say=self.said.append)
        self.srv = N.make_lan_server(self.session, _any_host=True)
        self.port = self.session.port
        self.thread = threading.Thread(target=self.srv.serve_forever, daemon=True)
        self.thread.start()

    def tearDown(self):
        self.srv.shutdown()
        self.srv.server_close()
        shutil.rmtree(self.dir, ignore_errors=True)

    def req(self, method, path, body=None, headers=None, token=TOKEN, host=None, length=None):
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=10)
        h = {"Host": host or "127.0.0.1:%d" % self.port}
        if token is not None:
            h[N.HEADER] = token
        h.update(headers or {})
        conn.putrequest(method, path, skip_host=True, skip_accept_encoding=True)
        for k, v in h.items():
            conn.putheader(k, v)
        if body is not None or length is not None:
            conn.putheader("Content-Length", str(len(body or b"") if length is None else length))
        conn.endheaders()
        if body:
            conn.send(body)
        r = conn.getresponse()
        data = r.read()
        conn.close()
        return r.status, dict((k.lower(), v) for k, v in r.getheaders()), data

    def app_file(self, sid="s-abc123def456"):
        return json.dumps({"slk": 1, "kind": "sync", "from": "app", "id": sid, "created": "2026-12-05T18:00:00Z",
                           "in_reply_to": None, "events": [], "requests": [], "answers": [], "new_lessons": []}).encode()


class Server(_Base):

    def test_the_wifi_server_never_takes_the_voice_key(self):
        # the phone side of `serve --lan` serves /lan/ only: the films' key is written by the 127.0.0.1 server alone
        env = os.path.join(ROOT, ".env")
        before = os.stat(env).st_mtime if os.path.exists(env) else None
        body = json.dumps({"key": "AIzaSyTEST-not-a-real-key-0123456789abc"}).encode()
        for path in ("/api/voice-key", "/lan/voice-key"):
            st, _, data = self.req("POST", path, body, {"Content-Type": "application/json"})
            self.assertNotEqual(st, 200, path)
            self.assertNotIn(b"AIza", data)
        self.assertEqual(os.stat(env).st_mtime if os.path.exists(env) else None, before)
        self.assertFalse(os.path.exists(os.path.join(self.dir, ".env")))

    def test_hello_with_token_or_code(self):
        s, h, b = self.req("GET", "/lan/hello")
        self.assertEqual(s, 200)
        self.assertEqual(json.loads(b)["ok"], True)
        self.assertEqual(self.req("GET", "/lan/hello", token="abcde fghjk")[0], 200, "the typed code, as typed")
        self.assertEqual(h.get("cache-control"), "no-store")
        self.assertNotIn("python", h.get("server", "").lower())

    def test_refusals(self):
        self.assertEqual(self.req("GET", "/lan/hello", token=None)[0], 401, "no token")
        self.assertEqual(self.req("GET", "/lan/hello", token=TOKEN[:-1] + "w")[0], 401, "wrong token")
        self.assertEqual(self.req("GET", "/lan/hello", token="ABCDEFGHJM")[0], 401, "wrong code")
        self.assertEqual(self.req("GET", "/lan/hello", host="evil.example:%d" % self.port)[0], 403, "DNS rebinding")
        self.assertEqual(self.req("GET", "/lan/hello", host="127.0.0.1")[0], 403)
        for path in ("/", "/lan/", "/lan", "/app/index.html", "/lan/../app/index.html", "/lan/hello/../../slk.py",
                     "/lan/sync/x", "/lan/hello%2f..", "/api/lessons", "/app/api.json", "/LAN/HELLO",
                     "/lan/reply/../../outbox/"):
            s, _, b = self.req("GET", path)
            self.assertEqual(s, 404, path)
            self.assertNotIn(b"<a href", b, "no folder listing")
        self.assertEqual(self.req("GET", "/lan/sync")[0], 405)
        self.assertEqual(self.req("PUT", "/lan/sync", body=b"{}")[0], 405)
        self.assertEqual(self.req("HEAD", "/lan/hello")[0], 405)
        self.assertEqual(self.req("GET", "/lan/hello", headers={"Origin": "https://evil.example"})[0], 403)

    def test_public_address_refused(self):
        for host in ("8.8.8.8", "100.66.1.1", "127.0.0.1", "0.0.0.0", "example.org"):
            with self.assertRaises(ValueError):
                N.make_lan_server(N.Session(self.dir, host, 0))
            srv, ses, problem = N.start(self.dir, host, 0, 8765)
            self.assertIsNone(srv)
            self.assertIn("not a private", problem)

    def test_low_port_refused(self):
        # F7: a browser leaves ":80" out of Host, so a port under 1024 could never pass the Host check
        srv, ses, problem = N.start(self.dir, "192.168.1.5", 80, 8765)
        self.assertIsNone(srv)
        self.assertIn("1024", problem)

    def test_address_choice(self):
        # F11: the default route's address first (a VPN rarely takes it), then the others for the terminal
        routes = {"192.0.2.1": "192.168.100.27", "192.168.255.255": "10.8.0.2", "10.255.255.255": "192.168.100.27",
                  "172.31.255.255": None}
        self.assertEqual(N.ip_candidates(routes.get), ["192.168.100.27", "10.8.0.2"])
        self.assertEqual(N.detect_ip(routes.get), "192.168.100.27")
        vpn_default = {"192.0.2.1": "100.66.118.30", "192.168.255.255": "10.8.0.2", "10.255.255.255": "192.168.100.27"}
        self.assertEqual(N.ip_candidates(vpn_default.get), ["10.8.0.2", "192.168.100.27"], "100.64/10 is not offered")
        self.assertIsNone(N.detect_ip(lambda probe: None))
        ses = N.Session(self.dir, "192.168.100.27", 8766, token=TOKEN, code=CODE)
        ses.others = ["10.8.0.2"]
        self.assertIn("--lan-host 10.8.0.2", N.terminal_block(ses, "http://127.0.0.1:8765/lan/?k=x", False))

    def test_body_limits(self):
        s, _, _ = self.req("POST", "/lan/sync", length=N.MAX_BODY + 1, headers={"Content-Type": "application/json"})
        self.assertEqual(s, 413)
        s, _, _ = self.req("POST", "/lan/sync", headers={"Content-Type": "application/json"})
        self.assertEqual(s, 411, "no length")
        s, _, _ = self.req("POST", "/lan/sync", body=b'{"a": 1}', headers={"Content-Type": "application/json"})
        self.assertEqual(s, 422, "not a file from the app")
        reply = json.dumps({"slk": 1, "kind": "sync", "from": "assistant", "id": "s-aaaa1111bbbb",
                            "in_reply_to": None}).encode()
        self.assertEqual(self.req("POST", "/lan/sync", body=reply, headers={"Content-Type": "application/json"})[0], 422)
        bad_id = self.app_file("s-../../x")
        self.assertEqual(self.req("POST", "/lan/sync", body=bad_id, headers={"Content-Type": "application/json"})[0], 422)
        self.assertEqual(self.req("POST", "/lan/sync", body=self.app_file(), headers={"Content-Type": "image/png"})[0], 422)
        self.assertFalse(os.path.exists(os.path.join(self.dir, "inbox")), "nothing written")

    def test_preflight(self):
        h = {"Origin": "https://localhost", "Access-Control-Request-Method": "POST",
             "Access-Control-Request-Headers": "content-type,x-slk-token", "Access-Control-Request-Private-Network": "true"}
        s, rh, _ = self.req("OPTIONS", "/lan/sync", headers=h, token=None)
        self.assertEqual(s, 204)
        self.assertEqual(rh["access-control-allow-origin"], "https://localhost")
        self.assertEqual(rh["access-control-allow-private-network"], "true")
        self.assertIn("X-SLK-Token", rh["access-control-allow-headers"])
        self.assertIn("POST", rh["access-control-allow-methods"])
        self.assertEqual(rh["vary"], "Origin")
        h2 = dict(h, Origin="null", **{"Access-Control-Request-Method": "GET"})
        del h2["Access-Control-Request-Private-Network"]
        s, rh, _ = self.req("OPTIONS", "/lan/reply", headers=h2, token=None)
        self.assertEqual((s, rh["access-control-allow-origin"]), (204, "null"))
        self.assertNotIn("access-control-allow-private-network", rh)
        s, rh, _ = self.req("OPTIONS", "/lan/hello", headers=dict(h2, Origin="https://owner.github.io"), token=None)
        self.assertEqual(s, 204, "the published site of app/config.js")
        self.assertEqual(self.req("OPTIONS", "/lan/sync", headers=dict(h, Origin="https://evil.example"), token=None)[0], 403)
        self.assertEqual(self.req("OPTIONS", "/lan/sync", headers=dict(h, **{"Access-Control-Request-Method": "DELETE"}),
                                  token=None)[0], 403)
        self.assertEqual(self.req("OPTIONS", "/lan/x", headers=h, token=None)[0], 404)
        s, rh, _ = self.req("GET", "/lan/hello", headers={"Origin": "http://127.0.0.1:8765"})
        self.assertEqual((s, rh["access-control-allow-origin"]), (200, "http://127.0.0.1:8765"))

    def test_wrong_tries_lock_out(self):
        for _ in range(N.FAIL_IP):
            self.assertEqual(self.req("GET", "/lan/hello", token="nope")[0], 401)
        self.assertEqual(self.req("GET", "/lan/hello")[0], 429, "even the right token waits")
        self.clock.t += N.FAIL_WINDOW + 1
        self.assertEqual(self.req("GET", "/lan/hello")[0], 200)

    def test_typed_code_turns_off(self):
        for k in range(N.FAIL_CODE):
            self.assertFalse(self.session.check("10.0.0.%d" % (k % 250), "WRONGCODE%d" % k))
        self.assertFalse(self.session.code_on)
        self.assertTrue(any("typed code is now off" in s for s in self.said))
        self.assertFalse(self.session.check("10.0.1.1", CODE))
        self.assertTrue(self.session.check("10.0.1.1", TOKEN), "the QR code still works")

    def test_rate_limit(self):
        old = N.RATE
        N.RATE = 5
        try:
            codes = [self.req("GET", "/lan/hello")[0] for _ in range(7)]
        finally:
            N.RATE = old
        self.assertEqual(codes, [200] * 5 + [429] * 2)

    def test_expiry_and_stop(self):
        self.clock.t += N.LIFETIME - 5
        self.assertEqual(self.req("GET", "/lan/hello")[0], 200)
        self.clock.t += 10
        self.assertEqual(self.req("GET", "/lan/hello")[0], 410, "12 hours")
        self.clock.t -= 10
        self.session.closed = True
        self.assertEqual(self.req("GET", "/lan/hello")[0], 410, "the command stopped")

    def test_sync_and_reply(self):
        s, _, b = self.req("POST", "/lan/sync", body=self.app_file(), headers={"Content-Type": "application/json"})
        self.assertEqual(s, 200, b)
        r = json.loads(b)
        self.assertTrue(r["saved"].startswith("phone-") and r["saved"].endswith("-s-abc123def456.json"))
        self.assertTrue(os.path.isfile(os.path.join(self.dir, "inbox", r["saved"])))
        self.assertIn("Tell your assistant: answer the phone", self.said)
        s, _, b = self.req("POST", "/lan/sync", body=self.app_file(), headers={"Content-Type": "application/json"})
        self.assertEqual(json.loads(b)["duplicate"], True)
        self.assertEqual(len(os.listdir(os.path.join(self.dir, "inbox"))), 1, "not written twice")
        # F4: another phone's file under the same id is never taken for a copy (409: the phone sends again)
        other = json.loads(self.app_file())
        other["events"] = [{"id": "e-other", "note": "another child"}]
        s, _, b = self.req("POST", "/lan/sync", body=json.dumps(other).encode(), headers={"Content-Type": "application/json"})
        self.assertEqual(s, 409, b)
        self.assertEqual(json.loads(b)["error"], "same_id")
        self.assertEqual(len(os.listdir(os.path.join(self.dir, "inbox"))), 1, "the first file is kept as it was")
        self.assertEqual(self.req("GET", "/lan/reply?id=s-abc123def456")[0], 204, "not ready")
        self.assertEqual(self.req("GET", "/lan/reply")[0], 400)
        self.assertEqual(self.req("GET", "/lan/reply?id=../outbox")[0], 400)
        out = os.path.join(self.dir, "outbox")
        os.makedirs(out)
        with open(os.path.join(out, "reply-20261205-180000.json"), "w") as fh:
            json.dump({"slk": 1, "kind": "sync", "from": "assistant", "id": "s-r1", "in_reply_to": "s-other0000"}, fh)
        with open(os.path.join(out, "sync-20261205-180000.json"), "w") as fh:
            json.dump({"slk": 1, "kind": "sync", "from": "assistant", "in_reply_to": "s-abc123def456"}, fh)
        self.assertEqual(self.req("GET", "/lan/reply?id=s-abc123def456")[0], 204, "only reply-*.json for that id")
        with open(os.path.join(out, "reply-20261205-180100.json"), "w") as fh:
            json.dump({"slk": 1, "kind": "sync", "from": "assistant", "id": "s-r2", "in_reply_to": "s-abc123def456"}, fh)
        os.symlink(os.path.join(ROOT, "slk.py"), os.path.join(out, "reply-link.json"))
        s, h, b = self.req("GET", "/lan/reply?id=s-zzzz0000&id=s-abc123def456")
        self.assertEqual(s, 200)
        self.assertEqual(json.loads(b)["id"], "s-r2")
        self.assertTrue(h["content-type"].startswith("application/json"))

    def test_zip_file(self):
        import slk_pack as P
        z = P.zip_bytes([{"path": "sync.json", "data": self.app_file("s-zip000111")}])
        s, _, b = self.req("POST", "/lan/sync", body=z, headers={"Content-Type": "application/zip"})
        self.assertEqual(s, 200, b)
        self.assertTrue(json.loads(b)["saved"].endswith(".slksync"))

    def test_local_page(self):
        import slk_cmd_serve as SV
        srv = SV.make_server(self.dir, 0)
        srv.lan = self.session
        t = threading.Thread(target=srv.serve_forever, daemon=True)
        t.start()
        try:
            port = srv.server_address[1]
            conn = http.client.HTTPConnection("127.0.0.1", port, timeout=10)
            conn.request("GET", "/lan/")
            r = conn.getresponse()
            body = r.read().decode("utf-8")
            self.assertEqual(r.status, 403, "F9: no key, no secret (another account on the laptop)")
            self.assertNotIn("ABCDE-FGHJK", body)
            conn.close()
            conn = http.client.HTTPConnection("127.0.0.1", port, timeout=10)
            conn.request("GET", "/lan/?k=" + self.session.page_key[:-1] + "x")
            r = conn.getresponse()
            self.assertEqual(r.status, 403, "a wrong key")
            r.read()
            conn.close()
            conn = http.client.HTTPConnection("127.0.0.1", port, timeout=10)
            conn.request("GET", "/lan/?k=" + self.session.page_key)
            r = conn.getresponse()
            body = r.read().decode("utf-8")
            self.assertEqual(r.status, 200)
            self.assertIn("<svg", body)
            self.assertIn("ABCDE-FGHJK", body)
            self.assertIn("default-src 'none'", r.getheader("Content-Security-Policy"))
            self.assertIn("frame-ancestors 'none'", r.getheader("Content-Security-Policy"))
            self.assertEqual(r.getheader("X-Frame-Options"), "DENY", "never inside a frame")
            conn.close()
            conn = http.client.HTTPConnection("127.0.0.1", port, timeout=10)
            conn.request("GET", "/lan/", headers={"Host": "evil.example:%d" % port})
            self.assertEqual(conn.getresponse().status, 403, "DNS rebinding")
            conn.close()
            srv.lan = None
            conn = http.client.HTTPConnection("127.0.0.1", port, timeout=10)
            conn.request("GET", "/lan/")
            self.assertEqual(conn.getresponse().status, 404, "only with --lan")
            conn.close()
        finally:
            srv.shutdown()
            srv.server_close()


APP_SIDE = r"""
// The phone's side of the loop, with the app's own code: make the file (Send), then apply what came back twice.
const vm = require("node:vm"), fs = require("node:fs"), path = require("node:path");
const root = process.argv[1], step = process.argv[2];
const c = { console }; c.globalThis = c; vm.createContext(c);
for (const f of ["core/slk.js", "core/schema.js", "core/lesson.js", "core/evidence.js", "core/compare.js", "core/kit.js",
  "core/scheduler.js", "core/store.js", "core/pack.js", "core/exchange.js", "core/lan.js", "components.js"])
  vm.runInContext(fs.readFileSync(path.join(root, "app", f), "utf8"), c, { filename: f });
const S = c.SLK, SC = JSON.parse(fs.readFileSync(path.join(root, "tests/fixtures/exchange/scenario.json"), "utf8"));
const st = S.store.open(null, { clock: () => Date.parse(SC.now), tz: SC.tzOffsetMinutes });
st.settings.set({ child: SC.state.child });
SC.state.lessons.forEach((L) => st.lessons.add(L, SC.now));
st.events.add(SC.state.events);
SC.state.pending.requests.forEach((q) => st.requests.add(q));
const o = { lang: "en", tzOffsetMinutes: SC.tzOffsetMinutes, registry: S.specs };
const sent = S.exchange.send(st, SC.now, o);
if (step === "send") {
  const rq = S.lan.request({ ip: "192.168.1.2", port: 1, token: "x".repeat(22) }, "sync", sent.file);
  process.stdout.write(JSON.stringify({ id: sent.sync.id, file: rq.init.body, requests: sent.sync.requests.map((q) => q.id) }));
} else {
  const reply = fs.readFileSync(0, "utf8");
  const r1 = S.exchange.apply(reply, st, "2026-12-05T19:00:00Z", o), r2 = S.exchange.apply(reply, st, "2026-12-05T19:05:00Z", o);
  process.stdout.write(JSON.stringify({ r1: { ok: r1.ok, already: r1.already, kind: r1.kind, line: r1.line, note: r1.note },
    r2: { ok: r2.ok, already: r2.already, line: r2.line } }));
}
"""


class FullLoop(_Base):
    def test_phone_to_assistant_and_back(self):
        node = shutil.which("node")
        if not node:
            self.skipTest("node is not installed")
        out = subprocess.run([node, "-e", APP_SIDE, ROOT, "send"], capture_output=True, text=True, timeout=120)
        self.assertEqual(out.returncode, 0, out.stderr)
        phone = json.loads(out.stdout)
        # 1. the phone posts its file: it lands in inbox/
        s, _, b = self.req("POST", "/lan/sync", body=phone["file"].encode("utf-8"),
                           headers={"Content-Type": "application/json", "Origin": "https://localhost"})
        self.assertEqual(s, 200, b)
        saved = os.path.join(self.dir, "inbox", json.loads(b)["saved"])
        # 2. "answer the phone": the assistant reads it and writes the reply with slk sync make --reply-to
        self.assertEqual(self.req("GET", "/lan/reply?id=" + phone["id"])[0], 204)
        ans = ["--answer", phone["requests"][0] + ":two fact cards are coming"] if phone["requests"] else []
        mk = subprocess.run([sys.executable, os.path.join(ROOT, "slk.py"), "sync", "make", "--dir", self.dir,
                             "--reply-to", saved, "--note", "Practise the first skill tonight."] + ans,
                            capture_output=True, text=True, timeout=120)
        self.assertEqual(mk.returncode, 0, mk.stderr + mk.stdout)
        # 3. the phone fetches the reply and applies it; a second fetch and apply says already added
        s, _, reply = self.req("GET", "/lan/reply?id=" + phone["id"], headers={"Origin": "https://localhost"})
        self.assertEqual(s, 200)
        self.assertEqual(json.loads(reply)["in_reply_to"], phone["id"])
        s2, _, reply2 = self.req("GET", "/lan/reply?id=" + phone["id"])
        self.assertEqual((s2, reply2), (200, reply), "the same answer again")
        res = subprocess.run([node, "-e", APP_SIDE, ROOT, "apply"], input=reply.decode("utf-8"), capture_output=True,
                             text=True, timeout=120)
        self.assertEqual(res.returncode, 0, res.stderr)
        r = json.loads(res.stdout)
        self.assertTrue(r["r1"]["ok"], r)
        self.assertFalse(r["r1"]["already"])
        self.assertEqual(r["r1"]["note"], "Practise the first skill tonight.")
        self.assertTrue(r["r2"]["already"], r)
        self.assertTrue(any("The phone took the answer" in s for s in self.said))


if __name__ == "__main__":
    unittest.main()
