#!/usr/bin/env bash
# Runs every runnable example in knowledge/*/examples and reports which passed.
cd "$(dirname "$0")/.." || exit 1
status=0
for f in knowledge/*/examples/*.mjs; do
  echo "=== $f"
  if node "$f"; then :; else status=1; echo "FAILED: $f"; fi
done
exit $status
