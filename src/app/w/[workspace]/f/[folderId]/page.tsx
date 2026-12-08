import { notFound } from "next/navigation"

import { FolderView } from "@/components/documents/folder-view"
import { pageActor } from "@/server/auth/current"
import { getWorkspaceBySlug } from "@/server/db/repo"
import { folderDocumentAuthors, listFolder } from "@/server/documents/service"
import { isAppError } from "@/server/errors"

export const dynamic = "force-dynamic"

export default async function FolderPage({
  params,
}: {
  params: Promise<{ workspace: string; folderId: string }>
}) {
  const { workspace, folderId } = await params
  const actor = await pageActor()
  const ws = getWorkspaceBySlug(workspace)
  if (!ws) notFound()

  let view: Awaited<ReturnType<typeof listFolder>> | null = null
  try {
    const candidate = listFolder(actor, folderId)
    if (candidate.folder.workspaceId === ws.id) view = candidate
  } catch (error) {
    if (!isAppError(error)) throw error
  }
  if (!view) notFound()

  const docPaths = view.children
    .filter((child) => child.kind === "document")
    .map((child) => child.path)
  const authorMap = await folderDocumentAuthors(actor, ws.id, docPaths)
  const authors = Object.fromEntries(authorMap.entries())

  return <FolderView workspaceSlug={ws.slug} view={view} authors={authors} />
}
