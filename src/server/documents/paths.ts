import { lstatSync, realpathSync } from "node:fs"
import path from "node:path"

import { InvalidInputError } from "@/server/errors"

const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i
const CONTROL = /[\u0000-\u001f\u007f]/

export function normalizeName(raw: string, kind: "folder" | "document"): {
  name: string
  title: string
} {
  let name = raw.normalize("NFC").trim()
  if (!name) throw new InvalidInputError("Name is required")
  if (name.length > 120) throw new InvalidInputError("Name is too long (max 120 characters)")
  if (CONTROL.test(name)) throw new InvalidInputError("Name contains control characters")
  if (name.includes("/") || name.includes("\\")) {
    throw new InvalidInputError("Name cannot contain slashes")
  }
  if (name === "." || name === ".." || name.includes("..")) {
    throw new InvalidInputError("Name cannot contain ..")
  }
  if (name.startsWith(".")) throw new InvalidInputError("Name cannot start with a dot")
  if (/[. ]$/.test(name)) throw new InvalidInputError("Name cannot end with a dot or space")
  if (RESERVED.test(name)) throw new InvalidInputError("That name is reserved")
  if (name === "node_modules") throw new InvalidInputError("That name is reserved")

  let title = name
  if (kind === "document") {
    if (!name.toLowerCase().endsWith(".md")) name = `${name}.md`
    title = name.slice(0, -3)
  }
  return { name, title }
}

export function pathKeyOf(name: string): string {
  return name.normalize("NFC").toLowerCase()
}

export function joinPath(parentPath: string, name: string): string {
  return parentPath ? `${parentPath}/${name}` : name
}

export function pathKeyFor(parentPath: string, name: string): string {
  const key = pathKeyOf(name)
  return parentPath ? `${pathKeyOf(parentPath)}/${key}` : key
}

export function assertSafeRelativePath(relative: string): string[] {
  const normalized = relative.replaceAll("\\", "/").normalize("NFC")
  const parts = normalized.split("/").filter(Boolean)
  if (parts.length === 0) throw new InvalidInputError("Empty path")
  for (const part of parts) {
    if (part === "." || part === "..") throw new InvalidInputError("Invalid path segment")
    if (part.startsWith(".")) throw new InvalidInputError("Hidden paths are not allowed")
    if (CONTROL.test(part)) throw new InvalidInputError("Invalid path segment")
    if (part.startsWith(".folio-tmp-")) throw new InvalidInputError("Temporary paths are not allowed")
  }
  return parts
}

export function ensureInside(root: string, candidate: string): string {
  const realRoot = realpathSync(root)
  const resolved = path.resolve(candidate)
  const parent = path.dirname(resolved)
  let realCandidate: string
  try {
    realCandidate = realpathSync(resolved)
  } catch {
    realCandidate = path.join(realpathSync(parent), path.basename(resolved))
  }
  if (realCandidate !== realRoot && !realCandidate.startsWith(`${realRoot}${path.sep}`)) {
    throw new InvalidInputError("Path escapes the workspace")
  }
  return realCandidate
}

export function assertNotSymlink(target: string): void {
  try {
    if (lstatSync(target).isSymbolicLink()) throw new InvalidInputError("Symlinks are not allowed")
  } catch (error) {
    if (error instanceof InvalidInputError) throw error
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error
  }
}

export function documentTitleFromName(name: string): string {
  return name.toLowerCase().endsWith(".md") ? name.slice(0, -3) : name
}

export function titleFromMarkdown(markdown: string, fallback: string): string {
  const heading = /^#\s+(.+)$/m.exec(markdown)?.[1]?.trim()
  return heading || fallback
}
