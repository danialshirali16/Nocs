import { notFound } from "next/navigation"

import { EditorShell } from "@/components/editor/editor-shell"
import type { TopBarCrumb } from "@/components/shell/page-top-bar"
import { displayDocumentTitle } from "@/lib/display"
import type { ItemPresentation } from "@/lib/presentation"
import { pageActor } from "@/server/auth/current"
import { getWorkspaceBySlug } from "@/server/db/repo"
import {
  documentMeta,
  getDocumentPresentation,
  listFolder,
  readDocument,
} from "@/server/documents/service"
import { isAppError } from "@/server/errors"

export const dynamic = "force-dynamic"

export default async function EditDocumentPage({
  params,
  searchParams,
}: {
  params: Promise<{ workspace: string; docId: string }>
  searchParams: Promise<{ mode?: string }>
}) {
  const { workspace, docId } = await params
  const query = await searchParams
  const actor = await pageActor()
  const ws = getWorkspaceBySlug(workspace)
  if (!ws) notFound()

  let document: Awaited<ReturnType<typeof readDocument>> | null = null
  let requireApproval = false
  let approvalSourceName: string | null = null
  try {
    const meta = documentMeta(actor, docId)
    if (meta.item.workspace_id === ws.id && meta.access.edit.allowed) {
      document = await readDocument(actor, docId)
      requireApproval = meta.approvalPolicy.required
      approvalSourceName = meta.approvalPolicy.sourceItemName
    }
  } catch (error) {
    if (!isAppError(error)) throw error
  }
  if (!document) notFound()

  let presentation: ItemPresentation | null = null
  try {
    presentation = getDocumentPresentation(actor, docId)
  } catch {
    presentation = null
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
      // Keep the workspace and document crumbs.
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
    <EditorShell
      document={document}
      workspaceSlug={ws.slug}
      crumbs={crumbs}
      initialMode={query.mode === "visual" ? "visual" : "markdown"}
      requireApproval={requireApproval}
      approvalSourceName={approvalSourceName}
      initialPresentation={presentation}
    />
  )
}
