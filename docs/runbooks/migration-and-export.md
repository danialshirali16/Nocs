# Migration & Clean Markdown Export Guide

**Applies to:** MD Space / Folio `v0.2.0`+  
**Last rehearsed:** 8 December 2026  
**Sample runbook dataset:** [docs/sample-runbooks/platform-runbooks](../sample-runbooks/platform-runbooks)

---

## 1. Establish one authoritative copy before importing

To avoid stale duplicate runbooks across tools, agree on three explicit rules with the document owner before running a live import:

1. **Canonical edit location:** Once imported, all day-to-day human edits happen in MD Space (and scoped agent edits happen only in the approved draft folder).
2. **Old source folder:** Switch the legacy repository/folder to **reference-only** (archived banner, read-only branch protection, or frozen copy) so edits do not diverge.
3. **Exit path:** Any document owner or operator can export standalone UTF-8 `.md` files at any time (`pnpm export:markdown`) and open them directly in VS Code, Obsidian, Typora, or Git without lock-in, and operators can capture a full backup archive (`--with-backup`) preserving Git history and ACL metadata.

---

## 2. Step-by-step folder import (`pnpm import:folder`)

### Step 1 — Dry-run check (filenames, UTF-8 encoding, and relative links)

Always run `--dry-run --strict-links` first. It inspects every file in the source folder without modifying the workspace and reports:
- Invalid filenames, reserved OS names, or case-insensitive path collisions
- Invalid UTF-8 byte sequences, NUL bytes, or files exceeding `FOLIO_DOCUMENT_MAX_BYTES`
- Broken or root-escaping relative Markdown links (`[text](./target.md)`)
- Skipped non-Markdown files and symlinks

```bash
# Local:
pnpm import:folder \
  --from ./docs/sample-runbooks/platform-runbooks \
  --workspace product \
  --into "Platform Runbooks" \
  --actor admin@folio.local \
  --dry-run --strict-links

# Docker Compose:
docker compose run --rm --no-deps --entrypoint pnpm \
  -e FOLIO_DATA_DIR=/data -v "$PWD/source-runbooks:/import:ro" folio \
  import:folder --from /import --workspace product --into "Platform Runbooks" \
  --actor admin@example.com --data /data --dry-run --strict-links
```

Confirm `"ok": true`, `"filenameErrors": []`, `"encodingErrors": []`, and `"brokenLinks": []`.

### Step 2 — Run the import

Remove `--dry-run`. Every imported `.md` file is written through the canonical document service, creating real UTF-8 `.md` files on disk, attributed Git commits, and immediate FTS search entries. Re-running the same command safely skips already-imported paths.

```bash
pnpm import:folder \
  --from ./docs/sample-runbooks/platform-runbooks \
  --workspace product \
  --into "Platform Runbooks" \
  --actor admin@folio.local \
  --strict-links
```

### Step 3 — Verify folder access for newly created files

Open the imported folder's **Access** panel in the browser and review **"Effective access for newly created files"** to confirm:
- Who can read the imported runbooks
- Which single approved draft folder (if any) the named AI agent can edit
- That unrelated private sibling folders (e.g. `HR`) remain hidden

---

## 3. Clean standalone Markdown export & exit (`pnpm export:markdown`)

### Export standalone `.md` files (with optional full Git + ACL backup)

```bash
# Full folder export + verified full backup archive (operator exit):
pnpm export:markdown \
  --workspace product \
  --folder "Platform Runbooks" \
  --out ./exported-runbooks \
  --with-backup ./full-backup \
  --force

# Role-scoped export (exports ONLY documents visible to that user's current ACLs):
pnpm export:markdown \
  --workspace product \
  --actor reader@folio.local \
  --out ./reader-export \
  --force
```

What `export:markdown` guarantees:
- Emits **only** clean, plain UTF-8 `.md` files preserving the folder structure and relative links (zero `.git` internals, zero SQLite files, zero proprietary front-matter wrappers).
- Verifies every exported file's SHA-256 hash matches the workspace `.md` file byte-for-byte.
- Runs relative-link verification across the exported tree so you know internal links work in external Markdown editors.
- When `--with-backup <dir>` is supplied, also produces a restricted (`0700`/`0600`) full backup archive containing Git history, users, groups, and ACLs that can be restored onto a clean installation via `pnpm restore`.

---

## 4. Recorded rehearsal log (8 December 2026)

Executed end-to-end via `pnpm verify:migration` ([scripts/rehearse-migration.ts](../../scripts/rehearse-migration.ts)) against [docs/sample-runbooks/platform-runbooks](../sample-runbooks/platform-runbooks):

| Step | Verified result |
| --- | --- |
| Dry-run inspection (`--dry-run --strict-links`) | `ok: true`, `0` filename errors, `0` UTF-8 errors, `10` valid relative links, `0` broken links |
| Live folder import into `Product › Platform Runbooks` | `4` runbooks imported (`README.md`, `database-failover.md`, `incident-escalation.md`, `oncall-triage.md`), idempotent re-run skipped all `4`, immediately searchable (`pg_ctl promote`) with attributed Git history |
| Standalone Markdown export (`--with-backup`) | `4/4` exact SHA-256 hash matches against original source files, `10` valid links, `0` broken links, pure `.md` files with no `.git`/SQLite artifacts; ACL-scoped `reader` export excluded hidden `HR` documents |
| Full restore onto a clean data directory | `10` documents (`6` seed + `4` imported), `11` ACL entries, `10` Git commits preserved; `pnpm diagnose` exited `0` (`healthy: true`) |
