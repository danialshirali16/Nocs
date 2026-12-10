# Handoff Report — Nocs MVP

Date: 2026-12-06
Contract: `docs/specs/product-brief.md`, `docs/specs/agent-prompt.md` (A1–A9)

## Outcome

| ID | Result | Evidence |
| --- | --- | --- |
| **A1** | **Passed** | Playwright `A1: create and edit in the browser writes the same .md and a revision` passed (`pnpm test:e2e`). It creates a document through the dialog, saves new Markdown in the editor, opens the reading view, and reads the same file from `Release Notes/<name>.md`. MCP creates/updates use the same document service and file (18/18 MCP checks). |
| **A2** | **Passed** | Playwright `A2` passed: author sees the cut-off note, gets “Read only”, has no Edit link, and `/edit` returns 404. The ACL suite covers the exact fixture (folder `edit`, document inheritance off + `view`). |
| **A3** | **Passed** | Playwright `A3` passed: reader's tree has no HR, direct document and history URLs return 404, and search reports 0 authorized results. Server tests add the HR view/edit assertions; MCP smoke verifies hidden reads return `not_found` and hidden search is empty. |
| **A4** | **Passed** | Playwright `A4` passed: editor adds a `view` rule for reader in Release Notes; editor's HR access page is 404; admin's attempt to add edit for self on HR returns “This change would increase your own access”. ACL tests cover group escalation, manage_access restriction, and out-of-scope denial. |
| **A5** | **Passed** | Playwright `A5` passed: browser edit, history, restore dialog, new revision, and a `Restore of` badge. Server tests assert Git author/source trailers for web and MCP writes, restore-as-new-commit, and the restored content. |
| **A6** | **Passed** | MCP smoke check “two updates on one baseRevision yield one commit and one conflict” passed; the loser receives `conflict` with `currentRevision` and the committed content remains. Server `documents.test.ts` repeats the race with `Promise.allSettled`. |
| **A7** | **Passed** | MCP smoke: read-only token returns a scope error on update; revoked token fails on the next request; removing the HR user from the only group hides the HR document on the next request. Token tests cover scope parsing, revocation, and account deactivation. |
| **A8** | **Passed** | `pnpm verify:mcp` with the official `@modelcontextprotocol/client` 2.4.0: **18/18** checks, including all four tools, authorized-only search, hidden-doc not_found, idempotent create/update, conflict, revocation, and membership removal. The same suite passed inside the Docker deployment. Modern protocol was verified directly: `server/discover` returned `supportedVersions: ["2026-07-28"]`; `tools/list` and `tools/call` succeeded with the 2026-07-28 `_meta` envelope. |
| **A9** | **Passed** | Docker rehearsal: stop → backup → `docker compose down -v` → restore onto a clean volume → start. Baseline and post-restore counts matched: users 6, groups 3, memberships 8, items 12, documents 8, ACL rows 11, FTS rows 8, `.md` files 8, Git commits 10. Login and search succeeded after restore and again after `docker compose restart`. |

## Commands and results

```text
pnpm typecheck        → clean
pnpm build            → clean (Next.js 16.5, 24 dynamic routes)
pnpm test             → 4 files, 31 tests passed
pnpm test:ui          → 1 file, 1 test passed (ui-sdk agent test)
pnpm test:e2e         → 6 Playwright tests passed
pnpm verify:mcp       → 18/18 checks passed
docker compose build  → image nocs:local
```

Evidence captured locally: `docs/handoff-evidence/mcp-smoke.json`. Playwright traces for the acceptance run are produced under `test-results/` when `pnpm test:e2e` runs.

## Material assumptions

- One app replica per installation. The per-workspace mutex is in-process; a multi-replica deployment needs a shared lock.
- One organization per installation; organization administrators manage accounts, groups, and workspaces but have no implicit content-ACL bypass. Workspace administrators get implicit `view` + `manage_access`, not `edit`.
- `manage_access` is independent of `view`. The access panel shows rules and structure; it never reads document Markdown.
- `view` on every ancestor is required, so a child rule cannot expose a hidden branch.
- The workspace root is a normal folder item and must have an explicit view grant (the seed's `all-staff` rule).
- Token `write` scope includes `read`.
- No rename, move, or delete. Empty folders are metadata-only; document bodies and history remain in Git.
- `@ui-sdk/*` 0.1.0-beta.24 and `@tiptap/markdown` 3.35.1 are beta; versions are pinned.
- OAuth interactive sign-in is documented (`README.md`) but not implemented; the MVP uses named Bearer tokens as the brief permits.
- Backups are consistent when the app is stopped. The backup script snapshots Git first, then SQLite.
- Search updates synchronously with the save: the maximum delay between a successful save and its appearance in authorized search is 0. Startup reconciliation rebuilds the index after a crash.

## Known limitations

- No real-time co-editing, public links, direct Git sync, semantic search, or multi-tenancy.
- No document/folder rename, move, or delete.
- The visual editor intentionally falls back to raw mode for Markdown it cannot round-trip.
- No self-service password reset in the UI.
- Full-text search uses SQLite FTS5 `unicode61`; ZWNJ/orthographic variants are normalized, but phrase-level Persian tokenization has the usual FTS5 limits.

## Key files

- `src/server/acl/resolve.ts` — single ACL policy.
- `src/server/documents/service.ts` — create/read/update/restore, conflicts, idempotency, Git commit metadata.
- `src/server/documents/reconcile.ts` — startup recovery, external file import, FTS rebuild.
- `src/app/api/mcp/route.ts` + `src/server/mcp/` — Streamable HTTP endpoint, auth, tools.
- `src/components/editor/` — raw/visual/preview editor with the fidelity gate.
- `src/components/access/` — direct/inherited/effective access UI.
- `scripts/ops/{seed,reindex,backup,restore,bootstrap}.ts`, `scripts/verify/mcp-smoke.ts`.
- `Dockerfile`, `docker-compose.yml`, `README.md`, `DESIGN.md`, `docs/specs/2026-12-06-nocs-design.md`.
