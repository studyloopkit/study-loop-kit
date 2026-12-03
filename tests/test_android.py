"""The Android app (Stage 6): tools/slk_release.py against the shared fixtures and against app/core/release.js
(parity, contract C5), `slk.py apk` without Gradle (what the APK carries, the copy check, refusals), and the
Android project's fixed facts (one permission, no cloud backup, the file and link filters, the signing rules).
Building the APK itself needs a JDK and the Android SDK: docs/ANDROID.md, `python3 slk.py apk` then `apk --check`."""
from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
import xml.etree.ElementTree as ET

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))

import slk_cmd_apk as A  # noqa: E402
import slk_registry as R  # noqa: E402
import slk_release as V  # noqa: E402

CASES_PATH = os.path.join(ROOT, "tests", "fixtures", "release", "cases.json")
ANDROID = os.path.join(ROOT, "android")
MAIN = os.path.join(ANDROID, "app", "src", "main")
NS = "{http://schemas.android.com/apk/res/android}"

NODE = r"""
const fs = require("fs"), vm = require("vm"), path = require("path");
const root = process.argv[1];
const ctx = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(root, "app/core/release.js"), "utf8"), ctx);
const R = ctx.SLK.release, C = JSON.parse(fs.readFileSync(path.join(root, "tests/fixtures/release/cases.json"), "utf8"));
const out = {
  parse: C.parse.map((c) => R.parse(c.in)), compare: C.compare.map((c) => R.compare(c.a, c.b)),
  versionCode: C.versionCode.map((c) => R.versionCode(c.in)), normalizeRepo: C.normalizeRepo.map((c) => R.normalizeRepo(c.in)),
  apiUrl: C.apiUrl.map((c) => R.apiUrl(c.in)), parseLatest: C.parseLatest.map((c) => R.parseLatest(c.text, c.repo)),
  due: C.due.map((c) => R.due(c.saved, c.now)), notice: C.notice.map((c) => R.notice(c.current, c.saved)),
  active: C.active.map((c) => R.active(c.ctx))
};
process.stdout.write(JSON.stringify(out));
"""


def cases():
    with open(CASES_PATH, encoding="utf-8") as fh:
        return json.load(fh)


class TestRelease(unittest.TestCase):
    """tools/slk_release.py gives every expected result of tests/fixtures/release/cases.json."""

    def test_fixture_cases(self):
        c = cases()
        got = V.run_cases(c)
        for k, results in got.items():
            for i, (case, r) in enumerate(zip(c[k], results)):
                with self.subTest(k + "#" + str(i)):
                    self.assertEqual(r, case["out"])
            self.assertEqual(len(results), len(c[k]))

    def test_read_version_is_the_app_version(self):
        with open(os.path.join(ROOT, "app", "core", "slk.js"), encoding="utf-8") as fh:
            m = re.search(r'SLK\.version = "([^"]+)"', fh.read())
        self.assertEqual(V.read_version(ROOT), m.group(1))
        self.assertIsNotNone(V.version_code(V.read_version(ROOT)))


class TestReleaseParity(unittest.TestCase):
    """app/core/release.js and tools/slk_release.py agree on every fixture (C5)."""

    def test_js_and_python_agree(self):
        node = shutil.which("node")
        if not node:
            self.skipTest("node is not installed")
        out = subprocess.run([node, "-e", NODE, ROOT], capture_output=True, text=True, timeout=60)
        self.assertEqual(out.returncode, 0, out.stderr)
        js = json.loads(out.stdout)
        py = json.loads(json.dumps(V.run_cases(cases())))
        self.assertEqual(sorted(js), sorted(py))
        for k in py:
            for i, (a, b) in enumerate(zip(py[k], js[k])):
                with self.subTest(k + "#" + str(i)):
                    self.assertEqual(a, b)


class TestApkCopy(unittest.TestCase):
    """What the APK carries, without Gradle: the same files as the sources, in the published site's layout."""

    def test_web_files(self):
        files = A.web_files(ROOT)
        for must in ("app/index.html", "app/core/release.js", "app/ui/native.js", "app/config.js", "app/sw.js",
                     "app/icons/icon-192.png", "site/shared.js", "packs/index.json",
                     "assets/fonts/readex-arabic-400.woff2"):
            self.assertIn(must, files)
        self.assertNotIn("assets/fonts/jbmono-500.woff2", files, "only the fonts the app names")
        self.assertFalse([f for f in files if "/." in "/" + f], "no hidden file")
        self.assertEqual(sorted(set(f for f in files if f.startswith("packs/"))), R.publish_files(ROOT))
        self.assertEqual(A.web_files(ROOT, hosted=True), [])

    def test_write_and_compare(self):
        cfg = {"repo": "", "pages": ""}
        with tempfile.TemporaryDirectory() as tmp:
            dest = os.path.join(tmp, "public")
            n = A.write_www(ROOT, dest, False, cfg)
            want = A.expected(ROOT, False, cfg)
            self.assertEqual(n, len(want))
            self.assertEqual(A.compare_copy(want, A.copy_hashes(dest)), [])
            # the copy is the app: index.html of the copy is the app's own file, byte for byte
            with open(os.path.join(dest, "app", "index.html"), "rb") as a, open(os.path.join(ROOT, "app", "index.html"), "rb") as b:
                self.assertEqual(a.read(), b.read())
            with open(os.path.join(dest, "app", "core", "slk.js"), "a", encoding="utf-8") as fh:
                fh.write("\n// edited by hand\n")
            with open(os.path.join(dest, "stray.txt"), "w", encoding="utf-8") as fh:
                fh.write("x")
            os.remove(os.path.join(dest, "app", "ui", "native.js"))
            self.assertEqual(A.compare_copy(want, A.copy_hashes(dest)),
                             ["missing app/ui/native.js", "extra stray.txt", "differs app/core/slk.js"])
            with self.assertRaises(ValueError):
                A.write_www(ROOT, os.path.join(tmp, "elsewhere"), False, cfg)

    def test_first_and_offline_pages(self):
        self.assertIn('location.replace("app/index.html" + location.hash)', A.first_page())
        page = A.offline_page('https://o.github.io/r/app/index.html"</script>')
        self.assertNotIn('"</script>', page.split("<script>")[1].split("</script>")[0])
        self.assertTrue(page.index("يَحْتاجُ") < page.index("L’application") < page.index("The app needs"))

    def test_capacitor_config(self):
        c = A.cap_config("org.example.app", False, {"repo": "", "pages": ""})
        self.assertNotIn("url", c["server"])
        self.assertEqual(c["server"]["androidScheme"], "https")
        self.assertTrue(c["android"]["allowMixedContent"])
        self.assertFalse(c["android"]["webContentsDebuggingEnabled"])
        h = A.cap_config("org.example.app", True, {"repo": "", "pages": "https://o.github.io/r/"})
        self.assertEqual(h["server"]["url"], "https://o.github.io/r/app/index.html")
        self.assertEqual(h["server"]["errorPath"], "offline.html")

    def test_link_target(self):
        self.assertEqual(A.link_target({"pages": ""}), ("pages.invalid", "/app/"))
        self.assertEqual(A.link_target({"pages": "https://Owner.github.io/study-loop-kit/"}), ("owner.github.io", "/study-loop-kit/app/"))
        self.assertEqual(A.link_target({"pages": "https://lessons.example.org/"}), ("lessons.example.org", "/app/"))

    def test_badging_facts(self):
        text = ("package: name='org.studyloopkit.app' versionCode='1000' versionName='0.1.0' platformBuildVersionName='14'\n"
                "sdkVersion:'24'\ntargetSdkVersion:'34'\nuses-permission: name='android.permission.INTERNET'\n"
                "application-label:'Study Loop'\napplication-label-ar:'حَلْقَةُ المُراجَعَة'\n")
        f = A.badging_facts(text)
        self.assertEqual((f["package"], f["versionName"], f["minSdk"], f["targetSdk"], f["label_ar"]),
                         ("org.studyloopkit.app", "0.1.0", "24", "34", "حَلْقَةُ المُراجَعَة"))
        self.assertEqual(f["permissions"], ["android.permission.INTERNET"])


class TestApkCommand(unittest.TestCase):
    """slk.py apk refuses what it must refuse, before writing anything."""

    def run_slk(self, *args, env=None):
        e = dict(os.environ)
        for k in A.SIGN_ENV:
            e.pop(k, None)
        e.update(env or {})
        return subprocess.run([sys.executable, os.path.join(ROOT, "slk.py"), "apk"] + list(args), capture_output=True,
                              text=True, timeout=60, env=e)

    def test_release_needs_the_key_from_the_environment(self):
        r = self.run_slk("--release")
        self.assertEqual(r.returncode, 2)
        self.assertIn("refuses", r.stdout)
        for k in A.SIGN_ENV:
            self.assertIn(k + " is not set", r.stdout)
        self.assertEqual(A.signing_problems({"SLK_KEYSTORE": "/no/such.jks", "SLK_KEYSTORE_PASSWORD": "x",
                                             "SLK_KEY_ALIAS": "a", "SLK_KEY_PASSWORD": "y"}),
                         ["SLK_KEYSTORE does not name a file"])

    def test_hosted_needs_pages(self):
        if R.read_config(ROOT)["pages"]:
            self.skipTest("app/config.js has pages")
        r = self.run_slk("--hosted")
        self.assertEqual(r.returncode, 2)
        self.assertIn("pages", r.stdout)

    def test_toolchain_problems_are_plain(self):
        _env, probs = A.toolchain({})
        self.assertEqual(len(probs), 2)
        self.assertTrue(probs[0].startswith("JAVA_HOME") and probs[1].startswith("ANDROID_HOME"))

    def test_capacitor_source_must_be_version_6(self):
        with tempfile.TemporaryDirectory() as tmp:
            lib = os.path.join(tmp, "@capacitor", "android")
            os.makedirs(os.path.join(lib, "capacitor"))
            with open(os.path.join(lib, "capacitor", "build.gradle"), "w") as fh:
                fh.write("")
            with open(os.path.join(lib, "package.json"), "w") as fh:
                fh.write('{"version": "5.7.0"}')
            fake_root = os.path.join(tmp, "kit")
            os.makedirs(os.path.join(fake_root, "android"))
            self.assertIn("version 6 needed", A.ensure_capacitor(fake_root, tmp))
            self.assertIn("npm install", A.ensure_capacitor(fake_root, None))


class TestAndroidProject(unittest.TestCase):
    """The fixed facts of android/: identity in one place, one permission, nothing in a cloud backup, the filters."""

    def setUp(self):
        self.man = ET.parse(os.path.join(MAIN, "AndroidManifest.xml")).getroot()

    def test_identity_in_one_place(self):
        self.assertEqual(A.app_id(ROOT), "org.studyloopkit.app")
        with open(os.path.join(ANDROID, "app", "build.gradle"), encoding="utf-8") as fh:
            g = fh.read()
        self.assertIn("studyloop.properties", g)
        self.assertNotIn("org.studyloopkit.app", g, "the id is read, never repeated")
        with open(os.path.join(ANDROID, "variables.gradle"), encoding="utf-8") as fh:
            v = fh.read()
        self.assertRegex(v, r"minSdkVersion = 24\b")
        self.assertRegex(v, r"targetSdkVersion = 34\b")

    def test_names_follow_the_app(self):
        with open(os.path.join(APP_I18N), encoding="utf-8") as fh:
            names = re.findall(r'app_name: "([^"]+)"', fh.read())
        for folder, want in (("values", names[1]), ("values-ar", names[0]), ("values-fr", names[2])):
            root = ET.parse(os.path.join(MAIN, "res", folder, "strings.xml")).getroot()
            self.assertEqual(root.find("string[@name='app_name']").text, want, folder)

    def test_one_permission_and_no_backup(self):
        perms = [p.get(NS + "name") for p in self.man.findall("uses-permission")]
        self.assertEqual(perms, ["android.permission.INTERNET"])
        app = self.man.find("application")
        self.assertEqual(app.get(NS + "allowBackup"), "false")
        self.assertEqual(app.get(NS + "fullBackupContent"), "false")
        rules = ET.parse(os.path.join(MAIN, "res", "xml", "data_extraction_rules.xml")).getroot()
        for part in ("cloud-backup", "device-transfer"):
            self.assertEqual(sorted(e.get("domain") for e in rules.find(part)),
                             ["database", "external", "file", "root", "sharedpref"])

    def test_file_text_and_link_filters(self):
        act = self.man.find("application/activity")
        self.assertEqual(act.get(NS + "launchMode"), "singleTask")
        filters = act.findall("intent-filter")
        def mimes(f):
            return sorted(d.get(NS + "mimeType") for d in f.findall("data") if d.get(NS + "mimeType"))
        actions = [[a.get(NS + "name") for a in f.findall("action")] for f in filters]
        view_file = filters[actions.index(["android.intent.action.VIEW"])]
        self.assertEqual(mimes(view_file), ["application/json", "application/octet-stream", "application/x-zip-compressed", "application/zip"])
        send = filters[actions.index(["android.intent.action.SEND"])]
        self.assertIn("text/plain", mimes(send))
        link = [f for f in filters if any(d.get(NS + "scheme") == "https" for d in f.findall("data"))][0]
        self.assertEqual(link.get(NS + "autoVerify"), "false")
        d = [x for x in link.findall("data") if x.get(NS + "scheme") == "https"][0]
        self.assertEqual((d.get(NS + "host"), d.get(NS + "pathPrefix")), ("${slkLinkHost}", "${slkLinkPath}"))
        prov = self.man.find("application/provider")
        self.assertEqual(prov.get(NS + "authorities"), "${applicationId}.fileprovider")
        self.assertEqual(prov.get(NS + "exported"), "false")

    def test_network_rules(self):
        net = ET.parse(os.path.join(MAIN, "res", "xml", "network_security_config.xml")).getroot()
        base = net.find("base-config")
        self.assertEqual([c.get("src") for c in base.find("trust-anchors")], ["system"])
        https_only = [d.text for d in net.find("domain-config").findall("domain")]
        self.assertIn("github.com", https_only)
        self.assertIn("googleapis.com", https_only)
        self.assertEqual(net.find("domain-config").get("cleartextTrafficPermitted"), "false")

    def test_signing_never_in_the_repository(self):
        with open(os.path.join(ANDROID, "app", "build.gradle"), encoding="utf-8") as fh:
            g = fh.read()
        for k in A.SIGN_ENV:
            self.assertIn("System.getenv('%s')" % k, g)
        for dirpath, dirnames, filenames in os.walk(ANDROID):
            dirnames[:] = [d for d in dirnames if d not in ("node_modules", "build", ".gradle")]
            for f in filenames:
                self.assertFalse(f.endswith((".jks", ".keystore", ".p12")), os.path.join(dirpath, f))
        with open(os.path.join(ROOT, ".gitignore"), encoding="utf-8") as fh:
            ign = fh.read().split("\n")
        for line in ("*.jks", "*.keystore", "android/app/src/main/assets/public/", "android/node_modules/", "dist/"):
            self.assertIn(line, ign)

    def test_plugin_and_page_agree_on_the_calls(self):
        with open(os.path.join(MAIN, "java", "org", "studyloopkit", "shell", "SlkNativePlugin.java"), encoding="utf-8") as fh:
            java = fh.read()
        with open(os.path.join(ROOT, "app", "ui", "native.js"), encoding="utf-8") as fh:
            js = fh.read()
        methods = set(re.findall(r"@PluginMethod\s+public void (\w+)\(PluginCall", java))
        self.assertEqual(methods, {"shareText", "shareFile", "shareFiles", "saveFile", "readClipboard", "writeClipboard",
                                   "openUrl", "keepAwake", "takeOpened", "cleanCaptures", "print"})
        called = set(re.findall(r'call\("(\w+)"', js))
        self.assertEqual(called, methods)
        self.assertIn('@CapacitorPlugin(name = "SlkNative")', java)
        self.assertIn("Plugins.SlkNative", js)


    def test_camera_photo_stays_inside_the_app(self):
        # F1: the camera's full-size photo (EXIF, GPS) never goes to the shared Pictures/ folder; it is kept in
        # cache/capture/ and deleted when the page has its smaller copy and at every start
        with open(os.path.join(MAIN, "res", "xml", "file_paths.xml"), encoding="utf-8") as fh:
            paths = fh.read()
        self.assertNotIn("external-files-path", paths)
        self.assertNotIn("external-path", paths)
        self.assertIn('<cache-path name="capture" path="capture/" />', paths)
        java_dir = os.path.join(MAIN, "java", "org", "studyloopkit", "shell")
        with open(os.path.join(java_dir, "SlkChromeClient.java"), encoding="utf-8") as fh:
            chrome = fh.read()
        with open(os.path.join(java_dir, "MainActivity.java"), encoding="utf-8") as fh:
            main = fh.read()
        with open(os.path.join(java_dir, "SlkNativePlugin.java"), encoding="utf-8") as fh:
            plugin = fh.read()
        self.assertIn("getCacheDir(), DIR", chrome)
        self.assertNotIn("getExternalFilesDir", chrome + plugin + main)
        self.assertIn("setWebChromeClient(new SlkChromeClient(bridge))", main)
        self.assertIn("SlkChromeClient.clean(", main)
        self.assertIn("public void load()", plugin)
        for f in ("ui/photos.js", "ui/lan.js"):
            with open(os.path.join(ROOT, "app", f), encoding="utf-8") as fh:
                self.assertIn("cleanCaptures()", fh.read(), f)


APP_I18N = os.path.join(ROOT, "app", "ui", "i18n.js")

if __name__ == "__main__":
    unittest.main()
