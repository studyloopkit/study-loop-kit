"""slk.py apk - build the Android app (maintainers only; docs/ANDROID.md). Python 3.9, standard library only.

    python3 slk.py apk                  debug build: dist/study-loop-<version>-debug.apk (+ its size and SHA-256)
    python3 slk.py apk --release        signed release build: dist/study-loop-<version>.apk. The key comes only from
                                        SLK_KEYSTORE, SLK_KEYSTORE_PASSWORD, SLK_KEY_ALIAS, SLK_KEY_PASSWORD; without
                                        them the command refuses (it never creates a key)
    python3 slk.py apk --hosted         a shell that opens the published site (app/config.js "pages") instead of
                                        carrying its own copy of the app (trade-offs in docs/ANDROID.md)
    python3 slk.py apk --check          the copy inside android/ (and the last APK in dist/) equals the sources
    python3 slk.py apk --prepare        only write the web copy and the Capacitor config (no Gradle)

The APK carries a copy of the study app, made here and never edited by hand: app/, the fonts it uses
(assets/fonts), the shared lessons' pages and index (site/ with the assets/home styles and scripts it names, the
publishable files of packs/), and a first page
that opens app/index.html. That is the same folder layout as the published site, so every "../" address of the app
works. What `npx cap sync` would do for an app without npm plugins (copy the web folder, write
capacitor.config.json and capacitor.plugins.json) is done here, so the build needs no Node.

Needs: a JDK 17 (JAVA_HOME), the Android SDK with platform 34 and build-tools 34 (ANDROID_HOME or
ANDROID_SDK_ROOT), and Capacitor's Android library in android/node_modules/@capacitor/android: `npm install` in
android/ once, or --capacitor <a node_modules folder that has @capacitor/android 6>. Gradle runs --offline by
default (its cache in ~/.gradle); --online lets it download what is missing, once.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import zipfile
from typing import Any, Dict, List, Optional, Tuple

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import slk_registry as R  # noqa: E402
import slk_release as V  # noqa: E402

ANDROID = "android"
WWW = os.path.join("app", "src", "main", "assets", "public")      # under android/
ASSETS = os.path.join("app", "src", "main", "assets")
RES = os.path.join("app", "src", "main", "res")
CAP_LIB = os.path.join("node_modules", "@capacitor", "android")   # under android/
CAP_VERSION_RE = re.compile(r"\A6\.")
SIGN_ENV = ("SLK_KEYSTORE", "SLK_KEYSTORE_PASSWORD", "SLK_KEY_ALIAS", "SLK_KEY_PASSWORD")
APP_ID_RE = re.compile(r"[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*)+\Z")
# generated next to the copy: the first page and, for --hosted, the page shown without a connection
FIRST_PAGE = "index.html"
OFFLINE_PAGE = "offline.html"


# ==================================================================== what goes into the APK

def app_id(root: str = ROOT) -> str:
    """appId from android/studyloop.properties (the one place); "" when missing or not a valid Android id."""
    try:
        with open(os.path.join(root, ANDROID, "studyloop.properties"), encoding="utf-8") as fh:
            for line in fh:
                m = re.match(r"\s*appId\s*=\s*(\S+)\s*$", line)
                if m:
                    return m.group(1) if APP_ID_RE.match(m.group(1)) else ""
    except OSError:
        pass
    return ""


def _walk(base: str, rel_prefix: str) -> List[str]:
    out: List[str] = []
    for dirpath, dirnames, filenames in os.walk(base):
        dirnames[:] = sorted(d for d in dirnames if not d.startswith(".") and not os.path.islink(os.path.join(dirpath, d)))
        rel_dir = os.path.relpath(dirpath, base).replace(os.sep, "/")
        for f in sorted(filenames):
            if f.startswith(".") or os.path.islink(os.path.join(dirpath, f)):
                continue
            out.append(rel_prefix + (f if rel_dir == "." else rel_dir + "/" + f))
    return out


def _app_texts(root: str) -> str:
    parts = []
    for rel in _walk(os.path.join(root, "app"), "app/"):
        if rel.endswith((".js", ".css", ".html")):
            with open(os.path.join(root, *rel.split("/")), encoding="utf-8", errors="replace") as fh:
                parts.append(fh.read())
    return "\n".join(parts)


def web_files(root: str = ROOT, hosted: bool = False) -> List[str]:
    """The kit's files the APK carries, relative to the kit (and to the web folder): app/, the fonts the app names,
    site/ and the publishable files of packs/. A hosted shell carries none of them."""
    if hosted:
        return []
    files = _walk(os.path.join(root, "app"), "app/")
    texts = _app_texts(root)
    for rel in _walk(os.path.join(root, "assets", "fonts"), "assets/fonts/"):
        if "../" + rel in texts:
            files.append(rel)
    files += _walk(os.path.join(root, "site"), "site/")
    # the shared lessons' pages wear the front page's look: the stylesheets and scripts of assets/home they name
    pages = ""
    for rel in _walk(os.path.join(root, "site"), "site/"):
        if rel.endswith(".html"):
            with open(os.path.join(root, *rel.split("/")), encoding="utf-8", errors="replace") as fh:
                pages += fh.read()
    for rel in _walk(os.path.join(root, "assets", "home"), "assets/home/"):
        if rel.endswith((".css", ".js")) and ('"../' + rel + '"') in pages:
            files.append(rel)
    files += R.publish_files(root)
    return sorted(files)


def first_page() -> str:
    """The web folder's index.html: opens the app (the published site has the same layout)."""
    return ("<!doctype html>\n<html lang=\"ar\" dir=\"rtl\"><head><meta charset=\"utf-8\">\n"
            "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n"
            "<title>Study Loop</title>\n<style>body{margin:0;background:#faf6ef}</style>\n"
            "<script>location.replace(\"app/index.html\" + location.hash);</script>\n"
            "</head><body></body></html>\n")


def offline_page(url: str) -> str:
    """--hosted: what the app shows when the site cannot be reached (Arabic first, then French and English)."""
    u = json.dumps(url).replace("<", "\\u003c")
    return ("<!doctype html>\n<html lang=\"ar\" dir=\"rtl\"><head><meta charset=\"utf-8\">\n"
            "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n"
            "<title>Study Loop</title>\n<style>body{margin:0;padding:24px 16px;background:#faf6ef;color:#1d2a27;"
            "font:18px/1.6 system-ui,sans-serif}p{margin:0 0 12px}button{min-height:48px;padding:0 24px;border:0;"
            "border-radius:12px;background:#0b6e60;color:#fff;font:inherit;margin-top:12px}</style>\n"
            "</head><body>\n"
            "<p>يَحْتاجُ التَّطْبيقُ إِلى الإِنْتَرْنِتْ عِنْدَ أَوَّلِ فَتْحٍ. تَقَدُّمُ التِّلْميذِ مَحْفوظٌ.</p>\n"
            "<p dir=\"ltr\">L’application a besoin d’internet à la première ouverture. La progression est gardée.</p>\n"
            "<p dir=\"ltr\">The app needs the internet the first time it opens. Progress is kept.</p>\n"
            "<button id=\"again\">أُعيدُ المُحاوَلَة · Réessayer · Try again</button>\n"
            "<script>document.getElementById(\"again\").onclick = function () { location.replace(" + u + "); };</script>\n"
            "</body></html>\n")


def hosted_url(cfg: Dict[str, str]) -> str:
    return cfg["pages"] + "app/index.html" if cfg.get("pages") else ""


def cap_config(appid: str, hosted: bool, cfg: Dict[str, str]) -> Dict[str, Any]:
    """assets/capacitor.config.json. allowMixedContent: the app (https://localhost) may fetch the laptop's plain
    http address on the same Wi-Fi (docs/ANDROID.md)."""
    out: Dict[str, Any] = {"appId": appid, "appName": "Study Loop", "webDir": "www",
                           "server": {"androidScheme": "https"},
                           "android": {"allowMixedContent": True, "captureInput": False,
                                       "webContentsDebuggingEnabled": False}}
    if hosted:
        out["server"]["url"] = hosted_url(cfg)
        out["server"]["errorPath"] = OFFLINE_PAGE
    return out


def link_target(cfg: Dict[str, str]) -> Tuple[str, str]:
    """(host, path prefix) of lesson links for the manifest's https filter; a reserved name while there is no site."""
    m = re.match(r"https://([^/:]+)(/[^\s]*)?\Z", cfg.get("pages") or "")
    if not m:
        return "pages.invalid", "/app/"
    path = (m.group(2) or "/")
    return m.group(1).lower(), path.rstrip("/") + "/app/"


def _sha(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 16), b""):
            h.update(chunk)
    return h.hexdigest()


def expected(root: str, hosted: bool, cfg: Dict[str, str]) -> Dict[str, str]:
    """{path in the web folder: sha256} of what the copy must hold."""
    out = {rel: _sha(os.path.join(root, *rel.split("/"))) for rel in web_files(root, hosted)}
    out[FIRST_PAGE] = hashlib.sha256(first_page().encode("utf-8")).hexdigest()
    if hosted:
        out[OFFLINE_PAGE] = hashlib.sha256(offline_page(hosted_url(cfg)).encode("utf-8")).hexdigest()
    return out


def write_www(root: str, dest: str, hosted: bool, cfg: Dict[str, str]) -> int:
    """Writes the web folder from scratch (dest must be named "public"); returns the number of files."""
    if os.path.basename(os.path.normpath(dest)) != "public":
        raise ValueError("the web folder must be named public: " + dest)
    if os.path.isdir(dest):
        shutil.rmtree(dest)
    os.makedirs(dest)
    files = web_files(root, hosted)
    for rel in files:
        target = os.path.join(dest, *rel.split("/"))
        os.makedirs(os.path.dirname(target), exist_ok=True)
        shutil.copyfile(os.path.join(root, *rel.split("/")), target)
    with open(os.path.join(dest, FIRST_PAGE), "w", encoding="utf-8", newline="\n") as fh:
        fh.write(first_page())
    if hosted:
        with open(os.path.join(dest, OFFLINE_PAGE), "w", encoding="utf-8", newline="\n") as fh:
            fh.write(offline_page(hosted_url(cfg)))
    return len(files) + 1 + (1 if hosted else 0)


def compare_copy(want: Dict[str, str], have: Dict[str, str]) -> List[str]:
    """Problems, one line each: a file missing from the copy, one too many, one that differs."""
    out = ["missing " + k for k in sorted(set(want) - set(have))]
    out += ["extra " + k for k in sorted(set(have) - set(want))]
    out += ["differs " + k for k in sorted(set(want) & set(have)) if want[k] != have[k]]
    return out


def copy_hashes(dest: str) -> Dict[str, str]:
    if not os.path.isdir(dest):
        return {}
    out: Dict[str, str] = {}
    for dirpath, _dirs, filenames in os.walk(dest):
        for f in filenames:
            p = os.path.join(dirpath, f)
            out[os.path.relpath(p, dest).replace(os.sep, "/")] = _sha(p)
    return out


def apk_hashes(apk: str) -> Dict[str, str]:
    """{path under assets/public/: sha256} of an APK."""
    out: Dict[str, str] = {}
    with zipfile.ZipFile(apk) as z:
        for info in z.infolist():
            if info.filename.startswith("assets/public/") and not info.filename.endswith("/"):
                out[info.filename[len("assets/public/"):]] = hashlib.sha256(z.read(info)).hexdigest()
    return out


def apk_config(apk: str) -> Optional[Dict[str, Any]]:
    try:
        with zipfile.ZipFile(apk) as z:
            return json.loads(z.read("assets/capacitor.config.json").decode("utf-8"))
    except (KeyError, OSError, ValueError, zipfile.BadZipFile):
        return None


def write_native_files(root: str, appid: str, hosted: bool, cfg: Dict[str, str]) -> None:
    """capacitor.config.json, capacitor.plugins.json (no npm plugins: SlkNative is registered by MainActivity) and
    the launcher icons from app/icons."""
    a = os.path.join(root, ANDROID)
    with open(os.path.join(a, ASSETS, "capacitor.config.json"), "w", encoding="utf-8", newline="\n") as fh:
        json.dump(cap_config(appid, hosted, cfg), fh, indent=2, ensure_ascii=False)
        fh.write("\n")
    with open(os.path.join(a, ASSETS, "capacitor.plugins.json"), "w", encoding="utf-8", newline="\n") as fh:
        fh.write("[]\n")
    mip = os.path.join(a, RES, "mipmap-xxxhdpi")
    os.makedirs(mip, exist_ok=True)
    shutil.copyfile(os.path.join(root, "app", "icons", "icon-192.png"), os.path.join(mip, "ic_launcher.png"))
    shutil.copyfile(os.path.join(root, "app", "icons", "icon-512.png"), os.path.join(mip, "ic_launcher_art.png"))


# ==================================================================== the tools around Gradle

def signing_problems(env: Dict[str, str]) -> List[str]:
    out = ["%s is not set" % k for k in SIGN_ENV if not env.get(k)]
    ks = env.get("SLK_KEYSTORE")
    if ks and not os.path.isfile(ks):
        out.append("SLK_KEYSTORE does not name a file")
    return out


def toolchain(env: Dict[str, str]) -> Tuple[Dict[str, str], List[str]]:
    """The environment for Gradle and the problems that stop a build."""
    out = dict(env)
    probs: List[str] = []
    jh = env.get("JAVA_HOME", "")
    if not jh or not os.path.isfile(os.path.join(jh, "bin", "java")):
        probs.append("JAVA_HOME must name a JDK 17 (its bin/java)")
    sdk = env.get("ANDROID_HOME") or env.get("ANDROID_SDK_ROOT") or ""
    if not sdk or not os.path.isdir(os.path.join(sdk, "platforms", "android-34")):
        probs.append("ANDROID_HOME must name an Android SDK with platforms/android-34 and build-tools/34.0.0")
    else:
        out["ANDROID_HOME"] = sdk
        out.pop("ANDROID_SDK_ROOT", None)
    return out, probs


def cap_lib_version(folder: str) -> str:
    try:
        with open(os.path.join(folder, "package.json"), encoding="utf-8") as fh:
            v = json.load(fh).get("version", "")
            return v if isinstance(v, str) else ""
    except (OSError, ValueError):
        return ""


def ensure_capacitor(root: str, source: Optional[str]) -> Optional[str]:
    """android/node_modules/@capacitor/android (Capacitor 6), copied from `source` (a node_modules folder, or the
    @capacitor/android folder itself) when missing. Returns a problem or None."""
    dest = os.path.join(root, ANDROID, CAP_LIB)
    if CAP_VERSION_RE.match(cap_lib_version(dest)) and os.path.isfile(os.path.join(dest, "capacitor", "build.gradle")):
        return None
    if not source:
        return ("Capacitor's Android library is missing: run `npm install` in android/ once (needs the internet), "
                "or pass --capacitor <a node_modules folder with @capacitor/android 6>")
    src = source
    for cand in (os.path.join(source, "@capacitor", "android"), source):
        if os.path.isfile(os.path.join(cand, "capacitor", "build.gradle")):
            src = cand
            break
    else:
        return "--capacitor: no @capacitor/android in " + source
    if not CAP_VERSION_RE.match(cap_lib_version(src)):
        return "--capacitor: @capacitor/android %s found, version 6 needed" % (cap_lib_version(src) or "?")
    if os.path.isdir(dest):
        shutil.rmtree(dest)
    shutil.copytree(src, dest, ignore=shutil.ignore_patterns("build", ".gradle", "*.iml"))
    return None


def badging(env: Dict[str, str], apk: str) -> Optional[str]:
    """`aapt2 dump badging` of the APK (the SDK's newest build-tools), or None."""
    sdk = env.get("ANDROID_HOME", "")
    bt = os.path.join(sdk, "build-tools")
    if not os.path.isdir(bt):
        return None
    for v in sorted(os.listdir(bt), reverse=True):
        tool = os.path.join(bt, v, "aapt2")
        if os.path.isfile(tool):
            r = subprocess.run([tool, "dump", "badging", apk], capture_output=True, text=True)
            return r.stdout if r.returncode == 0 else None
    return None


def badging_facts(text: str) -> Dict[str, Any]:
    """The lines that matter from `aapt2 dump badging`: package, version, SDKs, label, permissions."""
    facts: Dict[str, Any] = {"permissions": []}
    m = re.search(r"package: name='([^']*)' versionCode='([^']*)' versionName='([^']*)'", text)
    if m:
        facts.update({"package": m.group(1), "versionCode": m.group(2), "versionName": m.group(3)})
    for key, pat in (("minSdk", r"(?m)^(?:min)?[sS]dkVersion:'(\d+)'"), ("targetSdk", r"targetSdkVersion:'(\d+)'"),
                     ("label", r"application-label:'([^']*)'"), ("label_ar", r"application-label-ar:'([^']*)'")):
        m = re.search(pat, text)
        if m:
            facts[key] = m.group(1)
    facts["permissions"] = sorted(set(re.findall(r"uses-permission: name='([^']*)'", text)))
    return facts


# ==================================================================== the command

def _add_args(p: argparse.ArgumentParser) -> None:
    p.add_argument("--release", action="store_true", help="signed release build (key from SLK_KEYSTORE… variables)")
    p.add_argument("--hosted", action="store_true", help="a shell that opens the published site (needs pages)")
    p.add_argument("--check", action="store_true", help="the copy in android/ and the last APK equal the sources")
    p.add_argument("--prepare", action="store_true", help="write the web copy and config only, no Gradle")
    p.add_argument("--capacitor", metavar="DIR", default=os.environ.get("SLK_CAPACITOR"),
                   help="a node_modules folder with @capacitor/android 6 (copied once into android/node_modules)")
    p.add_argument("--online", action="store_true", help="let Gradle download what its cache lacks")
    p.add_argument("--clean", action="store_true", help="remove Gradle's build folders afterwards (saves disk)")
    p.add_argument("--out", default="dist", help="where the APK goes (default dist/)")


def _apk_name(version: str, release: bool) -> str:
    return "study-loop-%s%s.apk" % (version, "" if release else "-debug")


def run_check(root: str, cfg: Dict[str, str], out_dir: str) -> int:
    dest = os.path.join(root, ANDROID, WWW)
    conf_path = os.path.join(root, ANDROID, ASSETS, "capacitor.config.json")
    hosted = False
    try:
        with open(conf_path, encoding="utf-8") as fh:
            hosted = bool(json.load(fh).get("server", {}).get("url"))
    except (OSError, ValueError):
        pass
    if not os.path.isdir(dest):
        print("apk --check: no web copy in android/%s yet (run `python3 slk.py apk`)" % WWW.replace(os.sep, "/"))
        return 1
    want = expected(root, hosted, cfg)
    probs = compare_copy(want, copy_hashes(dest))
    print("web copy (%s, %d files): %s" % ("hosted shell" if hosted else "the app's own copy", len(want),
                                           "same as the sources" if not probs else "%d problems" % len(probs)))
    version = V.read_version(root)
    apks = [os.path.join(out_dir, _apk_name(version, r)) for r in (False, True)]
    for apk in apks:
        if not os.path.isfile(apk):
            continue
        p2 = compare_copy(want, apk_hashes(apk))
        conf = apk_config(apk) or {}
        if conf.get("appId") != app_id(root):
            p2.append("appId in the APK is %r, android/studyloop.properties says %r" % (conf.get("appId"), app_id(root)))
        print("%s: %s" % (os.path.relpath(apk, root), "carries the same copy" if not p2 else "%d problems" % len(p2)))
        probs += [os.path.basename(apk) + ": " + x for x in p2]
    for x in probs[:40]:
        print("  " + x)
    if len(probs) > 40:
        print("  … %d more" % (len(probs) - 40))
    return 1 if probs else 0


def run(args: argparse.Namespace) -> int:
    root = ROOT
    cfg = R.read_config(root)
    out_dir = args.out if os.path.isabs(args.out) else os.path.join(root, args.out)
    if args.check:
        return run_check(root, cfg, out_dir)
    version = V.read_version(root)
    code = V.version_code(version)
    if not version or code is None:
        print("apk: SLK.version in app/core/slk.js must be a version like 1.2.3")
        return 2
    appid = app_id(root)
    if not appid:
        print("apk: android/studyloop.properties must hold appId=<an Android id like org.example.app>")
        return 2
    if args.hosted and not cfg["pages"]:
        print("apk --hosted: app/config.js has no \"pages\" address yet, so there is nothing to open. Build the "
              "default app (it carries its own copy) or set pages first.")
        return 2
    env = dict(os.environ)
    if args.release:
        probs = signing_problems(env)
        if probs:
            print("apk --release refuses to build without the signing key (it never makes one):")
            for p in probs:
                print("  " + p)
            print("docs/ANDROID.md, \"The signing key\", says how to make ONE key and keep it safe.")
            return 2

    dest = os.path.join(root, ANDROID, WWW)
    n = write_www(root, dest, args.hosted, cfg)
    write_native_files(root, appid, args.hosted, cfg)
    print("web copy: %d files in android/%s%s" % (n, WWW.replace(os.sep, "/"),
                                                    " (hosted shell: %s)" % hosted_url(cfg) if args.hosted else ""))
    if args.prepare:
        return 0

    gradle_env, probs = toolchain(env)
    prob = ensure_capacitor(root, args.capacitor)
    if prob:
        probs.append(prob)
    if probs:
        print("apk: cannot build yet:")
        for p in probs:
            print("  " + p)
        return 2
    host, path = link_target(cfg)
    task = "assembleRelease" if args.release else "assembleDebug"
    cmd = [os.path.join(root, ANDROID, "gradlew" if os.name != "nt" else "gradlew.bat"), "--no-daemon", "-q",
           "-PslkVersionName=" + version, "-PslkVersionCode=" + str(code),
           "-PslkLinkHost=" + host, "-PslkLinkPath=" + path, task]
    if not args.online:
        cmd.insert(2, "--offline")
    print("gradle %s (version %s, code %d, id %s)…" % (task, version, code, appid))
    sys.stdout.flush()
    r = subprocess.run(cmd, cwd=os.path.join(root, ANDROID), env=gradle_env)
    if r.returncode != 0:
        print("apk: Gradle failed (exit %d).%s" % (r.returncode, "" if args.online else
              " If a dependency is missing from the cache, run once with --online."))
        return 1
    kind = "release" if args.release else "debug"
    built_dir = os.path.join(root, ANDROID, "app", "build", "outputs", "apk", kind)
    built = [f for f in sorted(os.listdir(built_dir)) if f.endswith(".apk")] if os.path.isdir(built_dir) else []
    if not built:
        print("apk: Gradle finished but no APK is in " + built_dir)
        return 1
    os.makedirs(out_dir, exist_ok=True)
    final = os.path.join(out_dir, _apk_name(version, args.release))
    shutil.copyfile(os.path.join(built_dir, built[0]), final)
    size = os.path.getsize(final)
    print("%s  %.1f MB  sha256 %s" % (os.path.relpath(final, root), size / 1048576.0, _sha(final)))
    text = badging(gradle_env, final)
    if text:
        f = badging_facts(text)
        print("  id %s · version %s (%s) · min SDK %s · target SDK %s · name %s / %s" % (
            f.get("package"), f.get("versionName"), f.get("versionCode"), f.get("minSdk"), f.get("targetSdk"),
            f.get("label"), f.get("label_ar", "-")))
        print("  permissions: " + (", ".join(f["permissions"]) or "none"))
    probs = compare_copy(expected(root, args.hosted, cfg), apk_hashes(final))
    print("  web copy inside the APK: " + ("same as the sources" if not probs else "%d problems" % len(probs)))
    if args.clean:
        for d in (os.path.join(root, ANDROID, "app", "build"), os.path.join(root, ANDROID, "build"),
                  os.path.join(root, ANDROID, CAP_LIB, "capacitor", "build")):
            shutil.rmtree(d, ignore_errors=True)
    return 1 if probs else 0


COMMAND = {"name": "apk", "help": "build the Android app: dist/study-loop-<version>-debug.apk (maintainers; docs/ANDROID.md)",
           "args": _add_args, "run": run}
