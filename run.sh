#!/usr/bin/env bash
# Start MagsHelper. Ctrl+C stops it.
#
# The page looks everything up in files kept with it, so there is no server for it to ask.
# The offences and guidelines among them are brought up to date from gov.uk and the Sentencing
# Council's website, in the background, where that was last done more than 12 hours ago.
set -euo pipefail

# On NixOS, Node.js and the Python packages come from shell.nix: start again inside it.
if [ -z "${IN_NIX_SHELL:-}" ] && command -v nix-shell >/dev/null; then
  exec nix-shell "$(dirname "${BASH_SOURCE[0]}")/shell.nix" --run "$(printf '%q' "${BASH_SOURCE[0]}")"
fi

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

python3 "$ROOT/backend/build_data.py" --if-older 12 &

echo "Open http://localhost:5173 in your browser. Press Ctrl+C to stop."
cd "$ROOT/frontend"
npm run dev
