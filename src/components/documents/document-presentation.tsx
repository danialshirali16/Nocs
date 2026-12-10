"use client"

import * as React from "react"
import { ImageIcon, SmileIcon } from "lucide-react"

import { ItemIconBadge } from "@/components/shared/item-icon-badge"
import { coverClassFor, type ItemPresentation } from "@/lib/presentation"
import { cn } from "cn"

export function DocumentCoverBanner({
  presentation,
  canEdit = false,
  onOpenPicker,
}: {
  presentation?: ItemPresentation | null
  canEdit?: boolean
  onOpenPicker?: (tab: "cover" | "icon") => void
}) {
  const coverClass = coverClassFor(presentation?.coverPreset)
  if (!coverClass) return null

  return (
    <div
      data-slot="document-cover"
      className={cn(
        "group/cover relative z-0 h-[56px] w-full shrink-0 border-b border-border/50 sm:h-[80px]",
        coverClass
      )}
    >
      {canEdit && onOpenPicker ? (
        <div className="mx-auto flex h-full w-full max-w-[788px] items-end justify-end px-6 pb-2 sm:px-10">
          <button
            type="button"
            onClick={() => onOpenPicker("cover")}
            className="inline-flex items-center gap-1 rounded-full border border-border/80 bg-background/85 px-2.5 py-1 text-[11.5px] font-medium text-foreground shadow-xs backdrop-blur-xs opacity-0 transition-opacity hover:bg-background focus-visible:opacity-100 group-hover/cover:opacity-100"
          >
            <ImageIcon className="size-3 text-muted-foreground" aria-hidden="true" />
            Change cover
          </button>
        </div>
      ) : null}
    </div>
  )
}

export function DocumentIconAndControls({
  presentation,
  canEdit = false,
  onOpenPicker,
}: {
  presentation?: ItemPresentation | null
  canEdit?: boolean
  onOpenPicker?: (tab: "cover" | "icon") => void
}) {
  const hasCover = Boolean(coverClassFor(presentation?.coverPreset))
  const hasIcon = Boolean(presentation?.iconKind && presentation?.iconValue)

  if (!hasIcon && (!canEdit || !onOpenPicker)) return null

  return (
    <div
      className={cn(
        "group/header-meta relative z-10 flex flex-col items-start",
        hasIcon && hasCover ? "-mt-[58px] mb-4 md:-mt-[66px]" : hasIcon ? "mb-3.5" : "mb-1"
      )}
    >
      {hasIcon ? (
        canEdit && onOpenPicker ? (
          <button
            type="button"
            onClick={() => onOpenPicker("icon")}
            aria-label="Change page icon"
            className="rounded-[14px] transition-transform hover:scale-[1.03] focus-visible:outline-2 focus-visible:outline-ring"
          >
            <ItemIconBadge
              presentation={presentation}
              kind="document"
              size={hasCover ? "lg" : "md"}
            />
          </button>
        ) : (
          <ItemIconBadge
            presentation={presentation}
            kind="document"
            size={hasCover ? "lg" : "md"}
          />
        )
      ) : null}

      {canEdit && onOpenPicker && (!hasIcon || !hasCover) ? (
        <div
          className={cn(
            "flex items-center gap-1 opacity-0 transition-opacity focus-within:opacity-100 group-hover/doc-header:opacity-100 group-hover/header-meta:opacity-100",
            hasIcon ? "mt-2" : "mb-0.5"
          )}
        >
          {!hasIcon ? (
            <button
              type="button"
              onClick={() => onOpenPicker("icon")}
              className="inline-flex h-6 items-center gap-1 rounded-md px-1.5 text-[12px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              <SmileIcon className="size-3" aria-hidden="true" />
              Add icon
            </button>
          ) : null}
          {!hasCover ? (
            <button
              type="button"
              onClick={() => onOpenPicker("cover")}
              className="inline-flex h-6 items-center gap-1 rounded-md px-1.5 text-[12px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              <ImageIcon className="size-3" aria-hidden="true" />
              Add cover
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
