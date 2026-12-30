#!/usr/bin/env bash
# All files and the Compose project belong to a disposable, disconnected fixture.
set -euo pipefail
cd "$(dirname "$0")/../.."
work=$(mktemp -d)
mkdir -p "$work"/{output,lab/{scripts,secrets,vpn_data,team_data}}
cp scripts/backup.sh "$work/lab/scripts/"
cd "$work/lab"
export COMPOSE_PROJECT_NAME=backup$(basename "$work" | tr -dc a-z0-9)
trap 'docker compose down --volumes >/dev/null; rm -rf -- "$work"' EXIT
echo 'fixture' >team_data/patch
touch .env
cat >docker-compose.yml <<'YAML'
services:
  ctf_mongo:
    image: mongo:7.0
    network_mode: none
    environment:
      MONGO_APP_PASSWORD: ${TEST_DB_PASSWORD:?}
YAML
cat >docker-compose-wg.yml <<'YAML'
services:
  ctf_vpn:
    image: mongo:7.0
    network_mode: none
YAML
export TEST_DB_PASSWORD=$(cat /proc/sys/kernel/random/uuid)
docker compose up -d --pull never ctf_mongo
mongo() { docker compose exec -T ctf_mongo mongosh --quiet --eval "$1"; }
for attempt in {1..30}; do
    if mongo 'db.runCommand({ping:1})' >/dev/null 2>&1; then break; fi
    sleep 1
done
mongo '
const lab=db.getSiblingDB("ctf-platform")
lab.createUser({user:"ctf_app",pwd:process.env.MONGO_APP_PASSWORD,roles:["readWrite"]})
lab.matches.insertOne({_id:"current",phase:"running"})
lab.sessions.insertOne({test:true})
lab.scoreEvents.insertOne({points:660})
'
if bash scripts/backup.sh ../output; then exit 1; fi
mongo 'db.getSiblingDB("ctf-platform").matches.updateOne({},{$set:{phase:"paused"}})'
bash scripts/backup.sh ../output
archive=$(realpath ../output/ctf-*)
(cd "$archive" && sha256sum -c SHA256SUMS)
test "$(tar -xOf "$archive/files.tar.gz" team_data/patch)" = fixture
docker compose exec -T ctf_mongo mongorestore --archive --gzip --stopOnError \
  --nsFrom='ctf-platform.*' --nsTo='restored.*' < "$archive/db.gz"
mongo '
const lab=db.getSiblingDB("restored")
if(lab.sessions.countDocuments() || lab.matches.findOne().phase!=="paused" || lab.scoreEvents.findOne().points!==660) quit(1)
'
