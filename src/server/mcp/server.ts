import { McpServer, requireScopes, type AuthInfo, type CallToolResult } from "@modelcontextprotocol/server"
import { z } from "zod"

import { actorFromAuthInfo } from "@/server/mcp/auth"
import { publicError, NotFoundError } from "@/server/errors"
import {
  createDocument,
  readDocument,
  resolveWorkspace,
  searchDocuments,
  updateDocument,
} from "@/server/documents/service"
import { editEvidenceInputSchema } from "@/server/evidence/service"

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

function assertUuid(value: string): string {
  if (!UUID.test(value)) throw new NotFoundError()
  return value
}

function ok(data: Record<string, unknown>): CallToolResult {
  return {
    content: [{ type: "text", text: JSON.stringify(data) }],
    structuredContent: data,
  }
}

function fail(error: unknown): CallToolResult {
  const payload = publicError(error)
  const data = {
    code: payload.code,
    message: payload.message,
    status: payload.status,
    ...(payload.details ?? {}),
  }
  return {
    content: [{ type: "text", text: JSON.stringify(data) }],
    isError: true,
  }
}

async function run(fn: () => unknown | Promise<unknown>): Promise<CallToolResult> {
  try {
    const data = await fn()
    return ok(data as Record<string, unknown>)
  } catch (error) {
    return fail(error)
  }
}

export function buildMcpServer(authInfo: AuthInfo | undefined): McpServer {
  const actor = actorFromAuthInfo(authInfo)
  const server = new McpServer({ name: "nocs", version: "1.0.0" })

  server.registerTool(
    "search_documents",
    {
      title: "Search documents",
      description:
        "Search Markdown documents in a workspace. Requires the read scope and returns only documents the caller can view; hidden documents never appear. Use the returned cursor for the next page.",
      inputSchema: z.object({
        workspace: z.string().min(1).describe("Workspace id or slug"),
        query: z.string().min(1).describe("Full-text query"),
        cursor: z.string().optional().describe("Cursor from a previous search"),
        limit: z.number().int().min(1).max(100).optional().describe("Results per page (default 20)"),
      }),
      outputSchema: z.object({
        results: z.array(
          z.object({
            documentId: z.string(),
            title: z.string(),
            snippet: z.string(),
          })
        ),
        nextCursor: z.string().optional(),
      }),
      annotations: { readOnlyHint: true },
      scopeChallenge: requireScopes("read"),
    },
    async ({ workspace, query, cursor, limit }) =>
      run(() => {
        const resolved = resolveWorkspace(workspace)
        if (!resolved) throw new NotFoundError()
        const page = searchDocuments(actor, resolved.id, { query, cursor, limit })
        return {
          results: page.results,
          ...(page.nextCursor ? { nextCursor: page.nextCursor } : {}),
        }
      })
  )

  server.registerTool(
    "read_document",
    {
      title: "Read document",
      description:
        "Read a document's raw Markdown and current revision. Requires the read scope and view permission. Hidden and absent documents both return not_found.",
      inputSchema: z.object({
        documentId: z.string().describe("Document id returned by search or create"),
      }),
      outputSchema: z.object({
        documentId: z.string(),
        title: z.string(),
        markdown: z.string(),
        revision: z.string(),
      }),
      annotations: { readOnlyHint: true },
      scopeChallenge: requireScopes("read"),
    },
    async ({ documentId }) =>
      run(async () => {
        const document = await readDocument(actor, assertUuid(documentId))
        return {
          documentId: document.id,
          title: document.title,
          markdown: document.content,
          revision: document.revision ?? "",
        }
      })
  )

  server.registerTool(
    "create_document",
    {
      title: "Create document",
      description:
        "Create a Markdown document in a folder. Requires the write scope and edit permission on the destination folder. Retry with the same idempotencyKey after a dropped connection.",
      inputSchema: z.object({
        folderId: z.string().describe("Destination folder id"),
        filename: z.string().min(1).describe("File name; .md is added when missing"),
        markdown: z.string().describe("UTF-8 Markdown content"),
        idempotencyKey: z
          .string()
          .min(1)
          .max(200)
          .optional()
          .describe("Optional key so a retried request returns the original result"),
        evidence: editEvidenceInputSchema
          .optional()
          .describe(
            "Optional structured edit evidence (reason, assumptions, verification points, and ACL-checked internal/external/inferred citations)"
          ),
      }),
      outputSchema: z.object({
        documentId: z.string(),
        revision: z.string(),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
      scopeChallenge: requireScopes("write"),
    },
    async ({ folderId, filename, markdown, idempotencyKey, evidence }) =>
      run(async () => {
        const created = await createDocument(actor, {
          folderId: assertUuid(folderId),
          filename,
          markdown,
          idempotencyKey,
          evidence,
        })
        return { documentId: created.documentId, revision: created.revision }
      })
  )

  server.registerTool(
    "update_document",
    {
      title: "Update document",
      description:
        "Replace a document's Markdown. Requires the write scope and edit permission. Pass the revision from read_document as baseRevision; on conflict, read the document again and retry. On draft folders this publishes directly (status: \"published\"); on protected folders/documents or when propose=true it creates a pending proposal without modifying canonical content or search (status: \"proposed\", with proposalId). Retry the same request with an idempotencyKey after a dropped connection.",
      inputSchema: z.object({
        documentId: z.string().describe("Document id"),
        baseRevision: z.string().min(1).describe("Revision the edit is based on"),
        markdown: z.string().describe("Full replacement Markdown"),
        title: z
          .string()
          .min(1)
          .max(200)
          .optional()
          .describe("Optional short title when the edit is routed into a proposal"),
        propose: z
          .boolean()
          .optional()
          .describe(
            "When true, create a pending proposal even if the document is in an unprotected draft folder"
          ),
        idempotencyKey: z
          .string()
          .min(1)
          .max(200)
          .optional()
          .describe("Optional key so a retried request returns the original result"),
        evidence: editEvidenceInputSchema
          .optional()
          .describe(
            "Optional structured edit evidence (reason, assumptions, verification points, and ACL-checked internal/external/inferred citations)"
          ),
      }),
      outputSchema: z.object({
        status: z.enum(["published", "proposed"]),
        revision: z.string(),
        proposalId: z.string().optional(),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
      scopeChallenge: requireScopes("write"),
    },
    async ({ documentId, baseRevision, markdown, title, propose, idempotencyKey, evidence }) =>
      run(async () => {
        const updated = await updateDocument(actor, {
          documentId: assertUuid(documentId),
          baseRevision,
          markdown,
          title,
          propose,
          idempotencyKey,
          evidence,
        })
        return {
          status: updated.status,
          revision: updated.revision,
          ...(updated.proposalId ? { proposalId: updated.proposalId } : {}),
        }
      })
  )

  return server
}
