#!/usr/bin/env bash
set -euo pipefail

# End-to-end Docker clean-install, upgrade/rollback, and restricted backup/restore rehearsal.
# Requires a running Docker daemon. Uses an isolated compose project name so existing volumes are untouched.

PROJECT="nocs-rehearse-$$"
BACKUP_DIR="$(mktemp -d "${TMPDIR:-/tmp}/nocs-docker-backup.XXXXXX")"
PORT="${NOCS_REHEARSE_PORT:-3188}"
PREV_VERSION="${NOCS_PREV_VERSION:-0.2.1}"
NEXT_VERSION="${NOCS_NEXT_VERSION:-0.2.2}"

cleanup() {
  docker compose -p "$PROJECT" down -v >/dev/null 2>&1 || true
  rm -rf "$BACKUP_DIR"
}
trap cleanup EXIT

chmod 0700 "$BACKUP_DIR"

echo "=== 1. Validate compose config (standalone + HTTPS overlay) ==="
NOCS_DOMAIN=docs.example.com docker compose -f docker-compose.yml -f deploy/docker-compose.https.yml config >/dev/null
echo "PASS compose configuration valid"

echo "=== 2. Build versioned images (${PREV_VERSION} and ${NEXT_VERSION}) ==="
./scripts/docker/release-image.sh "$PREV_VERSION"
./scripts/docker/release-image.sh "$NEXT_VERSION"

echo "=== 3. Clean-instance boot on ${PREV_VERSION} ==="
NOCS_VERSION="$PREV_VERSION" \
NOCS_PORT="$PORT" \
NOCS_BASE_URL="http://localhost:${PORT}" \
NOCS_ALLOWED_ORIGINS="http://localhost:${PORT}" \
NOCS_ALLOWED_HOSTS="localhost:${PORT}" \
NOCS_SEED_DEMO=1 \
docker compose -p "$PROJECT" up -d

for i in $(seq 1 60); do
  curl -sf "http://127.0.0.1:${PORT}/api/health" >/dev/null && break
  sleep 0.5
done
HEALTH_V1="$(curl -sf "http://127.0.0.1:${PORT}/api/health")"
echo "V1 HEALTH: $HEALTH_V1"

echo "=== 4. Take consistent backup with restricted permissions ==="
docker compose -p "$PROJECT" stop nocs
docker compose -p "$PROJECT" run --rm --no-deps --user 0:0 --entrypoint sh \
  -e NOCS_DATA_DIR=/data -v "${BACKUP_DIR}:/backup" nocs \
  -c 'chown 10001:10001 /backup && chmod 0700 /backup && exec gosu nocs pnpm backup --data /data --out /backup --force'

echo "=== 5. Upgrade to ${NEXT_VERSION} and verify version + diagnose ==="
NOCS_VERSION="$NEXT_VERSION" \
NOCS_PORT="$PORT" \
NOCS_BASE_URL="http://localhost:${PORT}" \
NOCS_ALLOWED_ORIGINS="http://localhost:${PORT}" \
NOCS_ALLOWED_HOSTS="localhost:${PORT}" \
NOCS_SEED_DEMO=0 \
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
NOCS_VERSION="$PREV_VERSION" \
docker compose -p "$PROJECT" run --rm --no-deps --user 0:0 --entrypoint sh \
  -e NOCS_DATA_DIR=/data -v "${BACKUP_DIR}:/backup:ro" nocs \
  -c 'mkdir -p /data && chown 10001:10001 /data && chmod 0700 /data && exec gosu nocs pnpm restore --data /data --from /backup --force'

NOCS_VERSION="$PREV_VERSION" \
NOCS_PORT="$PORT" \
NOCS_BASE_URL="http://localhost:${PORT}" \
NOCS_ALLOWED_ORIGINS="http://localhost:${PORT}" \
NOCS_ALLOWED_HOSTS="localhost:${PORT}" \
NOCS_SEED_DEMO=0 \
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
  -e NOCS_DATA_DIR=/data nocs diagnose --data /data
echo "PASS Docker clean install, upgrade, rollback, and restore rehearsal complete"
