import { AppShell } from "@/components/shell/app-shell"
import { requirePageUser } from "@/server/auth/current"
import { loadOptionalShell } from "@/server/shell"
import { ProposalReviewPrototype } from "./proposal-review-prototype"

export const dynamic = "force-dynamic"

export default async function PrototypeReviewPage() {
  const user = await requirePageUser()
  const shell = await loadOptionalShell()

  const view = (
    <ProposalReviewPrototype
      reviewerName={user.name}
      backHref={shell ? `/w/${shell.workspace.slug}` : "/"}
      workspaceName={shell?.workspace.name ?? "Workspace"}
    />
  )

  if (shell) {
    return (
      <AppShell
        user={shell.user}
        workspaces={shell.workspaces}
        activeSlug={shell.workspace.slug}
        root={shell.root}
      >
        {view}
      </AppShell>
    )
  }

  return <div className="flex min-h-dvh flex-col bg-background">{view}</div>
}
