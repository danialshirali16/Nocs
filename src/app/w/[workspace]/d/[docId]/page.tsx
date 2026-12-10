import { notFound } from "next/navigation"

import type { DocumentContributor } from "@/components/documents/contributor-avatars"
import { ReadingView, type LatestRevision } from "@/components/documents/reading-view"
import type { TopBarCrumb } from "@/components/shell/page-top-bar"
import { displayDocumentTitle } from "@/lib/display"
import type { ItemPresentation } from "@/lib/presentation"
import { pageActor } from "@/server/auth/current"
import { getWorkspaceBySlug } from "@/server/db/repo"
import {
  documentHistory,
  documentMeta,
  getDocumentPresentation,
  isPinnedForActor,
  listFolder,
  readDocument,
  recordDocumentView,
} from "@/server/documents/service"
import { isAppError } from "@/server/errors"

export const dynamic = "force-dynamic"

export default async function DocumentPage({
  params,
}: {
  params: Promise<{ workspace: string; docId: string }>
}) {
  const { workspace, docId } = await params
  const actor = await pageActor()
  const ws = getWorkspaceBySlug(workspace)
  if (!ws) notFound()

  let document: Awaited<ReturnType<typeof readDocument>> | null = null
  let access: Awaited<ReturnType<typeof documentMeta>>["access"] | null = null
  let requireApproval = false
  let approvalSourceName: string | null = null
  try {
    const meta = documentMeta(actor, docId)
    if (meta.item.workspace_id === ws.id) {
      access = meta.access
      requireApproval = meta.approvalPolicy.required
      approvalSourceName = meta.approvalPolicy.sourceItemName
      document = await readDocument(actor, docId)
    }
  } catch (error) {
    if (!isAppError(error)) throw error
  }
  if (!document || !access) notFound()

  try {
    recordDocumentView(actor, docId)
  } catch {
    // Non-fatal: reading must still succeed if view tracking cannot write.
  }

  let presentation: ItemPresentation | null = null
  let pinned = false
  try {
    presentation = getDocumentPresentation(actor, docId)
    pinned = isPinnedForActor(actor, docId)
  } catch {
    presentation = null
    pinned = false
  }

  let latest: LatestRevision | null = null
  const contributors: DocumentContributor[] = []
  try {
    const history = await documentHistory(actor, docId)
    const revision = history.revisions[0]
    if (revision) {
      latest = {
        revision: revision.revision,
        authorName: revision.authorName,
        actorType: revision.actorType,
        source: revision.source,
        date: revision.date,
      }
    }
    const seen = new Set<string>()
    for (const entry of history.revisions) {
      const key = `${entry.actorType ?? "user"}:${entry.authorName}`
      if (seen.has(key)) continue
      seen.add(key)
      contributors.push({
        name: entry.authorName,
        actorType: entry.actorType,
        source: entry.source,
        latestDate: entry.date,
        latestRevision: entry.revision,
      })
      if (contributors.length >= 3) break
    }
  } catch {
    // A readable working file can exist before its first revision.
  }

  const folderCrumbs: TopBarCrumb[] = []
  if (document.parentId) {
    try {
      const parent = listFolder(actor, document.parentId)
      for (const [index, crumb] of parent.breadcrumbs.entries()) {
        if (index === 0 && crumb.name === ws.name) continue
        folderCrumbs.push({ label: crumb.name, href: `/w/${ws.slug}/f/${crumb.id}` })
      }
    } catch {
      // The top bar still shows the workspace and document.
    }
  }

  const heading = /^#\s+(.+)$/m.exec(document.content)?.[1]?.trim()
  const title = heading || displayDocumentTitle(document.name)
  const crumbs: TopBarCrumb[] = [
    { label: ws.name, href: `/w/${ws.slug}` },
    ...folderCrumbs,
    { label: title, icon: "document" },
  ]

  return (
    <ReadingView
      workspaceSlug={ws.slug}
      document={document}
      access={access}
      latest={latest}
      contributors={contributors}
      crumbs={crumbs}
      presentation={presentation}
      pinned={pinned}
      requireApproval={requireApproval}
      approvalSourceName={approvalSourceName}
    />
  )
}
