import { cookies } from "next/headers"
import { notFound } from "next/navigation"

import { actorFromUser } from "@/server/auth/actor"
import { requirePageUser } from "@/server/auth/current"
import { getWorkspaceBySlug, isWorkspaceAdmin } from "@/server/db/repo"
import {
  listPinnedItems,
  listVisibleWorkspaces,
  workspaceAgentActivity,
  workspaceTree,
  type TreeNode,
} from "@/server/documents/service"
import type {
  ShellAgentActivity,
  ShellEditableFolder,
  ShellPinnedItem,
  ShellTreeNode,
  ShellUser,
  ShellWorkspace,
} from "@/components/shell/shell-types"

export type ShellData = {
  user: ShellUser
  workspaces: ShellWorkspace[]
  workspace: { id: string; name: string; slug: string }
  root: ShellTreeNode
  pins: ShellPinnedItem[]
  agentActivity: ShellAgentActivity
  editableFolders: ShellEditableFolder[]
  isWorkspaceAdmin: boolean
}

function collectEditableFolders(
  root: TreeNode,
  workspaceName: string
): ShellEditableFolder[] {
  const folders: ShellEditableFolder[] = []
  if (root.canEdit) {
    folders.push({ id: root.id, label: `${workspaceName} (root)`, path: "" })
  }
  const walk = (nodes: TreeNode[] | undefined) => {
    if (!nodes) return
    for (const node of nodes) {
      if (node.kind === "folder") {
        if (node.canEdit) {
          folders.push({
            id: node.id,
            label: node.path.replaceAll("/", " › "),
            path: node.path,
          })
        }
        walk(node.children)
      }
    }
  }
  walk(root.children)
  return folders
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
  const pins = listPinnedItems(actor, workspace.id, workspace.slug)
  const agentActivity = await workspaceAgentActivity(actor, workspace.id, workspace.slug, 15)
  const editableFolders = collectEditableFolders(tree.root, workspace.name)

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
      canEdit: tree.root.canEdit,
      canManage: tree.root.canManage,
      presentation: tree.root.presentation,
      children: tree.root.children,
    },
    pins,
    agentActivity,
    editableFolders,
    isWorkspaceAdmin: isWorkspaceAdmin(workspace.id, user.id),
  }
}

export async function loadOptionalShell(): Promise<ShellData | null> {
  const user = await requirePageUser()
  const actor = actorFromUser(user, "web")
  const workspaces = listVisibleWorkspaces(actor)
  if (workspaces.length === 0) return null
  const store = await cookies()
  const preferred = store.get("nocs_last_workspace")?.value
  const active =
    workspaces.find((workspace) => workspace.slug === preferred) ?? workspaces[0]
  if (!active) return null
  try {
    return await loadShell(active.slug)
  } catch {
    return null
  }
}
