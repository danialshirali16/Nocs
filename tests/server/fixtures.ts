import { execFileSync } from "node:child_process"
import path from "node:path"

import { closeDb } from "@/server/db/client"
import { actorFromUser, type Actor } from "@/server/auth/actor"
import {
  getGroup,
  getItemByPathKey,
  getUserByEmail,
  listGroups,
  listWorkspaces,
  type UserRow,
} from "@/server/db/repo"

export function seedDemoData(): void {
  closeDb()
  execFileSync(
    "pnpm",
    ["exec", "tsx", "scripts/ops/seed.ts", "--data", ".test-data", "--reset"],
    {
      cwd: process.cwd(),
      env: { ...process.env, NOCS_DATA_DIR: path.resolve(".test-data") },
      stdio: "ignore",
    }
  )
  closeDb()
}

export function demoUser(email: string): UserRow {
  const user = getUserByEmail(email)
  if (!user) throw new Error(`Missing test user ${email}`)
  return user
}

export function demoActor(email: string, source: "web" | "mcp" = "web"): Actor {
  return actorFromUser(demoUser(email), source)
}

export function agentActor(): Actor {
  return actorFromUser(demoUser("agent.atlas@nocs.local"), "mcp", {
    id: "test-agent-token",
    scopes: "read,write",
  })
}

export function demoWorkspace() {
  const workspace = listWorkspaces().find((candidate) => candidate.slug === "product")
  if (!workspace) throw new Error("Missing demo workspace")
  return workspace
}

export function demoItem(pathKey: string) {
  const item = getItemByPathKey(demoWorkspace().id, pathKey)
  if (!item) throw new Error(`Missing test item ${pathKey}`)
  return item
}

export function demoGroup(name: string) {
  const group = listGroups().find((candidate) => candidate.name === name)
  if (!group) throw new Error(`Missing test group ${name}`)
  return group
}

export { getGroup }
