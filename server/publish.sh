# Puts what build.sh made ready in the site's place, in one go. Run as root, straight after it.

[ -d "$WORK/ready" ] || exit 0
cd "$SITE"
rm -rf site.new site.old
cp -r "$WORK/ready/site" site.new
chown -R root:root site.new
chmod -R u=rwX,go=rX site.new

# The server keeps its own offences and guidelines up to date, so those are left alone unless
# the code that reads them has changed, when the ones it came with are the ones it goes with.
if ! cmp -s "$WORK/ready/live/backend/main.py" live/backend/main.py ||
  ! cmp -s "$WORK/ready/live/backend/build_data.py" live/backend/build_data.py; then
  rm -rf live.new live.old
  cp -r "$WORK/ready/live" live.new
  chown -R "$OWNER" live.new
  if [ -e live ]; then mv live live.old; fi
  mv live.new live
  rm -rf live.old
fi

if [ -e site ]; then mv site site.old; fi
mv site.new site
cp "$WORK/ready/published" published
rm -rf site.old "$WORK/ready"
echo "Published $(cat published)"
