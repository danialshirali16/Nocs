import { promises as fs } from "node:fs"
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
  if (!fromArg) {
    console.error("Usage: pnpm restore --from <backup> [--data <data-dir>] [--force]")
    process.exit(2)
  }
  const from = path.resolve(fromArg)
  const manifestPath = path.join(from, "manifest.json")
  const manifest = JSON.parse(await fs.readFile(manifestPath, "utf8")) as {
    createdAt?: string
  }
  const backupDb = path.join(from, "mdspace.db")
  const backupWorkspaces = path.join(from, "workspaces")
  await fs.access(backupDb)
  await fs.access(backupWorkspaces)

  const { config } = await import("@/server/config")
  const force = process.argv.includes("--force")
  const existing = await fs.readdir(config.dataDir).catch(() => null)
  if (existing && existing.length > 0 && !force) {
    console.error(
      `Target data directory is not empty: ${config.dataDir}. Stop the app and use --force to replace it.`
    )
    process.exit(2)
  }
  if (existing) {
    for (const entry of existing) {
      await fs.rm(path.join(config.dataDir, entry), { recursive: true, force: true })
    }
  }
  await fs.mkdir(config.dataDir, { recursive: true })

  let lock: Awaited<ReturnType<typeof fs.open>> | null = null
  try {
    lock = await fs.open(config.maintenanceLockPath, "wx")
  } catch {
    console.error("A maintenance operation is already running.")
    process.exit(2)
  }

  try {
    await fs.cp(backupWorkspaces, path.join(config.dataDir, "workspaces"), {
      recursive: true,
    })
    await fs.copyFile(backupDb, path.join(config.dataDir, "mdspace.db"))

    const { closeDb } = await import("@/server/db/client")
    closeDb()
    const { reindexAll } = await import("@/server/documents/reconcile")
    const result = await reindexAll()
    console.log(
      JSON.stringify(
        {
          ok: true,
          restoredFrom: from,
          createdAt: manifest.createdAt,
          dataDir: config.dataDir,
          ...result,
        },
        null,
        2
      )
    )
  } finally {
    await lock.close()
    await fs.rm(config.maintenanceLockPath, { force: true })
  }
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
