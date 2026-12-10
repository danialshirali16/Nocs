import {
  AlertTriangleIcon,
  BookOpenIcon,
  CheckCircle2Icon,
  CompassIcon,
  DatabaseIcon,
  FileTextIcon,
  FlameIcon,
  FolderIcon,
  GitBranchIcon,
  LayersIcon,
  RocketIcon,
  ServerIcon,
  ShieldIcon,
  SparklesIcon,
  TerminalIcon,
  WrenchIcon,
  type LucideIcon,
} from "lucide-react"

import {
  ICON_COLOR_STYLES,
  isCuratedIconId,
  isIconColorId,
  type CuratedIconId,
  type IconColorId,
  type ItemPresentation,
} from "@/lib/presentation"
import { cn } from "cn"

export const CURATED_ICON_MAP: Record<CuratedIconId, LucideIcon> = {
  "file-text": FileTextIcon,
  "book-open": BookOpenIcon,
  terminal: TerminalIcon,
  shield: ShieldIcon,
  rocket: RocketIcon,
  flame: FlameIcon,
  wrench: WrenchIcon,
  database: DatabaseIcon,
  layers: LayersIcon,
  "check-circle": CheckCircle2Icon,
  compass: CompassIcon,
  server: ServerIcon,
  "git-branch": GitBranchIcon,
  sparkles: SparklesIcon,
  "alert-triangle": AlertTriangleIcon,
  folder: FolderIcon,
}

export function CuratedLucideIcon({
  id,
  className,
}: {
  id: CuratedIconId
  className?: string
}) {
  const Icon = CURATED_ICON_MAP[id] ?? FileTextIcon
  return <Icon aria-hidden="true" className={className} />
}

export function ItemIconBadge({
  presentation,
  kind = "document",
  size = "sm",
  className,
}: {
  presentation?: Pick<ItemPresentation, "iconKind" | "iconValue" | "iconColor"> | null
  kind?: "folder" | "document"
  size?: "xs" | "sm" | "md" | "lg"
  className?: string
}) {
  const hasCustom = Boolean(presentation?.iconKind && presentation?.iconValue)

  if (!hasCustom) {
    if (size === "md" || size === "lg") return null
    const DefaultIcon = kind === "folder" ? FolderIcon : FileTextIcon
    return (
      <DefaultIcon
        aria-hidden="true"
        className={cn(
          "shrink-0",
          size === "xs" ? "size-4" : "size-4",
          kind === "folder" ? "text-muted-foreground/85" : "text-muted-foreground/75",
          className
        )}
      />
    )
  }

  if (presentation?.iconKind === "emoji" && presentation.iconValue) {
    if (size === "lg") {
      return (
        <span
          aria-hidden="true"
          className={cn(
            "inline-flex size-[52px] shrink-0 items-center justify-center rounded-[14px] border border-border/80 bg-background text-[28px] leading-none shadow-[0_2px_10px_rgba(0,0,0,0.06)] dark:shadow-[0_4px_14px_rgba(0,0,0,0.35)]",
            className
          )}
        >
          {presentation.iconValue}
        </span>
      )
    }
    if (size === "md") {
      return (
        <span
          aria-hidden="true"
          className={cn(
            "inline-flex size-10 shrink-0 items-center justify-center rounded-[11px] border border-border/80 bg-muted/50 text-[22px] leading-none",
            className
          )}
        >
          {presentation.iconValue}
        </span>
      )
    }
    return (
      <span
        aria-hidden="true"
        className={cn(
          "inline-flex shrink-0 items-center justify-center leading-none",
          size === "xs" ? "size-4 text-[13px]" : "size-5 text-[15px]",
          className
        )}
      >
        {presentation.iconValue}
      </span>
    )
  }

  const iconId: CuratedIconId = isCuratedIconId(presentation?.iconValue)
    ? presentation.iconValue
    : "file-text"
  const colorId: IconColorId = isIconColorId(presentation?.iconColor)
    ? presentation.iconColor
    : "emerald"
  const palette = ICON_COLOR_STYLES[colorId]

  if (size === "lg") {
    return (
      <span
        aria-hidden="true"
        className={cn(
          "inline-flex size-[52px] shrink-0 items-center justify-center rounded-[14px] ring-2 ring-background shadow-[0_3px_12px_rgba(0,0,0,0.12)]",
          palette.badgeClass,
          className
        )}
      >
        <CuratedLucideIcon id={iconId} className="size-6" />
      </span>
    )
  }

  if (size === "md") {
    return (
      <span
        aria-hidden="true"
        className={cn(
          "inline-flex size-10 shrink-0 items-center justify-center rounded-[11px] shadow-[0_1px_4px_rgba(0,0,0,0.08)]",
          palette.badgeClass,
          className
        )}
      >
        <CuratedLucideIcon id={iconId} className="size-5" />
      </span>
    )
  }

  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-[5px]",
        size === "xs" ? "size-[18px]" : "size-5",
        palette.miniClass,
        className
      )}
    >
      <CuratedLucideIcon id={iconId} className={size === "xs" ? "size-3" : "size-3.5"} />
    </span>
  )
}
