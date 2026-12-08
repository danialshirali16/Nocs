import { DatabaseSync } from "node:sqlite"
import { existsSync, mkdirSync } from "node:fs"
import { dirname } from "node:path"

import { config, databasePath } from "@/server/config"
import { migrations } from "@/server/db/migrations"

type FolioGlobals = typeof globalThis & {
  __folioDb?: DatabaseSync
  __folioDbPath?: string
  __folioTxDepth?: number
}

const globals = globalThis as FolioGlobals

function migrate(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      applied_at TEXT NOT NULL
    )
  `)
  const applied = new Set(
    db.prepare("SELECT version FROM schema_migrations").all().map((row) => Number((row as { version: number }).version))
  )
  for (const migration of migrations) {
    if (applied.has(migration.version)) continue
    db.exec("BEGIN IMMEDIATE")
    try {
      db.exec(migration.sql)
      db.prepare("INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)").run(
        migration.version,
        new Date().toISOString()
      )
      db.exec("COMMIT")
    } catch (error) {
      db.exec("ROLLBACK")
      throw error
    }
  }
}

function open(): DatabaseSync {
  const file = databasePath()
  mkdirSync(dirname(file), { recursive: true })
  const db = new DatabaseSync(file)
  db.exec("PRAGMA journal_mode = WAL")
  db.exec("PRAGMA foreign_keys = ON")
  db.exec("PRAGMA busy_timeout = 5000")
  db.exec("PRAGMA synchronous = NORMAL")
  migrate(db)
  return db
}

export function getDb(): DatabaseSync {
  const file = databasePath()
  if (!globals.__folioDb || globals.__folioDbPath !== file) {
    globals.__folioDb?.close()
    globals.__folioDb = open()
    globals.__folioDbPath = file
    globals.__folioTxDepth = 0
  }
  return globals.__folioDb
}

export function closeDb(): void {
  globals.__folioDb?.close()
  globals.__folioDb = undefined
  globals.__folioDbPath = undefined
  globals.__folioTxDepth = 0
}

export function ensureDataDirs(): void {
  mkdirSync(config.dataDir, { recursive: true })
  mkdirSync(`${config.dataDir}/workspaces`, { recursive: true })
  if (!existsSync(databasePath())) getDb()
}

export function tx<T>(fn: () => T): T {
  const db = getDb()
  const depth = globals.__folioTxDepth ?? 0
  const savepoint = `sp_${depth}`
  if (depth === 0) {
    db.exec("BEGIN IMMEDIATE")
  } else {
    db.exec(`SAVEPOINT ${savepoint}`)
  }
  globals.__folioTxDepth = depth + 1
  try {
    const result = fn()
    globals.__folioTxDepth = depth
    if (depth === 0) db.exec("COMMIT")
    else db.exec(`RELEASE ${savepoint}`)
    return result
  } catch (error) {
    globals.__folioTxDepth = depth
    if (depth === 0) db.exec("ROLLBACK")
    else db.exec(`ROLLBACK TO ${savepoint}; RELEASE ${savepoint}`)
    throw error
  }
}

export function nowIso(): string {
  return new Date().toISOString()
}
