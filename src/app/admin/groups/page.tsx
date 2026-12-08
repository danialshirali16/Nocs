import { listGroupMembers, listGroups, listUsers } from "@/server/db/repo"
import { GroupsAdmin } from "./groups-admin"

export const dynamic = "force-dynamic"

export default async function AdminGroupsPage() {
  const groups = listGroups().map((group) => ({
    id: group.id,
    name: group.name,
    members: listGroupMembers(group.id).map((member) => ({
      id: member.id,
      name: member.name,
      email: member.email,
      isAgent: Boolean(member.is_agent),
    })),
  }))
  const users = listUsers()
    .filter((user) => user.active)
    .map((user) => ({
      id: user.id,
      name: user.name,
      email: user.email,
      isAgent: Boolean(user.is_agent),
    }))
  return <GroupsAdmin groups={groups} users={users} />
}
