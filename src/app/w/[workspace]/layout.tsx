import type { ReactNode } from "react"

import { AppShell } from "@/components/shell/app-shell"
import { loadShell } from "@/server/shell"

export const dynamic = "force-dynamic"

export default async function WorkspaceLayout({
  children,
  params,
}: {
  children: ReactNode
  params: Promise<{ workspace: string }>
}) {
  const { workspace } = await params
  const shell = await loadShell(workspace)
  return (
    <AppShell
      user={shell.user}
      workspaces={shell.workspaces}
      workspaceId={shell.workspace.id}
      activeSlug={shell.workspace.slug}
      root={shell.root}
      pins={shell.pins}
      agentActivity={shell.agentActivity}
      editableFolders={shell.editableFolders}
    >
      {children}
    </AppShell>
  )
}
