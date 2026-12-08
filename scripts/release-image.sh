#!/usr/bin/env bash
set -euo pipefail

VERSION="${1:-0.2.0}"
IMAGE="${FOLIO_IMAGE:-folio}"
VCS_REF="$(git rev-parse --short HEAD 2>/dev/null || echo 'local')"
BUILD_DATE="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
SAVE_PATH=""

if [ "${2:-}" = "--save" ] && [ -n "${3:-}" ]; then
  SAVE_PATH="$3"
fi

echo "Building ${IMAGE}:${VERSION} (ref=${VCS_REF}, date=${BUILD_DATE})..."
docker build \
  --build-arg "APP_VERSION=${VERSION}" \
  --build-arg "VCS_REF=${VCS_REF}" \
  --build-arg "BUILD_DATE=${BUILD_DATE}" \
  -t "${IMAGE}:${VERSION}" \
  .

echo "Built image:"
docker image inspect "${IMAGE}:${VERSION}" \
  --format '  image={{index .RepoTags 0}} id={{.Id}} version={{index .Config.Labels "org.opencontainers.image.version"}}'

if [ -n "$SAVE_PATH" ]; then
  mkdir -p "$(dirname "$SAVE_PATH")"
  echo "Exporting compressed image archive to ${SAVE_PATH}..."
  docker save "${IMAGE}:${VERSION}" | gzip -c > "$SAVE_PATH"
  chmod 0600 "$SAVE_PATH"
  if command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$SAVE_PATH" > "${SAVE_PATH}.sha256"
    cat "${SAVE_PATH}.sha256"
  elif command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$SAVE_PATH" > "${SAVE_PATH}.sha256"
    cat "${SAVE_PATH}.sha256"
  fi
fi
