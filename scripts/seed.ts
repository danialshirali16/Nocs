import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import path from "node:path"
import { randomUUID } from "node:crypto"

const dataArgIndex = process.argv.indexOf("--data")
if (dataArgIndex >= 0 && process.argv[dataArgIndex + 1]) {
  process.env.FOLIO_DATA_DIR = path.resolve(process.argv[dataArgIndex + 1])
}
const reset = process.argv.includes("--reset")
const password = process.env.FOLIO_SEED_PASSWORD ?? "folio-demo-123"

async function main() {
const { config } = await import("@/server/config")
if (reset) {
  mkdirSync(config.dataDir, { recursive: true })
  for (const entry of readdirSync(config.dataDir)) {
    rmSync(path.join(config.dataDir, entry), { recursive: true, force: true })
  }
}
mkdirSync(config.dataDir, { recursive: true })

const { getDb, nowIso } = await import("@/server/db/client")
const repo = await import("@/server/db/repo")
const { hashPassword } = await import("@/server/auth/password")
const { actorFromUser } = await import("@/server/auth/actor")
const { createTeamWorkspace, mintToken } = await import("@/server/admin")
const { createFolder, createDocument, workspaceTree } = await import("@/server/documents/service")
const { effectiveAccess, loadAclContext } = await import("@/server/acl/resolve")
const { insertAclEntry } = await import("@/server/db/repo")

getDb()

if (repo.listUsers().length > 0 && !reset) {
  console.log("Seed skipped: data already exists. Use --reset to rebuild the demo dataset.")
  process.exit(0)
}

async function makeUser(input: {
  email: string
  name: string
  isAdmin?: boolean
  isAgent?: boolean
}): Promise<string> {
  const id = randomUUID()
  repo.createUser({
    id,
    email: input.email,
    name: input.name,
    passwordHash: input.isAgent ? null : await hashPassword(password),
    isAgent: input.isAgent,
    isAdmin: input.isAdmin,
  })
  return id
}

const adminId = await makeUser({ email: "admin@folio.local", name: "Amina Rahimi", isAdmin: true })
const readerId = await makeUser({ email: "reader@folio.local", name: "Ravi Patel" })
const authorId = await makeUser({ email: "author@folio.local", name: "Sofia Alvarez" })
const editorId = await makeUser({ email: "editor@folio.local", name: "Mei Chen" })
const hrId = await makeUser({ email: "hr@folio.local", name: "Dana Kim" })
const agentId = await makeUser({ email: "agent.atlas@folio.local", name: "Atlas Agent", isAgent: true })

const allStaffId = randomUUID()
repo.createGroup(allStaffId, "all-staff")
const productTeamId = randomUUID()
repo.createGroup(productTeamId, "product-team")
const hrTeamId = randomUUID()
repo.createGroup(hrTeamId, "hr-team")

for (const userId of [readerId, authorId, editorId, hrId, agentId]) {
  repo.addGroupMember(allStaffId, userId)
}
for (const userId of [authorId, editorId, agentId]) {
  repo.addGroupMember(productTeamId, userId)
}
repo.addGroupMember(hrTeamId, hrId)

const admin = repo.getUserById(adminId)
if (!admin) throw new Error("Admin seed failed")
const adminActor = actorFromUser(admin, "web")
const workspace = await createTeamWorkspace(adminActor, {
  name: "Product",
  adminUserIds: [adminId],
})
const workspaceId = workspace.id
const root = repo.listChildren(workspaceId, null).find((item) => item.kind === "folder")
if (!root) throw new Error("Workspace root missing")

function rule(input: {
  itemId: string
  principalType: "user" | "group"
  principalId: string
  capability: "view" | "edit" | "manage_access"
  effect?: "allow" | "deny"
}): void {
  insertAclEntry({
    id: randomUUID(),
    itemId: input.itemId,
    principalType: input.principalType,
    principalId: input.principalId,
    capability: input.capability,
    effect: input.effect ?? "allow",
    createdBy: adminId,
  })
}

rule({ itemId: root.id, principalType: "group", principalId: allStaffId, capability: "view" })
rule({ itemId: root.id, principalType: "user", principalId: adminId, capability: "edit" })

const releaseNotes = await createFolder(adminActor, root.id, "Release Notes")
const handbook = await createFolder(adminActor, root.id, "Handbook")
const hr = await createFolder(adminActor, root.id, "HR")

rule({ itemId: releaseNotes.id, principalType: "group", principalId: productTeamId, capability: "view" })
rule({ itemId: releaseNotes.id, principalType: "group", principalId: productTeamId, capability: "edit" })
rule({
  itemId: releaseNotes.id,
  principalType: "user",
  principalId: editorId,
  capability: "manage_access",
})
rule({ itemId: handbook.id, principalType: "group", principalId: productTeamId, capability: "view" })
rule({ itemId: handbook.id, principalType: "group", principalId: productTeamId, capability: "edit" })
rule({ itemId: hr.id, principalType: "group", principalId: hrTeamId, capability: "view" })

const q4 = await createDocument(adminActor, {
  folderId: releaseNotes.id,
  filename: "2026-Q4-release.md",
  markdown: `# 2026 Q4 Release Notes

The product team ships the Q4 release to every workspace on **12 December 2026**.

## What changed

- Search now respects folder and file access before returning a result.
- Version history shows the author and whether a change came from the browser or an agent.
- Restoring a version creates a new revision instead of rewriting history.
- Markdown documents stay on disk as plain \`.md\` files.

## Rollout

| Group | Window |
| --- | --- |
| Product | 12 Dec, 09:00 |
| Handbook readers | 13 Dec, 09:00 |
| Everyone else | 15 Dec, 09:00 |

## Checklist

- [x] Draft reviewed
- [x] Access checked
- [ ] Announcement sent

\`\`\`bash
folio docs read 2026-Q4-release
\`\`\`
`,
})

await createDocument(adminActor, {
  folderId: releaseNotes.id,
  filename: "2026-Q3-release.md",
  markdown: `# 2026 Q3 Release Notes

The Q3 release introduced folder-level access rules and agent MCP tools.

## Highlights

- Folder inheritance with an explicit cutoff.
- Read-only and write-enabled personal tokens.
- A search index that can be rebuilt from the Markdown files.
`,
})

const restricted = await createDocument(adminActor, {
  folderId: releaseNotes.id,
  filename: "editor-handoff.md",
  markdown: `# Editor handoff

This note has inheritance disabled. The author can read it but cannot edit it.

- Editor: Mei Chen
- Agent: Atlas
`,
})
repo.setItemInherit(restricted.documentId, false)
rule({ itemId: restricted.documentId, principalType: "group", principalId: productTeamId, capability: "view" })
rule({ itemId: restricted.documentId, principalType: "user", principalId: editorId, capability: "edit" })
rule({ itemId: restricted.documentId, principalType: "user", principalId: agentId, capability: "edit" })

await createDocument(adminActor, {
  folderId: handbook.id,
  filename: "onboarding.md",
  markdown: `# Onboarding

## First day

1. Sign in with your Folio account.
2. Open the **Product** workspace.
3. Read the release notes and add your name to the team page.

## Conventions

- One Markdown file per document.
- Keep headings short.
- Use tables for comparisons.
`,
})

await createDocument(adminActor, {
  folderId: hr.id,
  filename: "salary-bands.md",
  markdown: `# Salary bands

Confidential compensation bands for the product organization.

| Level | Band |
| --- | --- |
| L3 | 90–110 |
| L4 | 115–140 |
| L5 | 145–180 |
`,
})
repo.setItemInherit(hr.id, false)

await createDocument(adminActor, {
  folderId: releaseNotes.id,
  filename: "یادداشت-انتشار.md",
  markdown: `# یادداشت انتشار

این نسخه جست‌وجوی فارسی و چیدمان راست‌به‌چپ را بررسی می‌کند.

## تغییرها

- جست‌وجو اکنون دسترسی‌های فایل را رعایت می‌کند.
- بازیابی یک نسخه، یک بازبینی تازه می‌سازد.
- فایل‌های مارک‌داون روی دیسک می‌مانند.

Mixed direction: the release notes are also available in English.

> این یادداشت برای آزمون خوانایی فارسی و جهت متن است.
`,
})

const author = repo.getUserById(authorId)
if (!author) throw new Error("Author missing")
const authorCtx = loadAclContext(authorId, workspaceId)
const authorAccess = effectiveAccess(authorCtx, restricted.documentId)
if (!authorAccess.view.allowed || authorAccess.edit.allowed) {
  throw new Error("Seed ACL fixture is wrong: author should view but not edit the restricted note")
}

const agentToken = mintToken(adminActor, {
  ownerUserId: agentId,
  name: "Atlas write token",
  scope: "write",
  days: 90,
})
const agentReadToken = mintToken(adminActor, {
  ownerUserId: agentId,
  name: "Atlas read token",
  scope: "read",
  days: 90,
})
const readToken = mintToken(adminActor, {
  ownerUserId: readerId,
  name: "Reader read token",
  scope: "read",
  days: 90,
})

const tokenFile = path.join(config.dataDir, "seed-tokens.json")
writeFileSync(
  tokenFile,
  JSON.stringify(
    {
      createdAt: nowIso(),
      note: "Development seed secrets. Do not use in production.",
      agentWrite: { token: agentToken.raw, id: agentToken.id, owner: "agent.atlas@folio.local" },
      agentRead: { token: agentReadToken.raw, id: agentReadToken.id, owner: "agent.atlas@folio.local" },
      readerRead: { token: readToken.raw, id: readToken.id, owner: "reader@folio.local" },
    },
    null,
    2
  ),
  { mode: 0o600 }
)

const tree = workspaceTree(adminActor, workspaceId)
console.log("\nFolio demo data seeded.")
console.log(`Workspace: ${workspace.slug} (${workspaceId})`)
console.log(`Sign in:   admin@folio.local / ${password}`)
console.log(`           reader@folio.local / ${password}`)
console.log(`           author@folio.local / ${password}`)
console.log(`           editor@folio.local / ${password}`)
console.log(`           hr@folio.local / ${password}`)
console.log(`Agent:     agent.atlas@folio.local (no password)`)
console.log(`Q4 doc:    ${q4.documentId}`)
console.log(`Restricted:${restricted.documentId} (author is view-only)`)
console.log(`Tokens written to ${tokenFile}`)
console.log(`Agent token: ${agentToken.raw}`)
console.log(`Agent read:  ${agentReadToken.raw}`)
console.log(`Read token:  ${readToken.raw}`)
console.log(`Tree root: ${tree.root.name}\n`)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
