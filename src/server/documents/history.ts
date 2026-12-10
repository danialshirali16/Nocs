import { effectiveView, loadAclContext } from "@/server/acl/resolve"
import type { Actor } from "@/server/auth/actor"
import { workspaceRepoDir } from "@/server/config"
import type { ItemRow } from "@/server/db/repo"
import { repoForItem, rootItem, type RevisionView } from "@/server/documents/common"
import {
  diffFile,
  isRevisionInHistory,
  lastTouchRevision,
  latestAuthorsByPath,
  listRevisions,
  showFile,
  type RevisionInfo,
} from "@/server/documents/git"
import { documentMeta } from "@/server/documents/read"
import { InvalidInputError, NotFoundError } from "@/server/errors"

function toRevisionView(revision: RevisionInfo, current: string | null): RevisionView {
  return {
    revision: revision.revision,
    authorName: revision.authorName,
    authorEmail: revision.authorEmail,
    authorId: revision.trailers.Actor ?? null,
    actorType: revision.trailers["Actor-Type"] ?? null,
    source: revision.trailers.Source ?? null,
    tokenId: revision.trailers.Token ?? null,
    date: revision.date,
    subject: revision.subject,
    restoreOf: revision.trailers["Restore-Of"] ?? null,
    proposalId: revision.trailers.Proposal ?? null,
    approverId: revision.trailers.Approver ?? null,
    approverName: revision.trailers["Approver-Name"] ?? null,
    current: revision.revision === current,
  }
}

export async function documentHistory(actor: Actor, documentId: string): Promise<{
  document: ItemRow
  currentRevision: string | null
  revisions: RevisionView[]
}> {
  const meta = documentMeta(actor, documentId)
  const repo = await repoForItem(meta.item)
  const current = await lastTouchRevision(repo, meta.item.path)
  const revisions = await listRevisions(repo, meta.item.path)
  return {
    document: meta.item,
    currentRevision: current,
    revisions: revisions.map((revision) => toRevisionView(revision, current)),
  }
}

export async function documentDiff(
  actor: Actor,
  documentId: string,
  input: { from?: string; to?: string }
): Promise<{ from: string | null; to: string; diff: string; currentRevision: string | null }> {
  const meta = documentMeta(actor, documentId)
  const repo = await repoForItem(meta.item)
  const current = await lastTouchRevision(repo, meta.item.path)
  if (!current) throw new NotFoundError("This document has no revisions")
  const to = input.to ?? current
  let from = input.from ?? null
  if (!from) {
    const revisions = await listRevisions(repo, meta.item.path)
    const index = revisions.findIndex((revision) => revision.revision === to)
    from = index >= 0 && index + 1 < revisions.length ? revisions[index + 1].revision : null
  }
  if (!(await isRevisionInHistory(repo, meta.item.path, to))) {
    throw new InvalidInputError("Unknown revision")
  }
  if (from && !(await isRevisionInHistory(repo, meta.item.path, from))) {
    throw new InvalidInputError("Unknown revision")
  }
  const diff = await diffFile(repo, from, to, meta.item.path)
  return { from, to, diff, currentRevision: current }
}

export async function readDocumentAtRevision(
  actor: Actor,
  documentId: string,
  revision: string
): Promise<string | null> {
  const meta = documentMeta(actor, documentId)
  const repo = await repoForItem(meta.item)
  if (!(await isRevisionInHistory(repo, meta.item.path, revision))) {
    throw new InvalidInputError("Unknown revision")
  }
  return showFile(repo, revision, meta.item.path)
}

export async function folderDocumentAuthors(
  actor: Actor,
  workspaceId: string,
  documentPaths: string[]
): Promise<
  Map<string, { revision: string; name: string; actorType: string | null; source: string | null }>
> {
  const root = rootItem(workspaceId)
  if (!root) return new Map()
  const ctx = loadAclContext(actor.userId, workspaceId)
  if (!effectiveView(ctx, root.id).allowed) return new Map()
  const allowedPaths = new Set<string>()
  for (const item of ctx.items.values()) {
    if (item.kind === "document" && effectiveView(ctx, item.id).allowed) {
      allowedPaths.add(item.path)
    }
  }
  const visiblePaths = documentPaths.filter((docPath) => allowedPaths.has(docPath))
  if (visiblePaths.length === 0) return new Map()
  const repo = workspaceRepoDir(workspaceId)
  return latestAuthorsByPath(repo, visiblePaths)
}
