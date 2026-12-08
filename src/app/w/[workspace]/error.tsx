"use client"

import Link from "next/link"
import { ArrowLeftIcon, RotateCcwIcon } from "lucide-react"

import { EmptyState } from "@/components/shared/empty-state"
import { PageTopBar } from "@/components/shell/page-top-bar"
import { Button } from "@/components/ui/button"

export default function WorkspaceError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <PageTopBar borderless crumbs={[{ label: "Workspace" }, { label: "Something went wrong" }]} />
      <div className="folio-scroll min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-[1040px] px-5 py-10 sm:px-8">
          <EmptyState
            title="This page could not be loaded"
            description="Your documents are safe. Try again, or return to the workspace home."
            action={
              <>
                <Button size="sm" onClick={reset}>
                  <RotateCcwIcon /> Try again
                </Button>
                <Button size="sm" variant="outline" render={<Link href="/" />}>
                  <ArrowLeftIcon /> Workspace home
                </Button>
              </>
            }
          />
          {error.digest ? (
            <p className="mt-3 font-mono text-[11px] text-muted-foreground">
              Reference: {error.digest}
            </p>
          ) : null}
        </div>
      </div>
    </div>
  )
}
