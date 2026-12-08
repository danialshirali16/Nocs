import { promises as fs } from "node:fs"
import os from "node:os"
import path from "node:path"
import { beforeAll, describe, expect, test } from "vitest"

import {
  exportWorkspaceMarkdown,
  importMarkdownFolder,
  inspectMarkdownFolder,
} from "@/server/documents/migration"
import { documentHistory, searchDocuments } from "@/server/documents/service"
import { demoActor, demoWorkspace, seedDemoData } from "./fixtures"

const SAMPLE_RUNBOOKS = path.resolve("docs/sample-runbooks/platform-runbooks")

beforeAll(() => {
  seedDemoData()
})

describe("folder migration and clean Markdown export", () => {
  test("sample runbook folder passes filename, UTF-8, and relative-link inspection", async () => {
    const report = await inspectMarkdownFolder(SAMPLE_RUNBOOKS)
    expect(report.files.map((f) => f.normalizedPath)).toEqual([
      "database-failover.md",
      "incident-escalation.md",
      "oncall-triage.md",
      "README.md",
    ])
    expect(report.filenameErrors).toHaveLength(0)
    expect(report.encodingErrors).toHaveLength(0)
    expect(report.brokenLinks).toHaveLength(0)
    expect(report.validLinkCount).toBeGreaterThanOrEqual(7)
  })

  test("inspection flags invalid UTF-8, invalid filenames, and broken relative links", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "folio-inspect-bad-"))
    try {
      await fs.writeFile(
        path.join(dir, "broken.md"),
        "# Broken\n\nSee [Missing](./does-not-exist.md) and [Escape](../outside.md).\n",
        "utf8"
      )
      await fs.writeFile(path.join(dir, "invalid-utf8.md"), Buffer.from([0xff, 0xfe, 0x00]))
      await fs.writeFile(path.join(dir, "CON.md"), "# Reserved name\n", "utf8")

      const report = await inspectMarkdownFolder(dir)
      expect(report.encodingErrors.some((e) => e.relativePath === "invalid-utf8.md")).toBe(true)
      expect(report.filenameErrors.some((e) => e.relativePath === "CON.md")).toBe(true)
      expect(report.brokenLinks).toHaveLength(2)

      const strictAttempt = await importMarkdownFolder(demoActor("admin@folio.local"), {
        sourceDir: dir,
        workspaceId: demoWorkspace().id,
        destinationPath: "Should Not Import",
        strictLinks: true,
      })
      expect(strictAttempt.ok).toBe(false)
      expect(strictAttempt.imported).toHaveLength(0)
    } finally {
      await fs.rm(dir, { recursive: true, force: true })
    }
  })

  test("sample runbooks import cleanly, become searchable with Git history, and export as standalone Markdown", async () => {
    const admin = demoActor("admin@folio.local")
    const reader = demoActor("reader@folio.local")
    const workspace = demoWorkspace()
    const dest = `Platform Runbooks ${Date.now()}`

    const dryRun = await importMarkdownFolder(admin, {
      sourceDir: SAMPLE_RUNBOOKS,
      workspaceId: workspace.id,
      destinationPath: dest,
      dryRun: true,
      strictLinks: true,
    })
    expect(dryRun.ok).toBe(true)
    expect(dryRun.imported).toHaveLength(0)

    const imported = await importMarkdownFolder(admin, {
      sourceDir: SAMPLE_RUNBOOKS,
      workspaceId: workspace.id,
      destinationPath: dest,
      strictLinks: true,
    })
    expect(imported.ok).toBe(true)
    expect(imported.imported).toHaveLength(4)
    expect(imported.brokenLinks).toHaveLength(0)

    // Re-running import skips already-imported files idempotently.
    const repeat = await importMarkdownFolder(admin, {
      sourceDir: SAMPLE_RUNBOOKS,
      workspaceId: workspace.id,
      destinationPath: dest,
      strictLinks: true,
    })
    expect(repeat.ok).toBe(true)
    expect(repeat.imported).toHaveLength(0)
    expect(repeat.skippedExisting).toHaveLength(4)

    // Imported runbook is immediately searchable and has an attributed Git revision.
    const search = searchDocuments(reader, workspace.id, {
      query: "pg_ctl promote",
      includeCount: true,
    })
    expect(search.results.some((r) => r.title.includes("Database Failover"))).toBe(true)
    const failover = imported.imported.find((f) => f.path.endsWith("database-failover.md"))!
    const history = await documentHistory(admin, failover.documentId)
    expect(history.revisions).toHaveLength(1)
    expect(history.revisions[0]?.authorName).toBe("Amina Rahimi")

    // Export standalone Markdown for the imported folder and verify byte-for-byte hash parity + clean tree.
    const exportDir = await fs.mkdtemp(path.join(os.tmpdir(), "folio-export-test-"))
    const readerExportDir = await fs.mkdtemp(path.join(os.tmpdir(), "folio-export-reader-"))
    try {
      const exported = await exportWorkspaceMarkdown({
        workspaceId: workspace.id,
        outDir: exportDir,
        folderPath: dest,
        force: true,
      })
      expect(exported.ok).toBe(true)
      expect(exported.exportedFiles).toHaveLength(4)
      expect(exported.brokenLinks).toHaveLength(0)

      // No .git or SQLite artifacts in standalone export.
      const topEntries = await fs.readdir(exportDir)
      expect(topEntries.every((name) => !name.startsWith(".") && name.endsWith(".md"))).toBe(true)

      // Every exported file matches the original sample runbook SHA-256 exactly.
      const sourceInspection = await inspectMarkdownFolder(SAMPLE_RUNBOOKS)
      const sourceHashes = Object.fromEntries(
        sourceInspection.files.map((f) => [f.normalizedPath, f.sha256])
      )
      const exportHashes = Object.fromEntries(
        exported.exportedFiles.map((f) => [f.path, f.sha256])
      )
      expect(exportHashes).toEqual(sourceHashes)

      // ACL-scoped export for reader must exclude the hidden HR branch completely.
      const readerExport = await exportWorkspaceMarkdown({
        workspaceId: workspace.id,
        outDir: readerExportDir,
        actor: reader,
        force: true,
      })
      expect(readerExport.exportedFiles.some((f) => f.path.toLowerCase().includes("hr/"))).toBe(
        false
      )
    } finally {
      await fs.rm(exportDir, { recursive: true, force: true })
      await fs.rm(readerExportDir, { recursive: true, force: true })
    }
  })
})
