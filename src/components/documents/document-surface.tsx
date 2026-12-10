"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  AlertCircleIcon,
  ArrowUpRightIcon,
  BotIcon,
  ClockIcon,
  HistoryIcon,
  LockIcon,
  PencilIcon,
  StarIcon,
} from "lucide-react"

import { togglePinAction } from "@/app/actions/workspace-ux"
import {
  ContributorAvatars,
  type DocumentContributor,
} from "@/components/documents/contributor-avatars"
import { DocumentActionsMenu } from "@/components/documents/document-actions"
import {
  DocumentOutlineRail,
  type OutlineHeading,
} from "@/components/documents/document-outline-rail"
import {
  DocumentCoverBanner,
  DocumentIconAndControls,
} from "@/components/documents/document-presentation"
import { MobileSectionJump } from "@/components/documents/mobile-section-jump"
import { PresentationPickerDialog } from "@/components/documents/presentation-picker"
import { ReaderScrollMemory } from "@/components/documents/reader-scroll-memory"
import { RestoreToastListener } from "@/components/documents/restore-toast-listener"
import {
  DocumentEditorCore,
  clearStoredDraft,
  hasStoredDraft,
} from "@/components/editor/document-editor-core"
import { ActorAttribution } from "@/components/shared/actor-attribution"
import { PageTopBar, type TopBarCrumb } from "@/components/shell/page-top-bar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { toast } from "@/components/ui/toast"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { formatDateTime, formatRelativeTime, textLanguage } from "@/lib/display"
import { coverClassFor, type ItemPresentation } from "@/lib/presentation"
import type { EffectiveAccess } from "@/server/acl/resolve"
import type { DocumentView } from "@/server/documents/service"
import { cn } from "cn"

export type SurfaceLatestRevision = {
  revision: string
  authorName: string
  actorType: string | null
  source: string | null
  date: string
}

function isInteractiveClickTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false
  return Boolean(
    target.closest(
      "a, button, input, textarea, select, pre, code, summary, details, [role='button'], [role='link']"
    )
  )
}

function isTypingContext(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true
  if (target.isContentEditable || target.closest("[contenteditable='true']")) return true
  return Boolean(target.closest("[role='dialog'], [role='alertdialog'], [role='menu']"))
}

function subscribeDraftStore(callback: () => void): () => void {
  const onStorage = (event: StorageEvent) => {
    if (!event.key || event.key.startsWith("nocs:draft:")) callback()
  }
  window.addEventListener("storage", onStorage)
  return () => window.removeEventListener("storage", onStorage)
}

export function DocumentSurface({
  workspaceSlug,
  document,
  title,
  access,
  latest,
  contributors,
  crumbs,
  headings,
  initialPresentation,
  initialPinned,
  requireApproval = false,
  approvalSourceName = null,
  readingContent,
}: {
  workspaceSlug: string
  document: DocumentView
  title: string
  access: EffectiveAccess
  latest: SurfaceLatestRevision | null
  contributors: DocumentContributor[]
  crumbs: TopBarCrumb[]
  headings: OutlineHeading[]
  initialPresentation: ItemPresentation | null
  initialPinned: boolean
  requireApproval?: boolean
  approvalSourceName?: string | null
  readingContent: React.ReactNode
}) {
  const router = useRouter()
  const [editing, setEditing] = React.useState(false)
  const [focusTarget, setFocusTarget] = React.useState<"title" | "body" | null>(null)
  const serverPresKey = JSON.stringify(initialPresentation)
  const [presOverride, setPresOverride] = React.useState<{
    key: string
    value: ItemPresentation | null
  } | null>(null)
  const [pinOverride, setPinOverride] = React.useState<{
    base: boolean
    value: boolean
  } | null>(null)
  const [pinPending, setPinPending] = React.useState(false)
  const [pickerState, setPickerState] = React.useState<{
    open: boolean
    tab: "cover" | "icon"
  }>({ open: false, tab: "cover" })
  const [draftDismissed, setDraftDismissed] = React.useState(false)

  const presentation =
    presOverride && presOverride.key === serverPresKey
      ? presOverride.value
      : initialPresentation
  const pinned =
    pinOverride && pinOverride.base === initialPinned ? pinOverride.value : initialPinned

  const setPresentation = React.useCallback(
    (next: ItemPresentation | null) => {
      setPresOverride({ key: serverPresKey, value: next })
    },
    [serverPresKey]
  )

  const storedDraftPresent = React.useSyncExternalStore(
    subscribeDraftStore,
    () =>
      access.edit.allowed && !editing
        ? hasStoredDraft(document.id, document.revision ?? "", document.content)
        : false,
    () => false
  )
  const hasDraft = storedDraftPresent && !draftDismissed

  const enterEdit = React.useCallback(
    (target: "title" | "body" | null = "body") => {
      if (!access.edit.allowed) return
      setFocusTarget(target)
      setEditing(true)
    },
    [access.edit.allowed]
  )

  React.useEffect(() => {
    if (!access.edit.allowed || editing) return
    function onKey(event: KeyboardEvent) {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return
      if (event.key.toLowerCase() === "e" && !isTypingContext(event.target)) {
        event.preventDefault()
        enterEdit("body")
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [access.edit.allowed, editing, enterEdit])

  async function handleTogglePin() {
    if (pinPending) return
    const next = !pinned
    setPinPending(true)
    setPinOverride({ base: initialPinned, value: next })
    const result = await togglePinAction({ itemId: document.id, pinned: next })
    setPinPending(false)
    if (!result.ok) {
      setPinOverride(null)
      toast.error(result.error.message)
      return
    }
    toast.success(next ? "Pinned to sidebar" : "Removed from Pinned")
    router.refresh()
  }

  function handleProseClick(
    event: React.MouseEvent<HTMLElement>,
    target: "title" | "body"
  ) {
    if (!access.edit.allowed) return
    // Guard mobile / narrow viewports (< 640px) so on-call scrolling & code-copy never open keyboard.
    if (typeof window !== "undefined" && window.innerWidth < 640) return
    if (isInteractiveClickTarget(event.target)) return
    const selection = window.getSelection?.()?.toString().trim() ?? ""
    if (selection.length > 0) return
    enterEdit(target)
  }

  const historyHref = `/w/${workspaceSlug}/d/${document.id}/history`
  const accessHref = `/w/${workspaceSlug}/d/${document.id}/access`
  const updatedIso = latest?.date ?? document.updatedAt
  const editedAbsolute = formatDateTime(updatedIso)
  const editedRelative = formatRelativeTime(updatedIso)
  const isAgent = latest?.actorType === "agent"
  const rtl = /[\u0590-\u08FF]/.test(title)
  const reviewDiffHref = latest?.revision
    ? `${historyHref}?revision=${encodeURIComponent(latest.revision)}`
    : historyHref
  const hasCover = Boolean(coverClassFor(presentation?.coverPreset))
  const showOutline = headings.length >= 2

  return (
    <>
      {editing ? (
        <DocumentEditorCore
          document={document}
          workspaceSlug={workspaceSlug}
          crumbs={crumbs}
          variant="inline"
          initialMode="visual"
          requireApproval={requireApproval}
          approvalSourceName={approvalSourceName}
          presentation={presentation}
          focusTarget={focusTarget}
          onOpenPicker={(tab) => setPickerState({ open: true, tab })}
          onExit={() => {
            setEditing(false)
            setFocusTarget(null)
            setDraftDismissed(false)
          }}
          onSaved={() => {
            setDraftDismissed(true)
          }}
        />
      ) : (
        <div className="relative flex h-full min-h-0 flex-col bg-background">
          <RestoreToastListener
            documentId={document.id}
            latestAuthor={latest?.authorName ?? null}
          />
          <PageTopBar
            crumbs={crumbs}
            borderless
            actions={
              <>
                <ContributorAvatars contributors={contributors} historyHref={historyHref} />

                {access.edit.allowed ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => enterEdit("body")}
                    aria-label="Edit"
                    className="h-7.5 gap-1.5 rounded-full border-border bg-background px-3 text-[13px] font-medium text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.03)] hover:bg-accent"
                  >
                    <PencilIcon className="size-3.5 text-muted-foreground" />
                    <span className="hidden sm:inline">Edit</span>
                  </Button>
                ) : (
                  <Badge
                    variant="secondary"
                    className="h-7.5 rounded-full bg-secondary px-2.5 text-[12px] font-normal text-muted-foreground"
                  >
                    Read only
                  </Badge>
                )}

                {access.manage_access.allowed ? (
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7.5 gap-1.5 rounded-full border-border bg-background px-3 text-[13px] font-medium text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.03)] hover:bg-accent"
                    render={<Link href={accessHref} aria-label="Access" />}
                  >
                    <LockIcon className="size-3.5 text-muted-foreground" />
                    <span className="hidden sm:inline">Access</span>
                  </Button>
                ) : null}

                {/* Grouped secondary action pill: History | Star (Pin) | More */}
                <div
                  role="group"
                  aria-label="Document tools"
                  className="inline-flex items-center divide-x divide-border/75 overflow-hidden rounded-full border border-border bg-background shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
                >
                  <Tooltip>
                    <TooltipTrigger
                      render={
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          className="relative h-7.5 w-8 rounded-none text-foreground/80 hover:bg-accent hover:text-foreground"
                          render={<Link href={historyHref} aria-label="History" />}
                        >
                          <HistoryIcon className="size-3.5" />
                          {isAgent ? (
                            <span
                              aria-hidden="true"
                              className="absolute right-1.5 top-1.5 size-1.5 rounded-full bg-primary"
                            />
                          ) : null}
                        </Button>
                      }
                    />
                    <TooltipContent side="bottom">
                      {isAgent ? "History · Updated by agent" : "Version history"}
                    </TooltipContent>
                  </Tooltip>

                  <Tooltip>
                    <TooltipTrigger
                      render={
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          disabled={pinPending}
                          aria-label={pinned ? "Unpin document" : "Pin document"}
                          aria-pressed={pinned}
                          onClick={() => void handleTogglePin()}
                          className={cn(
                            "h-7.5 w-8 rounded-none hover:bg-accent",
                            pinned
                              ? "text-primary hover:text-primary"
                              : "text-foreground/80 hover:text-foreground"
                          )}
                        >
                          <StarIcon
                            className={cn("size-3.5", pinned && "fill-current")}
                          />
                        </Button>
                      }
                    />
                    <TooltipContent side="bottom">
                      {pinned ? "Pinned to sidebar" : "Pin to sidebar"}
                    </TooltipContent>
                  </Tooltip>

                  <DocumentActionsMenu
                    filename={document.name}
                    path={document.path}
                    revision={latest?.revision ?? document.revision}
                    author={latest?.authorName ?? null}
                    actorType={latest?.actorType ?? null}
                    source={latest?.source ?? null}
                    date={latest?.date ?? document.updatedAt}
                    downloadHref={`/api/documents/${document.id}/raw`}
                    canEdit={access.edit.allowed}
                    onCustomize={() => setPickerState({ open: true, tab: "cover" })}
                    triggerClassName="h-7.5 w-8 rounded-none"
                  />
                </div>
              </>
            }
          />

          <ReaderScrollMemory
            key={document.id}
            documentId={document.id}
            className="nocs-scroll min-h-0 flex-1 overflow-y-auto"
          >
            <DocumentCoverBanner
              presentation={presentation}
              canEdit={access.edit.allowed}
              onOpenPicker={(tab) => setPickerState({ open: true, tab })}
            />
            <div
              className={cn(
                "mx-auto w-full max-w-[788px] px-6 pb-28 sm:px-10",
                hasCover ? "pt-8 md:pt-10" : "pt-10 md:pt-12"
              )}
            >
              <article className="w-full max-w-[708px]">
                <header className="group/doc-header">
                  <DocumentIconAndControls
                    presentation={presentation}
                    canEdit={access.edit.allowed}
                    onOpenPicker={(tab) => setPickerState({ open: true, tab })}
                  />

                  <h1
                    dir="auto"
                    lang={textLanguage(title)}
                    onClick={(event) => handleProseClick(event, "title")}
                    title={access.edit.allowed ? "Click to edit inline" : undefined}
                    className={cn(
                      "text-[2rem] leading-[1.2] font-bold tracking-[-0.025em] text-foreground sm:text-[2.375rem] sm:leading-[1.18]",
                      access.edit.allowed && "sm:cursor-text"
                    )}
                  >
                    {title}
                  </h1>

                  {/* Mobile freshness pill (on-call 390x844 contract) */}
                  <div className="mt-2.5 flex flex-wrap items-center gap-2 sm:hidden">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/60 px-2.5 py-0.5 text-[12px] font-medium text-foreground">
                      <ClockIcon aria-hidden="true" className="size-3 text-primary" />
                      <span>Updated {editedRelative}</span>
                    </span>
                    {latest ? (
                      <span className="text-[12px] text-muted-foreground">
                        by {latest.authorName}
                        {latest.source === "mcp" ? " · MCP" : ""}
                      </span>
                    ) : null}
                  </div>

                  {/* Compact single-line desktop metadata byline */}
                  <div
                    className={cn(
                      "mt-3 hidden flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px] text-muted-foreground sm:flex",
                      rtl && "flex-row-reverse"
                    )}
                  >
                    <span
                      title={editedAbsolute}
                      className="inline-flex items-center gap-1.5"
                    >
                      <ClockIcon aria-hidden="true" className="size-3.5 text-muted-foreground/80" />
                      <span>Updated {editedRelative}</span>
                    </span>
                    {latest ? (
                      <>
                        <span aria-hidden="true" className="text-border">
                          ·
                        </span>
                        <ActorAttribution
                          name={latest.authorName}
                          actorType={latest.actorType as "user" | "agent" | "system" | null}
                          source={latest.source as "web" | "mcp" | "recovery" | null}
                          showTime={false}
                          sourceMode="non-web"
                          verified
                          size="xs"
                          className="text-[13px]"
                        />
                      </>
                    ) : null}
                    {latest?.revision ? (
                      <>
                        <span aria-hidden="true" className="text-border">
                          ·
                        </span>
                        <Link
                          href={historyHref}
                          className="font-mono text-[11.5px] text-muted-foreground/85 transition-colors hover:text-foreground"
                        >
                          rev {latest.revision.slice(0, 7)}
                        </Link>
                      </>
                    ) : null}
                  </div>

                  {hasDraft ? (
                    <div
                      role="status"
                      className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warning/30 bg-muted/60 px-3.5 py-2.5 text-[13px]"
                    >
                      <span className="flex items-center gap-2 text-foreground">
                        <AlertCircleIcon className="size-3.5 shrink-0 text-warning" />
                        <span>You have an unsaved draft in this browser.</span>
                      </span>
                      <div className="flex items-center gap-1.5">
                        <Button
                          type="button"
                          variant="ghost"
                          size="xs"
                          onClick={() => {
                            clearStoredDraft(document.id)
                            setDraftDismissed(true)
                          }}
                        >
                          Discard
                        </Button>
                        <Button
                          type="button"
                          size="xs"
                          className="rounded-full"
                          onClick={() => enterEdit("body")}
                        >
                          Resume editing
                        </Button>
                      </div>
                    </div>
                  ) : null}

                  {isAgent && latest ? (
                    <div
                      role="note"
                      aria-label="Recent agent update"
                      className="mt-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-xl border border-primary/20 bg-accent-subtle/45 px-3.5 py-2.5 text-[13px]"
                    >
                      <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-foreground">
                        <BotIcon className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
                        <span className="shrink-0 font-medium">Updated by agent</span>
                        <span className="text-muted-foreground">
                          · {latest.authorName}
                          {latest.source === "mcp" ? " via MCP" : ""} · {editedRelative}
                        </span>
                      </div>
                      <Link
                        href={reviewDiffHref}
                        className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border bg-background px-3 py-1 text-[12.5px] font-medium text-foreground shadow-2xs transition-colors hover:bg-accent"
                      >
                        <span>Review diff</span>
                        <ArrowUpRightIcon
                          className="size-3 text-muted-foreground"
                          aria-hidden="true"
                        />
                      </Link>
                    </div>
                  ) : null}

                  <div className="mt-5 border-b border-border/75" />
                  {showOutline ? <MobileSectionJump headings={headings} /> : null}
                </header>

                <div
                  onClick={(event) => handleProseClick(event, "body")}
                  className={cn(
                    "mt-6 rounded-lg transition-colors",
                    access.edit.allowed && "sm:cursor-text"
                  )}
                >
                  {readingContent}
                </div>
              </article>
            </div>
          </ReaderScrollMemory>
          {showOutline ? <DocumentOutlineRail headings={headings} /> : null}
        </div>
      )}

      {access.edit.allowed ? (
        <PresentationPickerDialog
          open={pickerState.open}
          onOpenChange={(open) => setPickerState((prev) => ({ ...prev, open }))}
          itemId={document.id}
          initialTab={pickerState.tab}
          value={presentation}
          onUpdated={setPresentation}
        />
      ) : null}
    </>
  )
}
