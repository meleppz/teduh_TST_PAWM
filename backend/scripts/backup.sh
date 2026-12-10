#!/bin/sh
# Backs up the SQLite database and the federation key from the running container (the assignment asks for regular backups).
# Usage on the STB, from this folder:   sh scripts/backup.sh
# Put it in cron to run it daily, for example:  0 2 * * * cd /path/to/backend && sh scripts/backup.sh
set -e

mkdir -p backup
STAMP=$(date +%Y%m%d-%H%M%S)

# VACUUM INTO writes a consistent copy even while the service is running.
docker compose exec -T core-service node --experimental-sqlite --disable-warning=ExperimentalWarning -e \
  "new (require('node:sqlite').DatabaseSync)('/app/data/teduh.db').exec(\"VACUUM INTO '/app/data/backup-$STAMP.db'\")"
docker compose cp "core-service:/app/data/backup-$STAMP.db" "backup/teduh-$STAMP.db"
docker compose exec -T core-service rm "/app/data/backup-$STAMP.db"

# The key that signs the shared-login tokens lives next to the database. Without it, a restored
# database comes with a new key. It is a secret: readable by the owner only, never to be shared.
if docker compose exec -T core-service test -f /app/data/federation-key.pem; then
  docker compose cp core-service:/app/data/federation-key.pem backup/federation-key.pem
  chmod 600 backup/federation-key.pem
fi

# Keep the 14 newest backups.
ls -1t backup/teduh-*.db | tail -n +15 | xargs -r rm --
echo "Backup saved: backup/teduh-$STAMP.db"
