import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowLeftIcon } from "lucide-react"

import { NocsMark } from "@/components/shared/nocs-mark"
import { SettingsRail } from "@/components/settings/settings-nav"
import { AppShell } from "@/components/shell/app-shell"
import { PageTopBar } from "@/components/shell/page-top-bar"
import { Button } from "@/components/ui/button"
import { requirePageUser } from "@/server/auth/current"
import { loadOptionalShell } from "@/server/shell"

export const dynamic = "force-dynamic"

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePageUser()
  if (!user.is_admin) notFound()
  const shell = await loadOptionalShell()

  const body = (
    <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
      <SettingsRail
        isAdmin
        userName={user.name}
        userIsAgent={Boolean(user.is_agent)}
      />
      <div className="nocs-scroll min-h-0 flex-1 overflow-y-auto bg-background">
        <div className="mx-auto w-full max-w-[820px] px-6 pb-24 pt-8 sm:px-10">
          {children}
        </div>
      </div>
    </div>
  )

  if (shell) {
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
        <div className="flex h-full min-h-0 flex-col bg-background">
          <PageTopBar
            crumbs={[{ label: "Settings" }, { label: "Organization" }]}
            actions={
              <Button
                variant="ghost"
                size="sm"
                className="h-7 gap-1.5 rounded-[5px] px-2 text-[13px] font-normal text-foreground/85 hover:bg-accent"
                render={<Link href={`/w/${shell.workspace.slug}`} />}
              >
                <ArrowLeftIcon className="size-3.5 text-muted-foreground" />
                <span className="hidden sm:inline">Back to workspace</span>
              </Button>
            }
          />
          {body}
        </div>
      </AppShell>
    )
  }

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="sticky top-0 z-30 flex h-11 shrink-0 items-center gap-3 overflow-x-auto border-b border-border/80 bg-background/95 px-5 backdrop-blur md:px-6">
        <Link href="/" className="flex shrink-0 items-center gap-2">
          <NocsMark />
          <span className="text-[14px] font-semibold tracking-[-0.01em]">Nocs</span>
          <span className="text-muted-foreground/50">/</span>
          <span className="text-[13.5px] text-foreground">Organization</span>
        </Link>
        <Link
          href="/"
          className="ml-auto shrink-0 rounded-[5px] px-2 py-1 text-[13px] text-muted-foreground hover:bg-accent hover:text-foreground"
        >
          Back to workspace
        </Link>
      </header>
      {body}
    </div>
  )
}
