import { execFile } from "node:child_process"
import { createHash, randomUUID } from "node:crypto"
import { constants, promises as fs } from "node:fs"
import path from "node:path"

import { AppError } from "@/server/errors"

const EMPTY_TREE = "4b825dc642cb6eb9a060e54bf8d69288fbee4904"

export type GitAuthor = {
  name: string
  email: string
}

export type GitTrailers = Record<string, string>

export type RevisionInfo = {
  revision: string
  authorName: string
  authorEmail: string
  date: string
  subject: string
  message: string
  trailers: GitTrailers
}

function env(): NodeJS.ProcessEnv {
  return {
    ...process.env,
    GIT_TERMINAL_PROMPT: "0",
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_OPTIONAL_LOCKS: "0",
  }
}

export async function runGit(
  repo: string,
  args: string[]
): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    execFile(
      "git",
      [
        "-c",
        "safe.directory=*",
        "-c",
        "user.name=Nocs",
        "-c",
        "user.email=nocs@localhost",
        "-c",
        "commit.gpgsign=false",
        "-c",
        "core.hooksPath=/dev/null",
        "-c",
        "core.autocrlf=false",
        "-c",
        "core.quotepath=false",
        ...args,
      ],
      {
        cwd: repo,
        env: env(),
        timeout: 30_000,
        maxBuffer: 32 * 1024 * 1024,
        encoding: "utf8",
      },
      (error, stdout, stderr) => {
        if (error) {
          reject(new AppError("git_error", stderr.trim() || error.message, 500))
          return
        }
        resolve({ stdout, stderr })
      }
    )
  })
}

export async function initRepo(repo: string): Promise<void> {
  await fs.mkdir(repo, { recursive: true })
  try {
    await fs.access(path.join(repo, ".git"))
    return
  } catch {
    // not a repository yet
  }
  await runGit(repo, ["init", "-b", "main"])
}

export async function hasHead(repo: string): Promise<boolean> {
  try {
    await runGit(repo, ["rev-parse", "--verify", "--quiet", "HEAD"])
    return true
  } catch {
    return false
  }
}

export async function headRevision(repo: string): Promise<string | null> {
  if (!(await hasHead(repo))) return null
  const { stdout } = await runGit(repo, ["rev-parse", "HEAD"])
  return stdout.trim() || null
}

export async function lastTouchRevision(repo: string, relativePath: string): Promise<string | null> {
  if (!(await hasHead(repo))) return null
  const { stdout } = await runGit(repo, ["log", "-1", "--format=%H", "--", relativePath])
  return stdout.trim() || null
}

export async function showFile(
  repo: string,
  revision: string,
  relativePath: string
): Promise<string | null> {
  try {
    const { stdout } = await runGit(repo, ["show", `${revision}:${relativePath}`])
    return stdout
  } catch {
    return null
  }
}

export async function latestAuthorsByPath(
  repo: string,
  relativePaths: string[]
): Promise<
  Map<string, { revision: string; name: string; actorType: string | null; source: string | null }>
> {
  const result = new Map<
    string,
    { revision: string; name: string; actorType: string | null; source: string | null }
  >()
  if (relativePaths.length === 0 || !(await hasHead(repo))) return result
  const wanted = new Set(relativePaths)
  try {
    const { stdout } = await runGit(repo, [
      "log",
      "-n",
      "250",
      "--format=%x1e%H%x1f%an%x1f%(trailers:key=Nocs-Actor-Type,valueonly=true,separator= )%x1f%(trailers:key=Nocs-Source,valueonly=true,separator= )%x1f",
      "--name-only",
    ])
    for (const record of stdout.split("\x1e")) {
      if (!record.trim()) continue
      const parts = record.split("\x1f")
      if (parts.length < 5) continue
      const revision = parts[0]?.trim() || ""
      const name = parts[1]?.trim() || ""
      const actorType = parts[2]?.trim() || null
      const source = parts[3]?.trim() || null
      const files = parts[4]
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean)
      for (const file of files) {
        if (wanted.has(file) && !result.has(file)) {
          result.set(file, { revision, name, actorType, source })
          if (result.size === wanted.size) return result
        }
      }
    }
  } catch {
    // Non-fatal: folders still render without author metadata.
  }
  return result
}

export type AgentCommitRecord = {
  revision: string
  path: string
  authorName: string
  actorType: string
  source: string | null
  date: string
  subject: string
}

export async function recentAgentCommits(
  repo: string,
  allowedPaths: Set<string>,
  limit = 15
): Promise<AgentCommitRecord[]> {
  if (allowedPaths.size === 0 || !(await hasHead(repo))) return []
  const items: AgentCommitRecord[] = []
  try {
    const { stdout } = await runGit(repo, [
      "log",
      "-n",
      "150",
      "--format=%x1e%H%x1f%an%x1f%aI%x1f%s%x1f%(trailers:key=Nocs-Actor-Type,valueonly=true,separator= )%x1f%(trailers:key=Nocs-Source,valueonly=true,separator= )%x1f",
      "--name-only",
    ])
    for (const record of stdout.split("\x1e")) {
      if (!record.trim()) continue
      const parts = record.split("\x1f")
      if (parts.length < 7) continue
      const revision = parts[0]?.trim() || ""
      const authorName = parts[1]?.trim() || ""
      const date = parts[2]?.trim() || ""
      const subject = parts[3]?.trim() || ""
      const actorType = parts[4]?.trim() || ""
      const source = parts[5]?.trim() || null
      if (actorType !== "agent") continue
      const files = parts[6]
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean)
      for (const file of files) {
        if (!allowedPaths.has(file)) continue
        items.push({ revision, path: file, authorName, actorType, source, date, subject })
        if (items.length >= limit) return items
      }
    }
  } catch {
    // Non-fatal: inbox gracefully renders empty if git log is unavailable.
  }
  return items
}

export async function diffFile(
  repo: string,
  from: string | null,
  to: string,
  relativePath: string
): Promise<string> {
  const { stdout } = await runGit(repo, [
    "diff",
    "--no-color",
    "--unified=3",
    from ?? EMPTY_TREE,
    to,
    "--",
    relativePath,
  ])
  return stdout
}

export async function isRevisionInHistory(
  repo: string,
  relativePath: string,
  revision: string
): Promise<boolean> {
  if (!(await hasHead(repo))) return false
  const { stdout } = await runGit(repo, ["log", "--format=%H", "--", relativePath])
  return stdout
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .includes(revision)
}

export async function isAncestorOfHead(repo: string, revision: string): Promise<boolean> {
  if (!(await hasHead(repo))) return false
  try {
    await runGit(repo, ["merge-base", "--is-ancestor", revision, "HEAD"])
    return true
  } catch {
    return false
  }
}

export async function findCommitByRequest(repo: string, requestId: string): Promise<RevisionInfo | null> {
  if (!(await hasHead(repo))) return null
  try {
    const { stdout } = await runGit(repo, [
      "log",
      "--all",
      "--fixed-strings",
      `--grep=Nocs-Request: ${requestId}`,
      "--format=%H",
      "-1",
    ])
    const revision = stdout.trim()
    if (!revision) return null
    return revisionInfo(repo, revision)
  } catch {
    return null
  }
}

export async function revisionInfo(repo: string, revision: string): Promise<RevisionInfo | null> {
  try {
    const { stdout } = await runGit(repo, [
      "show",
      "-s",
      "--format=%H%x1f%an%x1f%ae%x1f%aI%x1f%B",
      revision,
    ])
    const [sha, authorName, authorEmail, date, ...bodyParts] = stdout.split("\x1f")
    const body = bodyParts.join("\x1f").trimEnd()
    const lines = body.split("\n")
    const subject = lines[0] ?? ""
    const trailers: GitTrailers = {}
    for (const line of lines) {
      const match = /^Nocs-([A-Za-z-]+):\s*(.*)$/.exec(line.trim())
      if (match) trailers[match[1]] = match[2].trim()
    }
    return {
      revision: sha.trim(),
      authorName,
      authorEmail,
      date,
      subject,
      message: body,
      trailers,
    }
  } catch {
    return null
  }
}

export async function listRevisions(repo: string, relativePath: string): Promise<RevisionInfo[]> {
  if (!(await hasHead(repo))) return []
  const { stdout } = await runGit(repo, [
    "log",
    "--follow",
    "--format=%H%x1f%an%x1f%ae%x1f%aI%x1f%B%x1e",
    "--",
    relativePath,
  ])
  return stdout
    .split("\x1e")
    .map((record) => record.trim())
    .filter(Boolean)
    .map((record) => {
      const [sha, authorName, authorEmail, date, ...bodyParts] = record.split("\x1f")
      const body = bodyParts.join("\x1f").trim()
      const lines = body.split("\n")
      const trailers: GitTrailers = {}
      for (const line of lines) {
        const match = /^Nocs-([A-Za-z-]+):\s*(.*)$/.exec(line.trim())
        if (match) trailers[match[1]] = match[2].trim()
      }
      return {
        revision: sha.trim(),
        authorName,
        authorEmail,
        date,
        subject: lines[0] ?? "",
        message: body,
        trailers,
      }
    })
}

export function hashContent(content: string): string {
  return createHash("sha256").update(content, "utf8").digest("hex")
}

export function sanitizeAuthorName(name: string): string {
  const cleaned = name.replace(/[<>\n\r\t]/g, " ").replace(/\s+/g, " ").trim()
  return cleaned || "Unknown"
}

export function authorFor(name: string, id: string): GitAuthor {
  return {
    name: sanitizeAuthorName(name),
    email: `${id}@nocs.local`,
  }
}

export type CommitInput = {
  relativePath: string
  content: string
  subject: string
  author: GitAuthor
  trailers: Record<string, string>
}

export async function commitFile(repo: string, input: CommitInput): Promise<string> {
  const absolute = path.join(repo, input.relativePath)
  const directory = path.dirname(absolute)
  await fs.mkdir(directory, { recursive: true })
  const temp = path.join(directory, `.nocs-tmp-${randomUUID()}`)
  const handle = await fs.open(temp, "w", 0o600)
  try {
    await handle.writeFile(input.content, "utf8")
    await handle.sync()
  } finally {
    await handle.close()
  }
  await fs.rename(temp, absolute)
  const dirHandle = await fs.open(directory, "r")
  try {
    await dirHandle.sync()
  } finally {
    await dirHandle.close()
  }

  await runGit(repo, ["add", "--", input.relativePath])
  const body = Object.entries(input.trailers)
    .map(([key, value]) => `Nocs-${key}: ${value}`)
    .join("\n")
  const { stdout: staged } = await runGit(repo, [
    "diff",
    "--cached",
    "--name-only",
    "--",
    input.relativePath,
  ]).catch(() => ({ stdout: "" }))
  if (!staged.trim()) {
    return (await headRevision(repo)) ?? ""
  }
  await runGit(repo, [
    "commit",
    "-m",
    input.subject,
    "-m",
    body,
    "--author",
    `${input.author.name} <${input.author.email}>`,
    "--only",
    "--",
    input.relativePath,
  ])
  const revision = await headRevision(repo)
  if (!revision) throw new AppError("git_error", "Commit did not produce a revision", 500)
  return revision
}

export async function commitWorkingTree(
  repo: string,
  relativePath: string,
  subject: string,
  body: string,
  author: GitAuthor
): Promise<string | null> {
  await runGit(repo, ["add", "--", relativePath]).catch(() => undefined)
  try {
    await runGit(repo, [
      "commit",
      "-m",
      subject,
      "-m",
      body,
      "--author",
      `${author.name} <${author.email}>`,
      "--only",
      "--",
      relativePath,
    ])
  } catch {
    return null
  }
  return headRevision(repo)
}

export type StatusEntry = { status: string; path: string }

export async function statusPorcelain(repo: string): Promise<StatusEntry[]> {
  if (!(await hasHead(repo))) {
    const { stdout } = await runGit(repo, ["status", "--porcelain", "--untracked-files=all"])
    return parseStatus(stdout)
  }
  const { stdout } = await runGit(repo, ["status", "--porcelain", "--untracked-files=all"])
  return parseStatus(stdout)
}

function parseStatus(stdout: string): StatusEntry[] {
  const result: StatusEntry[] = []
  for (const raw of stdout.split("\n")) {
    if (!raw.trim()) continue
    const status = raw.slice(0, 2)
    let file = raw.slice(3).trim()
    if (file.includes(" -> ")) file = file.split(" -> ").pop() ?? file
    if (file.startsWith('"') && file.endsWith('"')) file = file.slice(1, -1)
    result.push({ status, path: file })
  }
  return result
}

export async function readWorkingFile(repo: string, relativePath: string): Promise<string | null> {
  try {
    return await fs.readFile(path.join(repo, relativePath), "utf8")
  } catch {
    return null
  }
}

export async function removeWorkingFile(repo: string, relativePath: string): Promise<void> {
  await fs.rm(path.join(repo, relativePath), { force: true })
}

export async function ensureRepoDir(repo: string): Promise<void> {
  await fs.mkdir(repo, { recursive: true })
  try {
    await fs.access(repo, constants.W_OK)
  } catch {
    throw new AppError("storage_error", "Workspace repository is not writable", 500)
  }
}
