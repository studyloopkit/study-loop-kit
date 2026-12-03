#!/usr/bin/env python3
"""AAA Prezi-Canvas Explainer Video Compiler (video_plan.json -> deterministic 1920x1080 HTML + sfx_cues.json).

Usage:
  python3 tools/build_video.py <video_plan.json> --out <film.html> [--cues-out <sfx_cues.json>]

Compiles a high-level video_plan.json into a 100% deterministic seek(t) 1920x1080 Prezi-canvas
HTML film (powered by tools/motion.js) plus an auto-generated sfx_cues.json for tools/sfx_pro.py.

Supported typed slide blocks:
  - compass_intro     : Spinning compass + FX.boxed_words title + 12fps line-boil squiggle + station chips
  - cards_zoom_tour   : 2-4 cards (images or built-in SVGs) + 1.45x Prezi auto-zoom + FX.stamp_slam badges
  - highlight_extract : 3 detective/concept badges + example card + token extraction into 3 answer boxes + auto-zoom
  - kashida_compare   : Short concept card (stopwatch) + 7-layer 3D extruded Kashida dark jewel stage + Past/Present compare
  - timeline_train    : RTL or LTR arrow track draw-on + animated golden train + 3-5 milestones + 1.38x tracking zoom
  - flip_quiz         : 1-2 interactive 3D 180-deg flip quiz cards + 3-2-1 countdown + FX.stamp_slam answer reveal
  - finale_medal      : Prezi signature full-world OVERVIEW pull-out -> whip dive into Champion Medal / CTA slide
"""

from __future__ import annotations

import argparse
import html
import json
import math
import os
import sys
from pathlib import Path
from typing import Any

TOOLS_DIR = Path(__file__).resolve().parent
REPO_ROOT = TOOLS_DIR.parent
FONTS_DIR = REPO_ROOT / "assets" / "fonts"

if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))

try:
    from common import font_face_css, normalize_digits
except ImportError:
    _EASTERN = str.maketrans("٠١٢٣٤٥٦٧٨٩٪۰۱۲۳۴۵۶۷۸۹", "0123456789%0123456789")

    def normalize_digits(text: Any, mode: str = "western") -> Any:
        if isinstance(text, list):
            return [normalize_digits(x, mode=mode) for x in text]
        if isinstance(text, dict):
            return {k: normalize_digits(v, mode=mode) for k, v in text.items()}
        if not isinstance(text, str) or (mode or "western").lower() == "eastern":
            return text
        return text.translate(_EASTERN)

    def font_face_css(rel_prefix: str | None = None, embed_base64: bool = False) -> str:
        p = (rel_prefix or "").rstrip("/")
        u = lambda f: f"{p}/{f}" if p else f
        return "\n".join([
            f"@font-face {{ font-family: 'Baloo'; src: url('{u('baloo-arabic-700.woff2')}') format('woff2'); font-weight: 700; }}",
            f"@font-face {{ font-family: 'Baloo'; src: url('{u('baloo-arabic-800.woff2')}') format('woff2'); font-weight: 800; }}",
            f"@font-face {{ font-family: 'Readex'; src: url('{u('readex-arabic-400.woff2')}') format('woff2'); font-weight: 400; }}",
            f"@font-face {{ font-family: 'Readex'; src: url('{u('readex-arabic-700.woff2')}') format('woff2'); font-weight: 700; }}",
            f"@font-face {{ font-family: 'JBMono'; src: url('{u('jbmono-700.woff2')}') format('woff2'); font-weight: 700; }}",
        ])


# --------------------------------------------------------------------------- Color palettes (Storybook & Dark Tech)
STORYBOOK_COLORS = {
    "teal":    {"main": "#0D7A6B", "soft": "#CCFBF1", "soft_bg": "#F0FDFA", "ink": "#115E59"},
    "amber":   {"main": "#D97706", "soft": "#FEF3C7", "soft_bg": "#FFFBEB", "ink": "#92400E"},
    "terra":   {"main": "#C2410C", "soft": "#FFEDD5", "soft_bg": "#FFF7ED", "ink": "#9A3412"},
    "blue":    {"main": "#2563EB", "soft": "#DBEAFE", "soft_bg": "#EFF6FF", "ink": "#1E40AF"},
    "plum":    {"main": "#7C3AED", "soft": "#EDE9FE", "soft_bg": "#F5F3FF", "ink": "#5B21B6"},
    "crimson": {"main": "#BE123C", "soft": "#FFE4E6", "soft_bg": "#FFF1F2", "ink": "#9F1239"},
    "green":   {"main": "#15803D", "soft": "#DCFCE7", "soft_bg": "#F0FDF4", "ink": "#166534"},
    "brown":   {"main": "#78350F", "soft": "#FEF3C7", "soft_bg": "#FFFBEB", "ink": "#78350F"},
    "cyan":    {"main": "#0891B2", "soft": "#CFFAFE", "soft_bg": "#ECFEFF", "ink": "#155E75"},
}

DARK_TECH_COLORS = {
    "teal":    {"main": "#2DD4BF", "soft": "rgba(45,212,191,0.18)",  "soft_bg": "rgba(13,148,136,0.16)", "ink": "#99F6E4"},
    "amber":   {"main": "#FBBF24", "soft": "rgba(251,191,36,0.18)",  "soft_bg": "rgba(217,119,6,0.16)",  "ink": "#FDE68A"},
    "terra":   {"main": "#FB923C", "soft": "rgba(251,146,60,0.18)",  "soft_bg": "rgba(234,88,12,0.16)",  "ink": "#FED7AA"},
    "blue":    {"main": "#60A5FA", "soft": "rgba(96,165,250,0.18)",  "soft_bg": "rgba(37,99,235,0.16)",  "ink": "#BFDBFE"},
    "plum":    {"main": "#A78BFA", "soft": "rgba(167,139,250,0.18)", "soft_bg": "rgba(124,58,237,0.16)", "ink": "#DDD6FE"},
    "crimson": {"main": "#FB7185", "soft": "rgba(251,113,133,0.18)", "soft_bg": "rgba(225,29,72,0.16)",  "ink": "#FECDD3"},
    "green":   {"main": "#4ADE80", "soft": "rgba(74,222,128,0.18)",  "soft_bg": "rgba(22,163,74,0.16)",  "ink": "#BBF7D0"},
    "brown":   {"main": "#F59E0B", "soft": "rgba(245,158,11,0.18)",  "soft_bg": "rgba(180,83,9,0.16)",   "ink": "#FDE68A"},
    "cyan":    {"main": "#38BDF8", "soft": "rgba(56,189,248,0.18)",  "soft_bg": "rgba(2,132,199,0.16)",  "ink": "#BAE6FD"},
}


def get_color(name: str | None, theme: str, default: str = "teal") -> dict[str, str]:
    pal = DARK_TECH_COLORS if theme == "dark_tech" else STORYBOOK_COLORS
    key = (name or default).lower()
    if key in pal:
        return pal[key]
    if key.startswith("#"):
        return {
            "main": key,
            "soft": "rgba(255,255,255,0.14)" if theme == "dark_tech" else "#FEF3C7",
            "soft_bg": "rgba(255,255,255,0.08)" if theme == "dark_tech" else "#FFFDF9",
            "ink": "#F8FAFC" if theme == "dark_tech" else key,
        }
    return pal[default]


def esc(val: Any) -> str:
    return html.escape(str(val if val is not None else ""), quote=True)


def esc_nl(val: Any) -> str:
    return esc(val).replace("\n", "<br>")


# --------------------------------------------------------------------------- Built-in Offline SVG Illustrations
def svg_illustration(icon: str | None, color_hex: str, theme: str = "storybook") -> str:
    """Return a crisp, colorful inline SVG diorama when no raster image is provided."""
    k = (icon or "star").lower()
    bg = "#1E293B" if theme == "dark_tech" else "#F5EBDA"
    paper = "#0F172A" if theme == "dark_tech" else "#FFFDF9"
    ink = "#F8FAFC" if theme == "dark_tech" else "#1F1A14"

    svgs = {
        "school": f"""<svg viewBox="0 0 320 200" width="100%" height="100%" preserveAspectRatio="xMidYMid slice">
          <rect width="320" height="200" fill="#CCFBF1"/>
          <circle cx="264" cy="42" r="24" fill="#FDE047"/>
          <rect x="0" y="156" width="320" height="44" fill="#A7F3D0"/>
          <polygon points="160,34 62,92 258,92" fill="#0D7A6B"/>
          <rect x="78" y="92" width="164" height="72" rx="6" fill="#FFFDF9" stroke="#0D7A6B" stroke-width="4"/>
          <rect x="140" y="118" width="40" height="46" rx="4" fill="#D97706"/>
          <rect x="94" y="108" width="30" height="26" rx="4" fill="#BAE6FD" stroke="#0D7A6B" stroke-width="3"/>
          <rect x="196" y="108" width="30" height="26" rx="4" fill="#BAE6FD" stroke="#0D7A6B" stroke-width="3"/>
          <circle cx="160" cy="68" r="14" fill="#FEF3C7" stroke="#D97706" stroke-width="3"/>
          <line x1="160" y1="68" x2="160" y2="60" stroke="#92400E" stroke-width="3" stroke-linecap="round"/>
          <line x1="160" y1="68" x2="166" y2="71" stroke="#92400E" stroke-width="3" stroke-linecap="round"/>
        </svg>""",
        "family": f"""<svg viewBox="0 0 320 200" width="100%" height="100%" preserveAspectRatio="xMidYMid slice">
          <rect width="320" height="200" fill="#FEF3C7"/>
          <path d="M20,44 Q160,82 300,44" fill="none" stroke="#D97706" stroke-width="4"/>
          <polygon points="62,53 76,56 68,74" fill="#BE123C"/><polygon points="108,62 122,64 114,82" fill="#0D7A6B"/>
          <polygon points="154,65 168,65 161,83" fill="#2563EB"/><polygon points="200,62 214,60 208,79" fill="#7C3AED"/>
          <polygon points="246,53 260,49 255,68" fill="#15803D"/>
          <circle cx="116" cy="112" r="20" fill="#B45309"/><path d="M84,174 Q116,134 148,174 Z" fill="#D97706"/>
          <circle cx="204" cy="112" r="20" fill="#92400E"/><path d="M172,174 Q204,134 236,174 Z" fill="#0D7A6B"/>
          <circle cx="160" cy="126" r="16" fill="#D97706"/><path d="M134,174 Q160,144 186,174 Z" fill="#BE123C"/>
        </svg>""",
        "crescent": f"""<svg viewBox="0 0 320 200" width="100%" height="100%" preserveAspectRatio="xMidYMid slice">
          <rect width="320" height="200" fill="#2E1065"/>
          <circle cx="52" cy="40" r="3" fill="#FDE68A"/><circle cx="272" cy="48" r="4" fill="#FDE68A"/>
          <circle cx="94" cy="148" r="2.5" fill="#FDE68A"/><circle cx="242" cy="126" r="3" fill="#FDE68A"/>
          <path d="M158,36 A52,52 0 1,0 158,144 A40,40 0 1,1 158,36 Z" fill="#FDE047"/>
          <polygon points="184,70 189,84 204,84 192,93 196,107 184,98 172,107 176,93 164,84 179,84" fill="#FBBF24"/>
          <path d="M36,166 H284 M80,166 Q160,130 240,166" fill="#4C1D95" stroke="#A78BFA" stroke-width="3"/>
          <rect x="64" y="114" width="12" height="52" fill="#6D28D9"/><polygon points="70,96 62,114 78,114" fill="#FBBF24"/>
          <rect x="244" y="114" width="12" height="52" fill="#6D28D9"/><polygon points="250,96 242,114 258,114" fill="#FBBF24"/>
        </svg>""",
        "flag": f"""<svg viewBox="0 0 320 200" width="100%" height="100%" preserveAspectRatio="xMidYMid slice">
          <rect width="320" height="200" fill="#DCFCE7"/>
          <rect x="66" y="26" width="10" height="156" rx="4" fill="#78350F"/>
          <circle cx="71" cy="24" r="8" fill="#F59E0B"/>
          <rect x="76" y="34" width="94" height="106" fill="#15803D"/>
          <rect x="170" y="34" width="94" height="106" fill="#FFFDF9"/>
          <rect x="76" y="34" width="188" height="106" fill="none" stroke="rgba(0,0,0,0.14)" stroke-width="3"/>
          <path d="M180,58 A30,30 0 1,0 180,116 A23,23 0 1,1 180,58 Z" fill="#DC2626"/>
          <polygon points="186,74 190,84 200,84 192,90 195,100 186,94 177,100 180,90 172,84 182,84" fill="#DC2626"/>
        </svg>""",
        "crescent_star": f"""<svg viewBox="0 0 320 200" width="100%" height="100%" preserveAspectRatio="xMidYMid slice">
          <rect width="320" height="200" fill="#064E3B"/>
          <path d="M168,38 A60,60 0 1,0 168,162 A46,46 0 1,1 168,38 Z" fill="#FFFDF9"/>
          <polygon points="196,74 203,94 224,94 207,106 214,126 196,114 178,126 185,106 168,94 189,94" fill="#EF4444"/>
        </svg>""",
        "museum": f"""<svg viewBox="0 0 420 320" width="100%" height="100%" preserveAspectRatio="xMidYMid slice">
          <rect width="420" height="320" fill="#FEF3C7"/>
          <rect x="0" y="246" width="420" height="74" fill="#D97706" opacity="0.22"/>
          <polygon points="210,36 52,108 368,108" fill="#B45309"/>
          <polygon points="210,56 90,108 330,108" fill="#FEF3C7"/>
          <rect x="64" y="108" width="292" height="18" fill="#92400E"/>
          <rect x="82" y="126" width="26" height="114" fill="#FFFDF9" stroke="#B45309" stroke-width="3"/>
          <rect x="146" y="126" width="26" height="114" fill="#FFFDF9" stroke="#B45309" stroke-width="3"/>
          <rect x="248" y="126" width="26" height="114" fill="#FFFDF9" stroke="#B45309" stroke-width="3"/>
          <rect x="312" y="126" width="26" height="114" fill="#FFFDF9" stroke="#B45309" stroke-width="3"/>
          <path d="M192,240 V172 A18,18 0 0,1 228,172 V240 Z" fill="#0D7A6B"/>
          <rect x="52" y="238" width="316" height="18" rx="4" fill="#92400E"/>
          <rect x="38" y="256" width="344" height="16" rx="4" fill="#78350F"/>
        </svg>""",
        "old_town": f"""<svg viewBox="0 0 280 220" width="100%" height="100%" preserveAspectRatio="xMidYMid slice">
          <rect width="280" height="220" fill="#F3E8FF"/>
          <circle cx="226" cy="48" r="22" fill="#F59E0B"/>
          <rect x="24" y="96" width="74" height="94" rx="4" fill="#E9D5FF" stroke="#7C3AED" stroke-width="3"/>
          <path d="M44,190 V142 A17,17 0 0,1 78,142 V190 Z" fill="#6D28D9"/>
          <rect x="98" y="70" width="84" height="120" rx="4" fill="#FFFDF9" stroke="#7C3AED" stroke-width="3"/>
          <path d="M124,70 Q140,34 156,70 Z" fill="#7C3AED"/>
          <path d="M122,190 V134 A18,18 0 0,1 158,134 V190 Z" fill="#A78BFA"/>
          <rect x="182" y="108" width="74" height="82" rx="4" fill="#EDE9FE" stroke="#7C3AED" stroke-width="3"/>
          <rect x="0" y="190" width="280" height="30" fill="#C4B5FD"/>
        </svg>""",
        "modern_city": f"""<svg viewBox="0 0 280 220" width="100%" height="100%" preserveAspectRatio="xMidYMid slice">
          <rect width="280" height="220" fill="#DBEAFE"/>
          <rect x="30" y="64" width="58" height="126" rx="6" fill="#2563EB"/>
          <rect x="42" y="80" width="14" height="16" fill="#BAE6FD"/><rect x="64" y="80" width="14" height="16" fill="#BAE6FD"/>
          <rect x="42" y="108" width="14" height="16" fill="#BAE6FD"/><rect x="64" y="108" width="14" height="16" fill="#BAE6FD"/>
          <rect x="104" y="34" width="72" height="156" rx="8" fill="#1D4ED8"/>
          <rect x="118" y="54" width="44" height="14" rx="3" fill="#93C5FD"/>
          <rect x="118" y="82" width="44" height="14" rx="3" fill="#93C5FD"/>
          <rect x="118" y="110" width="44" height="14" rx="3" fill="#93C5FD"/>
          <rect x="118" y="138" width="44" height="14" rx="3" fill="#93C5FD"/>
          <rect x="192" y="84" width="58" height="106" rx="6" fill="#0EA5E9"/>
          <rect x="204" y="102" width="34" height="12" rx="2" fill="#E0F2FE"/>
          <rect x="204" y="128" width="34" height="12" rx="2" fill="#E0F2FE"/>
          <rect x="0" y="190" width="280" height="30" fill="#60A5FA"/>
        </svg>""",
        "monument": f"""<svg viewBox="0 0 320 200" width="100%" height="100%" preserveAspectRatio="xMidYMid slice">
          <rect width="320" height="200" fill="#FEF3C7"/>
          <rect x="60" y="156" width="200" height="18" rx="4" fill="#92400E"/>
          <rect x="92" y="138" width="136" height="18" rx="4" fill="#B45309"/>
          <path d="M126,138 Q138,68 160,26 Q182,68 194,138 Z" fill="#78350F"/>
          <path d="M148,138 Q154,84 160,48 Q166,84 172,138 Z" fill="#F59E0B"/>
          <circle cx="160" cy="24" r="10" fill="#D97706"/>
        </svg>""",
        "open_book": f"""<svg viewBox="0 0 320 200" width="100%" height="100%" preserveAspectRatio="xMidYMid slice">
          <rect width="320" height="200" fill="#EFF6FF"/>
          <path d="M60,54 Q160,34 160,64 V156 Q160,132 60,148 Z" fill="#DBEAFE" stroke="#2563EB" stroke-width="5"/>
          <path d="M260,54 Q160,34 160,64 V156 Q160,132 260,148 Z" fill="#BFDBFE" stroke="#2563EB" stroke-width="5"/>
          <line x1="84" y1="84" x2="138" y2="82" stroke="#1D4ED8" stroke-width="5" stroke-linecap="round"/>
          <line x1="84" y1="106" x2="138" y2="104" stroke="#1D4ED8" stroke-width="5" stroke-linecap="round"/>
          <line x1="182" y1="82" x2="236" y2="84" stroke="#1D4ED8" stroke-width="5" stroke-linecap="round"/>
          <line x1="182" y1="104" x2="236" y2="106" stroke="#1D4ED8" stroke-width="5" stroke-linecap="round"/>
          <polygon points="184,36 220,18 206,56" fill="#D97706"/>
        </svg>""",
        "code": f"""<svg viewBox="0 0 320 200" width="100%" height="100%" preserveAspectRatio="xMidYMid slice">
          <rect width="320" height="200" fill="#0F172A"/>
          <rect x="26" y="24" width="268" height="152" rx="14" fill="#1E293B" stroke="{color_hex}" stroke-width="3"/>
          <circle cx="50" cy="44" r="6" fill="#FB7185"/><circle cx="70" cy="44" r="6" fill="#FBBF24"/><circle cx="90" cy="44" r="6" fill="#4ADE80"/>
          <path d="M98,112 L74,96 L98,80 M222,80 L246,96 L222,112 M176,72 L144,122" fill="none" stroke="{color_hex}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>""",
        "atom": f"""<svg viewBox="0 0 320 200" width="100%" height="100%" preserveAspectRatio="xMidYMid slice">
          <rect width="320" height="200" fill="{bg}"/>
          <ellipse cx="160" cy="100" rx="92" ry="34" fill="none" stroke="{color_hex}" stroke-width="5"/>
          <ellipse cx="160" cy="100" rx="92" ry="34" fill="none" stroke="{color_hex}" stroke-width="5" transform="rotate(60 160 100)"/>
          <ellipse cx="160" cy="100" rx="92" ry="34" fill="none" stroke="{color_hex}" stroke-width="5" transform="rotate(-60 160 100)"/>
          <circle cx="160" cy="100" r="16" fill="{color_hex}"/>
        </svg>""",
        "chart": f"""<svg viewBox="0 0 320 200" width="100%" height="100%" preserveAspectRatio="xMidYMid slice">
          <rect width="320" height="200" fill="{bg}"/>
          <rect x="52" y="114" width="38" height="54" rx="6" fill="{color_hex}" opacity="0.55"/>
          <rect x="108" y="84" width="38" height="84" rx="6" fill="{color_hex}" opacity="0.75"/>
          <rect x="164" y="54" width="38" height="114" rx="6" fill="{color_hex}"/>
          <rect x="220" y="34" width="38" height="134" rx="6" fill="#D97706"/>
          <line x1="36" y1="168" x2="284" y2="168" stroke="{ink}" stroke-width="4" stroke-linecap="round"/>
        </svg>""",
        "globe": f"""<svg viewBox="0 0 320 200" width="100%" height="100%" preserveAspectRatio="xMidYMid slice">
          <rect width="320" height="200" fill="{bg}"/>
          <circle cx="160" cy="100" r="68" fill="#0EA5E9" opacity="0.24" stroke="{color_hex}" stroke-width="5"/>
          <ellipse cx="160" cy="100" rx="34" ry="68" fill="none" stroke="{color_hex}" stroke-width="4"/>
          <line x1="92" y1="100" x2="228" y2="100" stroke="{color_hex}" stroke-width="4"/>
          <line x1="106" y1="68" x2="214" y2="68" stroke="{color_hex}" stroke-width="3"/>
          <line x1="106" y1="132" x2="214" y2="132" stroke="{color_hex}" stroke-width="3"/>
        </svg>""",
        "rocket": f"""<svg viewBox="0 0 320 200" width="100%" height="100%" preserveAspectRatio="xMidYMid slice">
          <rect width="320" height="200" fill="{bg}"/>
          <path d="M160,26 C192,56 196,104 186,138 H134 C124,104 128,56 160,26 Z" fill="{paper}" stroke="{color_hex}" stroke-width="5"/>
          <circle cx="160" cy="84" r="16" fill="{color_hex}"/>
          <polygon points="134,114 106,144 134,138" fill="#D97706"/>
          <polygon points="186,114 214,144 186,138" fill="#D97706"/>
          <polygon points="146,142 160,178 174,142" fill="#EF4444"/>
        </svg>""",
        "lightbulb": f"""<svg viewBox="0 0 320 200" width="100%" height="100%" preserveAspectRatio="xMidYMid slice">
          <rect width="320" height="200" fill="{bg}"/>
          <circle cx="160" cy="82" r="46" fill="#FDE047" stroke="#D97706" stroke-width="5"/>
          <rect x="142" y="128" width="36" height="28" rx="6" fill="#94A3B8"/>
          <line x1="146" y1="162" x2="174" y2="162" stroke="#64748B" stroke-width="6" stroke-linecap="round"/>
        </svg>""",
        "star": f"""<svg viewBox="0 0 320 200" width="100%" height="100%" preserveAspectRatio="xMidYMid slice">
          <rect width="320" height="200" fill="{bg}"/>
          <polygon points="160,28 182,78 236,82 194,116 208,168 160,138 112,168 126,116 84,82 138,78" fill="{color_hex}"/>
        </svg>""",
    }
    return svgs.get(k, svgs["star"])


def resolve_asset_src(raw_path: str | None, plan_dir: Path, out_dir: Path) -> str | None:
    """Resolve an image or script path relative to plan_dir into a clean URL relative to out_dir."""
    if not raw_path:
        return None
    if raw_path.startswith(("http://", "https://", "data:", "file://")):
        return raw_path
    abs_target = (plan_dir / raw_path).resolve()
    if not abs_target.exists():
        return None
    try:
        return Path(os.path.relpath(abs_target, out_dir)).as_posix()
    except ValueError:
        return abs_target.as_uri()


# --------------------------------------------------------------------------- World Layout & Timing Planner
def compute_world_layout(slides: list[dict[str, Any]], chapters: list[dict[str, Any]], is_rtl: bool) -> tuple[list[dict], list[dict], dict]:
    """Place N slides along a scenic winding serpentine Prezi map and compute island boxes + OVERVIEW pose."""
    n = len(slides)
    # Default scenic serpentine coordinates (mirrors history-adventure/film-v2-prezi.html for 7 slides!)
    preset_7 = [
        (1000, 620,  0.90, -3),
        (3320, 580,  0.82,  4),
        (5500, 2150, 0.78, -5),
        (3240, 2220, 0.82,  3),
        (960,  2220, 0.86, -4),
        (960,  3420, 0.72,  5),
        (3320, 3460, 0.68,  0),
    ]
    rot_cycle = [-3, 4, -5, 3, -4, 5, 0]
    scale_cycle = [0.90, 0.82, 0.78, 0.82, 0.86, 0.72, 0.68]

    placed: list[dict[str, Any]] = []
    if n == 7:
        for i, sl in enumerate(slides):
            x, y, k, r = preset_7[i]
            placed.append({"id": sl["id"], "x": x, "y": y, "k": k, "r": r})
    else:
        cols = 2 if n <= 4 else 3
        dx_step, dy_step = 2320, 1580
        for i, sl in enumerate(slides):
            row = i // cols
            col = i % cols
            if row % 2 == 1:
                col = cols - 1 - col
            x = 1000 + col * dx_step
            y = 620 + row * dy_step + ((-40 if col % 2 else 20) if row == 0 else 0)
            k = scale_cycle[i % len(scale_cycle)]
            r = 0 if i == n - 1 else rot_cycle[i % len(rot_cycle)]
            placed.append({"id": sl["id"], "x": x, "y": y, "k": k, "r": r})

    # Compute island bounding boxes from chapters
    islands: list[dict[str, Any]] = []
    if chapters:
        for ci, ch in enumerate(chapters):
            idxs = ch.get("slides") or ch.get("slide_indices")
            if not idxs:
                # Auto-partition slides evenly across chapters
                per = max(1, math.ceil(n / len(chapters)))
                idxs = list(range(ci * per, min(n, (ci + 1) * per)))
            pts = [placed[j] for j in idxs if 0 <= j < n]
            if not pts:
                continue
            min_x = min(p["x"] - 960 * p["k"] for p in pts) - 180
            max_x = max(p["x"] + 960 * p["k"] for p in pts) + 180
            min_y = min(p["y"] - 540 * p["k"] for p in pts) - 200
            max_y = max(p["y"] + 540 * p["k"] for p in pts) + 180
            islands.append({
                "title": ch.get("title", f"Chapter {ci + 1}"),
                "color": ch.get("color", ["teal", "crimson", "green", "blue", "plum"][ci % 5]),
                "left": round(min_x),
                "top": round(min_y),
                "width": round(max_x - min_x),
                "height": round(max_y - min_y),
            })

    # Compute world bounds for OVERVIEW pose so ALL slides & islands fit cleanly inside 1920x920
    all_min_x = min([p["x"] - 960 * p["k"] for p in placed] + [isl["left"] for isl in islands]) - 120
    all_max_x = max([p["x"] + 960 * p["k"] for p in placed] + [isl["left"] + isl["width"] for isl in islands]) + 120
    all_min_y = min([p["y"] - 540 * p["k"] for p in placed] + [isl["top"] for isl in islands]) - 120
    all_max_y = max([p["y"] + 540 * p["k"] for p in placed] + [isl["top"] + isl["height"] for isl in islands]) + 120

    world_w = max(1920.0, all_max_x - all_min_x)
    world_h = max(1080.0, all_max_y - all_min_y)
    # Leave safe padding for top HUD & bottom caption pill
    z_overview = min(1760.0 / world_w, 860.0 / world_h)
    overview = {
        "x": round((all_min_x + all_max_x) / 2, 1),
        "y": round((all_min_y + all_max_y) / 2 + 40, 1),
        "z": round(min(0.85, max(0.12, z_overview)), 4),
        "r": 0,
    }
    return placed, islands, overview


def assign_slide_windows(plan: dict[str, Any]) -> tuple[list[dict[str, Any]], float]:
    """Ensure every slide has explicit [a, b] timestamps and compute total film duration D."""
    slides = plan.get("slides") or []
    if not slides:
        raise ValueError("video_plan.json must contain a non-empty 'slides' array.")

    default_durs = {
        "compass_intro": 11.0,
        "cards_zoom_tour": 22.0,
        "highlight_extract": 16.0,
        "kashida_compare": 20.0,
        "timeline_train": 22.0,
        "flip_quiz": 18.0,
        "finale_medal": 10.0,
    }

    has_explicit = all(("start" in s and "end" in s) for s in slides)
    if has_explicit:
        cursor = 0.0
        for i, s in enumerate(slides):
            s["id"] = s.get("id") or f"sl{i + 1}"
            s["a"] = float(s["start"])
            s["b"] = float(s["end"])
            cursor = max(cursor, s["b"])
        total_d = float(plan.get("duration") or cursor)
        slides[-1]["b"] = max(slides[-1]["b"], total_d)
        return slides, total_d

    raw_durs = [float(s.get("dur") or default_durs.get(s.get("type", ""), 14.0)) for s in slides]
    sum_raw = sum(raw_durs)
    target_d = float(plan.get("duration") or sum_raw)
    scale = target_d / sum_raw if sum_raw > 0 else 1.0

    cursor = 0.0
    for i, s in enumerate(slides):
        s["id"] = s.get("id") or f"sl{i + 1}"
        d = raw_durs[i] * scale
        s["a"] = round(cursor, 2)
        cursor += d
        s["b"] = round(target_d if i == len(slides) - 1 else cursor, 2)
    return slides, round(target_d, 2)


# --------------------------------------------------------------------------- Slide HTML + Choreography Compilers
def build_slide_html_and_choreo(
    idx: int,
    sl: dict[str, Any],
    total_slides: int,
    theme: str,
    is_rtl: bool,
    plan_dir: Path,
    out_dir: Path,
    overview_pose_name: str,
) -> tuple[str, list[dict[str, Any]], list[dict[str, Any]], dict[str, Any]]:
    """Compile one typed slide into (section_html, cam_moves, sfx_cues, anim_spec)."""
    sid = sl["id"]
    stype = sl["type"]
    a, b = sl["a"], sl["b"]
    dur = max(2.0, b - a)
    cam: list[dict[str, Any]] = []
    sfx: list[dict[str, Any]] = []
    anim: dict[str, Any] = {"id": sid, "type": stype, "a": a, "b": b}

    # Entry flight from previous slide (except slide 0; finale_medal handles Overview -> Whip Dive!)
    if idx > 0 and stype != "finale_medal":
        flight_t0 = round(max(0.0, a - 0.22), 2)
        flight_dur = 1.15
        dip = 0.85 if idx % 2 == 0 else 0.75
        cam.append({"t0": flight_t0, "dur": flight_dur, "slide": idx, "lx": 960, "ly": 540, "z": 1.0, "dip": dip})
        sfx.append({"t": round(flight_t0 + flight_dur * 0.45, 2), "sfx": "whoosh", "gain": 0.66, "dur": 0.82, "dir": -1 if idx % 2 else 1})

    ghost = esc(sl.get("ghost_title") or sl.get("title") or "")

    # ----------------------------------------------------------------- 1. COMPASS INTRO
    if stype == "compass_intro":
        eyebrow = esc(sl.get("eyebrow") or "")
        eyebrow_c = get_color(sl.get("eyebrow_color") or "amber", theme)["main"]
        words = sl.get("title_words") or [{"text": sl.get("title", "Lesson"), "color": "amber"}]
        subtitle = esc(sl.get("subtitle") or "")
        sub_c = get_color(sl.get("subtitle_color") or "teal", theme)["main"]
        clabels = sl.get("compass_labels") or (["المَكان", "الحَدَث", "الماضي", "الحاضِر"] if is_rtl else ["WHERE", "WHAT", "PAST", "NOW"])
        while len(clabels) < 4:
            clabels.append("")
        stations = sl.get("stations") or []

        word_spans = []
        word_ids = []
        for wi, w in enumerate(words):
            if isinstance(w, str):
                w = {"text": w, "color": ["amber", "teal", "blue", "plum"][wi % 4]}
            wc = get_color(w.get("color"), theme, ["amber", "teal", "blue", "plum"][wi % 4])
            wid = f"{sid}-bw{wi}"
            word_ids.append({"id": wid, "t0": round(a + 0.25 + wi * 0.28, 2), "rot": -4 if wi % 2 == 0 else 3})
            word_spans.append(
                f'<span class="bword" id="{wid}" style="background:{wc["soft"]};border-color:{wc["main"]};color:{wc["ink"]};font-size:78px">{esc(w["text"])}</span>'
            )

        station_chips = []
        station_ids = []
        st_start = round(a + dur * 0.54, 2)
        for si, st in enumerate(stations[:5]):
            sc = get_color(st.get("color"), theme, ["teal", "blue", "crimson", "green", "plum"][si % 5])
            stid = f"{sid}-st{si}"
            station_ids.append({"id": stid, "t0": round(st_start + si * 0.22, 2)})
            station_chips.append(
                f'<div class="st-chip" id="{stid}"><div class="st-num" style="background:{sc["main"]}">{esc(st.get("num", si + 1))}</div><span>{esc(st.get("label", ""))}</span></div>'
            )

        compass_side = "left:118px" if is_rtl else "right:118px"
        copy_side = "right:98px" if is_rtl else "left:98px"

        section_html = f"""
    <section class="slide" id="{sid}">
      <div class="slide-grid"></div>
      <div class="ghost-h">{ghost}</div>
      <div class="c1-compass-wrap" id="{sid}-compass" style="{compass_side}">
        <svg width="490" height="490" viewBox="0 0 320 320">
          <circle cx="160" cy="160" r="144" fill="{'#1E293B' if theme=='dark_tech' else '#FEF3C7'}" stroke="{'#FBBF24' if theme=='dark_tech' else '#B45309'}" stroke-width="10"/>
          <circle id="{sid}-ring-a" cx="160" cy="160" r="132" fill="{'#0F172A' if theme=='dark_tech' else '#FFFDF9'}" stroke="#D97706" stroke-width="3" stroke-dasharray="6 6"/>
          <circle id="{sid}-ring-b" cx="160" cy="160" r="78" fill="none" stroke="{get_color('teal', theme)['main']}" stroke-width="4" pathLength="1" stroke-dasharray="1 1"/>
          <text x="160" y="64" text-anchor="middle" fill="{'#FDE68A' if theme=='dark_tech' else '#92400E'}" font-family="Baloo" font-size="18" font-weight="800">{esc(clabels[0])}</text>
          <text x="160" y="270" text-anchor="middle" fill="{'#FDE68A' if theme=='dark_tech' else '#92400E'}" font-family="Baloo" font-size="18" font-weight="800">{esc(clabels[1])}</text>
          <text x="266" y="166" text-anchor="middle" fill="{get_color('teal', theme)['main']}" font-family="Baloo" font-size="17" font-weight="800">{esc(clabels[2])}</text>
          <text x="54" y="166" text-anchor="middle" fill="{get_color('blue', theme)['main']}" font-family="Baloo" font-size="17" font-weight="800">{esc(clabels[3])}</text>
          <g id="{sid}-needle" transform="translate(160,160)">
            <polygon points="0,-66 15,0 0,15 -15,0" fill="#E11D48"/>
            <polygon points="0,66 15,0 0,-15 -15,0" fill="{get_color('teal', theme)['main']}"/>
            <circle cx="0" cy="0" r="13" fill="#F59E0B" stroke="#FFFDF9" stroke-width="4"/>
          </g>
        </svg>
      </div>
      <div class="c1-copy" style="{copy_side}">
        {f'<div class="badge" style="background:{eyebrow_c};margin-bottom:24px"><span>{eyebrow}</span></div>' if eyebrow else ''}
        <div style="display:flex;gap:18px;align-items:center;flex-wrap:wrap">{"".join(word_spans)}</div>
        {f'<h2 class="h-title" style="font-size:46px;color:{sub_c};margin-top:20px">{subtitle}</h2>' if subtitle else ''}
        <svg width="640" height="28" viewBox="0 0 640 28" style="margin-top:8px;overflow:visible">
          <path id="{sid}-squig" d="M 10 14 Q 40 2 70 14 T 130 14 T 190 14 T 250 14 T 310 14 T 370 14 T 430 14 T 490 14 T 550 14 T 610 14" fill="none" stroke="#D97706" stroke-width="6" stroke-linecap="round" pathLength="1" stroke-dasharray="1 1"/>
        </svg>
      </div>
      <div class="c1-stations">{"".join(station_chips)}</div>
    </section>"""

        if idx == 0:
            cam.append({"t0": 0.0, "dur": 0.01, "slide": idx, "lx": 960, "ly": 540, "z": 1.0, "dip": 0})
        cam.append({"t0": round(a + 1.0, 2), "dur": 1.35, "slide": idx, "lx": 960, "ly": 465, "z": 1.07, "dip": 0.04})
        if stations:
            cam.append({"t0": round(st_start - 0.45, 2), "dur": 0.90, "slide": idx, "lx": 960, "ly": 560, "z": 1.0, "dip": 0.08})

        sfx.append({"t": round(a + 0.35, 2), "sfx": "shimmer", "gain": 0.50})
        if stations:
            sfx.append({"t": round(st_start, 2), "sfx": "pops", "gain": 0.54, "count": len(stations), "spread": 0.55})
        anim.update({"words": word_ids, "stations": station_ids})

    # ----------------------------------------------------------------- 2. CARDS ZOOM TOUR
    elif stype == "cards_zoom_tour":
        cards = sl.get("cards") or []
        nc = max(1, min(4, len(cards)))
        cards = cards[:nc]
        bc = get_color(sl.get("badge_color") or "teal", theme)
        banner = sl.get("banner")
        bottom_pill = sl.get("bottom_pill") or sl.get("highlight_pill")
        bpc = get_color(sl.get("bottom_pill_color") or "plum", theme)

        # Compute exact card center X coordinates for 1.45x Prezi auto-zoom!
        grid_w = 1784.0
        gap = 26.0
        cw = (grid_w - gap * (nc - 1)) / nc
        card_html_list = []
        card_anim = []

        # Distribute card tour window across slide duration (leaving intro + pull-back)
        tour_start = a + min(5.5, dur * 0.24)
        tour_end = b - min(3.2, dur * 0.14)
        slot = max(2.2, (tour_end - tour_start) / nc)

        if banner:
            sfx.append({"t": round(a + 2.2, 2), "sfx": "ping", "gain": 0.48})

        for ci, card in enumerate(cards):
            cc = get_color(card.get("color"), theme, ["teal", "amber", "plum", "green"][ci % 4])
            cid = f"{sid}-ev{ci}"
            stmid = f"{sid}-stm{ci}"
            t_focus = float(card.get("focus_at")) if card.get("focus_at") is not None else round(tour_start + ci * slot, 2)
            t_stamp = round(t_focus + min(0.95, slot * 0.32), 2)

            if is_rtl:
                lx = round(1920.0 - 68.0 - cw / 2.0 - ci * (cw + gap), 1)
            else:
                lx = round(68.0 + cw / 2.0 + ci * (cw + gap), 1)

            cam.append({"t0": round(t_focus - 0.25, 2), "dur": 0.72, "slide": idx, "lx": lx, "ly": 540, "z": 1.45, "dip": 0.16})
            sfx.append({"t": round(t_focus + 0.05, 2), "sfx": "swish", "gain": 0.54, "dur": 0.44, "dir": -1 if is_rtl else 1})
            if card.get("stamp"):
                sfx.append({"t": t_stamp, "sfx": "soft_hit", "gain": 0.58})

            img_src = resolve_asset_src(card.get("image"), plan_dir, out_dir)
            if img_src:
                media = f'<img class="ev-photo" src="{esc(img_src)}" alt="{esc(card.get("title", ""))}">'
            else:
                media = svg_illustration(card.get("svg_icon") or ["school", "family", "crescent", "flag"][ci % 4], cc["main"], theme)

            stamp_side = "left:18px" if is_rtl else "right:18px"
            stamp_html = (
                f'<div class="stamp" id="{stmid}" style="top:18px;{stamp_side};border-color:{cc["main"]};color:{cc["main"]}">{esc(card["stamp"])}</div>'
                if card.get("stamp") else ""
            )
            card_html_list.append(f"""
        <div class="ev-card" id="{cid}" style="border-color:{cc["main"]}">
          <div class="ev-photo-box">{media}</div>
          <div class="ev-type" style="color:{cc["main"]}">{esc(card.get("title", ""))}</div>
          {f'<div class="ev-who" style="background:{cc["soft"]};color:{cc["ink"]}">{esc(card.get("who") or card.get("subtitle") or "")}</div>' if (card.get("who") or card.get("subtitle")) else ''}
          {f'<div class="ev-ex">{esc(card.get("examples") or card.get("body") or "")}</div>' if (card.get("examples") or card.get("body")) else ''}
          {stamp_html}
        </div>""")
            card_anim.append({"id": cid, "stm": stmid if card.get("stamp") else None, "t_card": t_focus, "t_stm": t_stamp, "rot": -12 + ci * 2})

        # Pull back to full slide view + bottom highlight pill
        pull_t = round(tour_end, 2)
        cam.append({"t0": pull_t, "dur": 0.78, "slide": idx, "lx": 960, "ly": 550, "z": 1.0, "dip": 0.12})
        if bottom_pill:
            sfx.append({"t": round(pull_t + 0.35, 2), "sfx": "shimmer", "gain": 0.50})

        section_html = f"""
    <section class="slide" id="{sid}">
      <div class="slide-grid"></div>
      <div class="ghost-h">{ghost}</div>
      <div class="sec-head">
        <div>
          {f'<span class="badge" style="background:{bc["main"]}">{esc(sl.get("badge"))}</span>' if sl.get("badge") else ''}
          <h2 class="h-title" style="font-size:48px;margin-top:6px">{esc(sl.get("title", ""))}</h2>
        </div>
        {f'<div style="font-family:Baloo;font-size:26px;color:var(--muted)">{esc(sl.get("subtitle"))}</div>' if sl.get("subtitle") else ''}
      </div>
      {f'<div class="c2-key-banner"><svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><circle cx="8" cy="12" r="4"/><path d="M12 12h9M18 12v3M15 12v2"/></svg><span>{esc(banner)}</span></div>' if banner else ''}
      <div class="c2-grid" style="grid-template-columns:repeat({nc},1fr);top:{'290px' if banner else '236px'}">{"".join(card_html_list)}</div>
      {f'<div class="c2-gold-alert" id="{sid}-pill" style="background:{bpc["main"]}">{esc(bottom_pill)}</div>' if bottom_pill else ''}
    </section>"""

        anim.update({"cards": card_anim, "pill_id": f"{sid}-pill" if bottom_pill else None, "pill_t": pull_t})

    # ----------------------------------------------------------------- 3. HIGHLIGHT EXTRACT
    elif stype == "highlight_extract":
        bc = get_color(sl.get("badge_color") or "blue", theme)
        lenses = (sl.get("lenses") or [])[:3]
        ex = sl.get("example") or {}
        tokens = ex.get("tokens") or []
        answers = (ex.get("answers") or [])[:3]

        lens_html = []
        lens_anim = []
        lens_t0 = round(a + dur * 0.14, 2)
        for li, ln in enumerate(lenses):
            lc = get_color(ln.get("color"), theme, ["plum", "teal", "terra"][li % 3])
            lid = f"{sid}-ln{li}"
            t_ln = round(lens_t0 + li * 1.15, 2)
            lens_anim.append({"id": lid, "t0": t_ln})
            lens_html.append(f"""
        <div class="lens-card" id="{lid}" style="border-color:{lc["main"]}">
          <div class="lens-ic" style="background:{lc["main"]}">{esc(ln.get("question", "?"))}</div>
          <div>
            <div style="font-family:Baloo;font-size:34px;font-weight:800;color:{lc["main"]}">{esc(ln.get("label", ""))}</div>
            <div style="font-size:23px;color:var(--muted)">{esc(ln.get("desc", ""))}</div>
          </div>
        </div>""")

        demo_t = round(a + dur * 0.44, 2)
        ext_end = round(b - max(2.2, dur * 0.14), 2)
        ext_step = max(1.1, (ext_end - (demo_t + 1.4)) / max(1, len(answers)))

        tok_html = []
        tok_anim = []
        for ti, tk in enumerate(tokens):
            tc = get_color(tk.get("color"), theme, ["plum", "terra", "teal"][ti % 3])
            tid = f"{sid}-tok{ti}"
            order = int(tk.get("order", ti))
            t_hi = round(demo_t + 1.3 + order * ext_step, 2)
            tok_html.append(f'<span class="tok" id="{tid}">{esc(tk.get("text", ""))}</span>')
            tok_anim.append({"id": tid, "bg": tc["soft"], "bd": tc["main"], "t0": t_hi})

        ans_html = []
        ans_anim = []
        for ai, ans in enumerate(answers):
            ac = get_color(ans.get("color"), theme, ["plum", "teal", "terra"][ai % 3])
            aid = f"{sid}-ans{ai}"
            t_idx = int(ans.get("token_index", ai))
            t_hi = tok_anim[t_idx]["t0"] if 0 <= t_idx < len(tok_anim) else round(demo_t + 1.3 + ai * ext_step, 2)
            ans_html.append(f"""
            <div class="ans-box" id="{aid}" style="background:{ac["soft_bg"]};border-color:{ac["main"]}">
              <div style="font-family:Baloo;font-size:24px;color:{ac["main"]}">{esc(ans.get("question", ""))}</div>
              <div style="font-family:Baloo;font-size:30px;font-weight:800;margin-top:6px">{esc(ans.get("value", ""))}</div>
            </div>""")
            ans_anim.append({"id": aid, "t0": t_hi})

        img_src = resolve_asset_src(ex.get("image"), plan_dir, out_dir)
        media = f'<img src="{esc(img_src)}" alt="" style="width:100%;height:100%;object-fit:cover">' if img_src else svg_illustration(ex.get("svg_icon") or "museum", bc["main"], theme)
        cap_bar = f'<div class="bardo-cap">{esc(ex["image_caption"])}</div>' if ex.get("image_caption") else ""

        cam.append({"t0": round(demo_t - 0.15, 2), "dur": 0.80, "slide": idx, "lx": 960, "ly": 625, "z": 1.18, "dip": 0.14})
        cam.append({"t0": ext_end, "dur": 0.75, "slide": idx, "lx": 960, "ly": 540, "z": 1.0, "dip": 0.10})

        sfx.append({"t": lens_t0, "sfx": "pops", "gain": 0.52, "count": max(1, len(lenses)), "spread": 1.35})
        sfx.append({"t": round(demo_t + 0.15, 2), "sfx": "swish", "gain": 0.54, "dur": 0.48})
        sfx.append({"t": round(demo_t + 1.4, 2), "sfx": "ping", "gain": 0.52})
        sfx.append({"t": round(ext_end - 0.15, 2), "sfx": "success", "gain": 0.55})

        section_html = f"""
    <section class="slide" id="{sid}">
      <div class="slide-grid"></div>
      <div class="ghost-h">{ghost}</div>
      <div class="sec-head">
        <div>
          {f'<span class="badge" style="background:{bc["main"]}">{esc(sl.get("badge"))}</span>' if sl.get("badge") else ''}
          <h2 class="h-title" style="font-size:48px;margin-top:6px">{esc(sl.get("title", ""))}</h2>
        </div>
      </div>
      <div class="c3-lenses">{"".join(lens_html)}</div>
      <div class="card c3-demo" id="{sid}-demo">
        <div class="bardo-frame" id="{sid}-photo">{media}{cap_bar}</div>
        <div style="flex:1">
          {f'<div style="font-size:24px;font-weight:700;color:var(--muted);margin-bottom:14px">{esc(ex.get("label"))}</div>' if ex.get("label") else ''}
          <div class="sentence-strip">{"".join(tok_html)}</div>
          <div class="ans-grid" style="grid-template-columns:repeat({max(1, len(answers))},1fr)">{"".join(ans_html)}</div>
        </div>
      </div>
    </section>"""

        anim.update({"lenses": lens_anim, "demo_t": demo_t, "tokens": tok_anim, "answers": ans_anim})

    # ----------------------------------------------------------------- 4. KASHIDA COMPARE (AAA 7-LAYER 3D EXTRUDED!)
    elif stype == "kashida_compare":
        bc = get_color(sl.get("badge_color") or "crimson", theme)
        sc_data = sl.get("short_card") or {}
        st_data = sl.get("stretch_card") or {}
        cmp_data = sl.get("compare")
        scc = get_color(sc_data.get("color") or "teal", theme)

        t_short = round(a + dur * 0.22, 2)
        t_stretch = round(a + dur * 0.42, 2)
        t_hit = round(t_stretch + 1.0, 2)
        t_def = round(t_hit + 1.4, 2)
        t_cmp = round(a + dur * 0.72, 2)

        short_lx = 1520 if is_rtl else 400
        stage_lx = 660 if is_rtl else 1260
        cam.append({"t0": t_short, "dur": 0.72, "slide": idx, "lx": short_lx, "ly": 390, "z": 1.38, "dip": 0.15})
        cam.append({"t0": round(t_stretch - 0.6, 2), "dur": 0.78, "slide": idx, "lx": stage_lx, "ly": 388, "z": 1.44, "dip": 0.22})

        sfx.append({"t": round(t_short + 0.25, 2), "sfx": "swish", "gain": 0.52, "dur": 0.45})
        sfx.append({"t": round(t_stretch - 0.3, 2), "sfx": "whoosh", "gain": 0.62, "dur": 0.55, "dir": -1 if is_rtl else 1})
        sfx.append({"t": t_stretch, "sfx": "riser", "gain": 0.55, "dur": 0.95})
        sfx.append({"t": t_hit, "sfx": "impact", "gain": 0.65})
        sfx.append({"t": round(t_hit + 0.06, 2), "sfx": "shimmer", "gain": 0.62})

        compare_html = ""
        if cmp_data:
            f1 = cmp_data.get("first") or cmp_data.get("left") or {}
            f2 = cmp_data.get("second") or cmp_data.get("right") or {}
            c1 = get_color(f1.get("color") or "plum", theme)
            c2 = get_color(f2.get("color") or "blue", theme)
            img1 = resolve_asset_src(f1.get("image"), plan_dir, out_dir)
            img2 = resolve_asset_src(f2.get("image"), plan_dir, out_dir)
            m1 = f'<img class="era-img" src="{esc(img1)}" alt="">' if img1 else f'<div class="era-img">{svg_illustration(f1.get("svg_icon") or "old_town", c1["main"], theme)}</div>'
            m2 = f'<img class="era-img" src="{esc(img2)}" alt="">' if img2 else f'<div class="era-img">{svg_illustration(f2.get("svg_icon") or "modern_city", c2["main"], theme)}</div>'
            arrow_path = "M54 32 H12 M24 18 L10 32 L24 46" if is_rtl else "M10 32 H52 M40 18 L54 32 L40 46"
            compare_html = f"""
      <div class="card c4-bottom-wipe">
        <div class="era-card" id="{sid}-era1" style="background:{c1["soft_bg"]};border-color:{c1["main"]}">
          {m1}
          <div>
            <div class="badge" style="background:{c1["main"]};margin-bottom:12px">{esc(f1.get("badge", ""))}</div>
            <div style="font-family:Baloo;font-size:34px;font-weight:800;color:{c1["ink"]}">{esc(f1.get("title", ""))}</div>
            <div style="font-size:23px;color:var(--muted);margin-top:10px;line-height:1.55">{esc_nl(f1.get("body", ""))}</div>
          </div>
        </div>
        <svg width="72" height="72" viewBox="0 0 64 64" style="flex:none" id="{sid}-era-arr">
          <path d="{arrow_path}" fill="none" stroke="#D97706" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
        <div class="era-card" id="{sid}-era2" style="background:{c2["soft_bg"]};border-color:{c2["main"]}">
          {m2}
          <div>
            <div class="badge" style="background:{c2["main"]};margin-bottom:12px">{esc(f2.get("badge", ""))}</div>
            <div style="font-family:Baloo;font-size:34px;font-weight:800;color:{c2["ink"]}">{esc(f2.get("title", ""))}</div>
            <div style="font-size:23px;color:var(--muted);margin-top:10px;line-height:1.55">{esc_nl(f2.get("body", ""))}</div>
          </div>
        </div>
      </div>"""
            cam.append({"t0": t_cmp, "dur": 0.85, "slide": idx, "lx": 960, "ly": 695, "z": 1.16, "dip": 0.18})
            sfx.append({"t": round(t_cmp + 0.3, 2), "sfx": "swish", "gain": 0.55, "dur": 0.50})
        else:
            cam.append({"t0": round(b - 2.4, 2), "dur": 0.8, "slide": idx, "lx": 960, "ly": 520, "z": 1.0, "dip": 0.12})

        top_row_style = "" if cmp_data else "top:330px;height:360px"
        section_html = f"""
    <section class="slide" id="{sid}">
      <div class="slide-grid"></div>
      <div class="ghost-h">{ghost}</div>
      <div class="sec-head">
        <div>
          {f'<span class="badge" style="background:{bc["main"]}">{esc(sl.get("badge"))}</span>' if sl.get("badge") else ''}
          <h2 class="h-title" style="font-size:44px;margin-top:6px">{esc(sl.get("title", ""))}</h2>
        </div>
      </div>
      <div class="c4-top-row" style="{top_row_style}">
        <div class="card c4-zaman-short" style="border-color:{scc["main"]}">
          <svg width="128" height="128" viewBox="0 0 120 120" style="flex:none">
            <rect x="48" y="8" width="24" height="12" rx="4" fill="{scc["main"]}"/>
            <circle cx="60" cy="68" r="44" fill="{scc["soft_bg"]}" stroke="{scc["main"]}" stroke-width="6"/>
            <line id="{sid}-hand" x1="60" y1="68" x2="60" y2="36" stroke="#E11D48" stroke-width="5" stroke-linecap="round"/>
            <circle cx="60" cy="68" r="6" fill="{scc["main"]}"/>
          </svg>
          <div>
            <div style="font-family:Baloo;font-size:56px;font-weight:800;color:{scc["main"]};line-height:1.1">{esc(sc_data.get("title", ""))}</div>
            <div style="font-size:26px;font-weight:700;color:var(--ink);margin-top:8px">{esc(sc_data.get("subtitle", ""))}</div>
            <div style="font-size:22px;color:var(--muted);margin-top:4px">{esc(sc_data.get("examples", ""))}</div>
          </div>
        </div>
        <div class="c4-zamaan-stage">
          <svg width="1154" height="296" viewBox="0 0 1154 296" style="position:absolute;inset:0;pointer-events:none">
            <defs>
              <linearGradient id="{sid}-ksG" x1="0" x2="1" y1="0" y2="0">
                <stop offset="0%" stop-color="#F59E0B" stop-opacity="0.1"/>
                <stop offset="50%" stop-color="#FDE047" stop-opacity="0.95"/>
                <stop offset="100%" stop-color="#FFF7ED" stop-opacity="1"/>
              </linearGradient>
            </defs>
            <path id="{sid}-ring-b" d="" fill="none" stroke="url(#{sid}-ksG)" stroke-width="4" opacity="0.45"/>
          </svg>
          <div style="position:absolute;top:16px;right:26px;left:26px;display:flex;justify-content:space-between;align-items:center">
            {f'<span class="badge" style="background:#E11D48;font-size:22px;padding:5px 16px">{esc(st_data.get("badge"))}</span>' if st_data.get("badge") else '<span></span>'}
            <span style="font-family:Baloo;font-size:23px;color:#FDE68A">{esc(st_data.get("rule", ""))}</span>
          </div>
          <div class="ks-txt" id="{sid}-ks6" style="color:#4C0519;direction:{'rtl' if is_rtl else 'ltr'}"></div>
          <div class="ks-txt" id="{sid}-ks5" style="color:#650823;direction:{'rtl' if is_rtl else 'ltr'}"></div>
          <div class="ks-txt" id="{sid}-ks4" style="color:#7F0C2D;direction:{'rtl' if is_rtl else 'ltr'}"></div>
          <div class="ks-txt" id="{sid}-ks3" style="color:#9F1239;direction:{'rtl' if is_rtl else 'ltr'}"></div>
          <div class="ks-txt" id="{sid}-ks2" style="color:#BE123C;direction:{'rtl' if is_rtl else 'ltr'}"></div>
          <div class="ks-txt" id="{sid}-ks1" style="color:#E11D48;direction:{'rtl' if is_rtl else 'ltr'}"></div>
          <div class="ks-txt ks-face" id="{sid}-ksf" style="direction:{'rtl' if is_rtl else 'ltr'}"></div>
          <svg width="1154" height="296" viewBox="0 0 1154 296" style="position:absolute;inset:0;pointer-events:none">
            <path id="{sid}-ring-f" d="" fill="none" stroke="url(#{sid}-ksG)" stroke-width="5" stroke-linecap="round"/>
            <circle id="{sid}-head" r="7" fill="#FFFBEB"/>
            <circle id="{sid}-shock" cx="{240 if is_rtl else 914}" cy="138" r="10" fill="none" stroke="#FDE047" stroke-width="4" opacity="0"/>
          </svg>
          <div id="{sid}-def" class="ks-def">{esc(st_data.get("definition", ""))}</div>
        </div>
      </div>
      {compare_html}
    </section>"""

        anim.update({
            "t_stretch": t_stretch,
            "t_hit": t_hit,
            "t_def": t_def,
            "t_era1": round(t_cmp + 0.45, 2),
            "t_era2": round(t_cmp + 2.4, 2),
            "has_compare": bool(cmp_data),
            "prefix": st_data.get("prefix", "الزَّمَ"),
            "suffix": st_data.get("suffix", "ان"),
            "stretch_char": st_data.get("stretch_char", "ـ"),
            "max_repeat": int(st_data.get("max_repeat", 9)),
            "bang": st_data.get("bang", "!"),
        })

    # ----------------------------------------------------------------- 5. TIMELINE TRAIN (RTL OR LTR!)
    elif stype == "timeline_train":
        bc = get_color(sl.get("badge_color") or "green", theme)
        milestones = (sl.get("milestones") or [])[:5]
        nm = max(1, len(milestones))
        gap = 28.0 if nm <= 4 else 20.0
        mw = min(390.0, (1772.0 - gap * (nm - 1)) / nm)
        total_row = nm * mw + (nm - 1) * gap
        margin_x = (1920.0 - total_row) / 2.0

        draw_t = round(a + min(3.0, dur * 0.12), 2)
        stops_start = round(a + min(7.5, dur * 0.30), 2)
        stops_end = round(b - min(3.0, dur * 0.12), 2)
        stop_slot = max(2.0, (stops_end - stops_start) / nm)

        ms_html = []
        nd_html = []
        stops_anim = []

        sfx.append({"t": round(draw_t + 0.6, 2), "sfx": "swish", "gain": 0.54, "dur": 0.65, "dir": -1 if is_rtl else 1})

        for mi, ms in enumerate(milestones):
            mc = get_color(ms.get("color"), theme, ["brown", "crimson", "blue", "green", "plum"][mi % 5])
            mid = f"{sid}-ms{mi}"
            ndid = f"{sid}-nd{mi}"
            if is_rtl:
                right_px = margin_x + mi * (mw + gap)
                cx = round(1920.0 - right_px - mw / 2.0, 1)
                pos_css = f"right:{right_px:.1f}px"
            else:
                left_px = margin_x + mi * (mw + gap)
                cx = round(left_px + mw / 2.0, 1)
                pos_css = f"left:{left_px:.1f}px"

            t_stop = float(ms.get("focus_at")) if ms.get("focus_at") is not None else round(stops_start + mi * stop_slot, 2)
            cam.append({"t0": round(t_stop - 0.25, 2), "dur": 0.76, "slide": idx, "lx": cx, "ly": 545, "z": 1.38, "dip": 0.14})
            if mi > 0:
                sfx.append({"t": round(t_stop + 0.05, 2), "sfx": "swish", "gain": 0.50, "dur": 0.44, "dir": -1 if is_rtl else 1})
            sfx.append({"t": round(t_stop + 0.30, 2), "sfx": "success" if mi == nm - 1 else "pop", "gain": 0.62})

            img_src = resolve_asset_src(ms.get("image"), plan_dir, out_dir)
            media = f'<img src="{esc(img_src)}" alt="">' if img_src else svg_illustration(ms.get("svg_icon") or ["monument", "crescent_star", "open_book", "flag", "star"][mi % 5], mc["main"], theme)

            ms_html.append(f"""
      <div class="ms-card" id="{mid}" style="{pos_css};width:{mw:.1f}px;border-color:{mc["main"]}">
        <div class="ms-year" style="background:{mc["main"]}">{esc(ms.get("year", ""))}</div>
        <div class="ms-media">{media}</div>
        <div class="ms-name">{esc(ms.get("title", ""))}</div>
        <div class="ms-date">{esc(ms.get("date", ""))}</div>
      </div>""")
            nd_html.append(f'<circle id="{ndid}" cx="{cx}" cy="774" r="16" fill="var(--card-bg)" stroke="{mc["main"]}" stroke-width="6"/>')
            stops_anim.append({"id": mid, "nd": ndid, "cx": cx, "t0": t_stop})

        cam.append({"t0": stops_end, "dur": 0.85, "slide": idx, "lx": 960, "ly": 545, "z": 1.0, "dip": 0.14})

        if is_rtl:
            line_coords = 'x1="1810" y1="774" x2="140" y2="774"'
            arrow_pts = "86,774 162,734 162,814"
            train_flip = ""
            start_x = 1830.0
        else:
            line_coords = 'x1="110" y1="774" x2="1780" y2="774"'
            arrow_pts = "1834,774 1758,734 1758,814"
            train_flip = "transform:scaleX(-1)"
            start_x = 40.0

        c_green = get_color("green", theme)
        c_blue = get_color("blue", theme)
        c_amber = get_color("amber", theme)

        section_html = f"""
    <section class="slide" id="{sid}">
      <div class="slide-grid"></div>
      <div class="ghost-h">{ghost}</div>
      <div class="sec-head">
        <div>
          {f'<span class="badge" style="background:{bc["main"]}">{esc(sl.get("badge"))}</span>' if sl.get("badge") else ''}
          <h2 class="h-title" style="font-size:43px;margin-top:6px">{esc(sl.get("title", ""))}</h2>
        </div>
        {f'<div style="padding:10px 24px;border-radius:16px;background:{c_amber["soft"]};border:2px solid {c_amber["main"]};font-family:Baloo;font-size:24px;font-weight:800;color:{c_amber["ink"]}">{esc(sl.get("rule_pill"))}</div>' if sl.get("rule_pill") else ''}
      </div>
      <div class="c5-dir-bar">
        {f'<div class="dir-pill" style="background:{c_green["soft"]};border:2.5px solid {c_green["main"]};color:{c_green["ink"]}">{esc(sl.get("start_pill"))}</div>' if sl.get("start_pill") else '<div></div>'}
        {f'<div class="dir-pill" style="background:{c_blue["soft"]};border:2.5px solid {c_blue["main"]};color:{c_blue["ink"]}">{esc(sl.get("end_pill"))}</div>' if sl.get("end_pill") else '<div></div>'}
      </div>
      {"".join(ms_html)}
      <svg class="c5-track-svg" width="1920" height="1080" viewBox="0 0 1920 1080">
        <line {line_coords} stroke="{c_green["main"]}" stroke-opacity="0.24" stroke-width="14" stroke-linecap="round"/>
        <line id="{sid}-line" {line_coords} stroke="{c_green["main"]}" stroke-width="14" stroke-linecap="round" pathLength="1" stroke-dasharray="1 1"/>
        <polygon id="{sid}-arrow" points="{arrow_pts}" fill="{c_green["main"]}"/>
        {"".join(nd_html)}
      </svg>
      <div class="c5-train" id="{sid}-train">
        <svg width="146" height="86" viewBox="0 0 150 90" style="{train_flip}">
          <rect x="26" y="14" width="16" height="24" rx="4" fill="#B45309"/>
          <circle id="{sid}-puff" cx="34" cy="8" r="7" fill="#FDE68A" opacity="0.9"/>
          <rect x="18" y="34" width="70" height="34" rx="10" fill="#F59E0B" stroke="#92400E" stroke-width="3"/>
          <rect x="82" y="20" width="52" height="48" rx="10" fill="#0D7A6B" stroke="#064E3B" stroke-width="3"/>
          <rect x="92" y="30" width="32" height="18" rx="4" fill="#E0F2FE"/>
          <polygon points="18,68 4,68 18,48" fill="#BE123C"/>
          <circle cx="38" cy="72" r="12" fill="#1F1A14" stroke="#FCD34D" stroke-width="4"/>
          <circle cx="74" cy="72" r="12" fill="#1F1A14" stroke="#FCD34D" stroke-width="4"/>
          <circle cx="114" cy="72" r="14" fill="#1F1A14" stroke="#FCD34D" stroke-width="4"/>
        </svg>
      </div>
    </section>"""

        anim.update({"draw_t": draw_t, "start_x": start_x, "stops": stops_anim})

    # ----------------------------------------------------------------- 6. FLIP QUIZ (3D 180-DEG + 3-2-1 COUNTDOWN + STAMP SLAM!)
    elif stype == "flip_quiz":
        qs = (sl.get("questions") or [])[:2]
        nq = max(1, len(qs))
        slot = dur / nq
        q_html = []
        q_anim = []

        for qi, q in enumerate(qs):
            qc = get_color(q.get("color"), theme, ["amber", "blue"][qi % 2])
            cg = get_color("green", theme)
            qid = f"{sid}-q{qi}"
            cdid = f"{sid}-cd{qi}"
            stmid = f"{sid}-qstm{qi}"

            qa = round(a + qi * slot, 2)
            qb = round(a + (qi + 1) * slot, 2)
            cd_start = round(qa + slot * 0.34, 2)
            flip_t = round(cd_start + 3.2, 2)
            if flip_t > qb - 2.0:
                cd_start = round(qa + max(1.2, slot * 0.25), 2)
                flip_t = round(min(qb - 1.8, cd_start + 3.0), 2)
            stamp_t = round(flip_t + 0.55, 2)

            if qi > 0:
                cam.append({"t0": round(qa - 0.1, 2), "dur": 0.65, "slide": idx, "lx": 960, "ly": 540, "z": 1.0, "dip": 0.12})
                sfx.append({"t": round(qa + 0.1, 2), "sfx": "whoosh", "gain": 0.56, "dur": 0.48, "dir": -1 if is_rtl else 1})

            cam.append({"t0": round(flip_t - 0.15, 2), "dur": 0.60, "slide": idx, "lx": 960, "ly": 520, "z": 1.08, "dip": 0.06})
            sfx.append({"t": cd_start, "sfx": "blip", "gain": 0.54})
            sfx.append({"t": round(cd_start + 1.0, 2), "sfx": "blip", "gain": 0.58})
            sfx.append({"t": round(cd_start + 2.0, 2), "sfx": "blip", "gain": 0.62})
            sfx.append({"t": flip_t, "sfx": "swish", "gain": 0.64, "dur": 0.35})
            sfx.append({"t": round(flip_t + 0.22, 2), "sfx": "success", "gain": 0.72})

            img_src = resolve_asset_src(q.get("image"), plan_dir, out_dir)
            if img_src or q.get("svg_icon"):
                media_inner = f'<img src="{esc(img_src)}" alt="" style="width:100%;height:100%;object-fit:cover">' if img_src else svg_illustration(q.get("svg_icon"), qc["main"], theme)
                body_block = f"""
            <div style="display:flex;align-items:center;gap:42px;width:100%;justify-content:center">
              <div style="width:350px;height:240px;border-radius:22px;overflow:hidden;border:4px solid {qc["main"]};flex:none">{media_inner}</div>
              <div style="font-family:Baloo;font-size:46px;font-weight:800;line-height:1.35;color:var(--ink)">
                {esc(q.get("question", ""))}{f'<br><span style="color:{get_color("crimson", theme)["main"]}">{esc(q.get("highlight"))}</span>' if q.get("highlight") else ''}
              </div>
            </div>"""
            else:
                mini_tl = ""
                if q.get("show_mini_timeline"):
                    if is_rtl:
                        mini_tl = f"""<svg width="720" height="76" viewBox="0 0 720 76" style="margin-top:18px">
                          <line x1="680" y1="36" x2="60" y2="36" stroke="{cg["main"]}" stroke-width="8" stroke-linecap="round"/>
                          <polygon points="34,36 74,18 74,54" fill="{cg["main"]}"/>
                          <circle cx="590" cy="36" r="14" fill="{qc["soft"]}" stroke="{qc["main"]}" stroke-width="5"/>
                          <text x="590" y="70" text-anchor="middle" fill="{qc["ink"]}" font-family="Baloo" font-size="22" font-weight="800">؟ (اليَمين)</text>
                        </svg>"""
                    else:
                        mini_tl = f"""<svg width="720" height="76" viewBox="0 0 720 76" style="margin-top:18px">
                          <line x1="40" y1="36" x2="660" y2="36" stroke="{cg["main"]}" stroke-width="8" stroke-linecap="round"/>
                          <polygon points="686,36 646,18 646,54" fill="{cg["main"]}"/>
                          <circle cx="130" cy="36" r="14" fill="{qc["soft"]}" stroke="{qc["main"]}" stroke-width="5"/>
                          <text x="130" y="70" text-anchor="middle" fill="{qc["ink"]}" font-family="Baloo" font-size="22" font-weight="800">? (Start)</text>
                        </svg>"""
                body_block = f"""
            <div style="text-align:center">
              <div style="font-family:Baloo;font-size:46px;font-weight:800;line-height:1.38;color:var(--ink)">{esc(q.get("question", ""))}</div>
              {mini_tl}
            </div>"""

            opts_html = "".join(
                f'<div class="q-opt" style="background:{qc["soft"]};border-color:{qc["main"]};color:{qc["ink"]}">{esc(o)}</div>'
                for o in (q.get("options") or [])
            )
            stamp_side = "left:44px" if is_rtl else "right:44px"
            q_html.append(f"""
        <div class="flip-card" id="{qid}" style="display:{'block' if qi == 0 else 'none'}">
          <div class="flip-face flip-front" style="border-color:{qc["main"]}">
            <div style="width:100%;display:flex;justify-content:space-between;align-items:center">
              <span class="badge" style="background:{qc["main"]};font-size:26px">{esc(q.get("badge", f"Quiz {qi + 1}"))}</span>
              <div style="display:flex;align-items:center;gap:14px">
                <span style="font-family:Baloo;font-size:26px;color:var(--muted)">{esc(q.get("prompt_hint", ""))}</span>
                <div id="{cdid}" style="width:62px;height:62px;border-radius:50%;background:{qc["main"]};color:#fff;font-family:Baloo;font-size:34px;font-weight:800;display:flex;align-items:center;justify-content:center">3</div>
              </div>
            </div>
            {body_block}
            <div class="quiz-opts">{opts_html}</div>
          </div>
          <div class="flip-face flip-back">
            <div class="badge" style="background:{cg["main"]};font-size:28px">{esc(q.get("answer_badge", "✓"))}</div>
            <div style="font-family:Baloo;font-size:84px;font-weight:800;color:{cg["ink"]}">{esc(q.get("answer", ""))}</div>
            <div style="font-size:34px;font-weight:700;color:{cg["ink"]};text-align:center">{esc(q.get("explanation", ""))}</div>
            <div class="stamp" id="{stmid}" style="top:38px;{stamp_side};border-color:{cg["main"]};color:{cg["main"]}">{esc(q.get("stamp", "100% ✓"))}</div>
          </div>
        </div>""")
            q_anim.append({"id": qid, "cd": cdid, "stm": stmid, "qa": qa, "qb": qb, "cd0": cd_start, "flip": flip_t, "stm_t": stamp_t, "qmark": "؟" if is_rtl else "?"})

        section_html = f"""
    <section class="slide" id="{sid}">
      <div class="slide-grid"></div>
      <div class="ghost-h">{ghost}</div>
      <div class="c6-quiz-stage">{"".join(q_html)}</div>
    </section>"""
        anim.update({"questions": q_anim})

    # ----------------------------------------------------------------- 7. FINALE MEDAL (PREZI OVERVIEW PULL-OUT -> WHIP DIVE!)
    elif stype == "finale_medal":
        ov_dur = float(sl.get("overview_dur", 2.6))
        if total_slides > 1 and dur > ov_dur + 2.5:
            ov_t = round(a, 2)
            dive_t = round(a + ov_dur, 2)
            cam.append({"t0": ov_t, "dur": 0.95, "overview": True, "dip": 0.15, "whip": True})
            cam.append({"t0": dive_t, "dur": 1.05, "slide": idx, "lx": 960, "ly": 535, "z": 1.0, "dip": 0.55, "whip": True})
            sfx.append({"t": ov_t, "sfx": "whoosh", "gain": 0.80, "dur": 0.90, "dir": 1})
            sfx.append({"t": dive_t, "sfx": "whoosh", "gain": 0.76, "dur": 0.80, "dir": -1})
            land_t = round(dive_t + 0.85, 2)
        else:
            cam.append({"t0": a, "dur": 0.95, "slide": idx, "lx": 960, "ly": 535, "z": 1.0, "dip": 0.5, "whip": True})
            land_t = round(a + 0.6, 2)

        sfx.append({"t": land_t, "sfx": "soft_hit", "gain": 0.74})
        sfx.append({"t": round(land_t + 0.06, 2), "sfx": "shimmer", "gain": 0.70})
        sfx.append({"t": round(land_t + 0.25, 2), "sfx": "pops", "gain": 0.58, "count": 4, "spread": 0.45})

        words = sl.get("title_words") or [{"text": sl.get("title", "Champion!"), "color": "amber"}]
        w_html = []
        w_anim = []
        for wi, w in enumerate(words):
            if isinstance(w, str):
                w = {"text": w, "color": ["amber", "green", "blue"][wi % 3]}
            wc = get_color(w.get("color"), theme, ["amber", "green", "blue"][wi % 3])
            wid = f"{sid}-fw{wi}"
            w_html.append(f'<span class="bword" id="{wid}" style="background:{wc["soft"]};border-color:{wc["main"]};color:{wc["ink"]};font-size:66px">{esc(w["text"])}</span>')
            w_anim.append({"id": wid, "t0": round(land_t - 0.1 + wi * 0.25, 2), "rot": -4 if wi % 2 == 0 else 3})

        sub_c = get_color("teal", theme)["main"]
        section_html = f"""
    <section class="slide" id="{sid}">
      <div class="slide-grid"></div>
      <div class="c7-finale">
        <svg width="280" height="280" viewBox="0 0 240 240" id="{sid}-medal">
          <polygon points="78,150 56,228 96,208 110,232 122,162" fill="#BE123C"/>
          <polygon points="162,150 184,228 144,208 130,232 118,162" fill="#15803D"/>
          <circle cx="120" cy="108" r="78" fill="#F59E0B" stroke="#B45309" stroke-width="6"/>
          <circle cx="120" cy="108" r="62" fill="#FEF3C7" stroke="#D97706" stroke-width="3" stroke-dasharray="6 5"/>
          <polygon points="120,64 132,94 164,96 140,116 148,148 120,131 92,148 100,116 76,96 108,94" fill="#D97706"/>
        </svg>
        <div style="display:flex;gap:18px;margin-top:16px;flex-wrap:wrap;justify-content:center">{"".join(w_html)}</div>
        {f'<p style="font-size:36px;font-weight:700;color:{sub_c};margin-top:20px">{esc(sl.get("subtitle"))}</p>' if sl.get("subtitle") else ''}
        {f'<div class="finale-pill">{esc(sl.get("footer_pill"))}</div>' if sl.get("footer_pill") else ''}
      </div>
    </section>"""

        anim.update({"land_t": round(land_t - 0.25, 2), "words": w_anim})

    else:
        raise ValueError(f"Unsupported slide type '{stype}' on slide '{sid}'. Supported: compass_intro, cards_zoom_tour, highlight_extract, kashida_compare, timeline_train, flip_quiz, finale_medal.")

    return section_html, cam, sfx, anim


# --------------------------------------------------------------------------- Main HTML Generator
def compile_video_plan(plan: dict[str, Any], plan_path: Path, out_path: Path) -> tuple[str, list[dict[str, Any]]]:
    digits_mode = str(plan.get("digits") or "western").lower()
    plan = normalize_digits(plan, mode=digits_mode)

    theme = str(plan.get("theme") or "storybook").lower()
    if theme not in ("storybook", "dark_tech"):
        theme = "storybook"

    direction = str(plan.get("dir") or "rtl").lower()
    is_rtl = direction != "ltr"
    lang = str(plan.get("lang") or ("ar" if is_rtl else "en"))

    slides, total_d = assign_slide_windows(plan)
    chapters = plan.get("chapters") or []
    placed, islands, overview = compute_world_layout(slides, chapters, is_rtl)

    plan_dir = plan_path.parent.resolve()
    out_dir = out_path.parent.resolve()
    out_dir.mkdir(parents=True, exist_ok=True)

    # Resolve fonts & motion.js cleanly via relative paths
    try:
        fonts_rel = Path(os.path.relpath(FONTS_DIR, out_dir)).as_posix()
    except ValueError:
        fonts_rel = None
    try:
        motion_src = Path(os.path.relpath(TOOLS_DIR / "motion.js", out_dir)).as_posix()
    except ValueError:
        motion_src = (TOOLS_DIR / "motion.js").as_uri()

    cues_src = resolve_asset_src(plan.get("cues_js"), plan_dir, out_dir)
    grid_src = resolve_asset_src(plan.get("grid_js"), plan_dir, out_dir)

    all_sections: list[str] = []
    all_cam: list[dict[str, Any]] = []
    all_sfx: list[dict[str, Any]] = []
    all_anims: list[dict[str, Any]] = []
    hud_chaps: list[dict[str, Any]] = []
    states: list[dict[str, Any]] = []

    for i, sl in enumerate(slides):
        sec_html, cam_moves, sfx_cues, anim_spec = build_slide_html_and_choreo(
            i, sl, len(slides), theme, is_rtl, plan_dir, out_dir, "OVERVIEW"
        )
        all_sections.append(sec_html)
        all_cam.extend(cam_moves)
        all_sfx.extend(sfx_cues)
        all_anims.append(anim_spec)

        hc = get_color(sl.get("hud_color") or sl.get("badge_color") or "teal", theme)["main"]
        htxt = sl.get("hud_title") or sl.get("title") or f"Slide {i + 1}"
        if sl["type"] == "finale_medal" and len(slides) > 1:
            ov_dur = float(sl.get("overview_dur", 2.6))
            hud_chaps.append({"t": sl["a"], "txt": sl.get("overview_hud_title") or "Overview", "dot": get_color("green", theme)["main"]})
            hud_chaps.append({"t": round(sl["a"] + ov_dur, 2), "txt": htxt, "dot": hc})
            states.append({"t": sl["a"], "name": f"{i + 1}a: Prezi Overview Map"})
            states.append({"t": round(sl["a"] + ov_dur, 2), "name": f"{i + 1}b: {htxt}"})
        else:
            hud_chaps.append({"t": sl["a"], "txt": htxt, "dot": hc})
            states.append({"t": sl["a"], "name": f"{i + 1}: {htxt}"})

    # Attach [a, b] onto placed slide records for JS
    for i, p in enumerate(placed):
        p["a"] = slides[i]["a"]
        p["b"] = slides[i]["b"]

    all_sfx.sort(key=lambda c: c["t"])

    # Build islands HTML
    isl_lbl_side = "right:56px" if is_rtl else "left:56px"
    islands_html = []
    for isl in islands:
        ic = get_color(isl["color"], theme)["main"]
        islands_html.append(
            f'    <div class="island" style="left:{isl["left"]}px;top:{isl["top"]}px;width:{isl["width"]}px;height:{isl["height"]}px;border-color:{ic}"><div class="island-lbl" style="{isl_lbl_side}">{esc(isl["title"])}</div></div>'
        )

    # Compute SVG viewBox covering entire world cleanly
    vb_min_x = min([p["x"] - 1400 for p in placed] + [-800])
    vb_min_y = min([p["y"] - 1000 for p in placed] + [-800])
    vb_max_x = max([p["x"] + 1400 for p in placed] + [7600])
    vb_max_y = max([p["y"] + 1000 for p in placed] + [4200])
    vb_w = vb_max_x - vb_min_x
    vb_h = vb_max_y - vb_min_y

    # Theme tokens
    if theme == "dark_tech":
        theme_css = """
  :root {
    --canvas: #060A14;
    --stage-bg: #080E1C;
    --slide-bg: #0F172A;
    --slide-border: rgba(56, 189, 248, 0.28);
    --card-bg: #162033;
    --card-border: rgba(148, 163, 184, 0.26);
    --ink: #F8FAFC;
    --muted: #94A3B8;
    --hud-bg: rgba(15, 23, 42, 0.92);
    --hud-border: rgba(56, 189, 248, 0.32);
    --cap-bg: rgba(2, 6, 23, 0.94);
    --cap-border: rgba(56, 189, 248, 0.55);
    --dot-color: rgba(56, 189, 248, 0.22);
    --grid-line: rgba(56, 189, 248, 0.06);
    --island-bg: rgba(15, 23, 42, 0.45);
    --island-lbl: rgba(148, 163, 184, 0.22);
    --ghost-ink: rgba(148, 163, 184, 0.08);
    --route-bg: rgba(148, 163, 184, 0.28);
    --route-fg: #38BDF8;
    --banner-bg: rgba(251, 191, 36, 0.16);
    --banner-bd: #FBBF24;
    --banner-ink: #FDE68A;
    --flip-back-bg: #064E3B;
    --flip-back-bd: #4ADE80;
    --stamp-bg: rgba(15, 23, 42, 0.94);
    --photo-bg: #1E293B;
    --accent-a: #38BDF8;
    --accent-b: #2DD4BF;
  }"""
        paper_grain_html = ""
    else:
        theme_css = """
  :root {
    --canvas: #E6D7BC;
    --stage-bg: #E7D8BC;
    --slide-bg: #F8F1E3;
    --slide-border: rgba(139, 108, 66, 0.34);
    --card-bg: #FFFDF9;
    --card-border: rgba(139, 108, 66, 0.28);
    --ink: #1F1A14;
    --muted: #5F5344;
    --hud-bg: rgba(255, 253, 248, 0.94);
    --hud-border: rgba(139, 108, 66, 0.30);
    --cap-bg: rgba(31, 26, 20, 0.93);
    --cap-border: rgba(251, 191, 36, 0.52);
    --dot-color: rgba(110, 82, 42, 0.24);
    --grid-line: rgba(139, 108, 66, 0.055);
    --island-bg: rgba(255, 251, 242, 0.38);
    --island-lbl: rgba(105, 74, 34, 0.22);
    --ghost-ink: rgba(120, 82, 34, 0.08);
    --route-bg: rgba(120, 86, 40, 0.28);
    --route-fg: #D97706;
    --banner-bg: #FEF3C7;
    --banner-bd: #D97706;
    --banner-ink: #92400E;
    --flip-back-bg: #ECFDF5;
    --flip-back-bd: #15803D;
    --stamp-bg: rgba(255, 253, 249, 0.95);
    --photo-bg: #EFE6D5;
    --accent-a: #D97706;
    --accent-b: #0D7A6B;
  }"""
        paper_grain_html = """
  <svg id="paper-grain" width="1920" height="1080" viewBox="0 0 1920 1080">
    <filter id="pNoise">
      <feTurbulence type="fractalNoise" baseFrequency="0.75" numOctaves="2" seed="7"/>
      <feColorMatrix values="0 0 0 0 0.35  0 0 0 0 0.28  0 0 0 0 0.18  0 0 0 0.07 0"/>
    </filter>
    <rect width="1920" height="1080" filter="url(#pNoise)"/>
  </svg>"""

    ghost_side = "right:72px" if is_rtl else "left:72px"
    captions_fallback = plan.get("captions") or []
    route_end_t = slides[-1]["a"] if (slides[-1]["type"] == "finale_medal" and len(slides) > 1) else total_d

    extra_scripts = []
    if grid_src:
        extra_scripts.append(f'<script src="{esc(grid_src)}"></script>')
    if cues_src:
        extra_scripts.append(f'<script src="{esc(cues_src)}"></script>')

    # Embed compact JSON runtime configuration
    runtime_cfg = {
        "D": total_d,
        "routeEnd": max(1.0, route_end_t),
        "slides": placed,
        "overview": overview,
        "camMoves": all_cam,
        "anims": all_anims,
        "chaps": hud_chaps,
        "captions": captions_fallback,
        "sfx": all_sfx,
        "states": states,
    }

    html_doc = f"""<!doctype html>
<html lang="{esc(lang)}" dir="{esc(direction)}">
<head>
<meta charset="utf-8">
<title>{esc(plan.get("title", "Prezi Explainer Video"))}</title>
<style>
{font_face_css(rel_prefix=fonts_rel)}
{theme_css}

  * {{ box-sizing: border-box; margin: 0; padding: 0; }}
  html, body {{
    width: 1920px; height: 1080px; overflow: hidden;
    background: var(--canvas); color: var(--ink);
    font-family: 'Readex', system-ui, sans-serif;
    -webkit-font-smoothing: antialiased;
  }}

  #stage {{
    position: relative; width: 1920px; height: 1080px; overflow: hidden;
    background: var(--stage-bg);
  }}

  /* Giant Prezi Infinite World (transform-origin 0 0) */
  #world {{
    position: absolute; left: 0; top: 0; width: 1px; height: 1px;
    transform-origin: 0 0;
  }}
  #world-dots {{
    position: absolute; left: {vb_min_x - 800}px; top: {vb_min_y - 800}px;
    width: {vb_w + 1600}px; height: {vb_h + 1600}px;
    background-image: radial-gradient(var(--dot-color) 2.2px, transparent 2.4px);
    background-size: 56px 56px;
    pointer-events: none;
  }}
  .island {{
    position: absolute; border-radius: 90px;
    border: 6px dashed;
    background: var(--island-bg);
    pointer-events: none;
  }}
  .island-lbl {{
    position: absolute; top: 28px;
    font-family: 'Baloo', sans-serif; font-size: 88px; font-weight: 800;
    color: var(--island-lbl); white-space: nowrap;
  }}

  #route-svg {{
    position: absolute; left: {vb_min_x}px; top: {vb_min_y}px;
    width: {vb_w}px; height: {vb_h}px;
    overflow: visible; pointer-events: none;
  }}

  /* Every Slide is a 1920x1080 Panel on the World Canvas */
  .slide {{
    position: absolute; left: 0; top: 0; width: 1920px; height: 1080px;
    transform-origin: 0 0;
    border-radius: 44px; overflow: hidden;
    background: var(--slide-bg);
    border: 5px solid var(--slide-border);
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.16);
  }}
  .slide-grid {{
    position: absolute; inset: 0; pointer-events: none;
    background-image:
      linear-gradient(var(--grid-line) 1px, transparent 1px),
      linear-gradient(90deg, var(--grid-line) 1px, transparent 1px);
    background-size: 68px 68px;
  }}

  #paper-grain {{
    position: absolute; inset: 0; pointer-events: none; z-index: 35; opacity: 0.22;
    mix-blend-mode: multiply;
  }}

  /* Top Adventure HUD (Lens Layer — dims during Prezi travel) */
  #hud-top {{
    position: absolute; top: 26px; left: 54px; right: 54px; height: 56px;
    display: flex; align-items: center; justify-content: space-between; z-index: 40;
    pointer-events: none;
  }}
  .hud-pill {{
    display: inline-flex; align-items: center; gap: 12px;
    padding: 10px 24px; border-radius: 999px;
    background: var(--hud-bg);
    border: 2px solid var(--hud-border);
    box-shadow: 0 6px 14px rgba(0, 0, 0, 0.10);
    font-family: 'Baloo', sans-serif; font-size: 23px; font-weight: 700; color: var(--ink);
  }}
  .hud-dot {{ width: 13px; height: 13px; border-radius: 50%; background: var(--accent-b); }}
  #prog-track {{ width: 210px; height: 9px; border-radius: 999px; background: rgba(139,108,66,0.22); overflow: hidden; }}
  #prog-fill {{ height: 100%; width: 0%; border-radius: 999px; background: var(--accent-a); }}

  /* Bottom Safe Caption Bar */
  #cap-wrap {{
    position: absolute; bottom: 26px; left: 100px; right: 100px;
    display: flex; justify-content: center; z-index: 50; pointer-events: none;
  }}
  #cap-pill {{
    max-width: 1620px; padding: 13px 36px; border-radius: 22px;
    background: var(--cap-bg);
    border: 2px solid var(--cap-border);
    text-align: center; font-size: 29px; font-weight: 600; line-height: 1.46;
    color: #FFFDF8;
  }}

  /* Shared Components (all text >= 22px!) */
  .card {{
    background: var(--card-bg); border: 2.5px solid var(--card-border);
    border-radius: 28px; box-shadow: 0 8px 20px rgba(0, 0, 0, 0.10);
  }}
  .badge {{
    display: inline-flex; align-items: center; gap: 10px;
    padding: 8px 22px; border-radius: 999px;
    font-family: 'Baloo', sans-serif; font-size: 24px; font-weight: 700; color: #FFFDF9;
  }}
  .h-title {{ font-family: 'Baloo', sans-serif; font-weight: 800; line-height: 1.22; color: var(--ink); }}
  .mono {{ font-family: 'JBMono', monospace; font-variant-numeric: tabular-nums; direction: ltr; unicode-bidi: embed; }}
  .sec-head {{
    position: absolute; top: 94px; left: 72px; right: 72px;
    display: flex; align-items: center; justify-content: space-between;
  }}
  .ghost-h {{
    position: absolute; {ghost_side}; top: 142px;
    font-family: 'Baloo', sans-serif; font-size: 108px; font-weight: 800;
    color: var(--ghost-ink); pointer-events: none; white-space: nowrap;
  }}
  .stamp {{
    position: absolute; padding: 8px 22px; border-radius: 14px;
    border: 4px solid; font-family: 'Baloo', sans-serif; font-size: 26px; font-weight: 800;
    background: var(--stamp-bg); pointer-events: none;
    box-shadow: 0 6px 14px rgba(0,0,0,0.14);
  }}
  .bword {{
    display: inline-block; padding: 6px 24px 10px; border-radius: 18px;
    border: 4px solid; font-family: 'Baloo', sans-serif; font-weight: 800;
    box-shadow: 5px 6px 0 rgba(0,0,0,0.14);
  }}

  /* 1. COMPASS INTRO */
  .c1-compass-wrap {{
    position: absolute; top: 192px; width: 510px; height: 510px;
    display: flex; align-items: center; justify-content: center;
  }}
  .c1-copy {{ position: absolute; top: 210px; width: 1050px; }}
  .c1-stations {{
    position: absolute; left: 90px; right: 90px; top: 724px;
    display: flex; gap: 24px;
  }}
  .st-chip {{
    flex: 1; padding: 18px 22px; border-radius: 22px; background: var(--card-bg);
    border: 2.5px solid var(--card-border); display: flex; align-items: center; gap: 14px;
    font-family: 'Baloo', sans-serif; font-size: 26px; font-weight: 700; color: var(--ink);
  }}
  .st-num {{
    width: 44px; height: 44px; border-radius: 14px; color: #fff;
    display: flex; align-items: center; justify-content: center;
    font-size: 24px; font-weight: 800; flex: none;
  }}

  /* 2. CARDS ZOOM TOUR */
  .c2-key-banner {{
    position: absolute; top: 202px; left: 50%; transform: translateX(-50%);
    padding: 12px 36px; border-radius: 999px; background: var(--banner-bg); border: 2.5px solid var(--banner-bd);
    font-family: 'Baloo', sans-serif; font-size: 30px; font-weight: 800; color: var(--banner-ink);
    display: flex; align-items: center; gap: 14px; white-space: nowrap;
  }}
  .c2-grid {{
    position: absolute; left: 68px; right: 68px; height: 510px;
    display: grid; gap: 26px;
  }}
  .ev-card {{
    border-radius: 28px; background: var(--card-bg); padding: 16px; border: 3.5px solid;
    display: flex; flex-direction: column; justify-content: space-between; position: relative;
  }}
  .ev-photo-box {{ width: 100%; height: 210px; border-radius: 18px; overflow: hidden; border: 2px solid rgba(0,0,0,0.08); background: var(--photo-bg); }}
  .ev-photo {{ width: 100%; height: 100%; object-fit: cover; display: block; }}
  .ev-type {{ font-family: 'Baloo', sans-serif; font-size: 33px; font-weight: 800; text-align: center; margin-top: 8px; }}
  .ev-who {{ padding: 9px 14px; border-radius: 14px; text-align: center; font-size: 23px; font-weight: 700; }}
  .ev-ex {{ text-align: center; font-size: 22px; color: var(--muted); font-weight: 600; }}
  .c2-gold-alert {{
    position: absolute; top: 826px; left: 50%; transform: translateX(-50%);
    padding: 12px 34px; border-radius: 999px; color: #FFFFFF;
    font-family: 'Baloo', sans-serif; font-size: 27px; font-weight: 700; white-space: nowrap;
  }}

  /* 3. HIGHLIGHT EXTRACT */
  .c3-lenses {{ position: absolute; top: 222px; left: 88px; right: 88px; display: flex; gap: 32px; }}
  .lens-card {{
    flex: 1; padding: 24px 28px; border-radius: 26px; background: var(--card-bg); border: 3px solid;
    display: flex; align-items: center; gap: 20px;
  }}
  .lens-ic {{
    width: 82px; height: 82px; border-radius: 50%; flex: none;
    display: flex; align-items: center; justify-content: center;
    font-family: 'Baloo', sans-serif; font-size: 30px; font-weight: 800; color: #fff;
  }}
  .c3-demo {{
    position: absolute; top: 422px; left: 88px; right: 88px; height: 438px;
    padding: 32px 38px; display: flex; align-items: center; gap: 40px;
  }}
  .bardo-frame {{
    width: 440px; height: 354px; border-radius: 24px; overflow: hidden; flex: none;
    border: 5px solid var(--card-bg); position: relative; background: var(--photo-bg);
  }}
  .bardo-cap {{
    position: absolute; bottom: 0; left: 0; right: 0; padding: 10px 16px;
    background: rgba(15, 23, 42, 0.86); color: #FFFDF9;
    font-family: 'Baloo', sans-serif; font-size: 23px; text-align: center;
  }}
  .sentence-strip {{
    display: flex; flex-wrap: wrap; gap: 16px; align-items: center;
    font-family: 'Baloo', sans-serif; font-size: 40px; font-weight: 800; line-height: 1.5;
  }}
  .tok {{ padding: 8px 22px; border-radius: 18px; border: 2.5px solid transparent; position: relative; }}
  .ans-grid {{ margin-top: 28px; display: grid; gap: 18px; }}
  .ans-box {{ padding: 16px 18px; border-radius: 18px; border: 2.5px solid; text-align: center; color: var(--ink); }}

  /* 4. KASHIDA COMPARE (AAA 7-LAYER 3D JEWEL STAGE) */
  .c4-top-row {{ position: absolute; top: 232px; left: 72px; right: 72px; height: 296px; display: flex; gap: 32px; }}
  .c4-zaman-short {{ width: 590px; padding: 26px 32px; border-width: 3px; display: flex; align-items: center; gap: 24px; }}
  .c4-zamaan-stage {{
    flex: 1; border-radius: 28px; overflow: hidden; position: relative;
    background: #1C0712;
    border: 3px solid #FB7185;
  }}
  .ks-txt {{
    position: absolute; left: 0; right: 0; top: 72px; text-align: center;
    font-family: 'Baloo', sans-serif; font-weight: 800; font-size: 98px; line-height: 1.1;
    white-space: nowrap;
  }}
  .ks-face {{
    color: #FDE047;
    filter: drop-shadow(0 0 14px rgba(251, 146, 60, 0.45));
  }}
  .ks-def {{
    position: absolute; bottom: 18px; left: 34px; right: 34px; padding: 10px 22px; border-radius: 14px;
    background: rgba(255,255,255,0.10); border: 1.5px solid rgba(253,224,71,0.45);
    text-align: center; font-family: 'Baloo', sans-serif; font-size: 26px; font-weight: 800; color: #FEF08A;
  }}
  .c4-bottom-wipe {{
    position: absolute; top: 554px; left: 72px; right: 72px; height: 324px;
    padding: 22px 30px; display: flex; align-items: center; gap: 28px;
  }}
  .era-card {{
    flex: 1; height: 272px; border-radius: 22px; overflow: hidden; position: relative;
    border: 3px solid; display: flex; align-items: center; padding: 20px; gap: 22px;
  }}
  .era-img {{
    width: 262px; height: 222px; border-radius: 16px; object-fit: cover; flex: none;
    overflow: hidden; border: 3px solid var(--card-bg); background: var(--photo-bg);
  }}

  /* 5. TIMELINE TRAIN */
  .c5-dir-bar {{ position: absolute; top: 224px; left: 72px; right: 72px; display: flex; justify-content: space-between; align-items: center; }}
  .dir-pill {{ padding: 10px 26px; border-radius: 999px; font-family: 'Baloo', sans-serif; font-size: 26px; font-weight: 800; }}
  .c5-track-svg {{ position: absolute; inset: 0; pointer-events: none; }}
  .c5-train {{ position: absolute; top: 690px; width: 146px; height: 86px; z-index: 20; pointer-events: none; }}
  .ms-card {{
    position: absolute; top: 306px; height: 350px; padding: 16px;
    border-radius: 26px; background: var(--card-bg); border: 3.5px solid;
    display: flex; flex-direction: column; justify-content: space-between; align-items: center; text-align: center;
  }}
  .ms-year {{ padding: 6px 26px; border-radius: 999px; color: #fff; font-family: 'Baloo', sans-serif; font-size: 32px; font-weight: 800; }}
  .ms-media {{ width: 100%; height: 158px; border-radius: 16px; overflow: hidden; display: flex; align-items: center; justify-content: center; background: var(--photo-bg); border: 2px solid var(--card-border); }}
  .ms-media img {{ width: 100%; height: 100%; object-fit: cover; display: block; }}
  .ms-name {{ font-family: 'Baloo', sans-serif; font-size: 27px; font-weight: 800; color: var(--ink); line-height: 1.25; }}
  .ms-date {{ font-size: 22px; font-weight: 700; color: var(--muted); }}

  /* 6. 3D FLIP QUIZ */
  .c6-quiz-stage {{
    position: absolute; inset: 0; display: flex; align-items: center; justify-content: center;
    perspective: 1800px; padding-bottom: 40px;
  }}
  .flip-card {{ width: 1200px; height: 590px; position: relative; transform-style: preserve-3d; }}
  .flip-face {{
    position: absolute; inset: 0; backface-visibility: hidden; -webkit-backface-visibility: hidden;
    border-radius: 36px; padding: 44px 52px;
    display: flex; flex-direction: column; align-items: center; justify-content: space-between;
  }}
  .flip-front {{ background: var(--card-bg); border: 4px solid var(--accent-a); }}
  .flip-back {{ background: var(--flip-back-bg); border: 4px solid var(--flip-back-bd); transform: rotateY(180deg); }}
  .quiz-opts {{ display: flex; gap: 28px; width: 100%; justify-content: center; }}
  .q-opt {{ padding: 18px 48px; border-radius: 22px; border: 3px solid; font-family: 'Baloo', sans-serif; font-size: 38px; font-weight: 800; }}

  /* 7. FINALE MEDAL */
  .c7-finale {{
    position: absolute; inset: 0; display: flex; flex-direction: column;
    align-items: center; justify-content: center; padding-bottom: 64px;
  }}
  .finale-pill {{
    margin-top: 26px; padding: 12px 32px; border-radius: 999px;
    background: var(--card-bg); border: 2.5px solid var(--card-border);
    font-family: 'Baloo', sans-serif; font-size: 25px; color: var(--muted);
  }}
</style>
</head>
<body>
<div id="stage">
  <div id="world">
    <div id="world-dots"></div>
{chr(10).join(islands_html)}
    <svg id="route-svg" viewBox="{vb_min_x} {vb_min_y} {vb_w} {vb_h}">
      <path id="route-bg" d="" fill="none" stroke="var(--route-bg)" stroke-width="18" stroke-dasharray="32 24" stroke-linecap="round"/>
      <path id="route-fg" d="" fill="none" stroke="var(--route-fg)" stroke-width="20" stroke-linecap="round" pathLength="1" stroke-dasharray="1 1"/>
    </svg>
{"".join(all_sections)}
  </div>
{paper_grain_html}
  <div id="hud-top">
    <div class="hud-pill">
      <span class="hud-dot" id="hud-dot"></span>
      <span id="hud-chap">{esc(hud_chaps[0]["txt"] if hud_chaps else "")}</span>
    </div>
    <div class="hud-pill">
      <span style="color:var(--muted);font-size:22px">{esc(plan.get("hud_badge") or "")}</span>
      <div id="prog-track"><div id="prog-fill"></div></div>
      <span class="mono" id="hud-time" style="font-size:22px;color:var(--accent-b)">00:00</span>
    </div>
  </div>
  <div id="cap-wrap"><div id="cap-pill"></div></div>
</div>

<script src="{esc(motion_src)}"></script>
{chr(10).join(extra_scripts)}
<script>
(() => {{
  const CFG = {json.dumps(runtime_cfg, ensure_ascii=False)};
  const $ = id => document.getElementById(id);
  const clamp = M.clamp, lerp = M.lerp, inv = M.inv, hash = M.hash;
  const ss = (a, b, x) => {{ const u = clamp(inv(a, b, x)); return u * u * (3 - 2 * u); }};
  const quint = u => u < 0.5 ? 16 * u ** 5 : 1 - (-2 * u + 2) ** 5 / 2;
  const whip = u => 1 - (1 - clamp(u)) ** 4;

  const V = (window.__VOICE && window.__VOICE.lines && window.__VOICE.lines.length)
    ? window.__VOICE
    : {{ end: CFG.D, lines: CFG.captions || [] }};
  const D = (window.__VOICE && window.__VOICE.end) ? window.__VOICE.end : CFG.D;
  const KICKS = (window.GRID && window.GRID.hits && window.GRID.hits.kick) || [];

  const SQUIG_BASE = 'M 10 14 Q 40 2 70 14 T 130 14 T 190 14 T 250 14 T 310 14 T 370 14 T 430 14 T 490 14 T 550 14 T 610 14';
  const boil = (d, t, amp = 1.4) => {{
    const k = Math.floor(t * 12); let i = 0;
    return d.replace(/-?\\d+(\\.\\d+)?/g, n => (+n + (hash(i++, k) - 0.5) * 2 * amp).toFixed(1));
  }};

  const SLIDES = CFG.slides;
  SLIDES.forEach(s => {{
    $(s.id).style.transform = `translate(${{s.x}}px,${{s.y}}px) rotate(${{s.r}}deg) scale(${{s.k}}) translate(-960px,-540px)`;
  }});

  // Winding quadratic journey route connecting all slides
  (function buildRoute() {{
    if (!SLIDES.length) return;
    let d = `M ${{SLIDES[0].x}} ${{SLIDES[0].y}}`;
    for (let i = 1; i < SLIDES.length; i++) {{
      const p0 = SLIDES[i - 1], p1 = SLIDES[i];
      const mx = (p0.x + p1.x) / 2, my = (p0.y + p1.y) / 2 - (i % 2 ? 220 : -180);
      d += ` Q ${{mx.toFixed(0)}} ${{my.toFixed(0)}} ${{p1.x}} ${{p1.y}}`;
    }}
    $('route-bg').setAttribute('d', d);
    $('route-fg').setAttribute('d', d);
  }})();

  function localToWorld(s, lx, ly) {{
    const dx = (lx - 960) * s.k, dy = (ly - 540) * s.k;
    const rad = s.r * Math.PI / 180, c = Math.cos(rad), sn = Math.sin(rad);
    return {{ x: s.x + dx * c - dy * sn, y: s.y + dx * sn + dy * c }};
  }}
  function focusOn(slideIdx, lx = 960, ly = 540, extraZoom = 1.0) {{
    const s = SLIDES[slideIdx], pt = localToWorld(s, lx, ly);
    return {{ x: pt.x, y: pt.y, z: (1 / s.k) * extraZoom, r: s.r }};
  }}

  const OVERVIEW = CFG.overview;
  const CAM_MOVES = CFG.camMoves.map(m => ({{
    t0: m.t0,
    dur: m.dur,
    dip: m.dip || 0,
    whip: !!m.whip,
    pose: m.overview ? OVERVIEW : focusOn(m.slide, m.lx ?? 960, m.ly ?? 540, m.z ?? 1.0),
  }})).sort((a, b) => a.t0 - b.t0);

  function evalCam(t) {{
    let idx = 0;
    for (let i = 0; i < CAM_MOVES.length; i++) if (t >= CAM_MOVES[i].t0) idx = i;
    const m = CAM_MOVES[idx];
    const prev = idx > 0 ? CAM_MOVES[idx - 1].pose : m.pose;
    const u = clamp((t - m.t0) / m.dur);
    const e = m.whip ? whip(u) : quint(u);
    const x = lerp(prev.x, m.pose.x, e);
    const y = lerp(prev.y, m.pose.y, e);
    const r = lerp(prev.r, m.pose.r, e);
    const lz = lerp(Math.log(prev.z), Math.log(m.pose.z), e) - (m.dip || 0) * Math.sin(Math.PI * u);
    const travel = u > 0 && u < 1 ? Math.sin(Math.PI * u) : 0;
    let driftS = 1, driftR = 0;
    if (u >= 1 && !m.whip && m.pose !== OVERVIEW) {{
      const ht = Math.min(8, t - (m.t0 + m.dur));
      const sign = idx % 2 ? 1 : -1;
      driftS = 1 + 0.012 * Math.sin(ht * 0.4);
      driftR = sign * 0.35 * Math.sin(ht * 0.35);
    }}
    return {{ x, y, z: Math.exp(lz) * driftS, r: r + driftR, travel, isOverview: m.pose === OVERVIEW && u > 0.3 }};
  }}

  const ksOrb = (a0, a1) => {{
    let d = '';
    for (let i = 0; i <= 48; i++) {{
      const a = a0 + (a1 - a0) * i / 48;
      const x = 577 + Math.cos(a) * 430, y = 132 + Math.sin(a) * 74;
      d += (i ? 'L' : 'M') + x.toFixed(1) + ',' + y.toFixed(1);
    }}
    return d;
  }};

  const slideTime = (t, s) => {{
    if (t < s.a) return Math.min(s.b - 0.05, s.a + 1.8);
    if (t > s.b) return s.b - 0.05;
    return t;
  }};

  const fmtClock = s => `${{String(Math.floor(s / 60)).padStart(2, '0')}}:${{String(Math.floor(s % 60)).padStart(2, '0')}}`;
  window.__sfxpro = CFG.sfx;

  function seek(t) {{
    const pulse = M.pulse(t, KICKS, 0.20);
    const cam = evalCam(t);

    // 1. Prezi World Camera
    $('world').style.transform = `translate(960px,540px) rotate(${{(-cam.r).toFixed(3)}}deg) scale(${{cam.z.toFixed(5)}}) translate(${{(-cam.x).toFixed(2)}}px,${{(-cam.y).toFixed(2)}}px)`;
    $('route-fg').style.strokeDashoffset = (1 - clamp(t / CFG.routeEnd)).toFixed(4);

    // 2. Top HUD
    let ch = CFG.chaps[0] || {{ txt: '', dot: '#0D7A6B' }};
    for (const c of CFG.chaps) if (t >= c.t) ch = c;
    $('hud-chap').textContent = ch.txt;
    $('hud-dot').style.background = ch.dot;
    $('hud-time').textContent = fmtClock(t);
    $('prog-fill').style.width = `${{(clamp(t / D) * 100).toFixed(2)}}%`;
    $('hud-top').style.opacity = (cam.isOverview ? 0.22 : (1 - 0.72 * cam.travel)).toFixed(3);

    // 3. Bottom Safe Captions
    let line = null;
    for (const l of V.lines) {{
      if (t >= l.t - 0.12 && t <= l.t + l.dur + 0.30) {{ line = l; break; }}
    }}
    const cw = $('cap-wrap');
    if (line) {{
      const pIn = ss(line.t - 0.12, line.t + 0.08, t);
      const pOut = 1 - ss(line.t + line.dur + 0.10, line.t + line.dur + 0.30, t);
      cw.style.opacity = clamp(pIn * pOut).toFixed(3);
      cw.style.transform = `translateY(${{((1 - pIn) * 10).toFixed(1)}}px)`;
      $('cap-pill').textContent = line.text;
    }} else {{
      cw.style.opacity = '0';
      cw.style.transform = 'translateY(10px)';
    }}

    // 4. Evaluate EVERY slide deterministically (past slides stay finished, future slides show a teaser)
    for (let si = 0; si < CFG.anims.length; si++) {{
      const A = CFG.anims[si], sid = A.id, ts = slideTime(t, SLIDES[si]);

      if (A.type === 'compass_intro') {{
        const eComp = M.step(ts - (A.a + 0.15), 'slow');
        $(sid + '-compass').style.transform = `scale(${{lerp(0.86, 1 + pulse * 0.02, eComp).toFixed(4)}})`;
        $(sid + '-ring-b').style.strokeDashoffset = M.drawOn(ts, A.a + 0.25, 1.2);
        $(sid + '-ring-a').setAttribute('transform', `rotate(${{(ts * 10).toFixed(1)}} 160 160)`);
        const nd = lerp(-150, 18, M.step(ts - (A.a + 0.3), 'slow')) + Math.sin(ts * 2.2) * 8;
        $(sid + '-needle').setAttribute('transform', `translate(160,160) rotate(${{nd.toFixed(1)}})`);
        for (const w of A.words) {{
          const k = M.step(ts - w.t0, 'snappy');
          const wob = ts > w.t0 ? Math.exp(-(ts - w.t0) * 3.5) * Math.sin((ts - w.t0) * 14) * 5 : 0;
          $(w.id).style.opacity = clamp(0.18 + k * 1.4).toFixed(3);
          $(w.id).style.transform = `translateY(${{((1 - k) * -36).toFixed(1)}}px) rotate(${{(w.rot + wob).toFixed(1)}}deg)`;
        }}
        $(sid + '-squig').style.strokeDashoffset = M.drawOn(ts, A.a + 0.85, 0.8);
        $(sid + '-squig').setAttribute('d', boil(SQUIG_BASE, t, 1.4));
        for (const st of A.stations) {{
          const p = M.step(ts - st.t0, 'snappy');
          $(st.id).style.opacity = p.toFixed(3);
          $(st.id).style.transform = `translateY(${{((1 - p) * 32).toFixed(1)}}px)`;
        }}
      }}

      else if (A.type === 'cards_zoom_tour') {{
        for (const c of A.cards) {{
          const p = M.step(ts - c.t_card, 'smooth');
          $(c.id).style.opacity = clamp(0.24 + 0.76 * p).toFixed(3);
          $(c.id).style.transform = `translateY(${{((1 - p) * 30).toFixed(1)}}px) scale(${{lerp(0.94, 1, p).toFixed(4)}})`;
          if (c.stm) {{
            const sp = M.step(ts - c.t_stm, 'fast');
            $(c.stm).style.opacity = clamp(sp * 1.5).toFixed(3);
            $(c.stm).style.transform = `scale(${{lerp(2.2, 1, sp).toFixed(3)}}) rotate(${{c.rot}}deg)`;
          }}
        }}
        if (A.pill_id) {{
          const ga = M.step(ts - A.pill_t, 'snappy');
          $(A.pill_id).style.opacity = ga.toFixed(3);
          $(A.pill_id).style.transform = `translateX(-50%) scale(${{lerp(0.86, 1, ga).toFixed(4)}})`;
        }}
      }}

      else if (A.type === 'highlight_extract') {{
        for (const ln of A.lenses) {{
          const p = M.step(ts - ln.t0, 'snappy');
          $(ln.id).style.opacity = clamp(0.25 + 0.75 * p).toFixed(3);
          $(ln.id).style.transform = `translateY(${{((1 - p) * 24).toFixed(1)}}px)`;
        }}
        const dIn = M.step(ts - A.demo_t, 'smooth');
        $(sid + '-demo').style.opacity = clamp(0.35 + 0.65 * dIn).toFixed(3);
        $(sid + '-photo').style.transform = `rotate(${{lerp(-3.2, -1.2, dIn).toFixed(2)}}deg)`;
        for (const tk of A.tokens) {{
          const h = M.step(ts - tk.t0, 'snappy');
          $(tk.id).style.background = h > 0.3 ? tk.bg : 'transparent';
          $(tk.id).style.borderColor = h > 0.3 ? tk.bd : 'transparent';
        }}
        for (const ans of A.answers) {{
          const p = M.step(ts - ans.t0, 'snappy');
          $(ans.id).style.opacity = clamp(0.2 + 0.8 * p).toFixed(3);
          $(ans.id).style.transform = `scale(${{lerp(0.92, 1, p).toFixed(4)}})`;
        }}
      }}

      else if (A.type === 'kashida_compare') {{
        $(sid + '-hand').setAttribute('transform', `rotate(${{((ts - A.a) * 52).toFixed(1)}} 60 68)`);
        const k = M.step(ts - A.t_stretch, 'slow');
        const nTat = Math.max(0, Math.round(k * A.max_repeat));
        const bang = ts > A.t_hit;
        const word = A.prefix + A.stretch_char.repeat(nTat) + A.suffix + (bang ? A.bang : '');
        const kick = bang ? Math.exp(-(ts - A.t_hit) * 5.5) * 0.08 : 0;
        const layers = [sid+'-ks6', sid+'-ks5', sid+'-ks4', sid+'-ks3', sid+'-ks2', sid+'-ks1', sid+'-ksf'];
        layers.forEach((lid, i) => {{
          const el = $(lid);
          if (el.textContent !== word) el.textContent = word;
          const dz = i < 6 ? (6 - i) * 2.2 : 0;
          el.style.transform = `translate(${{(dz * 0.6).toFixed(1)}}px,${{dz.toFixed(1)}}px) scale(${{(1 + kick).toFixed(4)}})`;
        }});
        const dr = ss(A.t_stretch, A.t_stretch + 2.1, ts);
        const sp = (ts - A.t_stretch) * 0.45;
        const A0 = 0.05 + sp, A1 = A0 + Math.PI * 2 * dr;
        $(sid + '-ring-f').setAttribute('d', dr > 0.01 ? ksOrb(A0, Math.min(A1, A0 + Math.PI - 0.1)) : '');
        $(sid + '-ring-b').setAttribute('d', A1 > A0 + Math.PI - 0.1 ? ksOrb(A0 + Math.PI - 0.1, A1) : '');
        $(sid + '-head').setAttribute('cx', (577 + Math.cos(A1) * 430).toFixed(1));
        $(sid + '-head').setAttribute('cy', (132 + Math.sin(A1) * 74).toFixed(1));
        $(sid + '-head').setAttribute('opacity', dr > 0.02 && dr < 0.99 ? '1' : '0');
        const sk = clamp((ts - A.t_hit) / 0.65);
        $(sid + '-shock').setAttribute('r', (14 + 180 * sk).toFixed(1));
        $(sid + '-shock').setAttribute('opacity', bang && sk < 1 ? ((1 - sk) * 0.85).toFixed(3) : '0');
        const defIn = M.step(ts - A.t_def, 'smooth');
        $(sid + '-def').style.opacity = defIn.toFixed(3);
        $(sid + '-def').style.transform = `translateY(${{((1 - defIn) * 14).toFixed(1)}}px)`;
        if (A.has_compare) {{
          const p1 = M.step(ts - A.t_era1, 'smooth'), p2 = M.step(ts - A.t_era2, 'smooth');
          $(sid + '-era1').style.opacity = clamp(0.28 + 0.72 * p1).toFixed(3);
          $(sid + '-era2').style.opacity = clamp(0.28 + 0.72 * p2).toFixed(3);
          $(sid + '-era-arr').style.opacity = p2.toFixed(3);
        }}
      }}

      else if (A.type === 'timeline_train') {{
        $(sid + '-line').style.strokeDashoffset = M.drawOn(ts, A.draw_t, 3.2);
        $(sid + '-arrow').setAttribute('opacity', M.step(ts - (A.draw_t + 2.8), 'snappy').toFixed(3));
        const stops = A.stops;
        let tx = A.start_x;
        if (stops.length) {{
          tx = lerp(A.start_x, stops[0].cx - 73, M.step(ts - A.a - 0.8, 'slow'));
          for (let k = 1; k < stops.length; k++) {{
            if (ts >= stops[k].t0 - 0.3) {{
              tx = lerp(stops[k - 1].cx - 73, stops[k].cx - 73, M.step(ts - (stops[k].t0 - 0.3), 'slow'));
            }}
          }}
        }}
        $(sid + '-train').style.left = `${{tx.toFixed(1)}}px`;
        $(sid + '-train').style.transform = `translateY(${{(Math.sin(t * 10) * 2.2).toFixed(1)}}px)`;
        $(sid + '-puff').setAttribute('r', (6 + Math.sin(t * 7) * 2.2).toFixed(1));
        for (const st of stops) {{
          const p = M.step(ts - st.t0, 'smooth');
          $(st.id).style.opacity = clamp(0.18 + 0.82 * p).toFixed(3);
          $(st.id).style.transform = `translateY(${{((1 - p) * 38).toFixed(1)}}px) scale(${{lerp(0.93, 1, p).toFixed(4)}})`;
          $(st.nd).setAttribute('r', (p > 0.5 ? 18 : 11).toFixed(0));
        }}
      }}

      else if (A.type === 'flip_quiz') {{
        const qs = A.questions;
        let activeIdx = 0;
        for (let qi = 0; qi < qs.length; qi++) if (ts >= qs[qi].qa) activeIdx = qi;
        qs.forEach((q, qi) => {{
          const el = $(q.id);
          el.style.display = qi === activeIdx ? 'block' : 'none';
          const flipDeg = M.step(ts - q.flip, 'smooth') * 180;
          el.style.transform = `rotateY(${{flipDeg.toFixed(1)}}deg)`;
          $(q.cd).textContent = ts < q.cd0 + 1.0 ? '3' : (ts < q.cd0 + 2.0 ? '2' : (ts < q.cd0 + 3.0 ? '1' : q.qmark));
          const sp = M.step(ts - q.stm_t, 'fast');
          $(q.stm).style.opacity = clamp(sp * 1.5).toFixed(3);
          $(q.stm).style.transform = `scale(${{lerp(2.0, 1, sp).toFixed(3)}}) rotate(-8deg)`;
        }});
      }}

      else if (A.type === 'finale_medal') {{
        const fin = M.step(ts - A.land_t, 'slow');
        $(sid + '-medal').style.transform = `scale(${{lerp(0.75, 1 + pulse * 0.028, fin).toFixed(4)}}) rotate(${{(Math.sin(t * 2.4) * 3.5).toFixed(2)}}deg)`;
        for (const w of A.words) {{
          const k = M.step(ts - w.t0, 'snappy');
          $(w.id).style.transform = `translateY(${{((1 - k) * -36).toFixed(1)}}px) rotate(${{w.rot}}deg)`;
        }}
      }}
    }}
  }}

  M.film({{
    duration: D,
    width: 1920,
    height: 1080,
    loop: false,
    seek,
    cues: [],
    states: CFG.states,
  }});
}})();
</script>
</body>
</html>
"""
    return html_doc, all_sfx


def main() -> int:
    ap = argparse.ArgumentParser(description="Compile video_plan.json into a deterministic 1920x1080 Prezi-canvas HTML film + sfx_cues.json.")
    ap.add_argument("plan", help="Path to video_plan.json")
    ap.add_argument("--out", required=True, help="Output HTML path (e.g. film-prezi.html)")
    ap.add_argument("--cues-out", help="Optional output path for auto-generated sfx_cues.json")
    args = ap.parse_args()

    plan_path = Path(args.plan).resolve()
    if not plan_path.is_file():
        print(f"ERROR: video plan not found: {plan_path}", file=sys.stderr)
        return 1

    plan = json.loads(plan_path.read_text(encoding="utf-8"))
    if plan.get("kind") and plan.get("kind") != "video_plan":
        print(f"ERROR: expected kind='video_plan', got '{plan.get('kind')}'", file=sys.stderr)
        return 1

    out_path = Path(args.out).resolve()
    html_doc, sfx_cues = compile_video_plan(plan, plan_path, out_path)
    out_path.write_text(html_doc, encoding="utf-8")
    print(f"built {out_path} ({len(plan.get('slides', []))} slides, {plan.get('theme', 'storybook')} theme, {len(sfx_cues)} SFX cues)")

    if args.cues_out:
        cues_path = Path(args.cues_out).resolve()
        cues_path.parent.mkdir(parents=True, exist_ok=True)
        cues_path.write_text(json.dumps(sfx_cues, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        print(f"wrote {cues_path} ({len(sfx_cues)} cues)")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
