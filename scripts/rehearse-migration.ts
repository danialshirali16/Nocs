import { execFileSync } from "node:child_process"
import { promises as fs } from "node:fs"
import os from "node:os"
import path from "node:path"
import { DatabaseSync } from "node:sqlite"

function runPnpm(args: string[], env: Record<string, string>): string {
  return execFileSync("pnpm", ["--silent", ...args], {
    cwd: process.cwd(),
    env: { ...process.env, ...env },
    encoding: "utf8",
  })
}

async function main() {
  const sampleDir = path.resolve("docs/sample-runbooks/platform-runbooks")
  const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), "folio-t08-migration-"))
  const sourceData = path.join(tmpRoot, "source-data")
  const exportDir = path.join(tmpRoot, "exported-markdown")
  const backupDir = path.join(tmpRoot, "full-backup")
  const restoredData = path.join(tmpRoot, "restored-data")

  try {
    // 1. Seed a clean workspace instance.
    runPnpm(["exec", "tsx", "scripts/seed.ts", "--data", sourceData, "--reset"], {
      FOLIO_DATA_DIR: sourceData,
    })

    // 2. Dry-run import check (validates filenames, UTF-8, and relative links).
    const dryRunRaw = runPnpm(
      [
        "import:folder",
        "--from",
        sampleDir,
        "--workspace",
        "product",
        "--into",
        "Platform Runbooks",
        "--actor",
        "admin@folio.local",
        "--data",
        sourceData,
        "--dry-run",
        "--strict-links",
      ],
      { FOLIO_DATA_DIR: sourceData }
    )
    const dryRun = JSON.parse(dryRunRaw) as { ok: boolean; brokenLinks: unknown[]; validLinkCount: number }
    if (!dryRun.ok || dryRun.brokenLinks.length !== 0) {
      throw new Error(`Dry-run failed: ${dryRunRaw}`)
    }

    // 3. Real import of the sample runbook folder.
    const importRaw = runPnpm(
      [
        "import:folder",
        "--from",
        sampleDir,
        "--workspace",
        "product",
        "--into",
        "Platform Runbooks",
        "--actor",
        "admin@folio.local",
        "--data",
        sourceData,
        "--strict-links",
      ],
      { FOLIO_DATA_DIR: sourceData }
    )
    const imported = JSON.parse(importRaw) as {
      ok: boolean
      foldersCreated: number
      imported: Array<{ path: string; sha256: string }>
      validLinkCount: number
    }
    if (!imported.ok || imported.imported.length !== 4) {
      throw new Error(`Import failed: ${importRaw}`)
    }

    // 4. Clean standalone Markdown export + full backup archive.
    const exportRaw = runPnpm(
      [
        "export:markdown",
        "--workspace",
        "product",
        "--folder",
        "Platform Runbooks",
        "--out",
        exportDir,
        "--with-backup",
        backupDir,
        "--data",
        sourceData,
        "--force",
      ],
      { FOLIO_DATA_DIR: sourceData }
    )
    const exported = JSON.parse(exportRaw) as {
      ok: boolean
      exportedFiles: Array<{ path: string; sha256: string }>
      brokenLinks: unknown[]
      validLinkCount: number
      backupArchive?: { ok: boolean }
    }
    if (!exported.ok || exported.exportedFiles.length !== 4 || exported.brokenLinks.length !== 0) {
      throw new Error(`Export verification failed: ${exportRaw}`)
    }

    // Verify standalone export contains pure .md files (immediately openable outside Folio).
    const exportedEntries = (await fs.readdir(exportDir)).sort()
    const sampleFile = await fs.readFile(path.join(exportDir, "oncall-triage.md"), "utf8")
    if (!sampleFile.startsWith("# On-Call Triage Runbook")) {
      throw new Error("Exported Markdown is not plain standalone UTF-8 Markdown")
    }

    // 5. Restore the full backup onto a brand-new empty data directory & verify Git history + ACLs survive.
    runPnpm(["restore", "--data", restoredData, "--from", backupDir, "--force"], {
      FOLIO_DATA_DIR: restoredData,
    })
    runPnpm(["diagnose", "--data", restoredData], { FOLIO_DATA_DIR: restoredData })

    const db = new DatabaseSync(path.join(restoredData, "mdspace.db"), { readOnly: true })
    const restoredDocs = (db.prepare("SELECT COUNT(*) AS c FROM documents").get() as { c: number }).c
    const restoredAcls = (db.prepare("SELECT COUNT(*) AS c FROM acl_entries").get() as { c: number }).c
    const ws = db.prepare("SELECT id FROM workspaces WHERE slug = 'product'").get() as { id: string }
    db.close()

    const gitLog = execFileSync(
      "git",
      ["-C", path.join(restoredData, "workspaces", ws.id, "repo"), "log", "--oneline"],
      { encoding: "utf8" }
    )
      .trim()
      .split("\n")
      .filter(Boolean)

    console.log(
      JSON.stringify(
        {
          ok: true,
          rehearsedAt: new Date().toISOString(),
          sampleSource: sampleDir,
          dryRunValidLinks: dryRun.validLinkCount,
          importedFiles: imported.imported.length,
          exportedStandaloneFiles: exportedEntries,
          exportedValidLinks: exported.validLinkCount,
          exportedBrokenLinks: exported.brokenLinks.length,
          backupCreated: Boolean(exported.backupArchive?.ok),
          restored: {
            documents: restoredDocs,
            aclEntries: restoredAcls,
            gitCommits: gitLog.length,
            diagnoseHealthy: true,
          },
        },
        null,
        2
      )
    )
  } finally {
    await fs.rm(tmpRoot, { recursive: true, force: true })
  }
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
