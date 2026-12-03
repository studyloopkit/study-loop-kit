#!/usr/bin/env python3
"""Strict self-healing JSON linter for study-loop-kit specifications.

Usage:
  python3 tools/validate_plan.py <file.json> [--kind exam|summary|app|video|marking|hub|child|scope] [--strict]

Checks:
  1. Valid JSON object and auto-detected (or explicit) plan kind.
  2. Required structural fields & typed block/slide names per kind.
  3. Local asset file existence (images, crops, scanned pages, audio).
  4. Western digits 0-9 default: flags Eastern Arabic-Indic digits [٠-٩] unless
     top-level `"digits": "eastern"` is explicitly set.
  5. Arabic TTS QA: warns if narration/voiceover/TTS script lines contain raw digits
     inside Arabic text (suggesting vowelled Arabic words instead).
  6. Skill ids: exam/app items must name a skill from the top-level "skills" list;
     marking items may carry skill, support (none|read_aloud|oral_only|hint|unknown)
     and score_alone (<= max).
  7. "kind": "child" (anonymous child profile) and "kind": "scope" (teacher's list,
     exam date) files.

Exits 0 on pass (no errors; warnings allowed unless --strict), 1 on error.
"""

from __future__ import annotations

import argparse
import datetime
import json
import re
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Optional

TOOLS_DIR = Path(__file__).resolve().parent
if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))

from common import (  # noqa: E402
    ARABIC_CHAR_RE,
    EASTERN_DIGIT_RE,
    RAW_DIGIT_RE,
    REPO_ROOT,
)

KIND_ALIASES = {
    "exam": "exam",
    "diagnostic_exam": "exam",
    "diagnostic": "exam",
    "summary": "summary",
    "mulakhas": "summary",
    "app": "app",
    "study_app": "app",
    "video": "video",
    "video_plan": "video",
    "film": "video",
    "marking": "marking",
    "marking_report": "marking",
    "correction": "marking",
    "hub": "hub",
    "study_hub": "hub",
    "child": "child",
    "child_profile": "child",
    "scope": "scope",
    "exam_scope": "scope",
}

SUPPORT_VALUES = ("none", "read_aloud", "oral_only", "hint", "unknown")
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")

KNOWN_EXAM_BLOCKS = {
    "classify_table",
    "match_arrows",
    "true_false",
    "fill_blank",
    "order_boxes",
    "timeline_rtl",
    "timeline_ltr",
    "timeline",
    "sanad",
    "lines",
    "mcq",
    "short_answer",
    "instruction",
    "word_bank",
    "paragraph",
    "text",
    "table",
    "callout",
    "box",
}

KNOWN_VIDEO_SLIDES = {
    "compass_intro",
    "cards_zoom_tour",
    "highlight_extract",
    "kashida_compare",
    "timeline_train",
    "flip_quiz",
    "finale_medal",
}

ASSET_KEYS = {
    "image",
    "img",
    "photo",
    "scan",
    "scanned_image",
    "page_image",
    "image_path",
    "audio",
    "voice",
    "voice_file",
    "bgm",
    "bg_image",
    "poster",
    "avatar",
    "icon_src",
    "file",
    "src",
    "contact_sheet",
    "prezi_src",
}

TTS_KEYS = {
    "narration",
    "voiceover",
    "tts",
    "spoken",
    "speech",
    "script",
    "tts_text",
    "voice_text",
    "voice_script",
    "vo",
}

FILE_EXT_RE = re.compile(
    r"\.(png|jpe?g|webp|gif|svg|pdf|wav|mp3|m4a|ogg|mp4|mov|woff2?|ttf|json|js)$",
    re.IGNORECASE,
)


@dataclass
class Issue:
    level: str  # "ERROR" or "WARN"
    path: str
    message: str
    hint: str


def _detect_kind(data: dict[str, Any]) -> Optional[str]:
    raw_kind = data.get("kind") or data.get("type")
    if isinstance(raw_kind, str):
        mapped = KIND_ALIASES.get(raw_kind.strip().lower())
        if mapped:
            return mapped

    # Heuristic fallback from top-level keys
    if any(k in data for k in ("hero_video", "study_app", "pdfs", "related_links")):
        return "hub"
    if "slides" in data:
        return "video"
    if any(k in data for k in ("sort_game", "timeline_game", "flashcards", "quiz_game", "games", "modes")):
        return "app"
    if any(k in data for k in ("scanned_pages", "gaps", "item_scores", "scores", "pen_breakdown", "diagnosis")):
        return "marking"
    if any(k in data for k in ("cards", "columns", "left_column", "right_column", "summary_cards")):
        return "summary"
    if any(k in data for k in ("pages", "exercises", "answer_key", "parent_guide")):
        return "exam"
    return None


def _looks_like_local_asset(key: str, val: str) -> bool:
    s = val.strip()
    if not s:
        return False
    lower = s.lower()
    if lower.startswith(("http://", "https://", "data:", "file://", "#", "<svg")):
        return False
    # Ignore plain emoji or short icon keywords without path/extension
    if "/" not in s and "\\" not in s and not FILE_EXT_RE.search(s):
        return False
    # Only enforce on known asset keys or strings ending with media extensions
    return (key.lower() in ASSET_KEYS) or bool(FILE_EXT_RE.search(s))


def _resolve_asset(rel_str: str, json_path: Path) -> Optional[Path]:
    p = Path(rel_str)
    if p.is_absolute():
        return p if p.exists() else None
    search_roots = [
        json_path.parent,
        json_path.parent.parent,
        REPO_ROOT,
    ]
    for root in search_roots:
        cand = (root / p).resolve()
        if cand.exists():
            return cand
    return None


def _snippet(text: str, limit: int = 72) -> str:
    clean = " ".join(text.split())
    return clean if len(clean) <= limit else clean[: limit - 1] + "…"


def _walk_common(
    obj: Any,
    jpath: str,
    *,
    allow_eastern: bool,
    json_path: Path,
    issues: list[Issue],
    in_tts_context: bool = False,
) -> None:
    if isinstance(obj, dict):
        for k, v in obj.items():
            child_path = f"{jpath}.{k}" if jpath else str(k)
            k_low = str(k).lower()
            child_tts = in_tts_context or (k_low in TTS_KEYS) or (k_low in ("voice_lines", "tts_lines"))

            if isinstance(v, str):
                # 1. Eastern digit check
                if not allow_eastern and EASTERN_DIGIT_RE.search(v):
                    issues.append(
                        Issue(
                            level="ERROR",
                            path=child_path,
                            message=f"Eastern Arabic-Indic digit(s) found: {_snippet(v)!r}",
                            hint='Replace ٠-٩/٪ with Western 0-9/% (or set top-level "digits": "eastern" if intentional).',
                        )
                    )

                # 2. Local asset existence check
                if _looks_like_local_asset(k_low, v):
                    if _resolve_asset(v, json_path) is None:
                        issues.append(
                            Issue(
                                level="ERROR",
                                path=child_path,
                                message=f"Referenced asset file not found: {v!r}",
                                hint=f"Place the file relative to {json_path.parent.name}/ or repo root, fix the path, or omit the field to use built-in SVG.",
                            )
                        )

                # 3. Arabic TTS raw-digit warning
                if (child_tts or (in_tts_context and k_low in ("text", "line", "ar"))) and ARABIC_CHAR_RE.search(v):
                    digits = RAW_DIGIT_RE.findall(v)
                    if digits:
                        sample = ", ".join(digits[:5])
                        issues.append(
                            Issue(
                                level="WARN",
                                path=child_path,
                                message=f"Raw digit(s) [{sample}] in Arabic TTS line: {_snippet(v)!r}",
                                hint="Write numbers as vowelled Arabic words in TTS scripts (e.g. '3' -> 'الثّالِثَةِ', '1954' -> 'أَلْفٍ وَتِسْعِمِائَةٍ وَأَرْبَعٍ وَخَمْسينَ').",
                            )
                        )
            else:
                _walk_common(
                    v,
                    child_path,
                    allow_eastern=allow_eastern,
                    json_path=json_path,
                    issues=issues,
                    in_tts_context=child_tts,
                )
    elif isinstance(obj, list):
        for idx, item in enumerate(obj):
            child_path = f"{jpath}[{idx}]"
            if isinstance(item, str):
                if not allow_eastern and EASTERN_DIGIT_RE.search(item):
                    issues.append(
                        Issue(
                            level="ERROR",
                            path=child_path,
                            message=f"Eastern Arabic-Indic digit(s) found: {_snippet(item)!r}",
                            hint='Replace ٠-٩/٪ with Western 0-9/% (or set top-level "digits": "eastern" if intentional).',
                        )
                    )
                if in_tts_context and ARABIC_CHAR_RE.search(item):
                    digits = RAW_DIGIT_RE.findall(item)
                    if digits:
                        sample = ", ".join(digits[:5])
                        issues.append(
                            Issue(
                                level="WARN",
                                path=child_path,
                                message=f"Raw digit(s) [{sample}] in Arabic TTS line: {_snippet(item)!r}",
                                hint="Write numbers as vowelled Arabic words in TTS scripts so pronunciation is accurate.",
                            )
                        )
            else:
                _walk_common(
                    item,
                    child_path,
                    allow_eastern=allow_eastern,
                    json_path=json_path,
                    issues=issues,
                    in_tts_context=in_tts_context,
                )


def _has_title(data: dict[str, Any]) -> bool:
    if isinstance(data.get("title"), str) and data["title"].strip():
        return True
    for container in ("meta", "header", "exam"):
        sub = data.get(container)
        if isinstance(sub, dict):
            for k in ("title", "name", "exam_title", "subject"):
                if isinstance(sub.get(k), str) and sub[k].strip():
                    return True
    for k in ("exam_title", "subject", "name"):
        if isinstance(data.get(k), str) and data[k].strip():
            return True
    return False


def _read_skills(data: dict[str, Any], issues: list[Issue]) -> Optional[set[str]]:
    """Return the set of skill ids declared in top-level "skills", or None when absent."""
    raw = data.get("skills")
    if raw is None:
        return None
    if not isinstance(raw, list) or not raw:
        issues.append(
            Issue(
                "ERROR",
                "skills",
                "'skills' must be a non-empty list of {id, name} objects.",
                'Use "skills": [{"id": "S1", "name": "..."}, {"id": "S2", "name": "..."}].',
            )
        )
        return set()
    ids: set[str] = set()
    for i, sk in enumerate(raw):
        sp = f"skills[{i}]"
        if not isinstance(sk, dict):
            issues.append(Issue("ERROR", sp, "Skill must be an object {id, name}.", 'Use {"id": "S1", "name": "..."}.'))
            continue
        sid = sk.get("id")
        if not isinstance(sid, str) or not sid.strip():
            issues.append(Issue("ERROR", f"{sp}.id", "Skill is missing a non-empty string 'id'.", 'Give each skill a short id such as "S1".'))
            continue
        if sid in ids:
            issues.append(Issue("ERROR", f"{sp}.id", f"Duplicate skill id {sid!r}.", "Each skill id must be unique."))
        ids.add(sid)
        name = sk.get("name")
        if not isinstance(name, str) or not name.strip():
            issues.append(Issue("WARN", f"{sp}.name", f"Skill {sid!r} has no 'name'.", "Add a short name the parent can read."))
    return ids


def _check_skill_ref(
    value: Any,
    path: str,
    known: set[str],
    issues: list[Issue],
    level: str = "ERROR",
) -> None:
    if not isinstance(value, str) or value not in known:
        issues.append(
            Issue(
                level,
                path,
                f"Unknown skill {value!r}.",
                "Use one of the ids in the top-level 'skills' list: " + ", ".join(sorted(known)) + ".",
            )
        )


def _has_key(obj: dict[str, Any]) -> bool:
    return obj.get("key") not in (None, "")


def _validate_exam_skills(data: dict[str, Any], issues: list[Issue]) -> None:
    """Skill ids on exam items: every keyed block (or keyed sanad question) names a skill."""
    known = _read_skills(data, issues)
    tick = data.get("tick_boxes")
    if tick is not None and not isinstance(tick, bool):
        issues.append(Issue("ERROR", "tick_boxes", f"'tick_boxes' must be true or false (got {tick!r}).", 'Use "tick_boxes": false to hide the two help boxes.'))

    keyed_without_skill = 0

    def item_skill(path: str, obj: dict[str, Any], inherited: Any) -> None:
        nonlocal keyed_without_skill
        own = obj.get("skill")
        if own is not None and known is not None:
            _check_skill_ref(own, f"{path}.skill", known, issues)
            return
        sk = own if own is not None else inherited
        if sk is None:
            if known is not None:
                issues.append(
                    Issue(
                        "ERROR",
                        f"{path}.skill",
                        f"Keyed item {obj.get('key')!r} has no skill.",
                        'Add "skill": "<id>" (one of: ' + ", ".join(sorted(known)) + ") to this block.",
                    )
                )
            else:
                keyed_without_skill += 1

    def walk_exercises(ex_list: list[Any], prefix: str) -> None:
        for i, ex in enumerate(ex_list):
            if not isinstance(ex, dict):
                continue
            ep = f"{prefix}[{i}]"
            ex_skill = ex.get("skill")
            if ex_skill is not None and known is not None:
                _check_skill_ref(ex_skill, f"{ep}.skill", known, issues)
            blocks = ex.get("blocks") or ex.get("items") or ex.get("questions") or []
            if not isinstance(blocks, list):
                continue
            keyed_count = 0
            any_skill = ex_skill is not None
            for j, blk in enumerate(blocks):
                if not isinstance(blk, dict):
                    continue
                bp = f"{ep}.blocks[{j}]"
                blk_skill = blk.get("skill")
                if blk_skill is not None:
                    any_skill = True
                if _has_key(blk):
                    keyed_count += 1
                    item_skill(bp, blk, ex_skill)
                elif blk_skill is not None and known is not None:
                    _check_skill_ref(blk_skill, f"{bp}.skill", known, issues)
                qs = blk.get("questions")
                if isinstance(qs, list):
                    for q_i, q in enumerate(qs):
                        if isinstance(q, dict) and _has_key(q):
                            keyed_count += 1
                            if q.get("skill") is not None:
                                any_skill = True
                            item_skill(f"{bp}.questions[{q_i}]", q, blk_skill if blk_skill is not None else ex_skill)
            if keyed_count == 0 and known is not None and not any_skill:
                issues.append(
                    Issue(
                        "WARN",
                        f"{ep}.skill",
                        "Exercise has no keyed block and no skill.",
                        'Add "skill": "<id>" to the exercise so its marks count for a skill.',
                    )
                )

    pages = data.get("pages")
    if isinstance(pages, list):
        for pi, pg in enumerate(pages):
            if isinstance(pg, dict) and isinstance(pg.get("exercises"), list):
                walk_exercises(pg["exercises"], f"pages[{pi}].exercises")
    if isinstance(data.get("exercises"), list):
        walk_exercises(data["exercises"], "exercises")

    skill_map = data.get("skill_map")
    if isinstance(skill_map, list) and known is not None:
        for r, row in enumerate(skill_map):
            if not isinstance(row, dict):
                continue
            if row.get("skill") not in known:
                issues.append(
                    Issue(
                        "ERROR",
                        f"skill_map[{r}].skill",
                        f"skill_map row {row.get('id')!r} has skill {row.get('skill')!r}, not a known skill id.",
                        'Set "skill" to a skill id (' + ", ".join(sorted(known)) + ') and move the description to "name".',
                    )
                )

    if known is None and keyed_without_skill:
        issues.append(
            Issue(
                "WARN",
                "skills",
                f"{keyed_without_skill} keyed exam item(s) are not linked to a skill.",
                'Add top-level "skills": [{"id": "S1", "name": "..."}] and "skill": "S1" on each keyed block, so marks and help are counted per skill.',
            )
        )


def _validate_exam(data: dict[str, Any], issues: list[Issue]) -> None:
    if not _has_title(data):
        issues.append(
            Issue(
                level="ERROR",
                path="title",
                message="Missing exam title.",
                hint='Add top-level "title" (or "header": {"title": "..."}).',
            )
        )

    pages = data.get("pages")
    exercises = data.get("exercises")
    if not (isinstance(pages, list) and len(pages) > 0) and not (
        isinstance(exercises, list) and len(exercises) > 0
    ):
        issues.append(
            Issue(
                level="ERROR",
                path="pages",
                message="Exam must include a non-empty 'pages' or 'exercises' array.",
                hint='Add "pages": [{"exercises": [...]}] or top-level "exercises": [...].',
            )
        )
        return

    def check_exercises(ex_list: list[Any], prefix: str) -> None:
        for i, ex in enumerate(ex_list):
            ep = f"{prefix}[{i}]"
            if not isinstance(ex, dict):
                issues.append(
                    Issue("ERROR", ep, "Exercise must be a JSON object.", "Use an object with 'title' and 'blocks' or 'items'.")
                )
                continue
            blocks = ex.get("blocks") or ex.get("items") or ex.get("questions") or []
            if isinstance(blocks, list):
                for j, blk in enumerate(blocks):
                    if isinstance(blk, dict):
                        btype = blk.get("type") or blk.get("kind")
                        if isinstance(btype, str) and btype not in KNOWN_EXAM_BLOCKS:
                            issues.append(
                                Issue(
                                    level="WARN",
                                    path=f"{ep}.blocks[{j}].type",
                                    message=f"Unrecognized exam block type {btype!r}.",
                                    hint="Supported block types: " + ", ".join(sorted(KNOWN_EXAM_BLOCKS)),
                                )
                            )

    if isinstance(pages, list):
        for pi, pg in enumerate(pages):
            if isinstance(pg, dict) and isinstance(pg.get("exercises"), list):
                check_exercises(pg["exercises"], f"pages[{pi}].exercises")
    if isinstance(exercises, list):
        check_exercises(exercises, "exercises")

    _validate_exam_skills(data, issues)


def _validate_summary(data: dict[str, Any], issues: list[Issue]) -> None:
    if not _has_title(data):
        issues.append(
            Issue("ERROR", "title", "Missing summary title.", 'Add top-level "title" (e.g. "مُلَخَّصُ التّاريخِ — الفَصْلُ 1").')
        )
    content_keys = ("cards", "columns", "sections", "blocks", "left_column", "right_column", "summary_cards")
    has_content = any(
        isinstance(data.get(k), (list, dict)) and len(data[k]) > 0 for k in content_keys
    )
    if not has_content:
        issues.append(
            Issue(
                level="ERROR",
                path="cards",
                message="Summary must include non-empty 'cards', 'columns', or 'sections'.",
                hint='Add "cards": [{"title": "...", "color": "teal", "paragraphs": [...]}].',
            )
        )


def _validate_marking(data: dict[str, Any], issues: list[Issue]) -> None:
    if not _has_title(data):
        issues.append(
            Issue("ERROR", "title", "Missing marking report title/subject.", 'Add top-level "title" or "subject".')
        )

    score_keys = ("items", "exercises", "scores", "skills", "results", "questions")
    has_scores = any(isinstance(data.get(k), list) and len(data[k]) > 0 for k in score_keys)
    if not has_scores:
        issues.append(
            Issue(
                level="ERROR",
                path="items",
                message="Marking spec must include a non-empty 'items', 'exercises', or 'scores' list.",
                hint='Add "items": [{"id": "1a", "skill": "...", "score": 2, "max": 2, "pen": "blue"}].',
            )
        )

    # A marking file may use "skills" as its score list; it is a skill catalogue only when
    # "items" holds the scores and every "skills" entry is a plain {id, name}.
    known: Optional[set[str]] = None
    cat = data.get("skills")
    if isinstance(data.get("items"), list) and isinstance(cat, list) and cat and all(
        isinstance(x, dict) and isinstance(x.get("id"), str) and not ({"got", "score", "max"} & set(x)) for x in cat
    ):
        known = {x["id"] for x in cat}
    items = data.get("items")
    if isinstance(items, list):
        for i, it in enumerate(items):
            if not isinstance(it, dict):
                continue
            ip = f"items[{i}]"
            sk = it.get("skill")
            if sk is not None:
                if not isinstance(sk, str) or not sk.strip():
                    issues.append(Issue("ERROR", f"{ip}.skill", f"'skill' must be a non-empty string (got {sk!r}).", 'Use a skill id such as "S1".'))
                elif known is not None:
                    _check_skill_ref(sk, f"{ip}.skill", known, issues, level="WARN")
            sup = it.get("support")
            if sup is not None and sup not in SUPPORT_VALUES:
                issues.append(
                    Issue(
                        "ERROR",
                        f"{ip}.support",
                        f"Unknown support value {sup!r}.",
                        "Use one of: " + ", ".join(SUPPORT_VALUES) + ' ("none" = answered alone).',
                    )
                )
            resp = it.get("response")
            if resp is not None and resp not in ("selected", "produced", "action"):
                issues.append(
                    Issue(
                        "ERROR",
                        f"{ip}.response",
                        f"Unknown response value {resp!r}.",
                        'Use "selected" (chosen, linked or ticked), "produced" (written or said) or "action" (circled, ordered, drawn).',
                    )
                )
            if "score_alone" in it:
                sa = it.get("score_alone")
                mx = it.get("max")
                got = it.get("got", it.get("score"))
                if isinstance(sa, bool) or not isinstance(sa, (int, float)) or sa < 0:
                    issues.append(Issue("ERROR", f"{ip}.score_alone", f"'score_alone' must be a number >= 0 (got {sa!r}).", "Give the points earned without any help."))
                elif isinstance(mx, (int, float)) and not isinstance(mx, bool) and sa > mx:
                    issues.append(Issue("ERROR", f"{ip}.score_alone", f"score_alone {sa} is more than max {mx}.", "score_alone counts only the points earned alone, so it cannot exceed max."))
                elif isinstance(got, (int, float)) and not isinstance(got, bool) and sa > got:
                    issues.append(Issue("WARN", f"{ip}.score_alone", f"score_alone {sa} is more than the final score {got}.", "Points earned alone are part of the final score; check both numbers."))

    gaps = data.get("gaps")
    if isinstance(gaps, list) and len(gaps) > 4:
        issues.append(
            Issue(
                level="WARN",
                path="gaps",
                message=f"Marking lists {len(gaps)} gaps (recommended max is 4 per round).",
                hint="Keep the top 4 highest-impact gaps for the next remediation round so the child stays motivated.",
            )
        )


def _validate_app(data: dict[str, Any], issues: list[Issue]) -> None:
    if not _has_title(data):
        issues.append(
            Issue("ERROR", "title", "Missing study app title.", 'Add top-level "title" for the study app.')
        )

    theme = data.get("theme")
    if theme is not None and theme not in ("storybook", "dark_tech", "playful_light"):
        issues.append(
            Issue(
                level="WARN",
                path="theme",
                message=f"Unknown app theme {theme!r}.",
                hint='Use "storybook", "dark_tech", or "playful_light".',
            )
        )

    mode_keys = ("sort_game", "timeline_game", "flashcards", "quiz_game", "modes", "games")
    active_modes = [k for k in mode_keys if data.get(k)]
    if not active_modes:
        issues.append(
            Issue(
                level="ERROR",
                path="modes",
                message="Study app must define at least one interactive mode.",
                hint='Add one or more of: "sort_game", "timeline_game", "flashcards", "quiz_game".',
            )
        )

    known = _read_skills(data, issues)
    unlinked = 0

    def walk_app(obj: Any, path: str) -> None:
        nonlocal unlinked
        if isinstance(obj, dict):
            for k, v in obj.items():
                cp = f"{path}.{k}" if path else str(k)
                if k == "skill":
                    if known is not None:
                        _check_skill_ref(v, cp, known, issues)
                    else:
                        unlinked += 1
                else:
                    walk_app(v, cp)
        elif isinstance(obj, list):
            for i, v in enumerate(obj):
                walk_app(v, f"{path}[{i}]")

    for mk in mode_keys:
        if mk in data:
            walk_app(data[mk], mk)
    if known is None and unlinked:
        issues.append(
            Issue(
                "WARN",
                "skills",
                f"{unlinked} item(s) name a skill but the app has no top-level 'skills' list.",
                'Add "skills": [{"id": "S1", "name": "...", "color": "#0D7A6B"}].',
            )
        )

    tl = data.get("timeline_game")
    if isinstance(tl, dict):
        tl_dir = tl.get("direction") or tl.get("dir")
        if tl_dir is not None and tl_dir not in ("rtl", "ltr"):
            issues.append(
                Issue("ERROR", "timeline_game.direction", f"Invalid timeline direction {tl_dir!r}.", 'Use "rtl" (oldest on right) or "ltr" (oldest on left).')
            )


def _validate_video(data: dict[str, Any], issues: list[Issue]) -> None:
    if not _has_title(data):
        issues.append(
            Issue("ERROR", "title", "Missing video plan title.", 'Add top-level "title" for the video plan.')
        )

    theme = data.get("theme")
    if theme is not None and theme not in ("storybook", "dark_tech"):
        issues.append(
            Issue(
                level="WARN",
                path="theme",
                message=f"Unknown video theme {theme!r}.",
                hint='Use "storybook" or "dark_tech".',
            )
        )

    duration = data.get("duration")
    if duration is not None:
        if not isinstance(duration, (int, float)) or duration <= 0:
            issues.append(
                Issue("ERROR", "duration", f"Video duration must be a positive number (got {duration!r}).", 'Set "duration": 60 (in seconds).')
            )

    slides = data.get("slides")
    if not isinstance(slides, list) or len(slides) == 0:
        issues.append(
            Issue(
                level="ERROR",
                path="slides",
                message="Video plan must include a non-empty 'slides' array.",
                hint='Add "slides": [{"type": "compass_intro", ...}, ...].',
            )
        )
        return

    for idx, slide in enumerate(slides):
        sp = f"slides[{idx}]"
        if not isinstance(slide, dict):
            issues.append(Issue("ERROR", sp, "Slide must be a JSON object.", "Provide an object with 'type' and slide fields."))
            continue
        stype = slide.get("type") or slide.get("kind") or slide.get("template")
        if not isinstance(stype, str) or not stype.strip():
            issues.append(
                Issue(
                    level="ERROR",
                    path=f"{sp}.type",
                    message="Slide is missing 'type'.",
                    hint="Set 'type' to one of: " + ", ".join(sorted(KNOWN_VIDEO_SLIDES)),
                )
            )
        elif stype not in KNOWN_VIDEO_SLIDES:
            issues.append(
                Issue(
                    level="WARN",
                    path=f"{sp}.type",
                    message=f"Unknown slide type {stype!r}.",
                    hint="Supported slide types: " + ", ".join(sorted(KNOWN_VIDEO_SLIDES)),
                )
            )

        start = slide.get("start")
        end = slide.get("end")
        if isinstance(start, (int, float)) and isinstance(end, (int, float)) and end <= start:
            issues.append(
                Issue("ERROR", sp, f"Slide end ({end}) must be greater than start ({start}).", "Fix slide timing so end > start.")
            )


def _validate_hub(data: dict[str, Any], issues: list[Issue]) -> None:
    if not _has_title(data):
        issues.append(
            Issue("ERROR", "title", "Missing study hub title.", 'Add top-level "title" for the study hub.')
        )

    theme = data.get("theme")
    if theme is not None and theme not in ("storybook", "dark_tech"):
        issues.append(
            Issue(
                level="WARN",
                path="theme",
                message=f"Unknown hub theme {theme!r}.",
                hint='Use "storybook" or "dark_tech".',
            )
        )

    has_artifacts = bool(
        data.get("auto_discover")
        or data.get("hero_video")
        or data.get("study_app")
        or (isinstance(data.get("pdfs"), list) and len(data["pdfs"]) > 0)
        or (isinstance(data.get("related_links"), list) and len(data["related_links"]) > 0)
    )
    if not has_artifacts:
        issues.append(
            Issue(
                level="ERROR",
                path="pdfs",
                message="Study hub must specify at least one artifact (hero_video, study_app, pdfs, related_links) or set auto_discover: true.",
                hint='Add "pdfs": [{"src": "out/summary.pdf", ...}] or "auto_discover": true.',
            )
        )


def _validate_child(data: dict[str, Any], issues: list[Issue]) -> None:
    """Anonymous child profile: no name is needed; gender drives the wording."""
    gender = data.get("gender")
    if gender not in ("f", "m"):
        issues.append(
            Issue(
                "ERROR",
                "gender",
                f"'gender' must be \"f\" or \"m\" (got {gender!r}).",
                'Set "gender": "f" (girl) or "m" (boy): it chooses the wording of instructions and praise.',
            )
        )
    for key in ("name", "first_name", "last_name", "full_name"):
        if key in data:
            issues.append(
                Issue(
                    "WARN",
                    key,
                    f"'{key}' is set: a child's name should stay on this device.",
                    f'Remove "{key}" before sharing this file; the kit only needs gender and the optional fields. Examples use التلميذ(ة).',
                )
            )
    for key in ("school_background", "parent_lang", "reading_level"):
        val = data.get(key)
        if val is not None and not (isinstance(val, str) and val.strip()) and not (key == "reading_level" and isinstance(val, (int, float)) and not isinstance(val, bool)):
            issues.append(Issue("ERROR", key, f"'{key}' must be a non-empty string (got {val!r}).", f'Write "{key}" as short text, or remove it.'))
    plang = data.get("parent_lang")
    if isinstance(plang, str) and not re.match(r"^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$", plang.strip()):
        issues.append(Issue("WARN", "parent_lang", f"parent_lang {plang!r} is not a language code.", 'Use a code such as "ar", "fr", "en" or "ar-DZ".'))
    lp = data.get("language_policy")
    if lp is not None and not (isinstance(lp, str) and lp.strip()) and not isinstance(lp, dict):
        issues.append(Issue("ERROR", "language_policy", f"'language_policy' must be text or an object (got {lp!r}).", 'For example "language_policy": "Fusha only for the child; Darija allowed in explanations to the parent".'))
    allowed = {"kind", "slk", "gender", "school_background", "language_policy", "parent_lang", "reading_level",
               "name", "first_name", "last_name", "full_name", "notes", "grade", "lang", "dir", "digits"}
    for key in data:
        if key not in allowed:
            issues.append(Issue("WARN", str(key), f"Unknown child field {key!r}.", "Known fields: gender, school_background, language_policy, parent_lang, reading_level, notes."))


def _valid_date(text: str) -> bool:
    if not DATE_RE.match(text):
        return False
    try:
        datetime.date.fromisoformat(text)
    except ValueError:
        return False
    return True


def _validate_scope(data: dict[str, Any], issues: list[Issue]) -> None:
    """What the coming exam covers: the teacher's list (with handwritten notes) and the date."""
    subject = data.get("subject")
    if not isinstance(subject, str) or not subject.strip():
        issues.append(Issue("ERROR", "subject", "Scope is missing 'subject'.", 'Add "subject": "history" (or the subject name).'))
    exam_date = data.get("exam_date")
    if exam_date is not None and not (isinstance(exam_date, str) and _valid_date(exam_date)):
        issues.append(Issue("ERROR", "exam_date", f"exam_date {exam_date!r} is not a date YYYY-MM-DD.", 'Use Western digits, e.g. "exam_date": "2026-12-14".'))
    tl = data.get("teacher_list")
    if not isinstance(tl, list) or not tl:
        issues.append(
            Issue(
                "ERROR",
                "teacher_list",
                "Scope must include a non-empty 'teacher_list'.",
                'Copy the teacher\'s list: "teacher_list": [{"title": "...", "note": "handwritten note", "requirement": "written"}].',
            )
        )
    else:
        for i, entry in enumerate(tl):
            ep = f"teacher_list[{i}]"
            if not isinstance(entry, dict):
                issues.append(Issue("ERROR", ep, "Each teacher_list entry must be an object with 'title'.", 'Use {"title": "...", "note": "..."}.'))
                continue
            title = entry.get("title")
            if not isinstance(title, str) or not title.strip():
                issues.append(Issue("ERROR", f"{ep}.title", "teacher_list entry is missing 'title'.", "Write the lesson title as the teacher wrote it."))
            for key in ("note", "requirement"):
                val = entry.get(key)
                if val is not None and not isinstance(val, str):
                    issues.append(Issue("ERROR", f"{ep}.{key}", f"'{key}' must be text (got {val!r}).", f'Write "{key}" as text, or remove it.'))
    off = data.get("off_list_topics")
    if off is not None:
        if not isinstance(off, list) or not all(isinstance(x, str) and x.strip() for x in off):
            issues.append(Issue("ERROR", "off_list_topics", "'off_list_topics' must be a list of text.", 'Use "off_list_topics": ["topic not on the teacher\'s list"].'))


def validate_file(
    json_path: Path,
    explicit_kind: Optional[str] = None,
) -> tuple[Optional[str], list[Issue]]:
    issues: list[Issue] = []

    if not json_path.is_file():
        issues.append(
            Issue("ERROR", "<file>", f"File not found: {json_path}", "Verify the JSON path and try again.")
        )
        return None, issues

    try:
        data = json.loads(json_path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        issues.append(
            Issue(
                level="ERROR",
                path=f"line {exc.lineno}, col {exc.colno}",
                message=f"Invalid JSON syntax: {exc.msg}",
                hint="Fix the JSON syntax error (missing comma, trailing comma, or unescaped quote).",
            )
        )
        return None, issues

    if not isinstance(data, dict):
        issues.append(
            Issue("ERROR", "<root>", "Top-level JSON must be an object {...}.", "Wrap the plan in a JSON object with a 'kind' field.")
        )
        return None, issues

    kind = KIND_ALIASES.get(explicit_kind.lower()) if explicit_kind else _detect_kind(data)
    if not kind:
        issues.append(
            Issue(
                level="ERROR",
                path="kind",
                message="Could not auto-detect plan kind.",
                hint='Add top-level "kind" ("exam" | "summary" | "study_app" | "video_plan" | "marking" | "study_hub" | "child" | "scope") or pass --kind.',
            )
        )
        return None, issues

    # Validate global dir / digits settings
    direction = data.get("dir")
    if direction is not None and direction not in ("rtl", "ltr"):
        issues.append(
            Issue("ERROR", "dir", f"Invalid direction {direction!r}.", 'Use "rtl" or "ltr".')
        )

    digits_mode = data.get("digits", "western")
    if digits_mode not in ("western", "eastern"):
        issues.append(
            Issue("ERROR", "digits", f"Invalid digits mode {digits_mode!r}.", 'Use "western" (default 0-9) or "eastern" (٠-٩).')
        )
    allow_eastern = digits_mode == "eastern"

    # Common deep checks
    _walk_common(
        data,
        "",
        allow_eastern=allow_eastern,
        json_path=json_path.resolve(),
        issues=issues,
    )

    # Kind-specific validation
    validators = {
        "exam": _validate_exam,
        "summary": _validate_summary,
        "marking": _validate_marking,
        "app": _validate_app,
        "video": _validate_video,
        "hub": _validate_hub,
        "child": _validate_child,
        "scope": _validate_scope,
    }
    validators[kind](data, issues)
    return kind, issues


def main(argv: Optional[list[str]] = None) -> int:
    parser = argparse.ArgumentParser(
        description="Validate study-loop-kit JSON plans with actionable self-healing hints."
    )
    parser.add_argument("file", help="Path to JSON file to validate")
    parser.add_argument(
        "--kind",
        choices=["exam", "summary", "app", "video", "marking", "hub", "child", "scope"],
        default=None,
        help="Explicit plan kind (auto-detected if omitted)",
    )
    parser.add_argument(
        "--strict",
        action="store_true",
        help="Treat warnings (such as raw digits in Arabic TTS lines) as errors",
    )
    args = parser.parse_args(argv)

    json_path = Path(args.file)
    kind, issues = validate_file(json_path, explicit_kind=args.kind)

    errors = [i for i in issues if i.level == "ERROR"]
    warnings = [i for i in issues if i.level == "WARN"]

    header_kind = kind or "unknown"
    if not errors and (not warnings or not args.strict):
        print(f"[PASS] {json_path} (kind={header_kind}, errors=0, warnings={len(warnings)})")
        for w in warnings:
            print(f"  [WARN]  {w.path}: {w.message}")
            print(f"          Fix: {w.hint}")
        return 0

    print(f"[FAIL] {json_path} (kind={header_kind}, errors={len(errors)}, warnings={len(warnings)})")
    for issue in errors + warnings:
        tag = "[ERROR]" if issue.level == "ERROR" else "[WARN] "
        print(f"  {tag} {issue.path}: {issue.message}")
        print(f"          Fix: {issue.hint}")
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
