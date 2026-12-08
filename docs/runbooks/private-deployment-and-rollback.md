# Private Deployment, HTTPS, Backup, Upgrade & Rollback Guide

**Applies to:** MD Space / Folio `v0.2.0`+ single-instance self-hosted installations  
**Assigned operator role:** One named platform/infrastructure operator owns host access, TLS certificates, backups, upgrades, and restores.

---

## 1. Prerequisites

- Linux or macOS host with **Docker Engine 24+** and **Docker Compose v2+**
- A DNS name pointing to the host (or an internal hostname with a corporate/internal TLS certificate)
- Outbound ports `80/tcp` and `443/tcp` open to the intended network (only needed if using Let's Encrypt ACME; internal-CA deployments can stay completely private)
- Dedicated encrypted or access-restricted backup destination (local off-volume path, private object bucket, or backup server)

---

## 2. Build or load a versioned container image

Pin every installation to an explicit immutable image tag (`FOLIO_VERSION`) rather than `latest`.

### Option A — Build locally on the deployment host

```bash
./scripts/release-image.sh 0.2.0
```

### Option B — Build on a release machine and transfer an air-gapped archive

```bash
# On build machine:
./scripts/release-image.sh 0.2.0 --save dist/folio-0.2.0.tar.gz

# Copy dist/folio-0.2.0.tar.gz and dist/folio-0.2.0.tar.gz.sha256 to the target host, then verify and load:
shasum -a 256 -c folio-0.2.0.tar.gz.sha256
gunzip -c folio-0.2.0.tar.gz | docker load
```

The image embeds standard OCI metadata (`org.opencontainers.image.version`, `revision`, `created`) and sets `FOLIO_APP_VERSION`, which `/api/health` returns so operators can verify the active release tag.

---

## 3. Configure `.env` and production HTTPS (Caddy)

1. Copy the environment template and restrict permissions immediately:
   ```bash
   cp deploy/.env.example .env
   chmod 0600 .env
   ```
2. Edit `.env` and set:
   - `FOLIO_VERSION=0.2.0`
   - `FOLIO_DOMAIN=docs.example.com`
   - `FOLIO_BASE_URL=https://docs.example.com`
   - `FOLIO_ALLOWED_ORIGINS=https://docs.example.com`
   - `FOLIO_ALLOWED_HOSTS=docs.example.com`
   - `FOLIO_ADMIN_EMAIL=admin@example.com`
   - `FOLIO_ADMIN_PASSWORD=<strong-unique-password>`
   - `FOLIO_SEED_DEMO=0`
3. Review [deploy/Caddyfile](../../deploy/Caddyfile):
   - Public DNS: automatic Let's Encrypt HTTPS works out of the box.
   - Internal hostname / corporate CA: uncomment `tls internal` or mount your org cert/key and use `tls /etc/caddy/certs/server.crt /etc/caddy/certs/server.key`.
   - `flush_interval -1` is enabled so MCP Streamable HTTP / SSE responses stream without proxy buffering.
   - Because `FOLIO_BASE_URL` uses `https://`, session cookies automatically enforce `__Host-` and `Secure`.
4. Start the private HTTPS stack:
   ```bash
   docker compose -f docker-compose.yml -f deploy/docker-compose.https.yml up -d
   ```
   When the HTTPS overlay is active, the `folio` container does **not** expose port `3000` on the host; only Caddy (`80`/`443`) is reachable externally.
5. Verify health and first-boot administrator creation:
   ```bash
   curl -sf https://docs.example.com/api/health
   ```
   Confirm `"ok": true`, `"version": "0.2.0"`, `"pendingIntents": 0`. Sign in with `FOLIO_ADMIN_EMAIL` / `FOLIO_ADMIN_PASSWORD`.

---

## 4. Restricted backup storage and backup procedure

Backups contain private Markdown files, Git history, user accounts, password hashes, hashed API tokens, and ACL rules. **Never use `chmod 777` on backup directories.**

### Host storage permissions

- The container runs as non-root user `folio` (**uid `10001`**, **gid `10001`**).
- Create backup directories owned by `10001:10001` with mode `0700` (accessible only to the container service user and root):
  ```bash
  sudo install -d -m 0700 -o 10001 -g 10001 /var/backups/folio
  ```
- `scripts/backup.ts` enforces `0700` on the backup directory and `workspaces/`, and `0600` on `mdspace.db` and `manifest.json`.
- Sync backups off-host to encrypted, access-controlled storage (e.g., encrypted S3/Restic/Borg repository) readable only by the backup operator.

### Consistent backup procedure (zero data loss for the snapshot)

```bash
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
BACKUP_DIR="/var/backups/folio/${STAMP}"
sudo install -d -m 0700 -o 10001 -g 10001 "$BACKUP_DIR"

# 1. Stop writes so Git repos and SQLite are captured at the exact same point in time.
docker compose -f docker-compose.yml -f deploy/docker-compose.https.yml stop folio

# 2. Capture Git repositories first, then consistent SQLite snapshot + manifest.json.
docker compose -f docker-compose.yml -f deploy/docker-compose.https.yml run --rm --no-deps \
  --entrypoint pnpm -e FOLIO_DATA_DIR=/data -v "${BACKUP_DIR}:/backup" folio \
  backup --data /data --out /backup --force

# 3. Restart the service.
docker compose -f docker-compose.yml -f deploy/docker-compose.https.yml start folio
```

### Recommended RPO / cadence

- **Planned maintenance / upgrade snapshot:** **RPO = 0** (app stopped during backup).
- **Unplanned host failure:** **RPO ≤ backup interval** (recommended: **daily** off-host backup for low-churn runbooks, or **hourly** for active teams).

---

## 5. Clean-instance restore procedure

To restore a backup onto a fresh volume or replacement host:

```bash
BACKUP_DIR="/var/backups/folio/<timestamp>"

# 1. Stop the stack and remove the existing volume (only when replacing an instance).
docker compose -f docker-compose.yml -f deploy/docker-compose.https.yml down -v

# 2. Restore workspaces + SQLite + run reconciliation and FTS rebuild onto a fresh /data volume.
docker compose -f docker-compose.yml -f deploy/docker-compose.https.yml run --rm --no-deps \
  --user 0:0 --entrypoint sh -e FOLIO_DATA_DIR=/data -v "${BACKUP_DIR}:/backup:ro" folio \
  -c 'mkdir -p /data && chown 10001:10001 /data && chmod 0700 /data && exec gosu folio pnpm restore --data /data --from /backup --force'

# 3. Verify read-only alignment diagnostics before reopening traffic.
docker compose -f docker-compose.yml -f deploy/docker-compose.https.yml run --rm --no-deps \
  --entrypoint pnpm -e FOLIO_DATA_DIR=/data folio \
  diagnose --data /data

# 4. Start the service and verify /api/health.
FOLIO_SEED_DEMO=0 docker compose -f docker-compose.yml -f deploy/docker-compose.https.yml up -d
curl -sf https://docs.example.com/api/health
```

---

## 6. Upgrade and rollback procedure

### Upgrade to a new version (`vX.Y.Z`)

1. **Pre-upgrade backup:** Complete [Section 4](#4-restricted-backup-storage-and-backup-procedure) and record the backup path (`BACKUP_DIR`) and current `FOLIO_VERSION`.
2. **Load or build the new versioned image** (`./scripts/release-image.sh X.Y.Z` or `docker load`).
3. **Update `.env`:** Set `FOLIO_VERSION=X.Y.Z` (keep `FOLIO_SEED_DEMO=0`).
4. **Deploy the new container:**
   ```bash
   docker compose -f docker-compose.yml -f deploy/docker-compose.https.yml up -d folio
   ```
5. **Verify:**
   - `curl -sf https://docs.example.com/api/health` shows `"ok": true`, `"version": "X.Y.Z"`, `"startupReconciled": true`, `"pendingIntents": 0`.
   - Run `diagnose` and confirm `"healthy": true`.
   - Spot-check browser login, document reading/history, and one MCP read.

### Rollback to the previous version (`vPREV`)

1. **Stop the upgraded container:**
   ```bash
   docker compose -f docker-compose.yml -f deploy/docker-compose.https.yml stop folio
   ```
2. **Restore the pre-upgrade backup** (required whenever the newer release applied a SQLite schema migration or writes occurred after upgrade):
   - Follow Steps 1–3 of [Section 5](#5-clean-instance-restore-procedure) using the pre-upgrade `BACKUP_DIR` and `FOLIO_VERSION=PREV`.
   - *(If no schema migration ran and no post-upgrade writes need reverting, reverting `FOLIO_VERSION=PREV` and starting `folio` is sufficient.)*
3. **Set `FOLIO_VERSION=PREV` in `.env` and start:**
   ```bash
   docker compose -f docker-compose.yml -f deploy/docker-compose.https.yml up -d folio
   ```
4. **Verify `/api/health`** reports `"version": "PREV"`, `"ok": true`, `"pendingIntents": 0`, and `diagnose` exits `0`.

---

## 7. Recorded rehearsal & recovery metrics (8 December 2026)

### Automated clean-instance backup & restore rehearsal (`pnpm verify:recovery`)

Executed via [scripts/rehearse-backup-restore.ts](../../scripts/rehearse-backup-restore.ts) against the production `next build` output:

| Check | Measured result |
| --- | --- |
| Backup directory permissions | `0700` (`mdspace.db`: `0600`, `manifest.json`: `0600`) |
| Backup duration (7 docs, 7 Git commits, 12 ACL rules) | **287 ms** |
| Clean restore + reconcile + FTS rebuild | **428 ms** |
| **Total clean-instance RTO** (restore + reindex + production boot + `/api/health` ready) | **1,364 ms (~1.4 s)** |
| **RPO** (stopped-instance snapshot) | **0** (for unplanned host loss: ≤ configured backup interval) |
| Exact parity verified | Users (`6`), Groups (`4`, incl. custom `oncall-ops`), Memberships (`10`), Workspaces (`1`), Items (`11`), Documents (`7`), ACL entries (`12`), FTS rows (`7`), `.md` SHA-256 hashes (`7/7`), Git commit logs (`7/7`) |
| Post-restore live checks | `diagnose` exited `0` (`healthy: true`), `/api/health` reported `version: "0.2.0"` & `startupReconciled: true`, login succeeded, custom runbook searchable (`count: 1`), restricted HR branch remained hidden (`count: 0`) |

### Docker configuration & container rehearsal script

- Validated both standalone `docker-compose.yml` and the Caddy HTTPS overlay (`FOLIO_DOMAIN=docs.example.com docker compose -f docker-compose.yml -f deploy/docker-compose.https.yml config --quiet`) with exit code `0`.
- Full containerized clean-install, upgrade (`0.2.0-rc1` → `0.2.0`), rollback (`0.2.0` → `0.2.0-rc1` onto a clean volume), and restricted backup/restore rehearsal is automated in [scripts/docker-rehearse.sh](../../scripts/docker-rehearse.sh) (run on a host with a running Docker daemon before tagging `v0.2.0` in T11).
