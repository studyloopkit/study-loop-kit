"""Study Loop Kit - Stage 9 films in the exchange, Python twin (tools/slk_exchange.py) and parity with app/core/exchange.js.

    python3 -m unittest tests.test_exchange_films

Runs tests/fixtures/exchange/films.json (made by make_films.py) through tools/slk_exchange.py, then asks Node for the
JS results (the whole requests and plan output of every case, the scenario's sync object and paste text with a film
made for the child, the card) and requires both languages to give exactly the same. Also checks `slk.py card
film_reply` and `slk.py sync check`.
"""
from __future__ import annotations

import json
import os
import subprocess
import sys
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FIX = os.path.join(ROOT, "tests", "fixtures", "exchange")
sys.path.insert(0, os.path.join(ROOT, "tools"))

import slk_exchange as X  # noqa: E402
import slk_lesson as L  # noqa: E402


def read(name):
    with open(os.path.join(FIX, name), encoding="utf-8") as fh:
        return json.load(fh)


FX = read("films.json")
SC = read("scenario.json")
REG = L.load_registry(os.path.join(ROOT, "tests", "fixtures", "components"))
REAL = L.load_registry(os.path.join(ROOT, "components"))
O = {"registry": REG, "kit": FX["kit"]}
LID = "xx/1/test/u1"


def norm(v):
    return json.loads(X.stringify(v))


def fsum(reqs):
    return [[q["kind"], q.get("lesson"), q.get("skills"), q.get("wrong"), q.get("beats"),
             "derived" if q.get("derived") else "store"] for q in reqs if q.get("kind") in ("film", "focus_film")]


def psum(P):
    return {"kind": P["kind"], "already": P["already"], "close": [c["id"] for c in P["close"]],
            "films": [[f["lesson"], f["for"], f["request"], f["skills"], len(f["outline"]["beats"])] for f in P["films"]],
            "counts": P["counts"], "fix": P["fix"], "line": X.line(P, "en")}


def opts(c):
    return dict(O, **c.get("opts", {}))


NODE = r"""
const vm = require("node:vm"), fs = require("node:fs"), path = require("node:path");
const root = process.argv[1];
function load(app) {
  const ctx = vm.createContext({});
  const files = ["slk.js", "schema.js", "lesson.js", "evidence.js", "compare.js", "kit.js", "scheduler.js", "store.js", "pack.js",
    "exchange.js", "voice.js", "film.js"].map((f) => path.join(root, "app", "core", f))
    .concat(app ? [path.join(root, "app", "components.js")] : []);
  for (const file of files) vm.runInContext(fs.readFileSync(file, "utf8"), ctx, { filename: file });
  return ctx.SLK;
}
const S = load(false), A = load(true);
const fx = (n) => JSON.parse(fs.readFileSync(path.join(root, "tests", "fixtures", "exchange", n), "utf8"));
const reg = {};
for (const f of fs.readdirSync(path.join(root, "tests", "fixtures", "components")).filter((x) => x.endsWith(".json"))) {
  const s = JSON.parse(fs.readFileSync(path.join(root, "tests", "fixtures", "components", f), "utf8")); reg[s.name] = s;
}
const J = (v) => JSON.parse(JSON.stringify(v));
const FX = fx("films.json"), SC = fx("scenario.json"), X = S.exchange;
const O = (c) => Object.assign({ registry: reg, kit: FX.kit }, c.opts || {});
const sync = A.exchange.make(SC.state, SC.now, { tzOffsetMinutes: SC.tzOffsetMinutes });
process.stdout.write(JSON.stringify({
  requests: FX.requests.map((c) => J(X.requests(c.state, c.now, O(c)))),
  digests: FX.requests.map((c) => X.digest(c.state, c.now, Object.assign({ tzOffsetMinutes: 60 }, O(c)))),
  plan: FX.plan.map((c) => J(X.plan(c.reply, c.view, c.now, O(c)))),
  lines: FX.plan.map((c) => ["ar", "fr", "en"].map((lg) => X.line(X.plan(c.reply, c.view, c.now, O(c)), lg))),
  sync: J(sync),
  paste: ["ar", "fr", "en"].map((lg) => A.exchange.pasteText(sync, lg)),
  card: X.FILM_REPLY
}));
"""


class TestFilmFixtures(unittest.TestCase):
    def test_requests(self):
        for c in FX["requests"]:
            with self.subTest(c["name"]):
                self.assertEqual(fsum(X.requests(c["state"], c["now"], opts(c))), c["expect"])

    def test_plan(self):
        for c in FX["plan"]:
            with self.subTest(c["name"]):
                s = psum(X.plan(c["reply"], c["view"], c["now"], opts(c)))
                for k, v in c["expect"].items():
                    if k == "counts":
                        for kk, vv in v.items():
                            self.assertEqual(s["counts"][kk], vv, kk)
                    elif k == "fix_has":
                        for w in v:
                            self.assertIn(w, s["fix"])
                    else:
                        self.assertEqual(s[k], v, k)

    def test_folder_apply_returns_films_and_closes_the_request(self):
        c = next(x for x in FX["plan"] if x["name"].startswith("at most 2 films"))
        with tempfile.TemporaryDirectory() as tmp:
            with open(os.path.join(tmp, "u1.lesson.json"), "w", encoding="utf-8") as fh:
                json.dump(c["view"]["lessons"][0], fh)
            import slk_evidence as E
            E.append_jsonl(os.path.join(tmp, "evidence.jsonl"), c["view"]["events"])
            with open(os.path.join(tmp, ".slk-sync.json"), "w", encoding="utf-8") as fh:
                json.dump({"child": {}, "requests": c["view"]["requests"]}, fh)
            res = X.apply_to_folder(c["reply"], tmp, c["now"], O)
            self.assertTrue(res["ok"])
            self.assertEqual([[f["for"], f["request"]] for f in res["films"]],
                             [["child", FX["focus_id"]], ["lesson", "r-film000001"]])
            again = X.apply_to_folder(c["reply"], tmp, c["now"], O)
            self.assertTrue(again["already"])
            self.assertEqual(again["films"], [])


class TestFilmParity(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        out = subprocess.run(["node", "-e", NODE, ROOT], capture_output=True, text=True, timeout=180)
        if out.returncode != 0:
            raise AssertionError(out.stderr)
        cls.js = json.loads(out.stdout)

    def test_requests_digests_plans_lines_are_the_same(self):
        for i, c in enumerate(FX["requests"]):
            with self.subTest(c["name"]):
                self.assertEqual(norm(X.requests(c["state"], c["now"], opts(c))), self.js["requests"][i])
                self.assertEqual(X.digest(c["state"], c["now"], dict(opts(c), tzOffsetMinutes=60)), self.js["digests"][i])
        for i, c in enumerate(FX["plan"]):
            with self.subTest(c["name"]):
                P = X.plan(c["reply"], c["view"], c["now"], opts(c))
                self.assertEqual(norm(P), self.js["plan"][i])
                self.assertEqual([X.line(P, lg) for lg in ("ar", "fr", "en")], self.js["lines"][i])

    def test_scenario_with_a_film_for_the_child_paste_is_the_same(self):
        sc_opts = {"tzOffsetMinutes": SC["tzOffsetMinutes"], "registry": REAL}
        sync = X.make(SC["state"], SC["now"], sc_opts)
        self.assertEqual([q["kind"] for q in sync["requests"]], ["reteach", "items", "focus_film"])
        self.assertEqual(norm(sync), self.js["sync"])
        self.assertEqual([X.paste_text(sync, lg, sc_opts) for lg in ("ar", "fr", "en")], self.js["paste"])

    def test_card_is_the_same_text_in_both_languages_and_on_the_command_line(self):
        self.assertEqual(X.FILM_REPLY, self.js["card"])
        out = subprocess.run([sys.executable, os.path.join(ROOT, "slk.py"), "card", "film_reply"], capture_output=True,
                             text=True, timeout=60)
        self.assertEqual(out.returncode, 0, out.stderr)
        self.assertEqual(out.stdout.rstrip("\n"), X.FILM_REPLY)


class TestPasteSize(unittest.TestCase):
    def test_paste_grows_only_by_the_request_lines_and_the_card(self):
        sc_opts = {"tzOffsetMinutes": SC["tzOffsetMinutes"], "registry": REAL}
        off = X.make(SC["state"], SC["now"], dict(sc_opts, focusFilms=False))
        on = X.make(SC["state"], SC["now"], sc_opts)
        for lg in ("ar", "fr", "en"):
            a = X.paste_text(off, lg, sc_opts).encode("utf-8")
            b = X.paste_text(on, lg, sc_opts).encode("utf-8")
            self.assertLess(len(b) - len(a), 2200, lg)
            self.assertLess(len(b), 11000, lg)

    def test_card_for_history_stays_under_8000_bytes(self):
        out = subprocess.run([sys.executable, os.path.join(ROOT, "slk.py"), "card", "--for",
                              os.path.join(ROOT, "packs", "dz", "3ap", "history", "t1-d1", "lesson.json")],
                             capture_output=True, timeout=60)
        self.assertEqual(out.returncode, 0)
        self.assertLess(len(out.stdout), 8000)


class TestSyncCheck(unittest.TestCase):
    """`slk.py sync check <reply> --app <app file>`: what applying would do, with no phone; exit 1 on a refused part."""

    def run_slk(self, *args):
        return subprocess.run([sys.executable, os.path.join(ROOT, "slk.py")] + list(args), capture_output=True,
                              text=True, timeout=120)

    def app_file(self, tmp):
        v = FX["plan"][0]["view"]
        les = v["lessons"][0]
        snap = {"slk": 1, "kind": "snapshot", "created": "2026-12-10T18:00:00Z", "settings": {"child": {"lang": "en"}},
                "lessons": {les["id"]: {"current": les["version"], "versions": {les["version"]: {"lesson": les}}}},
                "events": v["events"], "requests": v["requests"]}
        sync = X.make({"lessons": [les], "events": v["events"], "pending": {"requests": v["requests"]}},
                      "2026-12-10T18:00:00Z", {"registry": REG, "snapshot": snap})
        path = os.path.join(tmp, "app.json")
        with open(path, "w", encoding="utf-8") as fh:
            fh.write(X.file_text(sync))
        return path

    def write(self, tmp, name, obj):
        path = os.path.join(tmp, name)
        with open(path, "w", encoding="utf-8") as fh:
            json.dump(obj, fh, ensure_ascii=False)
        return path

    def test_check_lists_films_and_fails_on_a_refused_film(self):
        comp = os.path.join(ROOT, "tests", "fixtures", "components")
        with tempfile.TemporaryDirectory() as tmp:
            app = self.app_file(tmp)
            good = self.write(tmp, "good.json", FX["plan"][0]["reply"])
            r = self.run_slk("sync", "check", good, "--app", app, "--dir", tmp, "--components", comp,
                             "--now", "2026-12-10T19:00:00Z")
            self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
            self.assertIn("a film made for your child", r.stdout)
            self.assertIn("film made for the child · " + LID + " · request " + FX["focus_id"], r.stdout)
            self.assertIn("b2 [a1, n1]", r.stdout)
            bad_case = next(x for x in FX["plan"] if x["name"].startswith("refused: a film for the child with 7 beats"))
            bad = self.write(tmp, "bad.json", bad_case["reply"])
            r2 = self.run_slk("sync", "check", bad, "--app", app, "--dir", tmp, "--components", comp,
                              "--now", "2026-12-10T19:00:00Z")
            self.assertEqual(r2.returncode, 1, r2.stdout + r2.stderr)
            self.assertIn("at most 6 beats", r2.stdout)
            self.assertIn("NOT USED", r2.stdout)


if __name__ == "__main__":
    unittest.main()
