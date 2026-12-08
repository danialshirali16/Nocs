import { createMcpHandler } from "@modelcontextprotocol/server"

import { assertRequestBoundary, authenticateMcpRequest } from "@/server/mcp/auth"
import { buildMcpServer } from "@/server/mcp/server"
import { isAppError, publicError } from "@/server/errors"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const handler = createMcpHandler((ctx) => buildMcpServer(ctx.authInfo), {
  legacy: "stateless",
  responseMode: "json",
  maxRequestBodySize: 8 * 1024 * 1024,
  onerror: (error) => {
    console.error("[folio:mcp]", error.message)
  },
})

function jsonRpcError(
  status: number,
  code: number,
  message: string,
  headers?: Record<string, string>
): Response {
  return new Response(
    JSON.stringify({ jsonrpc: "2.0", error: { code, message }, id: null }),
    {
      status,
      headers: {
        "content-type": "application/json",
        "cache-control": "no-store",
        ...headers,
      },
    }
  )
}

export async function POST(request: Request): Promise<Response> {
  try {
    assertRequestBoundary(request)
  } catch (error) {
    const payload = publicError(error)
    return jsonRpcError(payload.status, -32000, payload.message)
  }

  let identity
  try {
    identity = authenticateMcpRequest(request)
  } catch (error) {
    const payload = publicError(error)
    const headers: Record<string, string> = {}
    if (payload.status === 401) {
      headers["www-authenticate"] = 'Bearer realm="folio", error="invalid_token"'
    }
    return jsonRpcError(payload.status, -32001, payload.message, headers)
  }

  try {
    const response = await handler.fetch(request, { authInfo: identity.authInfo })
    response.headers.set("cache-control", "no-store")
    return response
  } catch (error) {
    if (isAppError(error)) {
      return jsonRpcError(error.status, -32000, error.message)
    }
    console.error("[folio:mcp] unhandled", error)
    return jsonRpcError(500, -32603, "Internal error")
  }
}

export function GET(): Response {
  return jsonRpcError(405, -32000, "Method not allowed", { allow: "POST" })
}

export function DELETE(): Response {
  return jsonRpcError(405, -32000, "Method not allowed", { allow: "POST" })
}
