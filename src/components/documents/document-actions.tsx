"use client"

import * as React from "react"
import {
  DownloadIcon,
  FileTextIcon,
  ImageIcon,
  InfoIcon,
  LinkIcon,
  MoreVerticalIcon,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { toast } from "@/components/ui/toast"
import { formatDateTime } from "@/lib/display"
import { cn } from "cn"

function actorLabel(actorType: string | null): string {
  if (actorType === "agent") return "AI agent"
  if (actorType === "system") return "System"
  return "Person"
}

function sourceText(source: string | null): string {
  if (source === "mcp") return "MCP"
  if (source === "web") return "Browser"
  if (source === "recovery") return "Recovery"
  return "Unknown"
}

export function DocumentActionsMenu({
  filename,
  path,
  revision,
  author,
  actorType,
  source,
  date,
  downloadHref,
  canEdit = false,
  onCustomize,
  triggerClassName,
}: {
  filename: string
  path: string
  revision: string | null
  author: string | null
  actorType?: string | null
  source: string | null
  date: string | null
  downloadHref: string
  canEdit?: boolean
  onCustomize?: () => void
  triggerClassName?: string
}) {
  const [detailsOpen, setDetailsOpen] = React.useState(false)

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              className={cn(
                "size-7 rounded-[5px] text-foreground/80 hover:bg-accent hover:text-foreground",
                triggerClassName
              )}
              aria-label="More document actions"
              title="More actions"
            />
          }
        >
          <MoreVerticalIcon className="size-3.5" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuGroup>
            <DropdownMenuLabel>Document</DropdownMenuLabel>
            <DropdownMenuItem
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(window.location.href)
                  toast.success("Document link copied")
                } catch {
                  toast.error("Could not copy the link")
                }
              }}
            >
              <LinkIcon /> Copy link
            </DropdownMenuItem>
            {canEdit && onCustomize ? (
              <DropdownMenuItem onClick={onCustomize}>
                <ImageIcon /> Customize appearance
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuItem render={<a href={downloadHref} download />}>
              <DownloadIcon /> Download Markdown
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => setDetailsOpen(true)}>
              <InfoIcon /> Document details
            </DropdownMenuItem>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuLabel className="font-normal text-muted-foreground">
              {path || filename}
            </DropdownMenuLabel>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={detailsOpen} onOpenChange={setDetailsOpen}>
        <DialogContent className="bg-panel sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Document details</DialogTitle>
            <DialogDescription>
              File and revision information. Everyday views stay focused on the content.
            </DialogDescription>
          </DialogHeader>
          <dl className="divide-y divide-border rounded-lg border border-border">
            {[
              ["File", filename],
              ["Path", path || "Workspace root"],
              ["Revision", revision ? revision.slice(0, 12) : "Unversioned"],
              ["Last editor", author ?? "Unknown"],
              ["Actor type", actorLabel(actorType ?? null)],
              ["Source", sourceText(source)],
              ["Updated", date ? formatDateTime(date) : "—"],
            ].map(([label, value]) => (
              <div key={label} className="flex items-start gap-4 px-3 py-2.5 text-[13px]">
                <dt className="w-24 shrink-0 text-muted-foreground">{label}</dt>
                <dd className="min-w-0 break-words font-mono text-xs text-foreground">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="flex items-start gap-2 text-xs leading-5 text-muted-foreground">
            <FileTextIcon className="mt-0.5 size-3.5 shrink-0" />
            The Markdown file on disk is the source of truth. Every save is a Git revision.
          </p>
        </DialogContent>
      </Dialog>
    </>
  )
}
