import { execFileSync } from "node:child_process"
import path from "node:path"

function arg(name: string): string | undefined {
  const index = process.argv.indexOf(name)
  if (index >= 0 && process.argv[index + 1]) return process.argv[index + 1]
  return undefined
}

const dataArg = arg("--data")
if (dataArg) process.env.NOCS_DATA_DIR = path.resolve(dataArg)

async function main() {
  const workspaceArg = arg("--workspace")
  const outArg = arg("--out")
  const folderArg = arg("--folder") ?? ""
  const actorEmail = arg("--actor")
  const withBackupArg = arg("--with-backup")
  const force = process.argv.includes("--force")

  if (!workspaceArg || !outArg) {
    console.error(
      "Usage: pnpm export:markdown --workspace <slug-or-id> --out <dir> [--folder <folder-path>] [--actor <email>] [--with-backup <backup-dir>] [--data <data-dir>] [--force]"
    )
    process.exit(2)
  }

  const { actorFromUser } = await import("@/server/auth/actor")
  const { closeDb } = await import("@/server/db/client")
  const { getUserByEmail } = await import("@/server/db/repo")
  const { resolveWorkspace } = await import("@/server/documents/service")
  const { exportWorkspaceMarkdown } = await import("@/server/documents/migration")

  const workspace = resolveWorkspace(workspaceArg)
  if (!workspace) {
    console.error(`Workspace not found: ${workspaceArg}`)
    process.exit(1)
  }

  let actor
  if (actorEmail) {
    const user = getUserByEmail(actorEmail)
    if (!user) {
      console.error(`Actor account not found: ${actorEmail}`)
      process.exit(1)
    }
    actor = actorFromUser(user, "web")
  }

  const result = await exportWorkspaceMarkdown({
    workspaceId: workspace.id,
    outDir: path.resolve(outArg),
    folderPath: folderArg,
    actor,
    force,
  })
  closeDb()

  let backupArchive: Record<string, unknown> | undefined
  if (withBackupArg) {
    const backupArgs = ["--silent", "exec", "tsx", "scripts/ops/backup.ts", "--out", path.resolve(withBackupArg)]
    if (dataArg) backupArgs.push("--data", path.resolve(dataArg))
    if (force) backupArgs.push("--force")
    const raw = execFileSync("pnpm", backupArgs, {
      cwd: process.cwd(),
      env: process.env,
      encoding: "utf8",
    })
    backupArchive = JSON.parse(raw) as Record<string, unknown>
  }

  console.log(
    JSON.stringify(
      {
        ...result,
        ...(backupArchive ? { backupArchive } : {}),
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
