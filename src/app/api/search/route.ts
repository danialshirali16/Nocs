import { getItem } from "@/server/db/repo"
import { actorFromCookie } from "@/server/auth/current"
import { resolveWorkspace, searchDocuments } from "@/server/documents/service"
import { errorResponse, jsonResponse } from "@/server/http"
import { NotFoundError } from "@/server/errors"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET(request: Request): Promise<Response> {
  try {
    const actor = await actorFromCookie()
    const url = new URL(request.url)
    const workspace = url.searchParams.get("workspace") ?? ""
    const query = (url.searchParams.get("q") ?? "").trim()
    if (!workspace || !query) {
      return jsonResponse({ results: [], count: 0 })
    }
    const resolved = resolveWorkspace(workspace)
    if (!resolved) throw new NotFoundError()
    const rawLimit = url.searchParams.get("limit")
    const parsedLimit = rawLimit === null ? 20 : Number(rawLimit)
    const page = searchDocuments(actor, resolved.id, {
      query,
      cursor: url.searchParams.get("cursor") ?? undefined,
      limit: Number.isFinite(parsedLimit) ? parsedLimit : 20,
      includeCount: true,
    })
    return jsonResponse({
      ...page,
      results: page.results.map((result) => {
        const item = getItem(result.documentId)
        return {
          ...result,
          filename: item?.name,
          path: item ? item.path.split("/").slice(0, -1).join(" › ") : undefined,
          updatedAt: item?.updated_at,
        }
      }),
    })
  } catch (error) {
    return errorResponse(error)
  }
}
