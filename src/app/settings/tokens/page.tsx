import Link from "next/link"
import { ArrowLeftIcon } from "lucide-react"

import { NocsMark } from "@/components/shared/nocs-mark"
import { SettingsRail } from "@/components/settings/settings-nav"
import { AppShell } from "@/components/shell/app-shell"
import { PageTopBar } from "@/components/shell/page-top-bar"
import { Button } from "@/components/ui/button"
import { requirePageUser } from "@/server/auth/current"
import { effectiveManage, loadAclContext } from "@/server/acl/resolve"
import {
  listAllTokens,
  listTokensForOwner,
  listUsers,
  listWorkspaceItems,
  listWorkspaces,
} from "@/server/db/repo"
import { loadOptionalShell } from "@/server/shell"
import { TokenManager } from "./token-manager"

export const dynamic = "force-dynamic"

export default async function TokensPage() {
  const user = await requirePageUser()
  const shell = await loadOptionalShell()
  const allUsers = listUsers()
  const userById = new Map(allUsers.map((candidate) => [candidate.id, candidate]))

  const rawTokens = user.is_admin
    ? listAllTokens().filter((token) => {
        if (token.owner_user_id === user.id) return true
        return userById.get(token.owner_user_id)?.is_agent === 1
      })
    : listTokensForOwner(user.id)

  const tokens = rawTokens.map((token) => {
    const owner = userById.get(token.owner_user_id)
    return {
      id: token.id,
      name: token.name,
      prefix: token.prefix,
      scopes: token.scopes,
      expiresAt: token.expires_at,
      revokedAt: token.revoked_at,
      lastUsedAt: token.last_used_at,
      createdAt: token.created_at,
      ownerName: owner?.name ?? "Unknown",
      ownerIsAgent: owner?.is_agent === 1,
    }
  })
  const agents = user.is_admin
    ? allUsers
        .filter((candidate) => candidate.is_agent === 1 && candidate.active === 1)
        .map((candidate) => ({ id: candidate.id, name: candidate.name, email: candidate.email }))
    : []

  const draftFolders: Array<{ id: string; label: string }> = []
  if (user.is_admin) {
    for (const workspace of listWorkspaces()) {
      const ctx = loadAclContext(user.id, workspace.id)
      const folders = listWorkspaceItems(workspace.id)
        .filter(
          (item) =>
            item.kind === "folder" &&
            item.parent_id !== null &&
            effectiveManage(ctx, item.id).allowed
        )
        .sort((a, b) => a.path.localeCompare(b.path))
      for (const folder of folders) {
        draftFolders.push({
          id: folder.id,
          label: `${workspace.name} › ${folder.path.replaceAll("/", " › ")}`,
        })
      }
    }
  }

  const content = (
    <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
      <SettingsRail
        isAdmin={Boolean(user.is_admin)}
        userName={user.name}
        userIsAgent={Boolean(user.is_agent)}
      />
      <div className="nocs-scroll min-h-0 flex-1 overflow-y-auto bg-background">
        <div className="mx-auto w-full max-w-[820px] px-6 pb-24 pt-8 sm:px-10">
          <TokenManager
            tokens={tokens}
            selfId={user.id}
            selfName={user.name}
            agents={agents}
            draftFolders={draftFolders}
            isAdmin={Boolean(user.is_admin)}
          />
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
            crumbs={[{ label: "Settings" }, { label: "Tokens & MCP" }]}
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
          {content}
        </div>
      </AppShell>
    )
  }

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="flex h-11 shrink-0 items-center gap-3 border-b border-border/80 px-5 md:px-6">
        <Link href="/" className="flex items-center gap-2">
          <NocsMark />
          <span className="text-[14px] font-semibold tracking-[-0.01em]">Nocs</span>
        </Link>
        <span className="text-muted-foreground/50">/</span>
        <span className="text-[13.5px] text-foreground">Settings</span>
        <Link
          href="/"
          className="ml-auto inline-flex items-center gap-1.5 rounded-[5px] px-2 py-1 text-[13px] text-muted-foreground hover:bg-accent hover:text-foreground"
        >
          <ArrowLeftIcon className="size-3.5" /> Back to workspace
        </Link>
      </header>
      {content}
    </div>
  )
}
