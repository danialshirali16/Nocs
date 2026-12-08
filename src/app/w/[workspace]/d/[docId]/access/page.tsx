import { notFound } from "next/navigation"

import { AccessScreen } from "@/components/access/access-screen"
import { pageActor } from "@/server/auth/current"
import { getItem, getWorkspaceBySlug } from "@/server/db/repo"

export const dynamic = "force-dynamic"

export default async function DocumentAccessPage({
  params,
}: {
  params: Promise<{ workspace: string; docId: string }>
}) {
  const { workspace, docId } = await params
  await pageActor()
  const ws = getWorkspaceBySlug(workspace)
  if (!ws) notFound()
  const item = getItem(docId)
  if (!item || item.kind !== "document" || item.workspace_id !== ws.id) notFound()
  return <AccessScreen workspaceSlug={ws.slug} workspaceId={ws.id} itemId={docId} />
}
