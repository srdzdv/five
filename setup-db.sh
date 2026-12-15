#!/bin/zsh
# One-time setup for FIVE. Walking Arena's own MySQL instance.
# It uses a private data folder (./mysql-data) on 127.0.0.1:3307, so it never touches
# any other MySQL data on this Mac (e.g. /opt/homebrew/var/mysql).
set -euo pipefail
cd "$(dirname "$0")"
HERE=$PWD
DATA=$HERE/mysql-data
SOCK=/tmp/mysql-five.sock
PORT=3307

cat > my.cnf <<EOF
[mysqld]
datadir=$DATA
port=$PORT
bind-address=127.0.0.1
socket=$SOCK
mysqlx=OFF
pid-file=$DATA/five.pid
log-error=$DATA/five.err

[client]
socket=$SOCK
port=$PORT
EOF

if [[ ! -d $DATA/mysql ]]; then
  echo "Initializing MySQL data folder…"
  mysqld --defaults-file=$HERE/my.cnf --initialize-insecure
fi

if ! mysqladmin --socket=$SOCK ping --silent 2>/dev/null; then
  echo "Starting MySQL on 127.0.0.1:$PORT…"
  nohup mysqld_safe --defaults-file=$HERE/my.cnf >/dev/null 2>&1 &
  for i in {1..30}; do mysqladmin --socket=$SOCK ping --silent 2>/dev/null && break; sleep 1; done
fi

umask 077
if [[ ! -f .env ]]; then
  cat > .env <<EOF
PORT=8765
DB_HOST=127.0.0.1
DB_PORT=$PORT
DB_SOCKET=$SOCK
DB_NAME=five_arena
DB_USER=five
DB_PASS=$(openssl rand -hex 16)
DB_ROOT_PASS=$(openssl rand -hex 16)
EOF
fi
DB_PASS=$(grep '^DB_PASS=' .env | cut -d= -f2-)
ROOT_PASS=$(grep '^DB_ROOT_PASS=' .env | cut -d= -f2-)

# root has no password right after --initialize-insecure; lock it down the first time
if mysql --socket=$SOCK -u root -e 'SELECT 1' >/dev/null 2>&1; then
  mysql --socket=$SOCK -u root -e "ALTER USER 'root'@'localhost' IDENTIFIED BY '$ROOT_PASS';"
fi

mysql --socket=$SOCK -u root -p"$ROOT_PASS" 2>/dev/null <<SQL
CREATE DATABASE IF NOT EXISTS five_arena CHARACTER SET utf8mb4;
CREATE USER IF NOT EXISTS 'five'@'localhost' IDENTIFIED BY '$DB_PASS';
CREATE USER IF NOT EXISTS 'five'@'127.0.0.1' IDENTIFIED BY '$DB_PASS';
GRANT ALL PRIVILEGES ON five_arena.* TO 'five'@'localhost';
GRANT ALL PRIVILEGES ON five_arena.* TO 'five'@'127.0.0.1';
FLUSH PRIVILEGES;
SQL
echo "MySQL is ready: database five_arena on 127.0.0.1:$PORT (credentials in .env)"
