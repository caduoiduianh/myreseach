#!/bin/sh
# PID 1. A new marker ends only this container. Docker restarts it with the
# original image command, including any compilation step.
set -eu
marker="/run/ctf-signals/${SIGNAL_NAME:?missing service identity}"
read_marker() {
  current=""
  if [ -f "$marker" ]; then
    IFS= read -r current < "$marker" || current=""
  fi
}
read_marker
initial=$current
"$@" &
child=$!
trap 'kill -TERM "$child" 2>/dev/null || true; exit 0' TERM INT
while kill -0 "$child" 2>/dev/null; do
  sleep 1
  read_marker
  if [ -n "$current" ] && [ "$current" != "$initial" ]; then
    kill -TERM "$child" 2>/dev/null || true
    exit 0
  fi
done
wait "$child"
