import { requirePageUser } from "@/server/auth/current"
import { listUsers, listWorkspaceAdmins, listWorkspaces } from "@/server/db/repo"
import { WorkspacesAdmin } from "./workspaces-admin"

export const dynamic = "force-dynamic"

export default async function AdminWorkspacesPage() {
  const user = await requirePageUser()
  const workspaces = listWorkspaces().map((workspace) => ({
    id: workspace.id,
    name: workspace.name,
    slug: workspace.slug,
    admins: listWorkspaceAdmins(workspace.id).map((admin) => ({
      id: admin.id,
      name: admin.name,
      email: admin.email,
      isAgent: Boolean(admin.is_agent),
    })),
  }))
  const users = listUsers()
    .filter((candidate) => candidate.active)
    .map((candidate) => ({
      id: candidate.id,
      name: candidate.name,
      email: candidate.email,
      isAgent: Boolean(candidate.is_agent),
    }))
  return <WorkspacesAdmin workspaces={workspaces} users={users} selfId={user.id} />
}
