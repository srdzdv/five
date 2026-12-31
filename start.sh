#!/bin/zsh
# Start FIVE. Walking Arena: starts its MySQL instance if needed, then serves the page on http://localhost:8765
cd "$(dirname "$0")"
SOCK=/tmp/mysql-five.sock
if [[ ! -f .env || ! -d mysql-data/mysql ]]; then
  ./setup-db.sh
elif ! mysqladmin --socket=$SOCK ping --silent 2>/dev/null; then
  echo "Starting MySQL…"
  nohup mysqld_safe --defaults-file="$PWD/my.cnf" >/dev/null 2>&1 &
  for i in {1..30}; do mysqladmin --socket=$SOCK ping --silent 2>/dev/null && break; sleep 1; done
fi
[[ -d node_modules/firebase-admin ]] || npm install --silent
if curl -s -m 2 http://127.0.0.1:8765/api/health | grep -q '"ok":true'; then
  echo "FIVE arena is already running: opening http://localhost:8765"
  open -a "Google Chrome" "http://localhost:8765"
  exit 0
fi
(sleep 1.5; open -a "Google Chrome" "http://localhost:8765") &
exec node server.mjs
