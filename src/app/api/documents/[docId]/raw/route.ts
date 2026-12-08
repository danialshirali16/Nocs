import { actorFromCookie } from "@/server/auth/current"
import { readDocument } from "@/server/documents/service"
import { errorResponse, noStore } from "@/server/http"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ docId: string }> }
): Promise<Response> {
  try {
    const actor = await actorFromCookie()
    const { docId } = await params
    const document = await readDocument(actor, docId)
    return new Response(document.content, {
      status: 200,
      headers: noStore({
        "content-type": "text/markdown; charset=utf-8",
        "content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(
          document.name
        )}`,
      }),
    })
  } catch (error) {
    return errorResponse(error)
  }
}
