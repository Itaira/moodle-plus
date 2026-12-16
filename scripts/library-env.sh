#!/bin/sh
# Stores the library login as sensitive Vercel production variables (docs/library.md).
# Reads LIBRARY_USER and LIBRARY_PASSWORD from .env.library, creates LIBRARY_CRON_SECRET there if it is missing,
# and pipes each value to `vercel env add` (nothing is printed). Run from the project folder: sh scripts/library-env.sh
set -e
cd "$(dirname "$0")/.."
[ -f .env.library ] || { echo "Missing .env.library (LIBRARY_USER=..., LIBRARY_PASSWORD=...)"; exit 1; }
grep -q '^LIBRARY_CRON_SECRET=' .env.library || printf 'LIBRARY_CRON_SECRET=%s\n' "$(openssl rand -hex 32)" >> .env.library
chmod 600 .env.library
for k in LIBRARY_USER LIBRARY_PASSWORD LIBRARY_CRON_SECRET; do
  v=$(grep -E "^$k=" .env.library | head -1 | cut -d= -f2-)
  [ -n "$v" ] || { echo "$k is empty in .env.library"; exit 1; }
  printf '%s' "$v" | vercel env add "$k" production --sensitive --force >/dev/null
  echo "saved $k"
done
echo "Done. Now deploy: vercel deploy --prod"
