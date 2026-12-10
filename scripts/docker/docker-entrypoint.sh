#!/bin/sh
set -e

DATA_DIR="${NOCS_DATA_DIR:-/data}"

if [ "$(id -u)" = "0" ]; then
  mkdir -p "$DATA_DIR"
  chown -R nocs:nocs "$DATA_DIR"
  chmod 0700 "$DATA_DIR"
  exec gosu nocs "$0" "$@"
fi

mkdir -p "$DATA_DIR"

if [ ! -f "$DATA_DIR/nocs.db" ]; then
  if [ "${NOCS_SEED_DEMO:-0}" = "1" ]; then
    echo "Seeding demo data..."
    pnpm exec tsx scripts/ops/seed.ts --reset
  else
    echo "Bootstrapping the first administrator..."
    pnpm exec tsx scripts/ops/bootstrap.ts
  fi
fi

exec "$@"
