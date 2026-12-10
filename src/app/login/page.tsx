import { redirect } from "next/navigation"

import { NocsMark } from "@/components/shared/nocs-mark"
import { currentUser } from "@/server/auth/current"
import { LoginForm } from "./login-form"

export const dynamic = "force-dynamic"

export default async function LoginPage() {
  if (await currentUser()) redirect("/")
  const demoMode =
    process.env.NOCS_DEMO_MODE === "1" || process.env.NOCS_DEMO_MODE === "true"
  return (
    <main className="flex min-h-dvh flex-col bg-background">
      <div aria-hidden="true" className="nocs-cover-mint-triangles h-2 w-full shrink-0 border-b border-border/60" />
      <div className="flex flex-1 items-center justify-center px-5 py-12">
        <div className="w-full max-w-[360px]">
          <div className="flex items-center gap-2.5">
            <NocsMark size="md" />
            <span className="text-[17px] font-semibold tracking-[-0.02em] text-foreground">
              Nocs
            </span>
          </div>
          <h1 className="mt-8 text-[28px] leading-9 font-bold tracking-[-0.025em] text-foreground">
            Sign in to Nocs
          </h1>
          <p className="mt-1.5 text-[13.5px] leading-5 text-muted-foreground">
            Use your organization account to open your workspaces.
          </p>
          <div className="mt-7">
            <LoginForm />
          </div>
          {demoMode ? (
            <div className="mt-6 rounded-lg border border-border bg-muted/60 px-3.5 py-3 text-xs leading-5 text-muted-foreground">
              <p className="font-medium text-foreground">Demo mode</p>
              <p className="mt-1">
                Sample accounts are listed in the project README.
              </p>
            </div>
          ) : null}
        </div>
      </div>
    </main>
  )
}
