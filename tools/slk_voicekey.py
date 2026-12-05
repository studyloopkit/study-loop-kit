"""The voice key of the films: one Google AI Studio (Gemini) key in KIT/.env, and the note the assistant gives the
parent once (contract section 10). Python 3.9 stdlib only.

    key_ok(text) -> bool              the strict form of a Google API key: "AIza" + 35 of [A-Za-z0-9_-] (39 in all).
                                      The twin of SLK.voiceUi.filmKeyOk (app/ui/voice.js).
    has_key(root) -> bool             a GEMINI_API_KEY / GEMINI_API_KEY_<n> line in KIT/.env (the same reader as the
                                      film, slk_cmd_voice.read_env with environ=False); never says the key
    save_key(root, key) -> {"ok", "code"}   writes GEMINI_API_KEY=<key> into KIT/.env: that one line created or
                                      replaced (a second GEMINI_API_KEY line is dropped; other lines, GEMINI_API_KEY_<n>
                                      too, are kept as they are), file mode 600, atomic (a temporary file in the same
                                      folder, then os.replace). code: "ok" | "format" | "denied". The key is never
                                      printed, logged or returned.
    device_units(root) -> [rel]       units whose pack was made with the device voice (state.json "voice": "device"):
                                      with a key, `make` again gives them the recorded voice
    tell_text(lang, url) / tell_block(url)   the note for the parent (ar / fr / en), and the block `slk.py setup`,
                                      `slk.py voice-key` and `slk.py card voice-key` print for the assistant
    told(root) -> "YYYY-MM-DD" | None / mark_told(root)   the note is given ONCE: `setup` and `voice-key` print the
                                      block only while KIT/subjects/.voice-key-told does not exist; `voice-key` then
                                      writes it (subjects/ is the family's folder: kept by an update, ignored by git)
"""
from __future__ import annotations

import json
import os
import re
import tempfile
import threading
from typing import Any, Dict, List, Optional

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)

STUDIO = "https://aistudio.google.com/apikey"
APP_URL = "http://127.0.0.1:8765/app/"
KEY_RE = re.compile(r"^AIza[0-9A-Za-z_-]{35}$")
NAME = "GEMINI_API_KEY"
_LINE = re.compile(r"^\s*(?:export\s+)?GEMINI_API_KEY\s*=")
_LOCK = threading.Lock()


def key_ok(text: Any) -> bool:
    return isinstance(text, str) and bool(KEY_RE.fullmatch(text))  # fullmatch: no trailing newline gets in


def env_path(root: str = ROOT) -> str:
    return os.path.join(root, ".env")


def has_key(root: str = ROOT) -> bool:
    import slk_cmd_voice as CV
    p = env_path(root)
    return bool(CV.keys_from(CV.read_env(p if os.path.isfile(p) else None, environ=False)))


def save_key(root: str, key: str) -> Dict[str, Any]:
    key = key.strip() if isinstance(key, str) else key
    if not key_ok(key):
        return {"ok": False, "code": "format"}
    path = env_path(root)
    with _LOCK:
        try:
            if os.path.isdir(path):
                return {"ok": False, "code": "denied"}
            lines: List[str] = []
            if os.path.isfile(path):
                with open(path, encoding="utf-8", errors="replace") as fh:
                    lines = fh.read().splitlines()
            out: List[str] = []
            done = False
            for ln in lines:
                if _LINE.match(ln):
                    if not done:
                        out.append("%s=%s" % (NAME, key))
                        done = True
                    continue
                out.append(ln)
            if not done:
                out.append("%s=%s" % (NAME, key))
            fd, tmp = tempfile.mkstemp(prefix=".env.", suffix=".tmp", dir=root)  # created with mode 600
            try:
                with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as fh:
                    fh.write("\n".join(out) + "\n")
                    fh.flush()
                    os.fsync(fh.fileno())
                os.chmod(tmp, 0o600)
                os.replace(tmp, path)
            except BaseException:
                try:
                    os.remove(tmp)
                except OSError:
                    pass
                raise
            try:
                os.chmod(path, 0o600)
            except OSError:
                pass
        except OSError:
            return {"ok": False, "code": "denied"}
    return {"ok": True, "code": "ok"}


def told_path(root: str = ROOT) -> str:
    return os.path.join(root, "subjects", ".voice-key-told")


def told(root: str = ROOT) -> Optional[str]:
    try:
        with open(told_path(root), encoding="utf-8") as fh:
            day = fh.read(32).strip()
    except OSError:
        return None
    return day if re.match(r"^\d{4}-\d{2}-\d{2}$", day) else "earlier"


def mark_told(root: str = ROOT) -> None:
    import datetime
    try:
        os.makedirs(os.path.dirname(told_path(root)), exist_ok=True)
        with open(told_path(root), "w", encoding="utf-8") as fh:
            fh.write(datetime.date.today().isoformat() + "\n")
    except OSError:
        pass


def device_units(root: str = ROOT) -> List[str]:
    """subjects/<s>/<u> whose finished pack has the device voice, sorted."""
    out = []
    base = os.path.join(root, "subjects")
    if not os.path.isdir(base):
        return out
    for s in sorted(os.listdir(base)):
        sd = os.path.join(base, s)
        if s.startswith(".") or not os.path.isdir(sd):
            continue
        for u in sorted(os.listdir(sd)):
            f = os.path.join(sd, u, "state.json")
            if not os.path.isfile(f):
                continue
            try:
                with open(f, encoding="utf-8") as fh:
                    st = json.load(fh)
            except (OSError, ValueError):
                continue
            if isinstance(st, dict) and st.get("stage") == "pack" and st.get("voice") == "device":
                out.append("subjects/%s/%s" % (s, u))
    return out


# the note for the parent: information and how, never a question, never "send me the key"
TELL = {
    "en": ("For a natural recorded voice in the films and in the questions read aloud, add a free key from Google AI "
           "Studio: 1) open {studio} and sign in with a Google account; 2) click “Create API key” and copy it; "
           "3) paste it on the app’s Voice page{where} (not here in the chat). Without it, everything works with the "
           "device’s voice."),
    "fr": ("Pour une voix naturelle enregistrée dans les films et pour les questions lues à voix haute, ajoutez une "
           "clé gratuite de Google AI Studio : 1) ouvrez {studio} et connectez-vous avec un compte Google ; "
           "2) cliquez sur « Create API key » et copiez la clé ; 3) collez-la sur la page Voix de l’appli{where} "
           "(pas ici dans la conversation). Sans clé, tout fonctionne avec la voix de l’appareil."),
    "ar": ("لصوت طبيعي مسجَّل في الأفلام وفي قراءة الأسئلة، أضيفوا مفتاحًا مجانيًا من Google AI Studio: "
           "أوّلًا افتحوا {studio} وادخلوا بحساب Google، ثانيًا اضغطوا «Create API key» وانسخوا المفتاح، "
           "ثالثًا ألصقوه في صفحة الصوت في التطبيق{where} (لا هنا في المحادثة). ودونه يعمل كلّ شيء بصوت الجهاز."),
}


def voice_url(app_url: Optional[str] = None) -> str:
    u = app_url or APP_URL
    return u.split("#", 1)[0].rstrip("/") + "/#voice"


# where the Voice page is: its link once the app runs (its port is picked when it starts: 8765, or any free one);
# before that, where to find it in the app
WHERE = {"en": ", under Settings, then Voice", "fr": ", sous Réglages, puis Voix", "ar": "، مِن الإعدادات ثمّ الصوت"}


def tell_text(lang: str, app_url: Optional[str] = None) -> str:
    lang = lang if lang in TELL else "en"
    where = (", " if lang != "ar" else " ") + voice_url(app_url) if app_url else WHERE[lang]
    return TELL[lang].format(studio=STUDIO, where=where)


def tell_block(app_url: Optional[str] = None, root: Optional[str] = None) -> str:
    kit = os.path.join(root or ROOT, "slk.py")
    lines = ["TELL THE PARENT ONCE (no voice key yet): in your first reply, in the parent's language, as information "
             "(never a question), then go on with the lesson at once; never wait for the key, never ask again:"]
    for lang in ("ar", "fr", "en"):
        lines.append("  %s: %s" % (lang, tell_text(lang, app_url)))
    lines.append("  No link yet: the app picks its address when it starts (`make` prints it as READY voice page); "
                 "never give a link made up from a port. A key pasted in the chat anyway: save it with python3 %s voice-key --stdin (the key "
                 "on stdin, e.g. printf '%%s' '<the key>' | python3 %s voice-key --stdin), never repeat it, say it "
                 "is saved." % (kit, kit))
    return "\n".join(lines)


def remake_block(root: str = ROOT) -> str:
    units = device_units(root)
    if not units:
        return ""
    kit = os.path.join(root, "slk.py")
    return ("REMAKE (a voice key is in KIT/.env now; these lessons were made with the device voice): %s. Run python3 %s "
            "make <unit> for each, one by one, and tell the parent in one line that their films get the recorded voice."
            % (", ".join(units), kit))
