#!/usr/bin/env bash
# A cold backup. Leave only the database running, with the match paused or ended.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
root=$(pwd -P)
target=$(realpath -e "${1:?Provide an existing secure directory outside this checkout}")
[[ -d $target && $target != "$root" && $target != "$root/"* ]] || exit 1
for path in .env secrets team_data vpn_data; do
    [[ -e $path && ! -L $path ]] || { echo "Check $path" >&2; exit 1; }
done
active=$(docker compose --profile game_logic ps --services --status running)
vpn=$(docker compose -f docker-compose-wg.yml ps --services --status running ctf_vpn)
if [[ $active != ctf_mongo || -n $vpn ]]; then
    echo "Stop all writers and VPN. Leave only ctf_mongo running." >&2
    exit 1
fi
docker compose exec -T ctf_mongo mongosh --quiet --nodb --eval '
const db = connect("mongodb://ctf_app:"+process.env.MONGO_APP_PASSWORD+"@127.0.0.1/ctf-platform")
const match = db.matches.findOne({_id:"current"})
if (!match || !["paused","ended"].includes(match.phase)) quit(1)
'
out=$(mktemp -d "$target/ctf-XXXXXXXX")
docker compose exec -T ctf_mongo sh -ec '
    exec mongodump --db=ctf-platform --username=ctf_app --password="$MONGO_APP_PASSWORD" \
        --authenticationDatabase=ctf-platform --archive --gzip --excludeCollection=sessions
' >"$out/db.gz"
test -s "$out/db.gz"
tar -czf "$out/files.tar.gz" -- .env secrets team_data vpn_data
(cd "$out" && sha256sum db.gz files.tar.gz > SHA256SUMS && sha256sum -c SHA256SUMS)
echo "Protected backup folder: $out"
