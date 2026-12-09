# MCP Contract: Protected Files, Folders, and Proposals

This document locks down the Nocs MCP write contract for protected files and folders (`T14`).

## Decision: Extend `update_document` (No Separate Proposal Tool Required)

Nocs keeps its 4-tool MCP surface (`search_documents`, `read_document`, `create_document`, `update_document`) intact so existing `v0.2` MCP clients, harnesses, and agent prompts continue working without breaking tool discovery or call wiring.

Instead of splitting draft writes and protected writes across two separate tools, `update_document` handles both policies through one backwards-compatible response contract:

- **Unprotected (draft) folders and documents:** `update_document` publishes directly to Git, canonical Markdown on disk, and the FTS search index, returning:
  ```json
  {
    "status": "published",
    "revision": "<new-git-sha>"
  }
  ```
- **Protected folders and documents (`require_approval = 1` on the item or any ancestor folder), or when `propose: true` is passed:** `update_document` validates `baseRevision`, stores the edit as a pending row in `proposals` (plus any ACL-checked `proposal_citations`), and leaves the canonical `.md` file, Git HEAD, and search index completely untouched, returning:
  ```json
  {
    "status": "proposed",
    "revision": "<unchanged-base-git-sha>",
    "proposalId": "<proposal-uuid>"
  }
  ```

### Why this contract?

1. **Backwards compatibility:** Existing MCP callers that read `{ revision }` on draft folders still receive `revision` pointing at the newly committed Git SHA, plus the additive `status: "published"` field.
2. **Zero-surprise policy enforcement:** When an admin enables approval protection on an existing folder (for example `Runbooks/` or `Policies/`), connected AI agents do not crash with an unknown-tool error or bypass protection—the server transparently routes their edits into pending proposals and signals `status: "proposed"` + `proposalId`.
3. **Optional voluntary proposals:** Agents working in unprotected draft folders can still opt into human review by passing `propose: true`.

## `update_document` Input Schema

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `documentId` | `string` (UUID) | Yes | Document ID returned by `search_documents` or `create_document`. |
| `baseRevision` | `string` | Yes | Current Git revision from `read_document`. Checked before direct publish or proposal creation, and re-checked under `withKeyLock(workspaceId)` during `publishProposal()`. |
| `markdown` | `string` | Yes | Full replacement UTF-8 Markdown content. |
| `title` | `string` (1–200 chars) | No | Optional short title for the proposal when routed into review. |
| `propose` | `boolean` | No | When `true`, forces creation of a pending proposal even on unprotected folders. |
| `idempotencyKey` | `string` (1–200 chars) | No | Retrying with the same key replays the original `{ status, revision, proposalId? }` response without creating duplicate proposals or commits. |
| `evidence` | `EditEvidenceInput` | No | Optional structured edit evidence (`reason`, `assumptions`, `verificationPoints`, and `citations` with `internal`, `external`, or `inferred` kinds). |

## `update_document` Output Schema

```json
{
  "status": "published" | "proposed",
  "revision": "string",
  "proposalId": "string (present only when status === \"proposed\")"
}
```

## Security & Approval Invariants

1. **Ancestor protection cannot be bypassed by ACL cutoffs:** If any ancestor folder has `require_approval = 1`, every descendant folder and document inherits protection even when `inherit_acl = 0`.
2. **Independent human approval only:** AI agents (`is_agent = 1`), non-approvers, and the original proposer (`proposer_user_id === actor.userId`) are rejected by `publishProposal()`. Only a distinct human user with `effectiveView` and (`isWorkspaceAdmin` or `effectiveManage`) can publish a proposal.
3. **No premature canonical or search mutation:** Pending proposals never write to the workspace Git repository, canonical `.md` file, `documents`, or `documents_fts` until `publishProposal()` succeeds.
4. **Freshness check under workspace lock:** `publishProposal()` acquires `withKeyLock(workspaceId)` and verifies Git `lastTouchRevision(relPath) === proposal.base_revision`. If the document changed after the proposal was drafted, `publishProposal()` fails with `409 conflict` (`currentRevision` included) so a fresh review is required.
5. **Audit & Git lineage:** Published proposals preserve the original proposer as the Git commit author, retain `Nocs-Actor-Id`, `Nocs-Actor-Type`, `Nocs-Source`, and `Nocs-Token-Id` from the proposer, and append `Nocs-Proposal`, `Nocs-Approver`, and `Nocs-Approver-Name` trailers.
6. **Restore safety:** On protected documents, non-approvers (and all AI agents) restoring an earlier revision are routed into a pending restore proposal (`restore_of = targetRevision`). Authorized human approvers retain direct restore so incident rollbacks stay fast while preserving prior revisions.
7. **A3 invisibility preserved:** Hidden documents and folders return `not_found` for `update_document`, `publishProposal()`, and proposal listings; internal evidence citations never cache titles, paths, or excerpts from restricted sources.
