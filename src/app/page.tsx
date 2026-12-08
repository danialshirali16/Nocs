import Link from "next/link"
import { redirect } from "next/navigation"

import { actorFromUser } from "@/server/auth/actor"
import { requirePageUser } from "@/server/auth/current"
import { listVisibleWorkspaces } from "@/server/documents/service"
import { FolioMark } from "@/components/shared/folio-mark"
import { Button } from "@/components/ui/button"
import { SignOutButton } from "@/components/auth/sign-out-button"

export const dynamic = "force-dynamic"

export default async function HomePage() {
  const user = await requirePageUser()
  const actor = actorFromUser(user, "web")
  const workspaces = listVisibleWorkspaces(actor)
  if (workspaces.length > 0) redirect(`/w/${workspaces[0].slug}`)

  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-5 py-12">
      <div className="w-full max-w-md">
        <div className="flex items-center gap-2.5">
          <FolioMark />
          <span className="text-[15px] font-semibold tracking-[-0.01em] text-foreground">
            Folio
          </span>
        </div>
        <h1 className="mt-8 text-[26px] leading-8 font-bold tracking-[-0.025em] text-foreground">
          No workspace yet
        </h1>
        <p className="mt-2 text-[13px] leading-6 text-muted-foreground">
          Your account is active, but it does not have access to a workspace. An organization
          administrator can create one and assign you to it.
        </p>
        <div className="mt-6 flex flex-wrap gap-2">
          {user.is_admin ? (
            <Button render={<Link href="/admin/workspaces" />}>Open administration</Button>
          ) : null}
          <SignOutButton />
        </div>
      </div>
    </main>
  )
}
