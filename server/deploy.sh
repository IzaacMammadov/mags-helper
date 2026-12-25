#!/usr/bin/env bash
# Puts the site as it is in this folder on the server, for everyone.
#
#   server/deploy.sh
#
# The new pages are sent beside the old ones and take their place in one go. The offences and
# guidelines are only sent the first time, or with --data: the server keeps its own up to date.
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

rsync -rlt --delete --exclude /data "$ROOT/frontend/dist/" "$HOST:$SITE/site.new/"
rsync -rt --mkpath --include '/main.py' --include '/build_data.py' --exclude '*' "$ROOT/backend/" "$HOST:$SITE/live/backend/"
new=(--ignore-existing); [ "${1:-}" = --data ] && new=()
rsync -rt --mkpath "${new[@]}" --include '/*.json' --exclude '*' "$ROOT/backend/" "$HOST:$SITE/live/backend/"
rsync -t "${new[@]}" "$ROOT/CJS_Codes.csv" "$HOST:$SITE/live/"
rsync -rt --mkpath "${new[@]}" "$ROOT/frontend/public/data/" "$HOST:$SITE/live/frontend/public/data/"
ssh "$HOST" "cd $SITE && chown -R magshelper:magshelper live && rm -rf site.old && { [ ! -d site ] || mv site site.old; } && mv site.new site"
echo "https://magshelper.co.uk is now what is here."
