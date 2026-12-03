#!/usr/bin/env python3
"""Cross-platform shared helpers for study-loop-kit.

Zero hardcoded user paths: resolves repo paths relative to __file__, discovers
external binaries via environment variables, PATH, and standard OS locations.
"""

from __future__ import annotations

import base64
import os
import platform
import re
import shutil
import subprocess
import tempfile
from pathlib import Path
from typing import Any, Optional

TOOLS_DIR = Path(__file__).resolve().parent
REPO_ROOT = TOOLS_DIR.parent
ASSETS_DIR = REPO_ROOT / "assets"
FONTS_DIR = ASSETS_DIR / "fonts"
SUBJECTS_DIR = REPO_ROOT / "subjects"
SKILLS_DIR = REPO_ROOT / "skills"

# Digit normalization tables (Western 0-9 is the default for Maghreb & international exams)
_EASTERN_TO_WESTERN = str.maketrans(
    "٠١٢٣٤٥٦٧٨٩٪۰۱۲۳۴۵۶۷۸۹",
    "0123456789%0123456789",
)
_WESTERN_TO_EASTERN = str.maketrans("0123456789%", "٠١٢٣٤٥٦٧٨٩٪")

EASTERN_DIGIT_RE = re.compile(r"[٠-٩۰-۹٪]")
ARABIC_CHAR_RE = re.compile(r"[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]")
RAW_DIGIT_RE = re.compile(r"[0-9٠-٩۰-۹]+")


def load_env(env_path: Optional[Path | str] = None) -> dict[str, str]:
    """Load simple KEY=VALUE pairs from a .env file without overriding os.environ."""
    path = Path(env_path) if env_path else (REPO_ROOT / ".env")
    loaded: dict[str, str] = {}
    if not path.is_file():
        return loaded
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, val = line.split("=", 1)
        key = key.strip()
        val = val.strip().strip('"').strip("'")
        if key:
            os.environ.setdefault(key, val)
            loaded[key] = os.environ[key]
    return loaded


def _safe_glob(base: Path, pattern: str) -> list[Path]:
    try:
        return list(base.glob(pattern))
    except OSError:
        return []


def _first_executable(candidates: list[Optional[str | Path]]) -> Optional[str]:
    for cand in candidates:
        if not cand:
            continue
        try:
            p = Path(str(cand)).expanduser()
            if p.is_file() and os.access(p, os.X_OK):
                return str(p.resolve())
        except OSError:
            pass
        try:
            found = shutil.which(str(cand))
            if found:
                return found
        except OSError:
            pass
    return None


def find_chrome(required: bool = False) -> Optional[str]:
    """Locate Chrome / Chromium executable across macOS, Linux, and Windows."""
    home = Path.home()
    candidates: list[Optional[str | Path]] = [
        os.environ.get("CHROME"),
        os.environ.get("CHROME_BIN"),
        os.environ.get("PUPPETEER_EXECUTABLE_PATH"),
        shutil.which("google-chrome"),
        shutil.which("google-chrome-stable"),
        shutil.which("chromium"),
        shutil.which("chromium-browser"),
        shutil.which("chrome"),
        # macOS standard locations
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
        "/Applications/Chromium.app/Contents/MacOS/Chromium",
        "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
        "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
        home / "Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
        # Homebrew & ~/.local/bin
        "/opt/homebrew/bin/chromium",
        "/usr/local/bin/chromium",
        home / ".local/bin/chrome",
        home / ".local/bin/chromium",
        # Linux standard locations
        "/usr/bin/google-chrome",
        "/usr/bin/google-chrome-stable",
        "/usr/bin/chromium",
        "/usr/bin/chromium-browser",
        "/snap/bin/chromium",
    ]
    if platform.system() == "Windows":
        for env_key in ("PROGRAMFILES", "PROGRAMFILES(X86)", "LOCALAPPDATA"):
            base = os.environ.get(env_key)
            if base:
                candidates.append(Path(base) / "Google/Chrome/Application/chrome.exe")
                candidates.append(Path(base) / "Chromium/Application/chrome.exe")

    found = _first_executable(candidates)
    if not found and required:
        raise FileNotFoundError(
            "Chrome/Chromium not found. Install Google Chrome or set CHROME=/path/to/chrome."
        )
    return found


def find_ffmpeg(required: bool = False) -> Optional[str]:
    """Locate ffmpeg executable via FFMPEG env, PATH, Homebrew, ~/.local/bin, or workspace."""
    home = Path.home()
    candidates: list[Optional[str | Path]] = [
        os.environ.get("FFMPEG"),
        os.environ.get("FFMPEG_PATH"),
        shutil.which("ffmpeg"),
        "/opt/homebrew/bin/ffmpeg",
        "/usr/local/bin/ffmpeg",
        "/usr/bin/ffmpeg",
        home / ".local/bin/ffmpeg",
        home / "bin/ffmpeg",
        # Repo-local and parent workspace fallbacks (e.g. ffmpeg-static or bin/ffmpeg)
        REPO_ROOT / "bin/ffmpeg",
        REPO_ROOT / "node_modules/ffmpeg-static/ffmpeg",
        REPO_ROOT.parent / "bin/ffmpeg",
        REPO_ROOT.parent / "node_modules/ffmpeg-static/ffmpeg",
    ]
    # Bounded sibling workspace search (no deep recursion)
    try:
        parent_ok = REPO_ROOT.parent.is_dir()
    except OSError:
        parent_ok = False
    if parent_ok:
        for pattern in ("*/bin/ffmpeg", "*/node_modules/ffmpeg-static/ffmpeg"):
            for match in sorted(_safe_glob(REPO_ROOT.parent, pattern)):
                candidates.append(match)
                break

    found = _first_executable(candidates)
    if not found:
        try:
            import imageio_ffmpeg  # type: ignore

            exe = imageio_ffmpeg.get_ffmpeg_exe()
            if exe and Path(exe).is_file():
                found = exe
        except Exception:
            pass

    if not found and required:
        raise FileNotFoundError(
            "ffmpeg not found. Install via `brew install ffmpeg` / `apt install ffmpeg`, "
            "or set FFMPEG=/path/to/ffmpeg."
        )
    return found


def find_node(required: bool = False) -> Optional[str]:
    """Locate Node.js executable via NODE env, PATH, Homebrew, ~/.local/bin, nvm, or workspace."""
    home = Path.home()
    candidates: list[Optional[str | Path]] = [
        os.environ.get("NODE"),
        os.environ.get("NODE_BIN"),
        shutil.which("node"),
        "/opt/homebrew/bin/node",
        "/usr/local/bin/node",
        "/usr/bin/node",
        home / ".local/bin/node",
        home / "bin/node",
        REPO_ROOT / "bin/node",
    ]
    # Check ~/.local/node-*/bin/node and ~/.nvm/versions/node/*/bin/node
    for pattern in (
        ".local/node-*/bin/node",
        ".nvm/versions/node/*/bin/node",
        ".fnm/node-versions/*/installation/bin/node",
    ):
        for match in sorted(_safe_glob(home, pattern), reverse=True):
            candidates.append(match)

    found = _first_executable(candidates)
    if not found and required:
        raise FileNotFoundError(
            "Node.js not found. Install Node.js 18+ (https://nodejs.org) or set NODE=/path/to/node."
        )
    return found


def find_playwright_core() -> Optional[str]:
    """Locate a playwright-core package directory if installed locally or in workspace."""
    env_pw = os.environ.get("PLAYWRIGHT_CORE")
    search_dirs: list[Path] = []
    if env_pw:
        search_dirs.append(Path(env_pw).expanduser())
    search_dirs.extend(
        [
            REPO_ROOT / "node_modules/playwright-core",
            REPO_ROOT / "tools/node_modules/playwright-core",
            REPO_ROOT.parent / "node_modules/playwright-core",
            REPO_ROOT.parent / ".claude/skills/beat-motion/scripts/node_modules/playwright-core",
            Path.home() / ".local/lib/node_modules/playwright-core",
        ]
    )
    for d in search_dirs:
        try:
            if (d / "package.json").is_file():
                return str(d.resolve())
        except OSError:
            continue
    return None


def normalize_digits(text: Any, mode: str = "western") -> Any:
    """Normalize digits in a string (or recursively inside lists/dicts).

    - mode='western' (default): converts Eastern Arabic-Indic ٠-٩ / ٪ (and Persian ۰-۹)
      to Western 0-9 / %.
    - mode='eastern': preserves Eastern Arabic-Indic digits as-is (does not convert them
      to Western).
    - mode='to_eastern': converts Western 0-9 / % to Eastern ٠-٩ / ٪.
    """
    if isinstance(text, list):
        return [normalize_digits(item, mode=mode) for item in text]
    if isinstance(text, dict):
        return {k: normalize_digits(v, mode=mode) for k, v in text.items()}
    if not isinstance(text, str):
        return text

    m = (mode or "western").lower()
    if m == "eastern":
        return text
    if m == "to_eastern":
        return text.translate(_WESTERN_TO_EASTERN)
    return text.translate(_EASTERN_TO_WESTERN)


def contains_eastern_digits(text: str) -> bool:
    """Return True if text contains Eastern Arabic-Indic or Persian digits."""
    return bool(EASTERN_DIGIT_RE.search(text)) if isinstance(text, str) else False


def has_arabic_with_raw_digits(text: str) -> list[str]:
    """Return raw digit tokens found inside an Arabic string (useful for TTS QA)."""
    if not isinstance(text, str) or not ARABIC_CHAR_RE.search(text):
        return []
    return RAW_DIGIT_RE.findall(text)


def html_to_pdf(
    html_path: str | Path,
    pdf_path: str | Path,
    chrome: Optional[str] = None,
    timeout: int = 90,
) -> Path:
    """Render an HTML file to a print-ready PDF using headless Chrome."""
    chrome_bin = chrome or find_chrome(required=True)
    assert chrome_bin is not None

    src = Path(html_path).resolve()
    if not src.is_file():
        raise FileNotFoundError(f"HTML file not found: {src}")

    dst = Path(pdf_path).resolve()
    dst.parent.mkdir(parents=True, exist_ok=True)

    with tempfile.TemporaryDirectory(prefix="slk-chrome-") as user_data_dir:
        cmd = [
            chrome_bin,
            "--headless=new",
            "--disable-gpu",
            "--no-sandbox",
            "--no-first-run",
            "--no-default-browser-check",
            f"--user-data-dir={user_data_dir}",
            "--no-pdf-header-footer",
            "--allow-file-access-from-files",
            f"--print-to-pdf={dst}",
            src.as_uri(),
        ]
        res = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout)
    if res.returncode != 0 or not dst.is_file() or dst.stat().st_size == 0:
        err = (res.stderr or res.stdout or "").strip()
        raise RuntimeError(f"Chrome print-to-pdf failed (rc={res.returncode}): {err}")
    return dst


def _font_url(filename: str, rel_prefix: Optional[str], embed_base64: bool) -> str:
    if embed_base64:
        fpath = FONTS_DIR / filename
        if fpath.is_file():
            mime = "font/woff2" if filename.endswith(".woff2") else "font/ttf"
            b64 = base64.b64encode(fpath.read_bytes()).decode("ascii")
            return f"data:{mime};base64,{b64}"
    if rel_prefix is None:
        return (FONTS_DIR / filename).as_uri()
    prefix = rel_prefix.rstrip("/")
    return f"{prefix}/{filename}" if prefix else filename


def font_face_css(rel_prefix: Optional[str] = None, embed_base64: bool = False) -> str:
    """Generate @font-face CSS rules for Baloo, Readex (Arabic+Latin), Scheherazade, and JBMono.

    Baloo maps Latin digits 0-9 and % to readex-latin-700.woff2 so Western numerals
    render crisp alongside rounded Arabic display headings.

    Args:
        rel_prefix: Optional relative URL prefix (e.g. "../assets/fonts" or "./fonts").
            When None, uses absolute file:// URIs pointing to FONTS_DIR.
        embed_base64: When True, embeds font files as data: URIs (for single-file HTML apps).
    """

    def u(name: str) -> str:
        return _font_url(name, rel_prefix, embed_base64)

    latin_range = "U+0000-00FF, U+2000-206F"
    digit_range = "U+0030-0039, U+0025, U+002D-002F"

    rules = [
        # Baloo (Arabic display + crisp Western digits from Readex Latin 700)
        f"@font-face {{ font-family: 'Baloo'; src: url('{u('baloo-arabic-500.woff2')}') format('woff2'); font-weight: 500; font-style: normal; font-display: block; }}",
        f"@font-face {{ font-family: 'Baloo'; src: url('{u('baloo-arabic-700.woff2')}') format('woff2'); font-weight: 700; font-style: normal; font-display: block; }}",
        f"@font-face {{ font-family: 'Baloo'; src: url('{u('baloo-arabic-800.woff2')}') format('woff2'); font-weight: 800; font-style: normal; font-display: block; }}",
        f"@font-face {{ font-family: 'Baloo'; src: url('{u('readex-latin-700.woff2')}') format('woff2'); font-weight: 500; font-style: normal; font-display: block; unicode-range: {digit_range}; }}",
        f"@font-face {{ font-family: 'Baloo'; src: url('{u('readex-latin-700.woff2')}') format('woff2'); font-weight: 700; font-style: normal; font-display: block; unicode-range: {digit_range}; }}",
        f"@font-face {{ font-family: 'Baloo'; src: url('{u('readex-latin-700.woff2')}') format('woff2'); font-weight: 800; font-style: normal; font-display: block; unicode-range: {digit_range}; }}",
        # Readex (Arabic + Latin UI & body)
        f"@font-face {{ font-family: 'Readex'; src: url('{u('readex-arabic-400.woff2')}') format('woff2'); font-weight: 400; font-style: normal; font-display: block; }}",
        f"@font-face {{ font-family: 'Readex'; src: url('{u('readex-arabic-600.woff2')}') format('woff2'); font-weight: 600; font-style: normal; font-display: block; }}",
        f"@font-face {{ font-family: 'Readex'; src: url('{u('readex-arabic-700.woff2')}') format('woff2'); font-weight: 700; font-style: normal; font-display: block; }}",
        f"@font-face {{ font-family: 'Readex'; src: url('{u('readex-latin-400.woff2')}') format('woff2'); font-weight: 400; font-style: normal; font-display: block; unicode-range: {latin_range}; }}",
        f"@font-face {{ font-family: 'Readex'; src: url('{u('readex-latin-600.woff2')}') format('woff2'); font-weight: 600; font-style: normal; font-display: block; unicode-range: {latin_range}; }}",
        f"@font-face {{ font-family: 'Readex'; src: url('{u('readex-latin-700.woff2')}') format('woff2'); font-weight: 700; font-style: normal; font-display: block; unicode-range: {latin_range}; }}",
        # Scheherazade (voweled Arabic book / exam serif, plus Sch / SchB print aliases)
        f"@font-face {{ font-family: 'Scheherazade'; src: url('{u('ScheherazadeNew-Regular.ttf')}') format('truetype'); font-weight: 400; font-style: normal; font-display: block; }}",
        f"@font-face {{ font-family: 'Scheherazade'; src: url('{u('ScheherazadeNew-Bold.ttf')}') format('truetype'); font-weight: 700; font-style: normal; font-display: block; }}",
        f"@font-face {{ font-family: 'Sch'; src: url('{u('ScheherazadeNew-Regular.ttf')}') format('truetype'); font-weight: 400; font-style: normal; font-display: block; }}",
        f"@font-face {{ font-family: 'SchB'; src: url('{u('ScheherazadeNew-Bold.ttf')}') format('truetype'); font-weight: 700; font-style: normal; font-display: block; }}",
        # JetBrains Mono (code, badges, numeric counters)
        f"@font-face {{ font-family: 'JBMono'; src: url('{u('jbmono-500.woff2')}') format('woff2'); font-weight: 500; font-style: normal; font-display: block; }}",
        f"@font-face {{ font-family: 'JBMono'; src: url('{u('jbmono-700.woff2')}') format('woff2'); font-weight: 700; font-style: normal; font-display: block; }}",
    ]
    return "\n".join(rules)


__all__ = [
    "REPO_ROOT",
    "TOOLS_DIR",
    "ASSETS_DIR",
    "FONTS_DIR",
    "SUBJECTS_DIR",
    "SKILLS_DIR",
    "EASTERN_DIGIT_RE",
    "ARABIC_CHAR_RE",
    "RAW_DIGIT_RE",
    "load_env",
    "find_chrome",
    "find_ffmpeg",
    "find_node",
    "find_playwright_core",
    "normalize_digits",
    "contains_eastern_digits",
    "has_arabic_with_raw_digits",
    "html_to_pdf",
    "font_face_css",
]
