import { listUsers } from "@/server/db/repo"
import { UsersAdmin } from "./users-admin"

export const dynamic = "force-dynamic"

export default async function AdminUsersPage() {
  const users = listUsers().map((user) => ({
    id: user.id,
    name: user.name,
    email: user.email,
    isAdmin: Boolean(user.is_admin),
    isAgent: Boolean(user.is_agent),
    active: Boolean(user.active),
  }))
  return <UsersAdmin users={users} />
}
