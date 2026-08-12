#!/bin/bash
# Double-click this file to open PDF Combiner on a Mac.
# The first time, right-click it and choose Open so macOS lets it run.

cd "$(dirname "$0")" || exit 1

PY=""
for candidate in python3 python; do
  if command -v "$candidate" >/dev/null 2>&1; then PY="$candidate"; break; fi
done

if [ -z "$PY" ]; then
  echo "Python 3 is not installed."
  echo "Install it from https://www.python.org/downloads/macos/ and try again."
  read -r -p "Press return to close."
  exit 1
fi

"$PY" -m pip install --quiet --disable-pip-version-check pypdf >/dev/null 2>&1

exec "$PY" "$(dirname "$0")/pdf_combiner.py"
