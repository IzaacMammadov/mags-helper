# Puts what was made ready in the site's place, in one go. Run as root: straight after build.sh, or by
# deploy.sh.
#
#   WORK    where `ready` is         SITE    where the site is
#   OWNER   who the data belongs to  TAKE    take_data.py    ALL    --all, to take all the data sent

[ -d "$WORK/ready" ] || exit 0
cd "$SITE"
rm -rf site.new site.old
cp -r "$WORK/ready/site" site.new
chown -R root:root site.new
chmod -R u=rwX,go=rX site.new

# The data is the server's own to look after, and is settled by the user it belongs to.
as_owner=()
if [ -n "${OWNER:-}" ]; then
  install -d -o "$OWNER" -g "$OWNER" -m 0755 live held
  chown -R "$OWNER:$OWNER" live held
  chmod -R go=rX "$WORK/ready"
  as_owner=(runuser -u "$OWNER" --)
fi
"${as_owner[@]}" python3 -I "$TAKE" "$WORK/ready" "$SITE/live" "$SITE/held" ${ALL:+"$ALL"}

if [ -e site ]; then mv site site.old; fi
mv site.new site
if [ -f "$WORK/ready/published" ]; then cp "$WORK/ready/published" published; fi
rm -rf site.old "$WORK/ready"
echo "Published $(cat published 2>/dev/null || echo by hand)"
