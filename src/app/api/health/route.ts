import { getDb } from "@/server/db/client"
import { config } from "@/server/config"
import { pendingIntents } from "@/server/documents/reconcile"
import { getStartupReconcileStatus } from "@/server/startup"
import { jsonResponse } from "@/server/http"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET(): Promise<Response> {
  try {
    getDb().prepare("SELECT 1").get()
    const startup = getStartupReconcileStatus()
    return jsonResponse({
      ok: true,
      service: "folio",
      version: process.env.FOLIO_APP_VERSION ?? "0.1.0",
      dataDir: config.dataDir,
      pendingIntents: await pendingIntents(),
      startupReconciled: startup?.ran ?? false,
      now: new Date().toISOString(),
    })
  } catch (error) {
    return jsonResponse({ ok: false, error: error instanceof Error ? error.message : "unknown" }, 500)
  }
}
