#!/usr/bin/env bash
# Check the optional tools for the Study Loop Kit (Python, numpy, Pillow, Chrome, Node, playwright-core, ffmpeg,
# fonts, voice key). Thin wrapper: the work is done by `python3 slk.py install --check`, which also runs on Windows.
# Options: --strict (exit 1 when an optional tool is missing), -h.
# The app itself needs none of these: open app/index.html.
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
KIT_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
PY="$(command -v python3 || command -v python || true)"
if [[ -z "${PY}" ]]; then
  echo "  [MISS] python3          Not found - install Python 3.9+ (the app itself needs nothing: open app/index.html)" >&2
  exit 1
fi
exec "${PY}" "${KIT_ROOT}/slk.py" install --check "$@"
