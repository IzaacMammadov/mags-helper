# Fetches what is on GitHub and builds the site from it, ready to be published. Does nothing
# where that has been published already. Run each night on the server, by a user who can write
# to the working folder and nowhere else; what goes wrong here leaves the site as it is.
#
#   WORK    the working folder        REPO     where the code is
#   SITE    where the site is         THEME    the hash of the one script a page may run

cd "$WORK"
rm -rf ready
if [ ! -d code/.git ]; then git clone --quiet --depth 1 --branch main "$REPO" code; fi
cd code
git fetch --quiet --depth 1 origin main
git reset --quiet --hard FETCH_HEAD
git clean --quiet -ffdx -e node_modules
commit="$(git rev-parse HEAD)"
if [ "$(cat "$SITE/published" 2>/dev/null || true)" = "$commit" ]; then
  echo "Nothing new since $commit"
  exit 0
fi

echo "Building $commit"
cd frontend
npm ci --ignore-scripts --no-audit --no-fund --loglevel=error
npm run build
for file in index.html data/postcodes.bin; do
  [ -s "dist/$file" ] || { echo "$file was not built" >&2; exit 1; }
done
# Every file the page looks things up in is there, and is whole.
python3 -I - dist/data offences guidelines notes words limits areas figures bank_holidays stations <<'P'
import json, os, sys
folder, *names = sys.argv[1:]
for name in {f"{n}.json" for n in names} | {f for f in os.listdir(folder) if f.endswith(".json")}:
    try:
        with open(os.path.join(folder, name), encoding="utf-8") as f:
            whole = bool(json.load(f))
    except (OSError, ValueError):
        whole = False
    if not whole:
        sys.exit(f"{name} is missing, empty or not whole")
P
hash="$(python3 -I -c '
import base64, hashlib, re, sys
script, = re.findall(r"<script>(.*?)</script>", open(sys.argv[1], encoding="utf-8").read(), re.S)
print(base64.b64encode(hashlib.sha256(script.encode()).digest()).decode())' dist/index.html)"
if [ "$hash" != "$THEME" ]; then
  echo "The script in index.html is not the one the server allows: sha256-$hash" >&2
  exit 1
fi

if [ -n "$(find dist ../backend public/data ../CJS_Codes.csv -type l)" ]; then
  echo "There is a link to another file among what would be published" >&2
  exit 1
fi

rm -rf "$WORK/ready.new"
mkdir "$WORK/ready.new"
cp -r dist "$WORK/ready.new/site"
rm -r "$WORK/ready.new/site/data"
mkdir -p "$WORK/ready.new/live/frontend/public"
cp -r public/data "$WORK/ready.new/live/frontend/public/data"
cp -r ../backend "$WORK/ready.new/live/backend"
cp src/drivingRules.json "$WORK/ready.new/live/backend/driving_rules.json"
cp ../CJS_Codes.csv "$WORK/ready.new/live/"
echo "$commit" > "$WORK/ready.new/published"
mv "$WORK/ready.new" "$WORK/ready"
