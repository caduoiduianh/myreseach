#!/bin/sh
# Run in a new, network-disabled mongo:7.0 container only.
set -eu
test -e /.dockerenv
cd /tmp/fixture
mkdir -p /app
mkdir db /app/signals /app/templates
echo fixture > /app/templates/app.py
export TEST_PW=$(cat /proc/sys/kernel/random/uuid)
export ADMIN_PASSWORD_HASH=$(./node -e 'console.log(require("./node_modules/bcryptjs").hashSync(process.env.TEST_PW,12))')
export MONGO_APP_PASSWORD=$(./node -e 'console.log(require("crypto").randomBytes(24).toString("hex"))')
export MONGODB_URI="mongodb://ctf_app:$MONGO_APP_PASSWORD@127.0.0.1:27017/ctf-platform?authSource=ctf-platform"
export ADMIN_SECRET_KEY=$(cat /proc/sys/kernel/random/uuid)
export NUM_TEAMS=2 HOSTNAME=127.0.0.1 NODE_ENV=production
mongod --fork --dbpath "$PWD/db" --bind_ip 127.0.0.1 --logpath /tmp/mongod.log >/dev/null
mongosh --quiet --file setup-database.js
mongod --shutdown --dbpath "$PWD/db" >/dev/null
mongod --auth --fork --dbpath "$PWD/db" --bind_ip 127.0.0.1 --logpath /tmp/mongod.log >/dev/null
chown 1001:1001 /app/signals
setpriv --reuid=1001 --regid=1001 --clear-groups ./node .next/standalone/server.js >/tmp/app.log 2>&1 &
sleep 3
./node access.mjs
