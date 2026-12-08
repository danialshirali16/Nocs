import path from "node:path"

function arg(name: string): string | undefined {
  const index = process.argv.indexOf(name)
  if (index >= 0 && process.argv[index + 1]) return process.argv[index + 1]
  return undefined
}

const dataArg = arg("--data")
if (dataArg) process.env.FOLIO_DATA_DIR = path.resolve(dataArg)

async function main() {
  const fromArg = arg("--from")
  const workspaceArg = arg("--workspace")
  const intoArg = arg("--into") ?? ""
  const actorEmail = arg("--actor")
  const dryRun = process.argv.includes("--dry-run")
  const strictLinks = process.argv.includes("--strict-links")

  if (!fromArg || !workspaceArg) {
    console.error(
      "Usage: pnpm import:folder --from <markdown-dir> --workspace <slug-or-id> [--into <folder-path>] [--actor <email>] [--data <data-dir>] [--dry-run] [--strict-links]"
    )
    process.exit(2)
  }

  const { actorFromUser } = await import("@/server/auth/actor")
  const { closeDb } = await import("@/server/db/client")
  const { getUserByEmail, listUsers } = await import("@/server/db/repo")
  const { resolveWorkspace } = await import("@/server/documents/service")
  const { importMarkdownFolder } = await import("@/server/documents/migration")

  const workspace = resolveWorkspace(workspaceArg)
  if (!workspace) {
    console.error(`Workspace not found: ${workspaceArg}`)
    process.exit(1)
  }

  const user = actorEmail
    ? getUserByEmail(actorEmail)
    : listUsers().find((candidate) => candidate.is_admin === 1 && candidate.active === 1)
  if (!user) {
    console.error(
      actorEmail
        ? `Actor account not found: ${actorEmail}`
        : "No active organization administrator found; pass --actor <email>."
    )
    process.exit(1)
  }

  const actor = actorFromUser(user, "web")
  const result = await importMarkdownFolder(actor, {
    sourceDir: path.resolve(fromArg),
    workspaceId: workspace.id,
    destinationPath: intoArg,
    dryRun,
    strictLinks,
  })

  closeDb()
  console.log(JSON.stringify(result, null, 2))
  if (!result.ok) process.exit(1)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
