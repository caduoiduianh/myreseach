#!/bin/bash
# Requires a Linux Node 24 executable, a completed Next build and Docker.
set -euo pipefail
cd "$(dirname "$0")/../.."
bin=$(readlink -f "${NODE_BIN:-$(command -v node)}")
test "$(basename "$bin")" = node
tar cf - -C "$PWD/scripts/tests" access.sh access.mjs -C "$(dirname "$bin")" node \
    -C "$PWD/core_services/ctf-platform" .next/standalone node_modules/bcryptjs setup-database.js |
  docker run --rm -i --network none --cpus 2 --memory 2g --pids-limit 240 --entrypoint sh mongo:7.0 \
    -c 'mkdir /tmp/fixture && cd /tmp/fixture && tar xf - && sh access.sh'
