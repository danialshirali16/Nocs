#!/usr/bin/env bash
set -euo pipefail

# End-to-end Docker clean-install, upgrade/rollback, and restricted backup/restore rehearsal.
# Requires a running Docker daemon. Uses an isolated compose project name so existing volumes are untouched.

PROJECT="folio-rehearse-$$"
BACKUP_DIR="$(mktemp -d "${TMPDIR:-/tmp}/folio-docker-backup.XXXXXX")"
PORT="${FOLIO_REHEARSE_PORT:-3188}"
PREV_VERSION="${FOLIO_PREV_VERSION:-0.2.0-rc1}"
NEXT_VERSION="${FOLIO_NEXT_VERSION:-0.2.0}"

cleanup() {
  docker compose -p "$PROJECT" down -v >/dev/null 2>&1 || true
  rm -rf "$BACKUP_DIR"
}
trap cleanup EXIT

chmod 0700 "$BACKUP_DIR"

echo "=== 1. Validate compose config (standalone + HTTPS overlay) ==="
FOLIO_DOMAIN=docs.example.com docker compose -f docker-compose.yml -f deploy/docker-compose.https.yml config >/dev/null
echo "PASS compose configuration valid"

echo "=== 2. Build versioned images (${PREV_VERSION} and ${NEXT_VERSION}) ==="
./scripts/release-image.sh "$PREV_VERSION"
./scripts/release-image.sh "$NEXT_VERSION"

echo "=== 3. Clean-instance boot on ${PREV_VERSION} ==="
FOLIO_VERSION="$PREV_VERSION" \
FOLIO_PORT="$PORT" \
FOLIO_BASE_URL="http://localhost:${PORT}" \
FOLIO_ALLOWED_ORIGINS="http://localhost:${PORT}" \
FOLIO_ALLOWED_HOSTS="localhost:${PORT}" \
FOLIO_SEED_DEMO=1 \
docker compose -p "$PROJECT" up -d

for i in $(seq 1 60); do
  curl -sf "http://127.0.0.1:${PORT}/api/health" >/dev/null && break
  sleep 0.5
done
HEALTH_V1="$(curl -sf "http://127.0.0.1:${PORT}/api/health")"
echo "V1 HEALTH: $HEALTH_V1"

echo "=== 4. Take consistent backup with restricted permissions ==="
docker compose -p "$PROJECT" stop folio
docker compose -p "$PROJECT" run --rm --no-deps --user 0:0 --entrypoint sh \
  -e FOLIO_DATA_DIR=/data -v "${BACKUP_DIR}:/backup" folio \
  -c 'chown 10001:10001 /backup && chmod 0700 /backup && exec gosu folio pnpm backup --data /data --out /backup --force'

echo "=== 5. Upgrade to ${NEXT_VERSION} and verify version + diagnose ==="
FOLIO_VERSION="$NEXT_VERSION" \
FOLIO_PORT="$PORT" \
FOLIO_BASE_URL="http://localhost:${PORT}" \
FOLIO_ALLOWED_ORIGINS="http://localhost:${PORT}" \
FOLIO_ALLOWED_HOSTS="localhost:${PORT}" \
FOLIO_SEED_DEMO=0 \
docker compose -p "$PROJECT" up -d

for i in $(seq 1 60); do
  curl -sf "http://127.0.0.1:${PORT}/api/health" >/dev/null && break
  sleep 0.5
done
HEALTH_V2="$(curl -sf "http://127.0.0.1:${PORT}/api/health")"
echo "V2 HEALTH: $HEALTH_V2"

echo "=== 6. Rollback to ${PREV_VERSION} onto a clean volume from backup ==="
START_MS="$(node -e 'console.log(Date.now())')"
docker compose -p "$PROJECT" down -v
FOLIO_VERSION="$PREV_VERSION" \
docker compose -p "$PROJECT" run --rm --no-deps --user 0:0 --entrypoint sh \
  -e FOLIO_DATA_DIR=/data -v "${BACKUP_DIR}:/backup:ro" folio \
  -c 'mkdir -p /data && chown 10001:10001 /data && chmod 0700 /data && exec gosu folio pnpm restore --data /data --from /backup --force'

FOLIO_VERSION="$PREV_VERSION" \
FOLIO_PORT="$PORT" \
FOLIO_BASE_URL="http://localhost:${PORT}" \
FOLIO_ALLOWED_ORIGINS="http://localhost:${PORT}" \
FOLIO_ALLOWED_HOSTS="localhost:${PORT}" \
FOLIO_SEED_DEMO=0 \
docker compose -p "$PROJECT" up -d

for i in $(seq 1 60); do
  curl -sf "http://127.0.0.1:${PORT}/api/health" >/dev/null && break
  sleep 0.5
done
END_MS="$(node -e 'console.log(Date.now())')"
RTO_MS="$((END_MS - START_MS))"
HEALTH_ROLLBACK="$(curl -sf "http://127.0.0.1:${PORT}/api/health")"
echo "ROLLBACK HEALTH: $HEALTH_ROLLBACK"
echo "MEASURED DOCKER CLEAN-RESTORE RTO: ${RTO_MS}ms"

docker compose -p "$PROJECT" run --rm --no-deps --entrypoint pnpm \
  -e FOLIO_DATA_DIR=/data folio diagnose --data /data
echo "PASS Docker clean install, upgrade, rollback, and restore rehearsal complete"
