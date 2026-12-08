import { randomUUID } from "node:crypto"

async function main() {
  const { config } = await import("@/server/config")
  const repo = await import("@/server/db/repo")
  if (repo.listUsers().length > 0) {
    console.log("Bootstrap skipped: accounts already exist.")
    return
  }
  const password = config.bootstrapAdminPassword
  if (!password) {
    throw new Error("FOLIO_ADMIN_PASSWORD is required to bootstrap the first administrator")
  }
  const { hashPassword } = await import("@/server/auth/password")
  const { actorFromUser } = await import("@/server/auth/actor")
  const { createTeamWorkspace } = await import("@/server/admin")

  const id = randomUUID()
  repo.createUser({
    id,
    email: config.bootstrapAdminEmail,
    name: "Administrator",
    passwordHash: await hashPassword(password),
    isAdmin: true,
  })
  const admin = repo.getUserById(id)
  if (!admin) throw new Error("Administrator creation failed")
  const actor = actorFromUser(admin, "web")
  const workspace = await createTeamWorkspace(actor, {
    name: "General",
    adminUserIds: [id],
  })
  console.log(
    JSON.stringify(
      {
        ok: true,
        admin: config.bootstrapAdminEmail,
        workspace: workspace.slug,
        note: "Change the administrator password after the first sign-in (not supported by the UI in this MVP; see README).",
      },
      null,
      2
    )
  )
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
