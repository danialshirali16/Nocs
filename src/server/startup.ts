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
  __nocsStartupPromise?: Promise<StartupReconcileStatus>
  __nocsStartupStatus?: StartupReconcileStatus
}

const globals = globalThis as StartupGlobals

export function getStartupReconcileStatus(): StartupReconcileStatus | null {
  return globals.__nocsStartupStatus ?? null
}

export function resetStartupReconcileState(): void {
  globals.__nocsStartupPromise = undefined
  globals.__nocsStartupStatus = undefined
}

export async function runStartupReconciliation(): Promise<StartupReconcileStatus> {
  if (
    process.env.NEXT_PHASE === "phase-production-build" ||
    process.env.NOCS_SKIP_STARTUP_RECONCILE === "1"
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

  if (globals.__nocsStartupPromise) return globals.__nocsStartupPromise

  globals.__nocsStartupPromise = (async () => {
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
      globals.__nocsStartupStatus = skipped
      return skipped
    }

    try {
      const summary = await reconcileAll()
      const status: StartupReconcileStatus = {
        ran: true,
        at: new Date().toISOString(),
        ...summary,
      }
      globals.__nocsStartupStatus = status
      console.info(
        `[nocs] startup reconciliation complete: workspaces=${summary.workspaces} imported=${summary.imported} repaired=${summary.repaired} committed=${summary.committed} indexed=${summary.documents}`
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
      globals.__nocsStartupStatus = failed
      console.error("[nocs] startup reconciliation failed", error)
      return failed
    }
  })()

  return globals.__nocsStartupPromise
}
