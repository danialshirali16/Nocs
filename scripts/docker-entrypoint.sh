#!/bin/sh
set -e

DATA_DIR="${FOLIO_DATA_DIR:-/data}"

if [ "$(id -u)" = "0" ]; then
  mkdir -p "$DATA_DIR"
  chown -R folio:folio "$DATA_DIR"
  chmod 0700 "$DATA_DIR"
  exec gosu folio "$0" "$@"
fi

mkdir -p "$DATA_DIR"

if [ ! -f "$DATA_DIR/mdspace.db" ]; then
  if [ "${FOLIO_SEED_DEMO:-0}" = "1" ]; then
    echo "Seeding demo data..."
    pnpm exec tsx scripts/seed.ts --reset
  else
    echo "Bootstrapping the first administrator..."
    pnpm exec tsx scripts/bootstrap.ts
  fi
fi

exec "$@"
