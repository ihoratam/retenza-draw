#!/usr/bin/env bash
# Starts a SEPARATE PostgreSQL container ("quiz-db") for the quiz on a server that already has Docker.
# It does not touch any existing container, port 5432, the web server or the firewall.
# Run as root. At the end it prints the DATABASE_URL to paste into Render.
set -euo pipefail

NAME=quiz-db
PORT=5433
DIR=/opt/quiz-db
IMAGE=postgres:16-alpine

command -v docker >/dev/null || { echo "Docker is not installed on this server. Nothing was changed."; exit 1; }
if docker ps -a --format '{{.Names}}' | grep -qx "$NAME"; then echo "A container named $NAME already exists. Nothing was changed."; exit 1; fi
if ss -ltn | grep -qE ":$PORT\s"; then echo "Port $PORT is already in use. Nothing was changed."; exit 1; fi

PASS="$(openssl rand -hex 24)"
mkdir -p "$DIR"

# TLS certificate (self-signed) so that the connection over the internet is encrypted
openssl req -x509 -newkey rsa:2048 -nodes -days 3650 -subj "/CN=quiz-db" \
  -keyout "$DIR/server.key" -out "$DIR/server.crt" 2>/dev/null
# the postgres user inside the alpine image has id 70
chown 70:70 "$DIR/server.key" "$DIR/server.crt"
chmod 600 "$DIR/server.key"

# remote logins only through TLS; the local socket inside the container stays open for admin tasks
cat > "$DIR/pg_hba.conf" <<'HBA'
local all all trust
hostssl all all 0.0.0.0/0 scram-sha-256
hostssl all all ::/0 scram-sha-256
HBA
chown 70:70 "$DIR/pg_hba.conf"

docker run -d --name "$NAME" --restart unless-stopped \
  -e POSTGRES_USER=quiz -e POSTGRES_PASSWORD="$PASS" -e POSTGRES_DB=quiz \
  -v quiz-db-data:/var/lib/postgresql/data \
  -v "$DIR":/certs:ro \
  -p "$PORT":5432 \
  "$IMAGE" \
  -c ssl=on -c ssl_cert_file=/certs/server.crt -c ssl_key_file=/certs/server.key \
  -c hba_file=/certs/pg_hba.conf >/dev/null

echo "Waiting for the database to start..."
for _ in $(seq 1 40); do
  docker exec "$NAME" pg_isready -h 127.0.0.1 -U quiz -d quiz >/dev/null 2>&1 && break
  sleep 1
done
docker exec "$NAME" pg_isready -h 127.0.0.1 -U quiz -d quiz >/dev/null 2>&1 || { echo "The database did not start. Look at: docker logs $NAME"; exit 1; }

# daily backup, the last 7 days are kept in /var/backups/quiz
mkdir -p /var/backups/quiz
cat > /etc/cron.d/quiz-backup <<CRON
0 3 * * * root docker exec $NAME pg_dump -U quiz quiz | gzip > /var/backups/quiz/quiz-\$(date +\%a).sql.gz
CRON

IP="$(ip -4 route get 1.1.1.1 2>/dev/null | awk '{for (i = 1; i <= NF; i++) if ($i == "src") print $(i + 1)}' | head -n 1)"
[ -n "$IP" ] || IP="$(hostname -I | awk '{print $1}')"
URL="postgresql://quiz:$PASS@$IP:$PORT/quiz?sslmode=require"

# optional: "bash hetzner-docker-postgres.sh deploy" also saves the line into that user's home folder,
# so it can be copied from a normal terminal (text in the Hetzner web console cannot be selected)
if [ -n "${1:-}" ] && id "$1" >/dev/null 2>&1; then
  HOME_DIR="$(getent passwd "$1" | cut -d: -f6)"
  printf '%s\n' "$URL" > "$HOME_DIR/quiz-db-url.txt"
  chown "$1" "$HOME_DIR/quiz-db-url.txt"
  chmod 600 "$HOME_DIR/quiz-db-url.txt"
  echo "Saved to $HOME_DIR/quiz-db-url.txt. Copy it from there, then delete that file."
fi

echo
echo "=============================================================="
echo " Done. Paste this into Render as the DATABASE_URL variable:"
echo
echo "   $URL"
echo
echo " Keep it secret: it is the password to your data."
echo "=============================================================="
