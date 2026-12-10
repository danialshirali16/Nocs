import { getDb, nowIso } from "@/server/db/client"
import { all, one } from "@/server/db/repos/query"

export type WriteIntentRow = {
  id: string
  request_id: string
  actor_id: string
  actor_type: string
  source: string
  token_id: string | null
  item_id: string | null
  path: string | null
  base_revision: string | null
  content_hash: string | null
  idempotency_key: string | null
  request_hash: string | null
  status: string
  created_at: string
}

export type WriteRequestRow = {
  scope_id: string
  idempotency_key: string
  request_hash: string
  status: string
  response_json: string | null
  created_at: string
  updated_at: string
}

export function insertWriteIntent(input: {
  id: string
  requestId: string
  actorId: string
  actorType: string
  source: string
  tokenId?: string | null
  itemId?: string | null
  path?: string | null
  baseRevision?: string | null
  contentHash?: string | null
  idempotencyKey?: string | null
  requestHash?: string | null
}): void {
  getDb()
    .prepare(
      `INSERT INTO write_intents (id, request_id, actor_id, actor_type, source, token_id, item_id, path, base_revision, content_hash, idempotency_key, request_hash, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`
    )
    .run(
      input.id,
      input.requestId,
      input.actorId,
      input.actorType,
      input.source,
      input.tokenId ?? null,
      input.itemId ?? null,
      input.path ?? null,
      input.baseRevision ?? null,
      input.contentHash ?? null,
      input.idempotencyKey ?? null,
      input.requestHash ?? null,
      nowIso()
    )
}

export function findPendingIntentByRequest(requestId: string): WriteIntentRow | undefined {
  return one<WriteIntentRow>(
    "SELECT * FROM write_intents WHERE request_id = ? AND status = 'pending' ORDER BY created_at DESC LIMIT 1",
    requestId
  )
}

export function findPendingIntentForPath(relativePath: string): WriteIntentRow | undefined {
  return one<WriteIntentRow>(
    "SELECT * FROM write_intents WHERE path = ? AND status = 'pending' ORDER BY created_at DESC LIMIT 1",
    relativePath
  )
}

export function listPendingIntents(): WriteIntentRow[] {
  return all<WriteIntentRow>("SELECT * FROM write_intents WHERE status = 'pending' ORDER BY created_at")
}

export function markIntentStatus(id: string, status: string): void {
  getDb().prepare("UPDATE write_intents SET status = ? WHERE id = ?").run(status, id)
}

export function deleteIntent(id: string): void {
  getDb().prepare("DELETE FROM write_intents WHERE id = ?").run(id)
}

export function deleteIntentsByRequest(requestId: string): void {
  getDb().prepare("DELETE FROM write_intents WHERE request_id = ?").run(requestId)
}

export function finishPendingWriteRequestsByKey(
  idempotencyKey: string,
  requestHash: string,
  response: unknown
): void {
  getDb()
    .prepare(
      `UPDATE write_requests
       SET status = 'done', response_json = ?, updated_at = ?
       WHERE idempotency_key = ? AND request_hash = ? AND status = 'pending'`
    )
    .run(JSON.stringify(response), nowIso(), idempotencyKey, requestHash)
}

export function deletePendingWriteRequestsByKey(
  idempotencyKey: string,
  requestHash: string
): void {
  getDb()
    .prepare(
      `DELETE FROM write_requests
       WHERE idempotency_key = ? AND request_hash = ? AND status = 'pending'`
    )
    .run(idempotencyKey, requestHash)
}

export function getWriteRequest(scopeId: string, key: string): WriteRequestRow | undefined {
  return one<WriteRequestRow>(
    "SELECT * FROM write_requests WHERE scope_id = ? AND idempotency_key = ?",
    scopeId,
    key
  )
}

export function beginWriteRequest(scopeId: string, key: string, requestHash: string): void {
  const at = nowIso()
  getDb()
    .prepare(
      `INSERT INTO write_requests (scope_id, idempotency_key, request_hash, status, created_at, updated_at)
       VALUES (?, ?, ?, 'pending', ?, ?)
       ON CONFLICT(scope_id, idempotency_key) DO NOTHING`
    )
    .run(scopeId, key, requestHash, at, at)
}

export function finishWriteRequest(scopeId: string, key: string, response: unknown): void {
  getDb()
    .prepare(
      "UPDATE write_requests SET status = 'done', response_json = ?, updated_at = ? WHERE scope_id = ? AND idempotency_key = ?"
    )
    .run(JSON.stringify(response), nowIso(), scopeId, key)
}

export function deleteWriteRequest(scopeId: string, key: string): void {
  getDb()
    .prepare("DELETE FROM write_requests WHERE scope_id = ? AND idempotency_key = ?")
    .run(scopeId, key)
}

export function getSearchGeneration(): number {
  const row = one<{ generation: number }>("SELECT generation FROM search_state WHERE id = 1")
  return row?.generation ?? 1
}

export function bumpSearchGeneration(): number {
  const db = getDb()
  db.prepare("UPDATE search_state SET generation = generation + 1 WHERE id = 1").run()
  return getSearchGeneration()
}
