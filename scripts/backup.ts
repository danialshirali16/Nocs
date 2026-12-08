import { promises as fs } from "node:fs"
import path from "node:path"
import { backup } from "node:sqlite"

function arg(name: string, fallback?: string): string | undefined {
  const index = process.argv.indexOf(name)
  if (index >= 0 && process.argv[index + 1]) return process.argv[index + 1]
  return fallback
}

const dataArg = arg("--data")
if (dataArg) process.env.FOLIO_DATA_DIR = path.resolve(dataArg)

async function main() {
  const { config } = await import("@/server/config")
  const { getDb, closeDb } = await import("@/server/db/client")
  const outArg = arg("--out")
  if (!outArg) {
    console.error("Usage: pnpm backup --out <directory> [--data <data-dir>] [--force]")
    process.exit(2)
  }
  const out = path.resolve(outArg)
  const force = process.argv.includes("--force")
  const existing = await fs.readdir(out).catch(() => null)
  if (existing && existing.length > 0 && !force) {
    console.error(`Backup destination is not empty: ${out}. Use --force to replace it.`)
    process.exit(2)
  }
  await fs.mkdir(out, { recursive: true, mode: 0o700 })
  await fs.chmod(out, 0o700)

  let lock: Awaited<ReturnType<typeof fs.open>> | null = null
  try {
    lock = await fs.open(config.maintenanceLockPath, "wx")
  } catch {
    console.error("A maintenance operation is already running.")
    process.exit(2)
  }

  const pkg = JSON.parse(
    await fs.readFile(path.join(process.cwd(), "package.json"), "utf8")
  ) as { version?: string }

  const manifest: Record<string, unknown> = {
    createdAt: new Date().toISOString(),
    source: config.dataDir,
    app: "folio",
    appVersion: process.env.FOLIO_APP_VERSION || pkg.version || "0.1.0",
  }

  try {
    // Git repositories first, then the SQLite snapshot that references their commits.
    const workspacesOut = path.join(out, "workspaces")
    await fs.cp(path.join(config.dataDir, "workspaces"), workspacesOut, {
      recursive: true,
      force: true,
    })
    await fs.chmod(workspacesOut, 0o700)
    const dbOut = path.join(out, "mdspace.db")
    await fs.rm(dbOut, { force: true })
    const db = getDb()
    const schemaRow = db
      .prepare("SELECT MAX(version) AS version FROM schema_migrations")
      .get() as { version: number | null }
    manifest.schemaVersion = schemaRow?.version ?? 0
    await backup(db, dbOut)
    await fs.chmod(dbOut, 0o600)
    closeDb()

    manifest.workspaces = (await fs.readdir(workspacesOut)).length
    manifest.database = dbOut
    const manifestPath = path.join(out, "manifest.json")
    await fs.writeFile(manifestPath, JSON.stringify(manifest, null, 2), {
      encoding: "utf8",
      mode: 0o600,
    })
    await fs.chmod(manifestPath, 0o600)
    console.log(JSON.stringify({ ok: true, out, ...manifest }, null, 2))
  } finally {
    await lock.close()
    await fs.rm(config.maintenanceLockPath, { force: true })
  }
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
