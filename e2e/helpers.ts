import { DatabaseSync } from "node:sqlite"
import path from "node:path"
import type { Page } from "@playwright/test"

const dataDir = path.resolve(".e2e-data")

export function dbItem(pathKey: string): { id: string; path: string } {
  const db = new DatabaseSync(path.join(dataDir, "mdspace.db"))
  try {
    const row = db.prepare("SELECT id, path FROM items WHERE path_key = ?").get(pathKey) as
      | { id: string; path: string }
      | undefined
    if (!row) throw new Error(`Missing item ${pathKey}`)
    return row
  } finally {
    db.close()
  }
}

export function dbUser(email: string): { id: string } {
  const db = new DatabaseSync(path.join(dataDir, "mdspace.db"))
  try {
    const row = db.prepare("SELECT id FROM users WHERE email = ?").get(email) as
      | { id: string }
      | undefined
    if (!row) throw new Error(`Missing user ${email}`)
    return row
  } finally {
    db.close()
  }
}

export function dbWorkspaceId(): string {
  const db = new DatabaseSync(path.join(dataDir, "mdspace.db"))
  try {
    const row = db.prepare("SELECT id FROM workspaces WHERE slug = ?").get("product") as
      | { id: string }
      | undefined
    if (!row) throw new Error("Missing workspace")
    return row.id
  } finally {
    db.close()
  }
}

export async function login(page: Page, email: string, password = "folio-demo-123"): Promise<void> {
  await page.goto("/login")
  await page.getByLabel("Email").fill(email)
  await page.getByLabel("Password").fill(password)
  await page.getByRole("button", { name: "Sign in" }).click()
  await page.waitForURL(/\/w\/product/)
}

export function uniqueName(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1000)}.md`
}
