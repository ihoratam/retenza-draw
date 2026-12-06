#!/usr/bin/env bash
# Sets up a PostgreSQL database for the quiz on a fresh Ubuntu 22.04 / 24.04 server (for example a Hetzner Cloud server).
# Run it as root on that server. At the end it prints the DATABASE_URL to paste into Render.
set -euo pipefail

DB=quiz
DBUSER=quiz
PASS="$(openssl rand -hex 24)"

export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y postgresql postgresql-contrib ufw openssl curl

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

# firewall: SSH and the database port only
ufw allow OpenSSH
ufw allow 5432/tcp
ufw --force enable

# daily backup, the last 7 days are kept in /var/backups/quiz
mkdir -p /var/backups/quiz && chown postgres:postgres /var/backups/quiz
cat > /etc/cron.d/quiz-backup <<CRON
0 3 * * * postgres pg_dump $DB | gzip > /var/backups/quiz/quiz-\$(date +\%a).sql.gz
CRON

IP="$(curl -4 -fsS https://ifconfig.me || hostname -I | awk '{print $1}')"
echo
echo "=============================================================="
echo " Done. Paste this into Render as the DATABASE_URL variable:"
echo
echo "   postgresql://$DBUSER:$PASS@$IP:5432/$DB?sslmode=require"
echo
echo " Keep it secret: it is the password to your data."
echo "=============================================================="
