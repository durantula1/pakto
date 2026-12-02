#!/usr/bin/env bash
# Fast gate before a PR: typecheck, lint, prettier check on changed files. No browser, no database.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

echo "== typecheck"; pnpm -s typecheck
echo "== lint"; pnpm -s lint

base="$(git merge-base HEAD origin/main 2>/dev/null || echo HEAD)"
files="$( { git diff --name-only --diff-filter=d "$base" -- . ':!pnpm-lock.yaml' ':!public' ':!video'; git ls-files -o --exclude-standard; } | sort -u | grep -E '\.(tsx?|mjs|json|md|css)$' || true)"
if [ -n "$files" ]; then
  echo "== prettier (changed files)"
  # shellcheck disable=SC2086
  pnpm -s exec prettier --check $files
fi
echo "OK"
