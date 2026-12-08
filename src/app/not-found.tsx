import Link from "next/link"
import { ArrowLeftIcon } from "lucide-react"

import { FolioMark } from "@/components/shared/folio-mark"
import { Button } from "@/components/ui/button"

export default function NotFound() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-5 py-12">
      <div className="w-full max-w-md">
        <div className="flex items-center gap-2.5">
          <FolioMark />
          <span className="text-[15px] font-semibold tracking-[-0.01em]">Folio</span>
        </div>
        <p className="mt-8 text-xs font-medium text-muted-foreground">Not found</p>
        <h1 className="mt-1 text-[26px] leading-8 font-bold tracking-[-0.025em] text-foreground">
          This page is not available
        </h1>
        <p className="mt-2 text-[13px] leading-6 text-muted-foreground">
          The link may be out of date, or you may not have access to it.
        </p>
        <Button className="mt-6" variant="outline" render={<Link href="/" />}>
          <ArrowLeftIcon /> Back to workspace
        </Button>
      </div>
    </main>
  )
}
