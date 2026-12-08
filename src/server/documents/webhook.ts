import { createHmac } from "node:crypto"

import { config } from "@/server/config"

export type AgentEditWebhookPayload = {
  event: "document.agent_created" | "document.agent_updated"
  workspaceSlug: string
  documentId: string
  documentPath: string
  revision: string
  baseRevision: string | null
  actorName: string
  actorType: "agent" | "user"
  source: "web" | "mcp"
  reviewDiffUrl: string
  timestamp: string
}

export function getAgentEditWebhookConfig(): { url: string | null; secret: string | null } {
  const rawUrl = process.env.NOCS_AGENT_EDIT_WEBHOOK_URL?.trim() || ""
  if (!rawUrl) return { url: null, secret: null }
  try {
    const parsed = new URL(rawUrl)
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return { url: null, secret: null }
    }
    const secret = process.env.NOCS_AGENT_EDIT_WEBHOOK_SECRET?.trim() || null
    return { url: parsed.toString(), secret }
  } catch {
    return { url: null, secret: null }
  }
}

export function buildReviewDiffUrl(
  workspaceSlug: string,
  documentId: string,
  revision: string
): string {
  const base = (process.env.NOCS_BASE_URL?.trim() || config.baseUrl).replace(/\/+$/, "")
  return `${base}/w/${encodeURIComponent(workspaceSlug)}/d/${encodeURIComponent(documentId)}/history?revision=${encodeURIComponent(revision)}`
}

export function signWebhookBody(body: string, secret: string): string {
  return `sha256=${createHmac("sha256", secret).update(body, "utf8").digest("hex")}`
}

/**
 * Best-effort, metadata-only outbound webhook for agent/MCP edits.
 * Never includes document body content and never throws or blocks a committed save.
 */
export function notifyAgentDocumentWrite(payload: AgentEditWebhookPayload): void {
  const { url, secret } = getAgentEditWebhookConfig()
  if (!url) return

  const body = JSON.stringify(payload)
  const headers: Record<string, string> = {
    "content-type": "application/json",
    "user-agent": "nocs-webhook/0.2.2",
    "x-nocs-event": payload.event,
  }
  if (secret) {
    headers["x-nocs-signature-256"] = signWebhookBody(body, secret)
  }

  void fetch(url, {
    method: "POST",
    headers,
    body,
    signal: AbortSignal.timeout(5_000),
  }).catch((error: unknown) => {
    console.warn(
      `[nocs] agent edit webhook delivery failed for ${payload.documentId}: ${
        error instanceof Error ? error.message : String(error)
      }`
    )
  })
}
