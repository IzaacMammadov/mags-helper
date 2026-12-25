# How one of the server's own jobs ended, and the last of what it said, left for the morning's email.
# systemd runs it once the job is over, however it went (ExecStopPost), so it is still there to be read
# after the server has restarted.
#
#   note.sh site      NOTES    where it is left

journalctl --no-pager --output=cat "_SYSTEMD_INVOCATION_ID=$INVOCATION_ID" | tail -n 12 |
  jq -Rn --arg result "$SERVICE_RESULT" --argjson at "$(date +%s)" \
    '{at: $at, result: $result, said: [inputs | select(. != "")]}' > "$NOTES/$1.json.tmp"
mv "$NOTES/$1.json.tmp" "$NOTES/$1.json"
