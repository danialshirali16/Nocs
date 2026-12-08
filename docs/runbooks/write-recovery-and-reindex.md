# Operator Runbook: Write Recovery & Search Reindex

**Applies to:** MD Space / Folio single-instance self-hosted installations (Docker Compose or local Node.js)  
**Last rehearsed:** 8 December 2026  
**Audience:** System / platform operators (no source-code reading required)

---

## 1. Storage model (what is authoritative)

Every installation keeps its state under `FOLIO_DATA_DIR` (`/data` inside Docker, `./data` by default locally):

| Path | Role | Recovery property |
| --- | --- | --- |
| `workspaces/<workspaceId>/repo/*.md` | **Authoritative document bodies** (ordinary UTF-8 Markdown) | Always readable outside the app |
| `workspaces/<workspaceId>/repo/.git` | **Authoritative revision history & authorship trailers** | One Git repository per workspace |
| `mdspace.db` (`users`, `groups`, `items`, `documents`, `acl_entries`, `api_tokens`, `audit_events`) | Accounts, access rules, document IDs/paths, operational metadata | Backed up together with `workspaces/` |
| `mdspace.db` (`documents_fts`) | **Rebuildable** SQLite FTS5 search index | Rebuilt automatically on startup, on empty runtime search, or via `pnpm reindex` |
| `mdspace.db` (`write_intents`, `write_requests`) | Crash-recovery journal & idempotency table for in-flight writes | Cleared automatically during reconciliation |

---

## 2. When to use this runbook

| Symptom | Likely cause | Action |
| --- | --- | --- |
| `GET /api/health` reports `pendingIntents > 0` | A write was interrupted between disk, Git, and SQLite | Run [Section 3](#3-step-by-step-recovery-procedure) |
| Search returns missing or stale results | `documents_fts` cleared, out of sync, or after manual disk import | Run `pnpm reindex` (or restart the server) |
| Files were copied or edited directly on disk | External `.md` changes not yet committed to Git or registered in SQLite | Run `pnpm reindex` |
| `pnpm diagnose` reports `dirtyFiles`, `tempFiles`, `revisionMismatches`, or `hashMismatches` | Crash mid-write or manual edit | Run [Section 3](#3-step-by-step-recovery-procedure) |
| `pnpm diagnose` reports `sqliteIntegrity` is **not** `"ok"` | Corrupted SQLite database file | Do **not** run `reindex`; go directly to [Section 5](#5-when-sqlite-integrity-fails) |

---

## 3. Step-by-step recovery procedure

### Step 1 — Check live health

```bash
curl -sf http://localhost:3000/api/health
```

Expected healthy response:

```json
{
  "ok": true,
  "service": "folio",
  "dataDir": "/data",
  "pendingIntents": 0,
  "startupReconciled": true,
  "now": "2026-12-08T07:28:38.281Z"
}
```

If `pendingIntents > 0`, search is missing documents, or the server crashed mid-write, continue to Step 2.

---

### Step 2 — Stop writes before inspecting or repairing

Stop the running application so no browser or MCP client mutates Git or SQLite while you inspect and repair.

- **Docker Compose:**
  ```bash
  docker compose stop folio
  ```
- **Local / systemd:** Stop the `next start` / `folio` service process.

---

### Step 3 — Run read-only diagnostics (`diagnose`)

`pnpm diagnose` inspects SQLite integrity (`PRAGMA integrity_check`), pending `write_intents`, pending `write_requests`, FTS alignment, Git cleanliness, leftover `.folio-tmp-*` files, and Git-vs-DB revision/hash alignment without modifying anything.

- **Docker Compose:**
  ```bash
  docker compose run --rm --no-deps --entrypoint pnpm \
    -e FOLIO_DATA_DIR=/data folio diagnose --data /data
  ```
- **Local:**
  ```bash
  pnpm diagnose --data /path/to/data
  ```

Exit codes:
- **`0`** — `"healthy": true` (SQLite is `"ok"`, zero pending intents, FTS in sync, all Git trees clean and aligned with SQLite).
- **`1`** — `"healthy": false` (one or more issues listed in the JSON output).

**Stop and check `sqliteIntegrity` first:**
- If `"sqliteIntegrity": "ok"`, proceed to Step 4.
- If `"sqliteIntegrity"` is anything other than `"ok"`, skip to [Section 5 (SQLite corruption recovery)](#5-when-sqlite-integrity-fails).

---

### Step 4 — Take a safety backup before mutating state

Capture a point-in-time snapshot of the current broken state so recovery is always reversible.

- **Docker Compose:**
  ```bash
  mkdir -p ./pre-recovery-backup
  docker compose run --rm --no-deps --entrypoint pnpm \
    -e FOLIO_DATA_DIR=/data -v "$PWD/pre-recovery-backup:/backup" folio \
    backup --data /data --out /backup --force
  ```
- **Local:**
  ```bash
  pnpm backup --data /path/to/data --out ./pre-recovery-backup --force
  ```

---

### Step 5 — Run reconciliation and full search reindex (`reindex`)

`scripts/reindex.ts` runs `reconcileAll()`, which:
1. Deletes orphaned `.folio-tmp-*` atomic-write temp files.
2. Commits any dirty `.md` working-tree files (preserving the original verified actor, `MdSpace-Actor-Type`, `MdSpace-Source`, `MdSpace-Token`, and `MdSpace-Request` trailers when a matching `write_intent` exists, or recording `source=recovery` for external disk files).
3. Repairs missing `items` (reusing the original document UUID from `write_intents` or Git trailers) and aligns `documents.current_revision` and `documents.content_hash` with Git `HEAD`.
4. Finalizes or removes resolved/orphaned `write_intents` and `write_requests`.
5. Rebuilds `documents_fts` from scratch and runs `PRAGMA integrity_check`.

- **Docker Compose:**
  ```bash
  docker compose run --rm --no-deps --entrypoint pnpm \
    -e FOLIO_DATA_DIR=/data folio reindex --data /data
  ```
- **Local:**
  ```bash
  pnpm reindex --data /path/to/data
  ```

Expected output:

```json
{
  "ok": true,
  "workspaces": 1,
  "imported": 0,
  "repaired": 2,
  "committed": 1,
  "documents": 6
}
```

---

### Step 6 — Verify clean alignment (`diagnose`)

Re-run `diagnose` and confirm exit code `0` and `"healthy": true`:

- **Docker Compose:**
  ```bash
  docker compose run --rm --no-deps --entrypoint pnpm \
    -e FOLIO_DATA_DIR=/data folio diagnose --data /data
  ```
- **Local:**
  ```bash
  pnpm diagnose --data /path/to/data
  ```

All of the following must hold:
- `"healthy": true`
- `"sqliteIntegrity": "ok"`
- `"pendingIntentsCount": 0` and `"pendingWriteRequests": 0`
- `"fts.inSync": true` (`documentCount === ftsCount`, `missing === 0`, `orphaned === 0`)
- Every workspace has empty `dirtyFiles`, `tempFiles`, `missingInDb`, `missingOnDisk`, `revisionMismatches`, and `hashMismatches`.

---

### Step 7 — Start the application and verify health & search

- **Docker Compose:**
  ```bash
  docker compose start folio
  ```
- **Local:** Start the `folio` service process.

Verify `/api/health`:

```bash
curl -sf http://localhost:3000/api/health
```

Confirm `"ok": true`, `"pendingIntents": 0`, and `"startupReconciled": true`. Sign in to the browser (or run an authorized search) and confirm the recovered document appears in search and shows the expected attribution in **History**.

---

## 4. Manual raw inspection commands (optional)

If you want to inspect SQLite or Git directly without `pnpm diagnose`:

### Inspect SQLite integrity and pending intents

```bash
node -e '
  const { DatabaseSync } = require("node:sqlite");
  const db = new DatabaseSync(process.argv[1], { readOnly: true });
  console.log("integrity:", db.prepare("PRAGMA integrity_check").all());
  console.log("pending_intents:", db.prepare("SELECT id, request_id, path, actor_type, source, created_at FROM write_intents WHERE status = '\''pending'\''").all());
  console.log("pending_requests:", db.prepare("SELECT scope_id, idempotency_key, status, created_at FROM write_requests WHERE status = '\''pending'\''").all());
  console.log("counts:", {
    documents: db.prepare("SELECT COUNT(*) AS c FROM documents").get().c,
    fts: db.prepare("SELECT COUNT(*) AS c FROM documents_fts").get().c,
  });
  db.close();
' /path/to/data/mdspace.db
```

### Inspect Git cleanliness and latest commit trailers

```bash
for repo in /path/to/data/workspaces/*/repo; do
  echo "=== $repo ==="
  git -C "$repo" status --porcelain --untracked-files=all
  git -C "$repo" log -n 3 --format="commit=%H author=%an date=%aI subject=%s"
done
```

---

## 5. When SQLite integrity fails

If `PRAGMA integrity_check` returns anything other than `ok`:

1. Keep the app stopped and preserve the damaged `FOLIO_DATA_DIR` in a separate quarantine folder.
2. Restore the latest known-good backup onto a clean volume using `scripts/restore.ts`:
   ```bash
   docker compose run --rm --no-deps --entrypoint pnpm \
     -e FOLIO_DATA_DIR=/data -v "$PWD/latest-good-backup:/backup" folio \
     restore --data /data --from /backup --force
   ```
3. If newer `.md` commits exist in the quarantined Git repositories that post-date the backup, copy those verified `.md` files into the restored workspace repository and run `pnpm reindex --data /data` to import and index them cleanly.
4. Run `pnpm diagnose --data /data` and confirm `"healthy": true` before starting the app.

---

## 6. Recorded rehearsal log (8 December 2026)

Rehearsed end-to-end against an isolated seeded dataset (`.t04-rehearsal-data`) with **four simultaneous failure modes injected**:

1. **Wiped search index:** `DELETE FROM documents_fts` (`0` of `6` documents indexed).
2. **Interrupted agent write before Git commit:** Modified `Release Notes/2026-Q4-release.md` on disk, left `.folio-tmp-crash` behind, and left matching pending `write_intents` + `write_requests` rows for `Atlas Agent` (`source=mcp`, `tokenId=rehearsal-token`).
3. **Stale DB metadata:** Set `documents.current_revision` on `Handbook/onboarding.md` to `0000000000000000000000000000000000000000` (simulating a crash between Git commit and SQLite update).
4. **Orphaned pending write intent:** Inserted a pending `write_intent` + `write_request` for `Release Notes/never-written.md` that crashed before touching disk.

### Step-by-step observed results

1. **`pnpm diagnose --data .t04-rehearsal-data`** → exited **`1`** (`"healthy": false`):
   - `"sqliteIntegrity": "ok"`
   - `"pendingIntentsCount": 2`, `"pendingWriteRequests": 2`
   - `"fts": { "documentCount": 6, "ftsCount": 0, "missing": 6, "orphaned": 0, "inSync": false }`
   - `"dirtyFiles"`: `M Release Notes/2026-Q4-release.md`, `?? Release Notes/.folio-tmp-crash`
   - `"tempFiles"`: `["Release Notes/.folio-tmp-crash"]`
   - `"revisionMismatches"`: `Handbook/onboarding.md` (`0000…` vs Git `89584654…`)
   - `"hashMismatches"`: `["Release Notes/2026-Q4-release.md"]`
2. **`pnpm backup --data .t04-rehearsal-data --out .t04-rehearsal-backup --force`** → exited **`0`** (`"ok": true, "workspaces": 1`).
3. **`pnpm reindex --data .t04-rehearsal-data`** → exited **`0`**:
   ```json
   {
     "ok": true,
     "workspaces": 1,
     "imported": 0,
     "repaired": 2,
     "committed": 1,
     "documents": 6
   }
   ```
4. **`pnpm diagnose --data .t04-rehearsal-data`** → exited **`0`**:
   ```json
   {
     "healthy": true,
     "sqliteIntegrity": "ok",
     "pendingIntentsCount": 0,
     "pendingIntents": [],
     "pendingWriteRequests": 0,
     "fts": {
       "documentCount": 6,
       "ftsCount": 6,
       "missing": 0,
       "orphaned": 0,
       "inSync": true
     },
     "workspaces": [
       {
         "slug": "product",
         "mdFiles": 6,
         "dirtyFiles": [],
         "tempFiles": [],
         "missingInDb": [],
         "missingOnDisk": [],
         "revisionMismatches": [],
         "hashMismatches": []
       }
     ]
   }
   ```
5. **Verified Git commit attribution on the recovered interrupted agent write:**
   ```text
   author=Atlas Agent <8aa708ab-9de6-48f1-a916-68890b9defec@mdspace.local>
   Recover Release Notes/2026-Q4-release.md

   MdSpace-Document: bdc7c0c0-bbd0-4050-9844-e4794e8f41c6
   MdSpace-Actor: 8aa708ab-9de6-48f1-a916-68890b9defec
   MdSpace-Actor-Type: agent
   MdSpace-Source: mcp
   MdSpace-Content-SHA256: 82303a7b29f7c996808efdd01fb4045f6a07a3028ea149cd041b14bff66a778e
   MdSpace-Token: rehearsal-token
   MdSpace-Request: 22ec127c0088266136e6fe59bb9a96b4
   MdSpace-Base-Revision: 562161e2001e52dd08484a6201934b5d1944340a
   ```
