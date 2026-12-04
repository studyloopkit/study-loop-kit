"""The notes of an Android release (ar / fr / en), written by .github/workflows/release.yml. Python 3.9 stdlib only.

    python3 tools/release_notes.py <version> <apk sha256> <certificate sha256> [<size>]

Prints Markdown: how to install, what the file is, and the two fingerprints a parent or a helper can compare.
"""
from __future__ import annotations

import re
import sys

HEX64 = re.compile(r"^[0-9a-f]{64}$")


def colons(hexdigest: str) -> str:
    """ee4b… -> EE:4B:… (how Android tools and keytool print a certificate fingerprint)."""
    h = hexdigest.upper()
    return ":".join(h[i:i + 2] for i in range(0, len(h), 2))


def notes(version: str, sha: str, cert: str, size: str = "") -> str:
    if not re.match(r"^[0-9]{1,4}(\.[0-9]{1,4}){1,2}$", version):
        raise ValueError("version: like 0.2.0")
    sha, cert = sha.strip().lower(), cert.strip().lower().replace(":", "")
    if not HEX64.match(sha) or not HEX64.match(cert):
        raise ValueError("sha256 and certificate: 64 hex digits each")
    apk = "study-loop-%s.apk" % version
    size = (" (%s)" % size) if size else ""
    return "\n".join([
        "## Study Loop %s" % version,
        "",
        "**العربية** — نزّلوا الملفّ `%s`%s من الهاتف، ثمّ افتحوه واسمحوا مرّةً واحدةً بالتثبيت من المتصفّح. "
        "إن كان التطبيق مثبَّتًا من قبل فهذا الإصدار يُحدِّثه وتبقى النتائج في الهاتف." % (apk, size),
        "",
        "**Français** — Téléchargez `%s`%s depuis le téléphone, ouvrez-le et autorisez une fois l’installation "
        "depuis le navigateur. Si l’application est déjà installée, cette version la met à jour et les résultats "
        "restent sur le téléphone." % (apk, size),
        "",
        "**English** — Download `%s`%s on the phone, open it and allow installing from the browser once. If the app "
        "is already installed, this version updates it and the results stay on the phone." % (apk, size),
        "",
        "No account, no ads, no tracking. The app also works in the browser without installing anything: "
        "https://studyloopkit.org/app/",
        "",
        "### Check the file (optional)",
        "",
        "- SHA-256 of `%s`: `%s`" % (apk, sha),
        "- Signing certificate SHA-256: `%s`" % colons(cert),
        "",
        "Every release is signed with this same certificate: Android installs an update only over an app signed "
        "with it. Built and signed by GitHub Actions from the tagged source (`.github/workflows/release.yml`).",
        "",
    ])


def main(argv) -> int:
    if len(argv) not in (3, 4):
        sys.stderr.write(__doc__)
        return 2
    try:
        sys.stdout.write(notes(*argv))
    except ValueError as exc:
        sys.stderr.write("release_notes: %s\n" % exc)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
