"use client"

import Link from "next/link"
import { ArrowLeftIcon, RotateCcwIcon } from "lucide-react"

import { FolioMark } from "@/components/shared/folio-mark"
import { Button } from "@/components/ui/button"

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-5 py-12">
      <div className="w-full max-w-md">
        <div className="flex items-center gap-2.5">
          <FolioMark />
          <span className="text-[15px] font-semibold tracking-[-0.01em]">Folio</span>
        </div>
        <h1 className="mt-8 text-[26px] leading-8 font-bold tracking-[-0.025em] text-foreground">
          Something went wrong
        </h1>
        <p className="mt-2 text-[13px] leading-6 text-muted-foreground">
          This page could not be loaded. Your documents are safe. Try again, or return to the
          workspace.
        </p>
        {error.digest ? (
          <p className="mt-2 font-mono text-[11px] text-muted-foreground">Reference: {error.digest}</p>
        ) : null}
        <div className="mt-6 flex flex-wrap gap-2">
          <Button onClick={reset}>
            <RotateCcwIcon /> Try again
          </Button>
          <Button variant="outline" render={<Link href="/" />}>
            <ArrowLeftIcon /> Back to workspace
          </Button>
        </div>
      </div>
    </main>
  )
}
