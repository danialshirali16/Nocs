import { notFound } from "next/navigation"

import { ReadingView, type LatestRevision } from "@/components/documents/reading-view"
import type { TopBarCrumb } from "@/components/shell/page-top-bar"
import { pageActor } from "@/server/auth/current"
import { getWorkspaceBySlug } from "@/server/db/repo"
import {
  documentHistory,
  documentMeta,
  listFolder,
  readDocument,
} from "@/server/documents/service"
import { isAppError } from "@/server/errors"
import { displayDocumentTitle } from "@/lib/display"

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
  try {
    const meta = documentMeta(actor, docId)
    if (meta.item.workspace_id === ws.id) {
      access = meta.access
      document = await readDocument(actor, docId)
    }
  } catch (error) {
    if (!isAppError(error)) throw error
  }
  if (!document || !access) notFound()

  let latest: LatestRevision | null = null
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
      crumbs={crumbs}
    />
  )
}
