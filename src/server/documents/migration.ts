import { createHash } from "node:crypto"
import { promises as fs } from "node:fs"
import path from "node:path"

import type { Actor } from "@/server/auth/actor"
import { effectiveView, loadAclContext } from "@/server/acl/resolve"
import { config, workspaceRepoDir } from "@/server/config"
import {
  getItemByPathKey,
  getWorkspaceById,
  listWorkspaceItems,
} from "@/server/db/repo"
import {
  createDocument,
  createFolder,
  rootItem,
} from "@/server/documents/service"
import {
  joinPath,
  normalizeName,
  pathKeyFor,
  pathKeyOf,
} from "@/server/documents/paths"
import { InvalidInputError, NotFoundError } from "@/server/errors"

export type BrokenLink = {
  sourceFile: string
  target: string
  resolvedTarget: string
  reason: "escapes_root" | "target_missing"
}

export type InspectedFile = {
  relativePath: string
  normalizedPath: string
  pathKey: string
  content: string
  sha256: string
  bytes: number
}

export type FolderInspection = {
  sourceDir: string
  files: InspectedFile[]
  skippedNonMarkdown: string[]
  skippedSymlinks: string[]
  filenameErrors: Array<{ relativePath: string; error: string }>
  encodingErrors: Array<{ relativePath: string; error: string }>
  brokenLinks: BrokenLink[]
  validLinkCount: number
}

const EXTERNAL_SCHEME_RE = /^[a-z][a-z0-9+.-]*:/i

function stripCodeBlocks(markdown: string): string {
  // Remove fenced code blocks and inline code spans before scanning Markdown links.
  const withoutFences = markdown.replace(/```[\s\S]*?```/g, "")
  return withoutFences.replace(/`[^`\n]*`/g, "")
}

export function extractMarkdownLinks(markdown: string): string[] {
  const cleaned = stripCodeBlocks(markdown)
  const targets: string[] = []

  // Inline links [text](target) and images ![alt](target)
  const inlineRe = /!?\[[^\]]*\]\(\s*<?([^)\s>]+)>?(?:\s+["'][^"']*["'])?\s*\)/g
  let match: RegExpExecArray | null
  while ((match = inlineRe.exec(cleaned)) !== null) {
    if (match[1]) targets.push(match[1].trim())
  }

  // Reference link definitions [id]: target
  const refRe = /^\s*\[[^\]]+\]:\s*<?([^\s>]+)>?/gm
  while ((match = refRe.exec(cleaned)) !== null) {
    if (match[1]) targets.push(match[1].trim())
  }

  return targets
}

export async function inspectMarkdownFolder(sourceDir: string): Promise<FolderInspection> {
  const resolvedRoot = path.resolve(sourceDir)
  const rootStat = await fs.stat(resolvedRoot).catch(() => null)
  if (!rootStat || !rootStat.isDirectory()) {
    throw new InvalidInputError(`Source folder does not exist or is not a directory: ${resolvedRoot}`)
  }

  const files: InspectedFile[] = []
  const skippedNonMarkdown: string[] = []
  const skippedSymlinks: string[] = []
  const filenameErrors: Array<{ relativePath: string; error: string }> = []
  const encodingErrors: Array<{ relativePath: string; error: string }> = []
  const seenKeys = new Map<string, string>()
  const decoder = new TextDecoder("utf-8", { fatal: true })

  const stack = [""]
  while (stack.length > 0) {
    const relDir = stack.pop() ?? ""
    const absDir = path.join(resolvedRoot, relDir)
    const entries = await fs.readdir(absDir, { withFileTypes: true })
    entries.sort((a, b) => a.name.localeCompare(b.name))

    for (const entry of entries) {
      if (entry.name === ".git" || entry.name.startsWith(".")) continue
      const rel = relDir ? `${relDir}/${entry.name}` : entry.name
      if (entry.isSymbolicLink()) {
        skippedSymlinks.push(rel)
        continue
      }
      if (entry.isDirectory()) {
        stack.push(rel)
        continue
      }
      if (!entry.isFile()) continue
      if (!entry.name.toLowerCase().endsWith(".md")) {
        skippedNonMarkdown.push(rel)
        continue
      }

      // Validate every folder segment and document filename using canonical server rules.
      const segments = rel.split("/")
      const filename = segments.pop() ?? ""
      const normalizedSegments: string[] = []
      let nameError: string | null = null
      for (const seg of segments) {
        try {
          normalizedSegments.push(normalizeName(seg, "folder").name)
        } catch (error) {
          nameError = error instanceof Error ? error.message : String(error)
          break
        }
      }
      let normalizedFilename = filename
      if (!nameError) {
        try {
          normalizedFilename = normalizeName(filename, "document").name
        } catch (error) {
          nameError = error instanceof Error ? error.message : String(error)
        }
      }
      if (nameError) {
        filenameErrors.push({ relativePath: rel, error: nameError })
        continue
      }

      const normalizedPath = [...normalizedSegments, normalizedFilename].join("/")
      const key = pathKeyOf(normalizedPath)
      const collision = seenKeys.get(key)
      if (collision) {
        filenameErrors.push({
          relativePath: rel,
          error: `Case-insensitive path collision with ${collision}`,
        })
        continue
      }
      seenKeys.set(key, rel)

      // Strict UTF-8, NUL-byte, and max-byte validation.
      const rawBytes = await fs.readFile(path.join(resolvedRoot, rel))
      if (rawBytes.byteLength > config.documentMaxBytes) {
        encodingErrors.push({
          relativePath: rel,
          error: `Exceeds maximum size of ${config.documentMaxBytes} bytes`,
        })
        continue
      }
      let content: string
      try {
        content = decoder.decode(rawBytes).replace(/\r\n?/g, "\n")
      } catch {
        encodingErrors.push({
          relativePath: rel,
          error: "File is not valid UTF-8",
        })
        continue
      }
      if (content.includes("\u0000")) {
        encodingErrors.push({
          relativePath: rel,
          error: "File contains NUL bytes",
        })
        continue
      }

      files.push({
        relativePath: rel,
        normalizedPath,
        pathKey: key,
        content,
        sha256: createHash("sha256").update(content, "utf8").digest("hex"),
        bytes: Buffer.byteLength(content, "utf8"),
      })
    }
  }

  files.sort((a, b) => a.normalizedPath.localeCompare(b.normalizedPath))

  // Verify relative Markdown links resolve inside the folder.
  const allKeys = new Set(files.map((file) => file.pathKey))
  const brokenLinks: BrokenLink[] = []
  let validLinkCount = 0

  for (const file of files) {
    const dir = path.posix.dirname(file.normalizedPath)
    for (const rawTarget of extractMarkdownLinks(file.content)) {
      if (!rawTarget || rawTarget.startsWith("#") || EXTERNAL_SCHEME_RE.test(rawTarget)) {
        continue
      }
      const withoutHash = rawTarget.split("#")[0]?.split("?")[0] ?? ""
      if (!withoutHash) continue

      let decoded = withoutHash
      try {
        decoded = decodeURIComponent(withoutHash)
      } catch {
        // Keep raw target if percent-encoding is malformed.
      }
      if (!decoded.toLowerCase().endsWith(".md")) continue

      const baseDir = dir === "." ? "" : dir
      const resolved = decoded.startsWith("/")
        ? path.posix.normalize(decoded.slice(1))
        : path.posix.normalize(baseDir ? `${baseDir}/${decoded}` : decoded)

      if (resolved === ".." || resolved.startsWith("../")) {
        brokenLinks.push({
          sourceFile: file.normalizedPath,
          target: rawTarget,
          resolvedTarget: resolved,
          reason: "escapes_root",
        })
        continue
      }

      if (!allKeys.has(pathKeyOf(resolved))) {
        brokenLinks.push({
          sourceFile: file.normalizedPath,
          target: rawTarget,
          resolvedTarget: resolved,
          reason: "target_missing",
        })
        continue
      }

      validLinkCount += 1
    }
  }

  return {
    sourceDir: resolvedRoot,
    files,
    skippedNonMarkdown,
    skippedSymlinks,
    filenameErrors,
    encodingErrors,
    brokenLinks,
    validLinkCount,
  }
}

export type ImportFolderResult = {
  ok: boolean
  dryRun: boolean
  workspaceId: string
  workspaceSlug: string
  destinationPath: string
  foldersCreated: number
  imported: Array<{ path: string; documentId: string; revision: string; sha256: string }>
  skippedExisting: string[]
  skippedNonMarkdown: string[]
  skippedSymlinks: string[]
  filenameErrors: FolderInspection["filenameErrors"]
  encodingErrors: FolderInspection["encodingErrors"]
  brokenLinks: BrokenLink[]
  validLinkCount: number
}

export async function importMarkdownFolder(
  actor: Actor,
  input: {
    sourceDir: string
    workspaceId: string
    destinationPath?: string
    dryRun?: boolean
    strictLinks?: boolean
  }
): Promise<ImportFolderResult> {
  const workspace = getWorkspaceById(input.workspaceId)
  if (!workspace) throw new NotFoundError()
  const root = rootItem(workspace.id)
  if (!root) throw new NotFoundError()

  const inspection = await inspectMarkdownFolder(input.sourceDir)
  const destSegments = (input.destinationPath ?? "")
    .replaceAll("\\", "/")
    .split("/")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => normalizeName(part, "folder").name)
  const destinationPath = destSegments.join("/")

  const hasValidationFailure =
    inspection.filenameErrors.length > 0 ||
    inspection.encodingErrors.length > 0 ||
    (Boolean(input.strictLinks) && inspection.brokenLinks.length > 0)

  if (input.dryRun || hasValidationFailure) {
    return {
      ok: !hasValidationFailure,
      dryRun: Boolean(input.dryRun),
      workspaceId: workspace.id,
      workspaceSlug: workspace.slug,
      destinationPath,
      foldersCreated: 0,
      imported: [],
      skippedExisting: [],
      skippedNonMarkdown: inspection.skippedNonMarkdown,
      skippedSymlinks: inspection.skippedSymlinks,
      filenameErrors: inspection.filenameErrors,
      encodingErrors: inspection.encodingErrors,
      brokenLinks: inspection.brokenLinks,
      validLinkCount: inspection.validLinkCount,
    }
  }

  let foldersCreated = 0
  async function ensureFolder(segments: string[]): Promise<{ id: string; path: string }> {
    let current = { id: root!.id, path: "" }
    for (const seg of segments) {
      const nextKey = pathKeyFor(current.path, seg)
      const existing = getItemByPathKey(workspace!.id, nextKey)
      if (existing) {
        if (existing.kind !== "folder") {
          throw new InvalidInputError(`Path conflict: ${existing.path} is a document, not a folder`)
        }
        current = { id: existing.id, path: existing.path }
      } else {
        const created = await createFolder(actor, current.id, seg)
        foldersCreated += 1
        current = { id: created.id, path: created.path }
      }
    }
    return current
  }

  const imported: ImportFolderResult["imported"] = []
  const skippedExisting: string[] = []

  for (const file of inspection.files) {
    const fileSegments = file.normalizedPath.split("/")
    const filename = fileSegments.pop()!
    const parentFolder = await ensureFolder([...destSegments, ...fileSegments])
    const targetPath = joinPath(parentFolder.path, filename)
    const targetKey = pathKeyFor(parentFolder.path, filename)

    if (getItemByPathKey(workspace.id, targetKey)) {
      skippedExisting.push(targetPath)
      continue
    }

    const created = await createDocument(actor, {
      folderId: parentFolder.id,
      filename,
      markdown: file.content,
      idempotencyKey: `import:${workspace.id}:${targetKey}:${file.sha256}`,
    })
    imported.push({
      path: targetPath,
      documentId: created.documentId,
      revision: created.revision,
      sha256: file.sha256,
    })
  }

  return {
    ok: true,
    dryRun: false,
    workspaceId: workspace.id,
    workspaceSlug: workspace.slug,
    destinationPath,
    foldersCreated,
    imported,
    skippedExisting,
    skippedNonMarkdown: inspection.skippedNonMarkdown,
    skippedSymlinks: inspection.skippedSymlinks,
    filenameErrors: [],
    encodingErrors: [],
    brokenLinks: inspection.brokenLinks,
    validLinkCount: inspection.validLinkCount,
  }
}

export type ExportMarkdownResult = {
  ok: boolean
  outDir: string
  workspaceId: string
  workspaceSlug: string
  folderPath: string
  exportedFiles: Array<{ path: string; bytes: number; sha256: string }>
  verifiedHashes: number
  brokenLinks: BrokenLink[]
  validLinkCount: number
}

export async function exportWorkspaceMarkdown(input: {
  workspaceId: string
  outDir: string
  folderPath?: string
  actor?: Actor
  force?: boolean
}): Promise<ExportMarkdownResult> {
  const workspace = getWorkspaceById(input.workspaceId)
  if (!workspace) throw new NotFoundError()

  const outDir = path.resolve(input.outDir)
  const existing = await fs.readdir(outDir).catch(() => null)
  if (existing && existing.length > 0 && !input.force) {
    throw new InvalidInputError(
      `Export destination is not empty: ${outDir}. Pass --force to replace it.`
    )
  }
  if (existing && input.force) {
    for (const entry of existing) {
      await fs.rm(path.join(outDir, entry), { recursive: true, force: true })
    }
  }
  await fs.mkdir(outDir, { recursive: true, mode: 0o700 })

  const folderPrefix = (input.folderPath ?? "")
    .replaceAll("\\", "/")
    .split("/")
    .map((p) => p.trim())
    .filter(Boolean)
    .join("/")
  const folderPrefixKey = folderPrefix ? `${pathKeyOf(folderPrefix)}/` : ""

  const ctx = input.actor ? loadAclContext(input.actor.userId, workspace.id) : null
  const docs = listWorkspaceItems(workspace.id)
    .filter((item) => item.kind === "document")
    .filter((item) => (!ctx ? true : effectiveView(ctx, item.id).allowed))
    .filter((item) =>
      folderPrefixKey ? item.path_key.startsWith(folderPrefixKey) : true
    )
    .sort((a, b) => a.path.localeCompare(b.path))

  const repo = workspaceRepoDir(workspace.id)
  const exportedFiles: ExportMarkdownResult["exportedFiles"] = []

  for (const item of docs) {
    const sourcePath = path.join(repo, item.path)
    const content = await fs.readFile(sourcePath, "utf8")
    const relExportPath = folderPrefix
      ? item.path.slice(folderPrefix.length + 1)
      : item.path
    const targetPath = path.join(outDir, relExportPath)
    await fs.mkdir(path.dirname(targetPath), { recursive: true, mode: 0o700 })
    await fs.writeFile(targetPath, content, { encoding: "utf8", mode: 0o600 })

    const exportedBytes = await fs.readFile(targetPath, "utf8")
    const sourceHash = createHash("sha256").update(content, "utf8").digest("hex")
    const exportedHash = createHash("sha256").update(exportedBytes, "utf8").digest("hex")
    if (sourceHash !== exportedHash) {
      throw new Error(`Export hash mismatch for ${relExportPath}`)
    }

    exportedFiles.push({
      path: relExportPath,
      bytes: Buffer.byteLength(exportedBytes, "utf8"),
      sha256: exportedHash,
    })
  }

  const inspection = await inspectMarkdownFolder(outDir)

  return {
    ok: true,
    outDir,
    workspaceId: workspace.id,
    workspaceSlug: workspace.slug,
    folderPath: folderPrefix,
    exportedFiles,
    verifiedHashes: exportedFiles.length,
    brokenLinks: inspection.brokenLinks,
    validLinkCount: inspection.validLinkCount,
  }
}
