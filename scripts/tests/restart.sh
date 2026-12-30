#!/bin/bash
# Exercise Docker restart policy with a harmless sleep process, no lab services.
set -euo pipefail
cd "$(dirname "$0")/../.."
id=$(docker run --detach --network none --memory 128m --pids-limit 32 \
  --restart unless-stopped --entrypoint sh -e SIGNAL_NAME=team1_web mongo:7.0 \
  -c 'mkdir -p /run/ctf-signals; while ! test -f /tmp/ready; do sleep 1; done; exec sh /tmp/entry.sh sleep 120')
trap 'docker rm -fv "$id" >/dev/null' EXIT
docker cp scripts/service_entry.sh "$id:/tmp/entry.sh"
docker exec "$id" touch /tmp/ready
sleep 3
docker exec "$id" sh -c 'echo test > /run/ctf-signals/team2_web'
sleep 2
test "$(docker inspect -f '{{.RestartCount}}' "$id")" = 0
docker exec "$id" sh -c 'echo test > /run/ctf-signals/team1_web'
sleep 5
test "$(docker inspect -f '{{.RestartCount}}:{{.State.Running}}' "$id")" = 1:true
echo "Service restarted once for its own marker only"
