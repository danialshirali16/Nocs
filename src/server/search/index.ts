import { getDb } from "@/server/db/client"
import { bumpSearchGeneration } from "@/server/db/repo"

export function normalizeSearchText(value: string): string {
  return value
    .normalize("NFC")
    .replace(/‌/g, " ")
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/\s+/g, " ")
    .trim()
}

export function updateSearchIndex(input: {
  itemId: string
  workspaceId: string
  title: string
  content: string
}): void {
  const db = getDb()
  db.prepare("DELETE FROM documents_fts WHERE item_id = ?").run(input.itemId)
  db.prepare(
    "INSERT INTO documents_fts (item_id, workspace_id, title, content) VALUES (?, ?, ?, ?)"
  ).run(
    input.itemId,
    input.workspaceId,
    normalizeSearchText(input.title),
    normalizeSearchText(input.content)
  )
  bumpSearchGeneration()
}

export function removeSearchIndex(itemId: string): void {
  getDb().prepare("DELETE FROM documents_fts WHERE item_id = ?").run(itemId)
  bumpSearchGeneration()
}

export function clearSearchIndex(): void {
  getDb().prepare("DELETE FROM documents_fts").run()
  bumpSearchGeneration()
}
