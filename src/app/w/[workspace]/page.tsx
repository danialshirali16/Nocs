import { notFound } from "next/navigation"

import { FolderView } from "@/components/documents/folder-view"
import { pageActor } from "@/server/auth/current"
import { getWorkspaceBySlug } from "@/server/db/repo"
import {
  folderDocumentAuthors,
  listFolder,
  rootItem,
  workspaceTree,
  type TreeNode,
} from "@/server/documents/service"
import { isAppError } from "@/server/errors"

export const dynamic = "force-dynamic"

function collectDocPaths(nodes: TreeNode[], paths: string[]): void {
  for (const node of nodes) {
    if (node.kind === "document") {
      paths.push(node.path)
    } else if (node.children) {
      collectDocPaths(node.children, paths)
    }
  }
}

export default async function WorkspaceHomePage({
  params,
}: {
  params: Promise<{ workspace: string }>
}) {
  const { workspace } = await params
  const actor = await pageActor()
  const ws = getWorkspaceBySlug(workspace)
  if (!ws) notFound()
  const root = rootItem(ws.id)
  if (!root) notFound()

  let view: Awaited<ReturnType<typeof listFolder>> | null = null
  let treeRoot: TreeNode | null = null
  try {
    view = listFolder(actor, root.id)
    treeRoot = workspaceTree(actor, ws.id).root
  } catch (error) {
    if (!isAppError(error)) throw error
  }
  if (!view) notFound()

  const docPaths: string[] = []
  if (treeRoot?.children) {
    collectDocPaths(treeRoot.children, docPaths)
  } else {
    for (const child of view.children) {
      if (child.kind === "document") docPaths.push(child.path)
    }
  }
  const authorMap = await folderDocumentAuthors(actor, ws.id, docPaths)
  const authors = Object.fromEntries(authorMap.entries())

  return (
    <FolderView
      workspaceSlug={ws.slug}
      view={view}
      authors={authors}
      workspaceTreeRoot={treeRoot ?? undefined}
    />
  )
}
