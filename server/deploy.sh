#!/usr/bin/env bash
# Puts the site as it is in this folder on the server, for everyone.
#
#   server/deploy.sh
#
# The new pages are sent beside the old ones and take their place in one go. The server keeps its own
# data up to date, so what is sent of it is only used where it was changed here (take_data.py), or all
# of it with --data.
set -euo pipefail

HOST="${HOST:-root@magshelper.co.uk}"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SITE=/srv/magshelper

if [ -z "${IN_NIX_SHELL:-}" ] && command -v nix-shell >/dev/null; then
  exec nix-shell "$ROOT/shell.nix" --run "$(printf '%q ' "${BASH_SOURCE[0]}" "$@")"
fi

(cd "$ROOT/frontend" && npm run build)

# The browser is told which script in the page may run, by its hash. A changed one would not.
hash="$(python3 -I - "$ROOT/frontend/dist/index.html" <<'P'
import base64, hashlib, re, sys
script, = re.findall(r"<script>(.*?)</script>", open(sys.argv[1], encoding="utf-8").read(), re.S)
print(base64.b64encode(hashlib.sha256(script.encode()).digest()).decode())
P
)"
grep -qF "\"$hash\"" "$ROOT/server/configuration.nix" || {
  echo "The script in index.html has changed: make theme \"$hash\" in server/configuration.nix first." >&2
  exit 1
}

# Laid out as build.sh leaves it, and put in place by the same script. Not marked as published, so the
# server still publishes the next thing it finds on GitHub.
rsync -rlt --delete --mkpath --exclude /data "$ROOT/frontend/dist/" "$HOST:$SITE/ready/site/"
rsync -rt --delete --mkpath --exclude /postcodes --exclude /pages --exclude /reports --exclude __pycache__ \
  --exclude '/law_now.json' --exclude '/law_told.json' --exclude '/figures_waiting.json' "$ROOT/backend/" "$HOST:$SITE/ready/live/backend/"
rsync -t "$ROOT/frontend/src/drivingRules.json" "$HOST:$SITE/ready/live/backend/driving_rules.json"
rsync -t "$ROOT/CJS_Codes.csv" "$HOST:$SITE/ready/live/"
rsync -rt --delete --mkpath "$ROOT/frontend/public/data/" "$HOST:$SITE/ready/live/frontend/public/data/"
all=(); [ "${1:-}" = --data ] && all=(ALL=--all)
ssh "$HOST" "${all[@]}" magshelper-publish
echo "https://magshelper.co.uk is now what is here."
