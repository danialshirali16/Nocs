# Nocs — Design Notes

Date: 2026-12-06
Status: implemented MVP

## Intent

Give one organization a self-hosted document workspace where people edit Markdown in a browser and agents edit the same files through MCP. The file on disk is the source of truth; the database is a rebuildable index; Git is the history; one authorization policy guards every path.

The delivery contract is A1–A9 in `docs/specs/product-brief.md`.

## Goals

- Real UTF-8 `.md` files, folder tree, reading view, raw Markdown editing, preview, and local full-text search.
- Per-file and per-folder `view` / `edit` / `manage_access` for users and groups, with inheritance, deny precedence, cutoff, and an ancestor-view chain.
- Git revision per content-changing save, authorship derived on the server, diffs, restore-as-new-revision, and `baseRevision` conflicts.
- Streamable HTTP MCP with exactly four tools, named revocable Bearer tokens, and the same ACLs as the web.
- Docker Compose deployment with a persistent data volume and tested backup/restore.

## Non-goals

Real-time co-editing, public links, direct Git clone/sync, semantic search, multi-tenancy, rename/move/delete, and an implemented OAuth authorization server.

## Approaches considered

1. **Next.js + SQLite metadata + Git per workspace (chosen).** One process serves the UI, server actions, raw downloads, search, and MCP. `node:sqlite` avoids a native build; per-workspace repositories give a clean confidentiality boundary and make commit history the revision log.
2. **Hono/Fastify API + separate React SPA + SQLite.** Leaner API surface and a clearer client/server split, but more routing, auth middleware, and deployment plumbing for the same features.
3. **Next.js + database-backed documents + periodic Git export.** Simpler writes, but it violates the "file on disk is the source of truth" requirement and makes history second-class.

The first approach won because it makes the brief's invariants structural rather than aspirational: the document service always writes the file and commits before returning; every read path takes the same ACL context.

## Decisions

### Runtime and data

- `node:sqlite` (`DatabaseSync`), WAL mode, FTS5. Verified on Node 26; no native module in the image.
- `DATA_DIR/workspaces/<id>/repo` is the workspace; folders are directories, documents are `.md`. Paths are derived from item IDs and validated names, never accepted from clients.
- SQLite holds users, groups, workspaces, item metadata, ACLs, sessions, tokens, write intents, idempotency responses, audit events, and the FTS index. It holds no document body.
- One app replica. A `globalThis` per-workspace promise mutex serializes writes across server-action and route-handler bundles.

### Authorization

- One resolver computes a capability by walking from the item to the root; the nearest matching level decides, deny wins at that level, `inherit_acl = 0` stops the walk, and no match means deny.
- Visibility additionally requires `view` on every ancestor folder. `edit` requires `view`; `manage_access` is independent of `view`.
- Organization administrators manage accounts/groups/workspaces but do not bypass content ACLs. Workspace administrators get implicit `view` + `manage_access` in their workspace, not `edit`.
- Delegated managers change `view`/`edit` rules only in their managed subtree. The change is simulated against the affected subtree and rejected if the manager's own effective access increases, including through a group or by removing a deny or toggling inheritance.
- Active status, memberships, token revocation, and ACLs are re-read on every request. Nothing ACL-related is cached across requests.

### Git write path

- `baseRevision` is the last commit that touched the path.
- The service writes an intent journal row before touching disk, writes via temp file + fsync + rename, commits with trailers, then updates SQLite/FTS in one transaction.
- Startup reconciliation repairs uncommitted files, imports external `.md` files, and recomputes revisions from Git. Git wins.
- Updates/restores accept an idempotency key; a deterministic fingerprint is used when no key is given. A retry finds the commit by its `Nocs-Request` trailer before checking the base revision.
- Restore validates that the target is in the document's path history and an ancestor of HEAD, then commits the blob as a new revision.

### Search

- FTS5 over normalized title/content; Arabic/Persian variants unified. The index updates synchronously with the save, so authorized results are visible immediately.
- Cursors bind the index generation, offset, query hash, workspace, and actor. Results are ACL-filtered while scanning; counts are authorized-only and capped.

### MCP

- `@modelcontextprotocol/server` 2.4.0, `createMcpHandler` with `legacy: 'stateless'` and JSON responses.
- Modern 2026-07-28 requests use the per-request `_meta` envelope and `server/discover`; verified against the running deployment. 2025-era clients use the stateless initialize path.
- A custom Bearer gate runs before the handler; `requireScopes` enforces `read`/`write`; handlers intersect scope with live ACLs.
- Hidden and absent documents are indistinguishable (`not_found`); a visible document without edit returns `forbidden`; conflicts carry `currentRevision`.

### UI

- shadcn/ui generated on the `ui-sdk-nova` base, so the visual system and the behavior/agent layer are the same primitive layer.
- UI SDK `Tree` for the folder hierarchy; the rest of the interactive surface comes from the generated wrappers (Button, Field, Select, Dialog, Menu, Tabs, Toggle, Switch, Toast, …).
- Reading Room visual identity and tokens in `DESIGN.md`; fonts vendored and loaded locally.
- Raw Markdown, a TipTap visual mode, and preview share one Markdown string. Opening Visual runs an mdast round-trip check; unsupported structure stays in raw mode.
- Theme is a cookie + CSS class; a blocking script is not needed. Dark/system follows `prefers-color-scheme` when no explicit preference is set.

## What was left to the builder

Exact component composition, popup placement, diff rendering, CSS spacing, and the wording of error states. The implementation follows the design system and the ui-sdk composition rules, with tests for labels and keyboard/agent operation.

## Risks and mitigations

- Single-replica mutex → documented; multi-replica needs a distributed lock.
- Beta dependencies (`@ui-sdk/*`, `@tiptap/markdown`) → exact versions pinned, raw editor is the fallback, tests cover the agent surface.
- New MCP SDK v2 → transport smoke-tested first; both legacy and modern requests verified.
- `node:sqlite` bundling → proven by build and the Docker runtime; fallback is `better-sqlite3` with the same schema.
