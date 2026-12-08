import { cookies } from "next/headers"
import { notFound } from "next/navigation"

import { actorFromUser } from "@/server/auth/actor"
import { requirePageUser } from "@/server/auth/current"
import { getWorkspaceBySlug, isWorkspaceAdmin } from "@/server/db/repo"
import { listVisibleWorkspaces, workspaceTree } from "@/server/documents/service"
import type { ShellTreeNode, ShellUser, ShellWorkspace } from "@/components/shell/app-shell"

export type ShellData = {
  user: ShellUser
  workspaces: ShellWorkspace[]
  workspace: { id: string; name: string; slug: string }
  root: ShellTreeNode
  isWorkspaceAdmin: boolean
}

export async function loadShell(workspaceSlug: string): Promise<ShellData> {
  const user = await requirePageUser()
  const actor = actorFromUser(user, "web")
  const workspaces = listVisibleWorkspaces(actor).map((workspace) => ({
    slug: workspace.slug,
    name: workspace.name,
  }))
  const workspace = getWorkspaceBySlug(workspaceSlug)
  if (!workspace) notFound()
  let tree
  try {
    tree = workspaceTree(actor, workspace.id)
  } catch {
    notFound()
  }
  return {
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      isAdmin: Boolean(user.is_admin),
      isAgent: Boolean(user.is_agent),
    },
    workspaces,
    workspace: { id: workspace.id, name: workspace.name, slug: workspace.slug },
    root: {
      id: tree.root.id,
      kind: tree.root.kind,
      name: tree.root.name,
      path: tree.root.path,
      title: tree.root.title,
      children: tree.root.children,
    },
    isWorkspaceAdmin: isWorkspaceAdmin(workspace.id, user.id),
  }
}

export async function loadOptionalShell(): Promise<ShellData | null> {
  const user = await requirePageUser()
  const actor = actorFromUser(user, "web")
  const workspaces = listVisibleWorkspaces(actor)
  if (workspaces.length === 0) return null
  const store = await cookies()
  const preferred = store.get("folio_last_workspace")?.value
  const active =
    workspaces.find((workspace) => workspace.slug === preferred) ?? workspaces[0]
  if (!active) return null
  try {
    return await loadShell(active.slug)
  } catch {
    return null
  }
}
