#!/usr/bin/env bash
# Sets up a PostgreSQL database for the quiz on a fresh Ubuntu 22.04 / 24.04 server (for example a Hetzner Cloud server).
# Run it as root on that server. At the end it prints the DATABASE_URL to paste into Render.
set -euo pipefail

DB=quiz
DBUSER=quiz
PASS="$(openssl rand -hex 24)"

# do not touch a server that already hosts something
if systemctl is-active --quiet postgresql 2>/dev/null; then
  echo "PostgreSQL is already running on this server. This script changes its network settings and restarts it."
  read -r -p "Continue anyway? [y/N] " ANSWER
  [ "$ANSWER" = "y" ] || { echo "Stopped. Nothing was changed."; exit 1; }
fi
# something else (for example a Docker container) already uses the database port: stop, do not fight over it
if ! systemctl is-active --quiet postgresql 2>/dev/null && ss -ltn 2>/dev/null | grep -qE ':5432\s'; then
  echo "Port 5432 is already used by another program on this server. Nothing was changed."
  exit 1
fi
if ss -ltn 2>/dev/null | grep -qE ':(80|443)\s'; then
  echo "Note: a web server is already listening on this machine. It will not be touched."
fi

export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y postgresql postgresql-contrib openssl curl

PGVER="$(ls /etc/postgresql | sort -V | tail -n 1)"
CONF="/etc/postgresql/$PGVER/main"

# listen on the network (Ubuntu's PostgreSQL already has TLS turned on with a self-signed certificate)
sed -i "s/^#\?listen_addresses.*/listen_addresses = '*'/" "$CONF/postgresql.conf"
grep -q "^ssl = on" "$CONF/postgresql.conf" || echo "ssl = on" >> "$CONF/postgresql.conf"

# remote logins only through TLS and only for this user and database
grep -q "hostssl $DB $DBUSER" "$CONF/pg_hba.conf" || echo "hostssl $DB $DBUSER 0.0.0.0/0 scram-sha-256" >> "$CONF/pg_hba.conf"

systemctl restart postgresql

# user + database (safe to run again: it just sets a new password)
sudo -u postgres psql -v ON_ERROR_STOP=1 <<SQL
DO \$\$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = '$DBUSER') THEN
    CREATE ROLE $DBUSER LOGIN PASSWORD '$PASS';
  ELSE
    ALTER ROLE $DBUSER PASSWORD '$PASS';
  END IF;
END
\$\$;
SQL
sudo -u postgres psql -tAc "SELECT 1 FROM pg_database WHERE datname = '$DB'" | grep -q 1 || sudo -u postgres createdb -O "$DBUSER" "$DB"

# firewall: we do not switch it on (that could cut off other services). If ufw is already active, just open the database port.
if command -v ufw >/dev/null 2>&1 && ufw status | grep -q "Status: active"; then
  ufw allow "$(sudo -u postgres psql -tAc 'SHOW port' | tr -d '[:space:]')/tcp"
fi

# daily backup, the last 7 days are kept in /var/backups/quiz
mkdir -p /var/backups/quiz && chown postgres:postgres /var/backups/quiz
cat > /etc/cron.d/quiz-backup <<CRON
0 3 * * * postgres pg_dump $DB | gzip > /var/backups/quiz/quiz-\$(date +\%a).sql.gz
CRON

IP="$(curl -4 -fsS https://ifconfig.me || hostname -I | awk '{print $1}')"
PGPORT="$(sudo -u postgres psql -tAc "SHOW port" | tr -d '[:space:]')"
echo
echo "=============================================================="
echo " Done. Paste this into Render as the DATABASE_URL variable:"
echo
echo "   postgresql://$DBUSER:$PASS@$IP:$PGPORT/$DB?sslmode=require"
echo
echo " Keep it secret: it is the password to your data."
echo "=============================================================="
