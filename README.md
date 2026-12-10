# Nocs

**Self-hosted private Markdown runbooks for small platform, ops, and support teams — and scoped MCP AI agents.** Documents stay ordinary UTF-8 `.md` files on disk, every save is an attributed Git revision, and the browser and MCP server share one strict deny-by-default access policy.

- **Single container (`1.66 GB`), zero Postgres/Redis ops:** Clean-volume Docker restore in **`1.68 s`** (vs. `3.80 s` on Wiki.js `3.8.1` and `5.06 s` on Folio Wiki `0.4.8` in [live Docker benchmarks](docs/benchmarks/private-runbook-benchmark.md)).
- **Verified sibling-folder confidentiality (A3):** Hidden folders return identical `404` / empty responses as non-existent records across tree, search, counts, direct URLs, history, raw downloads, and MCP — without splitting into separate Git repos.
- **Zero-Git browser review & 2-click undo:** Named AI agents (`Atlas Agent · via MCP`) surface in **Recent agent edits** with direct diff permalinks (`Review diff`) and non-destructive 2-click restore, plus `390×844` on-call mobile reading (one-tap code copy, section jump, freshness pill).

## 2-Minute Demo & Assisted Private Pilot (`v0.2.2`)

Try the full runbook workflow locally in 2 minutes:

```bash
docker compose build
NOCS_SEED_DEMO=1 docker compose up -d
```

1. Open <http://localhost:3000> and sign in as **`editor@nocs.local`** / `nocs-demo-123` (document owner) or **`admin@nocs.local`** / `nocs-demo-123`.
2. Notice the restricted **HR** sibling folder is completely invisible to `editor@nocs.local` in navigation, search (`salary` → `0` hits), and direct links (`404`).
3. Inspect any document's **History** tab (opens directly on the exact line-by-line **Changes** diff when `>= 2` revisions exist) and test **Restore** (2 clicks, non-destructive new Git commit).
4. Preview our planned **`v0.3` Protected Runbook Review** concept on sample data at **<http://localhost:3000/prototype/review>** (shows ACL-filtered source citations, inferred-claim warnings, and stale/conflicting proposal gating).

### Request a 30–45 Day Assisted Pilot

Running a 10–50 person platform, SRE, or support team with Claude Code / MCP and non-Git runbook reviewers? We are onboarding our first **5 assisted pilot teams** on `v0.2.2` (one real runbook folder, one approved draft folder for a named agent, one browser reviewer, single-container HTTPS deployment + backup/restore rehearsal):

- **Qualification & lightweight IT sign-off:** [docs/pilots/pilot-qualification-and-it-signoff.md](docs/pilots/pilot-qualification-and-it-signoff.md)
- **Pilot terms (`US$750` setup + rehearsal, credited toward annual `US$1,200–$2,400/yr` Business + Support):** [docs/pilots/pilot-agreement-and-v03-loi.md](docs/pilots/pilot-agreement-and-v03-loi.md)
- **Request a slot:** Open a [GitHub Issue](https://github.com/danialshirali16/Nocs/issues/new?title=Assisted+Pilot+Request) titled `Assisted Pilot Request` with your team size, current runbook tool, and MCP client.

## What it does

- **Real files.** Workspace content lives in `DATA_DIR/workspaces/<workspaceId>/repo` as ordinary folders and UTF-8 `.md` files. SQLite stores only metadata, ACLs, sessions, tokens, and a rebuildable FTS5 index.
- **Browser workspace.** Folder tree, reading view, raw Markdown editor with preview and a TipTap visual mode, full-text search, history with diffs, restore, and an access panel.
- **Granular access.** `view`, `edit`, and `manage_access` rules for users and groups, inherited from the nearest matching level, deny-over-allow at the same level, optional inheritance cutoff, and an ancestor-view requirement.
- **Git history.** One repository per workspace. Every content-changing save creates a commit with the server-derived author and source (`web` or `mcp`). Restores create a new revision.
- **MCP.** A Streamable HTTP endpoint with exactly `search_documents`, `read_document`, `create_document`, and `update_document`, using named, expiring, revocable Bearer tokens with `read`/`write` scopes.
- **Self-hosted.** Docker Compose with a persistent `/data` volume, no external APIs or SaaS at runtime.

## Stack

| Layer | Choice |
| --- | --- |
| App | Next.js 16.5 (App Router), React 19.3, TypeScript |
| Styling | Tailwind CSS 4.3, shadcn/ui 4.24 generated on the **UI SDK base** (`ui-sdk-nova`) |
| Components | shadcn wrappers around `@ui-sdk/react` 0.1.0-beta.24, plus `Tree` imported directly from UI SDK |
| Database | Node built-in `node:sqlite` (`DatabaseSync`), WAL, FTS5 |
| Versioning | Git, one repository per workspace |
| Editor | TipTap 3.35 + `@tiptap/markdown` (beta) + raw and preview modes |
| MCP | `@modelcontextprotocol/server` 2.4.0 (modern protocol **2026-07-28**, legacy 2025-era fallback) |

## Quickstart with Docker

```bash
docker compose build

# Demo installation: two groups, demo accounts, sample documents, and tokens.
NOCS_SEED_DEMO=1 docker compose up -d
```

Open <http://localhost:3000> and sign in as `admin@nocs.local` / `nocs-demo-123`.

The seed runs only on an empty data volume. Reset the demo with `docker compose down -v` and repeat the command.

Demo accounts created by the seed:

| Account | Role |
| --- | --- |
| `admin@nocs.local` | Organization administrator + workspace administrator |
| `reader@nocs.local` | Reader in `all-staff` |
| `author@nocs.local` | `all-staff` + `product-team`; view-only on the cut-off note |
| `editor@nocs.local` | `product-team` + delegated `manage_access` on Release Notes |
| `hr@nocs.local` | `all-staff` + `hr-team` (can see the restricted HR folder) |
| `agent.atlas@nocs.local` | Agent service account (no password) |

All demo passwords are `nocs-demo-123` unless `NOCS_SEED_PASSWORD` is set.

The seed writes two development tokens to `DATA_DIR/seed-tokens.json` and prints them once. Do not use those tokens in production.

### Production-style first boot

Set an administrator password and point the app at your domain:

```bash
cat > .env <<'EOF'
NOCS_BASE_URL=https://nocs.example.com
NOCS_ALLOWED_ORIGINS=https://nocs.example.com
NOCS_ALLOWED_HOSTS=nocs.example.com
NOCS_ADMIN_EMAIL=admin@example.com
NOCS_ADMIN_PASSWORD=replace-this-password
EOF
docker compose up -d
```

On an empty volume the container bootstraps one organization administrator and a `General` workspace, then starts the app. Set `NOCS_SEED_DEMO=0` (the default) for this path.

For a network deployment, terminate TLS at a reverse proxy and forward to port 3000. Example Caddy block:

```caddy
nocs.example.com {
  reverse_proxy 127.0.0.1:3000
}
```

Set `NOCS_BASE_URL` to the HTTPS origin; the session cookie then uses `__Host-` and `Secure`.

## Local development

```bash
pnpm install
NOCS_DATA_DIR=.dev-data pnpm seed:reset
NOCS_DATA_DIR=.dev-data pnpm dev
```

Open <http://localhost:3000>. Useful scripts:

```bash
pnpm typecheck          # tsc --noEmit
pnpm test               # ACL, document, search, and token suites (31 tests)
pnpm test:ui            # ui-sdk agent test (jsdom)
pnpm test:e2e           # Playwright acceptance flows on port 3100
pnpm verify:mcp         # real MCP client against a running server
pnpm verify:mcp-qualify # end-to-end pilot scoped draft-edit MCP qualification
pnpm verify:migration   # sample-folder import, standalone export & restore rehearsal
pnpm verify:recovery    # clean-instance backup/restore parity & RTO rehearsal
pnpm diagnose           # read-only SQLite, write_intents, FTS, and Git alignment check
pnpm import:folder      # validate UTF-8/filenames/links and import a Markdown folder
pnpm export:markdown    # export standalone .md files (+ optional --with-backup)
pnpm reindex            # reconcile Git, import external files, rebuild FTS
pnpm backup --out DIR   # consistent backup (stop writes first)
pnpm restore --from DIR --force
```

## Data paths and persistence

`NOCS_DATA_DIR` defaults to `./data` and is `/data` in Docker.

```
DATA_DIR/
  nocs.db                     SQLite metadata, ACLs, sessions, tokens, audit, FTS5
  workspaces/<workspaceId>/repo/ Git repository; folders are directories, documents are .md
  seed-tokens.json               development seed only
```

Back up the whole directory. Git repositories and the database must be captured together; stop the app first, or accept that a live backup is a point-in-time approximation. The compose project's volume is `nocs_nocs-data`.

```bash
docker compose stop nocs
sudo install -d -m 0700 -o 10001 -g 10001 ./backup   # container runs as uid 10001; never use chmod 777
docker compose run --rm --no-deps --entrypoint pnpm \
  -e NOCS_DATA_DIR=/data -v "$PWD/backup:/backup" nocs \
  backup --data /data --out /backup --force
docker compose start nocs
```

Restoring onto a clean installation:

```bash
docker compose down -v
docker compose run --rm --no-deps --user 0:0 --entrypoint sh \
  -e NOCS_DATA_DIR=/data -v "$PWD/backup:/backup:ro" nocs \
  -c 'mkdir -p /data && chown 10001:10001 /data && chmod 0700 /data && exec gosu nocs pnpm restore --data /data --from /backup --force'
NOCS_SEED_DEMO=0 docker compose up -d
```

`restore` runs migrations, reconciles files and Git, and rebuilds the search index. The search index is always rebuildable with `pnpm reindex`. See the full operator guides:

- [Private Deployment, HTTPS, Backup, Upgrade & Rollback Guide](docs/runbooks/private-deployment-and-rollback.md)
- [Write Recovery & Search Reindex Runbook](docs/runbooks/write-recovery-and-reindex.md)
- [Migration & Clean Markdown Export Guide](docs/runbooks/migration-and-export.md)
- [Qualified MCP Client Setup, Data Flow & Customer IT Sign-Off](docs/security/mcp-client-data-flow-and-it-signoff.md)

## Access model

Each item (folder or document) can have direct rules for a user or group, with a capability and an effect:

- `view` — see the item in the tree/search, read Markdown, history, and diffs.
- `edit` — create content in a destination folder, edit documents, restore versions. Requires `view`.
- `manage_access` — review and change rules on the assigned item or folder. Editing content still requires a separate `edit` grant. It does **not** imply `view`.

Resolution:

1. Walk from the item toward the workspace root.
2. At the nearest level with a rule matching the caller (directly or through a current group), deny wins over allow. Stop there.
3. If nothing matches at a level and inheritance is disabled there, deny.
4. No matching rule anywhere means deny.
5. Visibility also requires `view` on every ancestor folder, so a child rule cannot expose a document inside a hidden branch.

Organization administrators manage accounts, groups, and workspaces; they do not receive an implicit content-access bypass. Workspace administrators are assigned per workspace and receive implicit `view` + `manage_access` across it, but not `edit`. Delegated managers can change `view`/`edit` rules only within their scope; changes that would increase their own effective access (directly or through a group) are rejected.

There is no document or folder rename/delete in this MVP. Empty folders are metadata-only; document history is reconstructible from Git.

## Git history and authorship

- Revision = the last Git commit that touched the document path.
- Updates require `baseRevision`; a mismatch returns a conflict and never overwrites the committed version.
- Commit trailers record `Nocs-Document`, `Nocs-Actor`, `Nocs-Actor-Type`, `Nocs-Source`, `Nocs-Request`, `Nocs-Content-SHA256`, `Nocs-Base-Revision`, and `Nocs-Restore-Of`.
- Restore writes the selected blob as a **new** commit, authored by the restorer.
- `pnpm reindex` / startup reconciliation commits uncommitted files, imports external `.md` files, and repairs metadata from Git. Git is authoritative.
- Write intents and idempotency keys let a retried request after a dropped connection receive the original result instead of a false conflict.

## MCP

Endpoint: `POST /api/mcp` on the same domain. Modern requests use protocol revision **2026-07-28** through `server/discover` and the per-request `_meta` envelope (verified on the running deployment); 2025-era clients are served through the SDK's stateless legacy fallback. `GET`/`DELETE` return 405.

Tokens are created in the UI (`/settings/tokens`) or the HTTP API. A write token is issued with `read,write`; a read token with `read`. Effective access is always the intersection of the token scope and the owner's current ACLs. Revocation, account deactivation, and membership removal apply on the next request.

```bash
# Claude Code
claude mcp add --transport http nocs http://localhost:3000/api/mcp \
  --header "Authorization: Bearer nocs_..."

# MCP Inspector
npx @modelcontextprotocol/inspector \
  --server-url http://localhost:3000/api/mcp --transport http \
  --header "Authorization: Bearer nocs_..."
```

The verification suite uses the official `@modelcontextprotocol/client` 2.4.0 (`pnpm verify:mcp`). It runs all four tools, checks authorized-only search, hidden-document not-found behavior, scope denial, revocation, idempotent retries, conflicts, and membership removal.

| Tool | Inputs | Output |
| --- | --- | --- |
| `search_documents` | `workspace` (id/slug), `query`, `cursor?`, `limit?` | authorized `{ documentId, title, snippet }[]`, `nextCursor` |
| `read_document` | `documentId` | raw Markdown, title, revision |
| `create_document` | `folderId`, `filename`, `markdown`, `idempotencyKey?` | document id + committed revision |
| `update_document` | `documentId`, `baseRevision`, `markdown`, `idempotencyKey?` | committed revision or conflict with `currentRevision` |

Errors: hidden and absent documents both return `not_found`; a viewer writing returns `forbidden`; a read-only token returns `scope_required`; conflicts are distinct and carry `currentRevision`.

**OAuth path (design, not implemented):** add RFC 9728 protected-resource metadata at `/.well-known/oauth-protected-resource`, point `authorization_servers` at a self-hostable provider (for example Keycloak or Authentik), and accept the resulting Bearer access tokens through the same verifier. The MVP intentionally uses named personal/service tokens because the brief permits them.

## Markdown support and RTL

The reading view renders CommonMark plus GitHub Flavored Markdown: headings, lists, task lists, tables, blockquotes, fenced code, links, and strikethrough. Raw HTML is not rendered. Raw Markdown remains the source of truth; a document opens in the raw editor when the visual editor's round-trip fidelity check detects a structure it cannot preserve (for example complex tables or unsupported syntax). Draft content is preserved across mode switches and restored from this browser after a reload.

Persian and mixed-direction content uses `unicode-bidi: plaintext` inside the reading column and visual editor; the UI itself stays English/LTR. Sample Persian content is included in the seed.

## Security notes

- Passwords use scrypt with per-user salts; sessions are opaque random tokens stored hashed, HttpOnly, SameSite=Lax, Secure under HTTPS.
- Mutating requests check Origin; the MCP endpoint validates Origin and Host when present.
- ACL-dependent pages and APIs are dynamic and sent with `Cache-Control: private, no-store`, `Vary: Cookie, Authorization`.
- MCP tokens are stored as SHA-256 hashes; only the prefix is shown after creation.
- Audit events record ACL/token/account lifecycle IDs and timestamps, never document text or token secrets.
- Restrict direct filesystem and Git repository access through infrastructure controls. This MVP does not expose a Git endpoint.

## Verification

```bash
pnpm test          # 31 server tests: ACL truth tables, service, search, tokens
pnpm test:ui       # ui-sdk agent test for the sign-in form
NOCS_DATA_DIR=.dev-data pnpm seed:reset
NOCS_DATA_DIR=.dev-data pnpm dev &
pnpm verify:mcp    # 18 end-to-end MCP checks
pnpm test:e2e      # Playwright A1–A5 + RTL/theme, self-seeds .e2e-data
```

`pnpm test:e2e` starts its own Next.js dev server on port 3100. Stop any other dev server for this project first; Next.js refuses a second dev instance in the same directory.

Acceptance evidence and the A1–A9 report are in `docs/HANDOFF.md`.

## References

- MCP 2026-07-28 transports: <https://modelcontextprotocol.io/specification/2026-07-28/basic/transports>
- MCP 2026-07-28 authorization: <https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization>
- MCP tools: <https://modelcontextprotocol.io/specification/2026-07-28/server/tools>
- CommonMark: <https://spec.commonmark.org/>
- GitHub Flavored Markdown: <https://github.github.com/gfm/>
- Git revisions and revert: <https://git-scm.com/docs/gitrevisions.html>, <https://git-scm.com/docs/git-revert>

## Known limitations

- Single app replica. The per-workspace write mutex is in-process; multi-replica operation needs a shared lock.
- No rename, move, or delete of documents/folders.
- `@ui-sdk/*` and `@tiptap/markdown` are beta releases; versions are pinned.
- OAuth interactive sign-in is documented but not implemented.
- Empty folders are not represented in Git, so a database loss requires recreating them; document bodies and revisions remain in Git.
- The visual editor is a convenience; unsupported Markdown opens in raw mode by design.

## Repository layout

```
src/app/                 routes, API handlers, server actions
src/server/auth/         passwords, sessions, tokens, rate limiting
src/server/acl/          one resolver plus delegated-management checks
src/server/db/           SQLite client, migrations, and domain repositories (repos/)
src/server/documents/    paths, Git wrapper, read/write/history/workspace-ux services, reconciliation
src/server/evidence/     structured edit evidence, citations, and staleness checks
src/server/proposals/    protected proposal workflows and approvals
src/server/search/       FTS5 index and cursors
src/server/mcp/          MCP auth, server factory, tool definitions
src/hooks/               shared React hooks
src/lib/                 shared display, Markdown, diff, and presentation utilities
src/components/          shell, documents, editor (incl. tiptap/), history, access, admin, ui
scripts/ops/             seed, reindex, backup, restore, bootstrap, diagnose, import/export
scripts/docker/          container entrypoint, image release, Docker rehearsal
scripts/verify/          MCP smoke, qualification, migration/recovery rehearsals, benchmark
tests/                   Vitest server and jsdom UI suites
e2e/                     Playwright acceptance flows
docs/                    design notes and handoff evidence
docs/specs/              design specs and product brief
```

## License

Nocs Free is open source under the [Apache License 2.0](LICENSE). See [Licensing & Brand Screening](docs/legal/licensing-and-brand-screening.md) for the open-core boundary between Nocs Free and future paid Business/Enterprise modules.
