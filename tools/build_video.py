#!/usr/bin/env python3
"""Retired: the older Prezi-canvas film compiler (video_plan.json -> film.html).

Every block it drew now exists as a film look or effect (film/effects/, `python3 slk.py card effects`), and the
lesson film is made by `python3 slk.py make subjects/<subject>/<unit>` (or `python3 slk.py film film-script.json`)
and checked by `python3 slk.py film-check`. An MP4: skills/explainer-video/SKILL.md. Contract: docs/ARCHITECTURE.md.
"""
import sys

NOTICE = ("tools/build_video.py is retired: films are made by `python3 slk.py make subjects/<subject>/<unit>` "
          "(or `python3 slk.py film film-script.json`) with the looks and effects of film/ "
          "(`python3 slk.py card effects`); an MP4: skills/explainer-video/SKILL.md.")

if __name__ == "__main__":
    sys.stderr.write(NOTICE + "\n")
    sys.exit(2)
