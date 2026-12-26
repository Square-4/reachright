#!/bin/sh
# Restarts only this project's local server.
pid=$(netstat -ano | awk '/:5178 .*LISTENING/{print $5; exit}')
[ -n "$pid" ] && taskkill //F //PID "$pid" >/dev/null
PORT=5178 nohup node scripts/dev.js "$@" > "$TEMP/reachright-dev.log" 2>&1 &
for i in 1 2 3 4 5 6 7 8 9 10 11 12; do curl -s -m 2 -o /dev/null http://localhost:5178/ && echo up && exit 0; sleep 1; done; echo not up
