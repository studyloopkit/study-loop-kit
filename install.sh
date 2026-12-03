#!/usr/bin/env bash
# Install the Study Loop Kit skills for Claude Code (~/.claude/skills), Codex, Cursor and other agents
# (~/.agents/skills) and Antigravity (~/.gemini/config/skills). Thin wrapper: the work is done by
# `python3 slk.py install`, which also runs on Windows. Options: --dry-run, --project <dir>, --copy, --uninstall,
# --only claude,agents,antigravity,cursor, -h.
# The app itself needs no install: open app/index.html.
set -euo pipefail
KIT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PY="$(command -v python3 || command -v python || true)"
if [[ -z "${PY}" ]]; then
  echo "[error] Python 3.9+ is needed for the installer (the app itself needs nothing: open app/index.html)." >&2
  exit 1
fi
exec "${PY}" "${KIT_ROOT}/slk.py" install "$@"
