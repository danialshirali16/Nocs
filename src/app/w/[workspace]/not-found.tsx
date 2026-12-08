import Link from "next/link"
import { ArrowLeftIcon } from "lucide-react"

import { EmptyState } from "@/components/shared/empty-state"
import { PageTopBar } from "@/components/shell/page-top-bar"
import { Button } from "@/components/ui/button"

export default function WorkspaceNotFound() {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <PageTopBar borderless crumbs={[{ label: "Workspace" }, { label: "Not found" }]} />
      <div className="folio-scroll min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-[1040px] px-5 py-10 sm:px-8">
          <EmptyState
            title="This page is not available"
            description="The link may be out of date, or you may not have access to it."
            action={
              <Button size="sm" variant="outline" render={<Link href="/" />}>
                <ArrowLeftIcon /> Back to workspace
              </Button>
            }
          />
        </div>
      </div>
    </div>
  )
}
