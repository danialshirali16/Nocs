import { existsSync } from "node:fs"

import { databasePath } from "@/server/config"
import { reconcileAll } from "@/server/documents/reconcile"

export type StartupReconcileStatus = {
  ran: boolean
  at: string
  workspaces: number
  imported: number
  repaired: number
  committed: number
  documents: number
  error?: string
}

type StartupGlobals = typeof globalThis & {
  __folioStartupPromise?: Promise<StartupReconcileStatus>
  __folioStartupStatus?: StartupReconcileStatus
}

const globals = globalThis as StartupGlobals

export function getStartupReconcileStatus(): StartupReconcileStatus | null {
  return globals.__folioStartupStatus ?? null
}

export function resetStartupReconcileState(): void {
  globals.__folioStartupPromise = undefined
  globals.__folioStartupStatus = undefined
}

export async function runStartupReconciliation(): Promise<StartupReconcileStatus> {
  if (
    process.env.NEXT_PHASE === "phase-production-build" ||
    process.env.FOLIO_SKIP_STARTUP_RECONCILE === "1"
  ) {
    return {
      ran: false,
      at: new Date().toISOString(),
      workspaces: 0,
      imported: 0,
      repaired: 0,
      committed: 0,
      documents: 0,
    }
  }

  if (globals.__folioStartupPromise) return globals.__folioStartupPromise

  globals.__folioStartupPromise = (async () => {
    const dbFile = databasePath()
    if (!existsSync(dbFile)) {
      const skipped: StartupReconcileStatus = {
        ran: false,
        at: new Date().toISOString(),
        workspaces: 0,
        imported: 0,
        repaired: 0,
        committed: 0,
        documents: 0,
      }
      globals.__folioStartupStatus = skipped
      return skipped
    }

    try {
      const summary = await reconcileAll()
      const status: StartupReconcileStatus = {
        ran: true,
        at: new Date().toISOString(),
        ...summary,
      }
      globals.__folioStartupStatus = status
      console.info(
        `[folio] startup reconciliation complete: workspaces=${summary.workspaces} imported=${summary.imported} repaired=${summary.repaired} committed=${summary.committed} indexed=${summary.documents}`
      )
      return status
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      const failed: StartupReconcileStatus = {
        ran: false,
        at: new Date().toISOString(),
        workspaces: 0,
        imported: 0,
        repaired: 0,
        committed: 0,
        documents: 0,
        error: message,
      }
      globals.__folioStartupStatus = failed
      console.error("[folio] startup reconciliation failed", error)
      return failed
    }
  })()

  return globals.__folioStartupPromise
}
