"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  CheckIcon,
  Code2Icon,
  EyeIcon,
  HistoryIcon,
  Loader2Icon,
  SaveIcon,
  TypeIcon,
  XIcon,
} from "lucide-react"

import {
  loadDocumentForEditAction,
  saveDocumentAction,
} from "@/app/actions/documents"
import {
  DocumentCoverBanner,
  DocumentIconAndControls,
} from "@/components/documents/document-presentation"
import { Markdown } from "@/components/documents/markdown"
import {
  clearStoredDraft,
  combineHeadingAndBody,
  hasStoredDraft,
  readDraft,
  splitLeadingHeading,
  writeDraft,
} from "@/components/editor/draft-storage"
import { EditorDialogs } from "@/components/editor/editor-dialogs"
import { EditorStatusBanners } from "@/components/editor/editor-status-banners"
import { TiptapEditor, type TiptapEditorHandle } from "@/components/editor/tiptap-editor"
import { SaveStatus, type SaveState } from "@/components/shared/save-status"
import { PageTopBar, type TopBarCrumb } from "@/components/shell/page-top-bar"
import { Button } from "@/components/ui/button"
import { toast } from "@/components/ui/toast"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { useNavigationGuard } from "@/hooks/use-navigation-guard"
import { usePlatformKey } from "@/hooks/use-platform-key"
import { checkMarkdownFidelity } from "@/lib/markdown-fidelity"
import { coverClassFor, type ItemPresentation } from "@/lib/presentation"
import type { DocumentView } from "@/server/documents/service"
import { cn } from "cn"

export { clearStoredDraft, hasStoredDraft }

type Mode = "visual" | "markdown" | "preview"

const MODES: Array<{ value: Mode; label: string; icon: React.ReactNode }> = [
  { value: "visual", label: "Visual", icon: <TypeIcon className="size-3.5" /> },
  { value: "markdown", label: "Markdown", icon: <Code2Icon className="size-3.5" /> },
  { value: "preview", label: "Preview", icon: <EyeIcon className="size-3.5" /> },
]

export function DocumentEditorCore({
  document,
  workspaceSlug,
  crumbs,
  variant = "standalone",
  initialMode = "markdown",
  requireApproval = false,
  approvalSourceName = null,
  presentation = null,
  focusTarget = null,
  onOpenPicker,
  onExit,
  onSaved,
}: {
  document: DocumentView
  workspaceSlug: string
  crumbs: TopBarCrumb[]
  variant?: "standalone" | "inline"
  initialMode?: "visual" | "markdown"
  requireApproval?: boolean
  approvalSourceName?: string | null
  presentation?: ItemPresentation | null
  focusTarget?: "title" | "body" | null
  onOpenPicker?: (tab: "cover" | "icon") => void
  onExit?: () => void
  onSaved?: (result: { markdown: string; revision: string }) => void
}) {
  const router = useRouter()
  const { mod } = usePlatformKey()
  const [markdown, setMarkdown] = React.useState(document.content)
  const [savedMarkdown, setSavedMarkdown] = React.useState(document.content)
  const [submittedProposal, setSubmittedProposal] = React.useState<{
    id: string
    markdown: string
  } | null>(null)
  const [revision, setRevision] = React.useState(document.revision ?? "")
  const [draftBaseRevision, setDraftBaseRevision] = React.useState<string | null>(null)
  const [status, setStatus] = React.useState<SaveState>("idle")
  const [savedAt, setSavedAt] = React.useState<number | null>(null)
  const [message, setMessage] = React.useState<string | null>(null)
  const [notice, setNotice] = React.useState<string | null>(null)
  const [conflictRevision, setConflictRevision] = React.useState<string | null>(null)

  const initialBoot = React.useMemo(() => {
    if (initialMode !== "visual") {
      return { mode: "markdown" as Mode, reason: null as string | null }
    }
    const { body } = splitLeadingHeading(document.content)
    const fidelity = checkMarkdownFidelity(body)
    if (!fidelity.ok) {
      return {
        mode: "markdown" as Mode,
        reason:
          fidelity.reason ??
          "Markdown mode is required to preserve this document's structure.",
      }
    }
    return { mode: "visual" as Mode, reason: null as string | null }
  }, [initialMode, document.content])

  const [mode, setMode] = React.useState<Mode>(initialBoot.mode)
  const [modeNotice, setModeNotice] = React.useState<string | null>(initialBoot.reason)
  const [latest, setLatest] = React.useState<{
    content: string
    revision: string
    title: string
  } | null>(null)
  const [latestOpen, setLatestOpen] = React.useState(false)
  const [compareOpen, setCompareOpen] = React.useState(false)
  const [overwriteOpen, setOverwriteOpen] = React.useState(false)
  const [reloadOpen, setReloadOpen] = React.useState(false)
  const [cancelOpen, setCancelOpen] = React.useState(false)
  const [discardOpen, setDiscardOpen] = React.useState(false)
  const [guardHref, setGuardHref] = React.useState<string | null>(null)
  const [resolving, setResolving] = React.useState(false)

  const attempt = React.useRef<{ key: string; markdown: string; baseRevision: string } | null>(
    null
  )
  const titleInputRef = React.useRef<HTMLInputElement>(null)
  const textareaRef = React.useRef<HTMLTextAreaElement>(null)
  const visualRef = React.useRef<TiptapEditorHandle>(null)
  const documentHref = `/w/${workspaceSlug}/d/${document.id}`
  const historyHref = `/w/${workspaceSlug}/d/${document.id}/history`
  const { hasHeading, headingText, body } = splitLeadingHeading(markdown)
  const title = headingText || document.title
  const dirty = markdown !== savedMarkdown && markdown !== submittedProposal?.markdown
  const staleDraft = Boolean(draftBaseRevision && draftBaseRevision !== revision)

  const finishExit = React.useCallback(() => {
    if (variant === "inline" && onExit) {
      onExit()
    } else {
      router.push(documentHref)
    }
  }, [variant, onExit, router, documentHref])

  React.useEffect(() => {
    const draft = readDraft(document.id, document.revision ?? "")
    if (!draft || draft.markdown === document.content) return
    setMarkdown(draft.markdown)
    setDraftBaseRevision(draft.baseRevision)
    setNotice(
      draft.baseRevision && draft.baseRevision !== (document.revision ?? "")
        ? null
        : "An unsaved draft from this browser was restored."
    )
    // Only restore once for the loaded document.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [document.id])

  React.useEffect(() => {
    if (variant !== "inline" || !focusTarget) return
    const timer = window.setTimeout(() => {
      if (focusTarget === "title" && mode === "visual") {
        titleInputRef.current?.focus()
      } else if (mode === "visual") {
        visualRef.current?.focusStart()
      } else if (mode === "markdown") {
        textareaRef.current?.focus()
      }
    }, 20)
    return () => window.clearTimeout(timer)
  }, [variant, focusTarget, mode])

  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      if (!dirty && !staleDraft) {
        clearStoredDraft(document.id)
        return
      }
      writeDraft(document.id, {
        markdown,
        baseRevision: draftBaseRevision ?? revision,
        savedAt: Date.now(),
      })
    }, 500)
    return () => window.clearTimeout(timer)
  }, [markdown, dirty, staleDraft, draftBaseRevision, revision, document.id])

  React.useEffect(() => {
    if (!dirty) return
    function onBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault()
      event.returnValue = ""
    }
    window.addEventListener("beforeunload", onBeforeUnload)
    return () => window.removeEventListener("beforeunload", onBeforeUnload)
  }, [dirty])

  useNavigationGuard({
    active: dirty,
    onBlocked: (href) => setGuardHref(href),
  })

  function updateMarkdown(next: string) {
    setMarkdown(next)
    if (next === savedMarkdown && draftBaseRevision) {
      setDraftBaseRevision(null)
      clearStoredDraft(document.id)
    }
    if (status === "saved" || status === "error") setStatus("idle")
  }

  function updateTitle(nextTitle: string) {
    updateMarkdown(combineHeadingAndBody(nextTitle, body))
  }

  async function fetchLatest() {
    const result = await loadDocumentForEditAction(document.id)
    if (!result.ok) {
      setMessage(result.error.message)
      return null
    }
    const next = {
      content: result.content,
      revision: result.revision,
      title: result.title,
    }
    setLatest(next)
    return next
  }

  async function viewLatest() {
    const next = latest ?? (await fetchLatest())
    if (next) setLatestOpen(true)
  }

  async function compareDraft() {
    const next = latest ?? (await fetchLatest())
    if (next) {
      setLatestOpen(false)
      setCompareOpen(true)
    }
  }

  async function save(explicitBase?: string) {
    if (status === "saving") return
    if (!explicitBase && (status === "conflict" || staleDraft)) {
      setOverwriteOpen(true)
      return
    }
    const baseRevision = explicitBase ?? revision
    let key = attempt.current?.key
    if (
      !attempt.current ||
      attempt.current.markdown !== markdown ||
      attempt.current.baseRevision !== baseRevision
    ) {
      key = crypto.randomUUID()
      attempt.current = { key, markdown, baseRevision }
    }

    setStatus("saving")
    setMessage(null)
    try {
      const result = await saveDocumentAction({
        documentId: document.id,
        baseRevision,
        markdown,
        idempotencyKey: key,
      })
      if (!result.ok) {
        if (result.error.code === "conflict") {
          attempt.current = null
          setConflictRevision(String(result.error.currentRevision ?? ""))
          setStatus("conflict")
        } else {
          setStatus("error")
          setMessage(result.error.message)
          if (result.error.code !== "internal_error") attempt.current = null
        }
        return
      }
      attempt.current = null
      setRevision(result.revision)
      setDraftBaseRevision(null)
      setConflictRevision(null)
      clearStoredDraft(document.id)
      if (result.status === "proposed") {
        setSubmittedProposal({ id: result.proposalId ?? "", markdown })
        setStatus("idle")
        setNotice(
          "Proposal submitted for approval. The published document stays unchanged until an independent approver reviews it."
        )
        toast.success("Proposal submitted for approval")
      } else {
        setSubmittedProposal(null)
        setSavedMarkdown(markdown)
        setSavedAt(Date.now())
        setStatus("saved")
        setNotice(null)
        toast.success("Changes saved")
        onSaved?.({ markdown, revision: result.revision })
      }
      router.refresh()
    } catch {
      setStatus("error")
      setMessage("The save did not reach the server. Your draft is kept; try again.")
    }
  }

  async function saveOverLatest() {
    setResolving(true)
    const next = await fetchLatest()
    if (!next) {
      setResolving(false)
      return
    }
    await save(next.revision)
    setResolving(false)
    setOverwriteOpen(false)
  }

  React.useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault()
        void save()
        return
      }
      if (
        variant === "inline" &&
        event.key === "Escape" &&
        !event.defaultPrevented &&
        !dirty &&
        !staleDraft &&
        !latestOpen &&
        !compareOpen &&
        !overwriteOpen &&
        !reloadOpen &&
        !cancelOpen &&
        !discardOpen &&
        guardHref === null
      ) {
        // Don't hijack Escape while TipTap menus/toolbars are open.
        if (window.document.querySelector('[role="menu"], [role="dialog"], [role="alertdialog"]')) {
          return
        }
        finishExit()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  })

  function changeMode(next: Mode) {
    if (next === mode) return
    setModeNotice(null)
    if (next === "visual") {
      const fidelity = checkMarkdownFidelity(body)
      if (!fidelity.ok) {
        setModeNotice(
          fidelity.reason ??
            "Markdown mode is required to preserve this document's structure."
        )
        setMode("markdown")
        return
      }
    }
    setMode(next)
  }

  async function reloadLatest() {
    const next = await fetchLatest()
    if (!next) return
    setMarkdown(next.content)
    setSavedMarkdown(next.content)
    setRevision(next.revision)
    setDraftBaseRevision(null)
    setConflictRevision(null)
    setStatus("idle")
    setSavedAt(null)
    setReloadOpen(false)
    setCompareOpen(false)
    setLatestOpen(false)
    setNotice("Loaded the latest saved version. Your draft was replaced.")
    clearStoredDraft(document.id)
    router.refresh()
  }

  function persistDraftNow() {
    if (!dirty) return
    writeDraft(document.id, {
      markdown,
      baseRevision: draftBaseRevision ?? revision,
      savedAt: Date.now(),
    })
  }

  function chooseCancel() {
    if (dirty || staleDraft) {
      setCancelOpen(true)
      return
    }
    finishExit()
  }

  function leaveEditor(discard: boolean) {
    const target = guardHref
    setGuardHref(null)
    if (discard) clearStoredDraft(document.id)
    else persistDraftNow()
    if (target) router.push(target)
  }

  function discardDraft() {
    clearStoredDraft(document.id)
    setDiscardOpen(false)
    setConflictRevision(null)
    setDraftBaseRevision(null)
    setMarkdown(savedMarkdown)
    setStatus("idle")
    setNotice(null)
    finishExit()
    router.refresh()
  }

  function cancelAndLeave(discard: boolean) {
    setCancelOpen(false)
    if (discard) clearStoredDraft(document.id)
    else persistDraftNow()
    finishExit()
  }

  function onSourceKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (!(event.metaKey || event.ctrlKey)) return
    const key = event.key.toLowerCase()
    if (key !== "b" && key !== "i" && key !== "k") return
    event.preventDefault()
    event.stopPropagation()
    const target = event.currentTarget
    const start = target.selectionStart
    const end = target.selectionEnd
    const selected = markdown.slice(start, end)
    const before = key === "b" ? "**" : key === "i" ? "_" : "["
    const after = key === "b" ? "**" : key === "i" ? "_" : "]()"
    const next =
      markdown.slice(0, start) + before + selected + after + markdown.slice(end)
    updateMarkdown(next)
    requestAnimationFrame(() => {
      const cursor = start + before.length + (key === "k" ? selected.length + 2 : selected.length)
      target.focus()
      target.setSelectionRange(cursor, cursor)
    })
  }

  const words = markdown.trim() ? markdown.trim().split(/\s+/).length : 0
  const lines = markdown.split("\n").length
  const modeRefs = React.useRef<Array<HTMLButtonElement | null>>([])

  function handleModeKeyDown(event: React.KeyboardEvent<HTMLButtonElement>, index: number) {
    let nextIndex: number | null = null
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      nextIndex = (index + 1) % MODES.length
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      nextIndex = (index - 1 + MODES.length) % MODES.length
    } else if (event.key === "Home") {
      nextIndex = 0
    } else if (event.key === "End") {
      nextIndex = MODES.length - 1
    }
    if (nextIndex === null) return
    event.preventDefault()
    const nextMode = MODES[nextIndex]
    if (!nextMode) return
    changeMode(nextMode.value)
    modeRefs.current[nextIndex]?.focus()
  }

  const liveCrumbs =
    crumbs.length === 0
      ? crumbs
      : [...crumbs.slice(0, -1), { ...crumbs[crumbs.length - 1], label: title }]

  const hasCover = Boolean(coverClassFor(presentation?.coverPreset))

  return (
    <div className="flex h-full min-h-0 flex-col bg-background">
      <PageTopBar
        crumbs={liveCrumbs}
        borderless
        actions={
          <>
            <div
              role="radiogroup"
              aria-label="Editor mode"
              className="inline-flex h-7.5 items-center rounded-full border border-border/80 bg-muted/70 p-0.5 sm:mr-0.5"
            >
              {MODES.map((item, index) => {
                const selected = mode === item.value
                return (
                  <button
                    key={item.value}
                    ref={(el) => {
                      modeRefs.current[index] = el
                    }}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    tabIndex={selected ? 0 : -1}
                    aria-label={item.label}
                    onKeyDown={(event) => handleModeKeyDown(event, index)}
                    onClick={() => changeMode(item.value)}
                    className={cn(
                      "inline-flex h-6 items-center gap-1 rounded-full px-2 text-[12.5px] transition-colors",
                      selected
                        ? "bg-background font-medium text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {item.icon}
                    <span className="hidden md:inline">{item.label}</span>
                  </button>
                )
              })}
            </div>
            <SaveStatus state={status} dirty={dirty} savedAt={savedAt} className="sm:mr-0.5" />
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    className="size-7.5 rounded-full text-muted-foreground hover:bg-accent hover:text-foreground"
                    render={<Link href={historyHref} aria-label="History" />}
                  >
                    <HistoryIcon className="size-3.5" />
                  </Button>
                }
              />
              <TooltipContent side="bottom">Version history</TooltipContent>
            </Tooltip>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7.5 gap-1 rounded-full px-2.5 text-[13px] font-normal text-foreground/85 hover:bg-accent"
              onClick={chooseCancel}
              aria-label={variant === "inline" && !dirty ? "Done editing" : "Cancel"}
            >
              {variant === "inline" && !dirty ? (
                <>
                  <CheckIcon className="size-3.5 text-primary" />
                  <span className="hidden sm:inline">Done</span>
                </>
              ) : (
                <>
                  <XIcon className="size-3.5 text-muted-foreground" />
                  <span className="hidden sm:inline">Cancel</span>
                </>
              )}
            </Button>
            <Button
              type="button"
              size="sm"
              className="h-7.5 gap-1.5 rounded-full bg-primary px-3 text-[13px] font-medium text-primary-foreground shadow-[0_1px_2px_rgba(17,122,70,0.2)] hover:bg-primary/90"
              onClick={() => void save()}
              disabled={status === "saving"}
              aria-label={requireApproval ? "Propose changes" : "Save"}
            >
              {status === "saving" ? (
                <Loader2Icon className="size-3.5 animate-spin" />
              ) : (
                <SaveIcon className="size-3.5" />
              )}
              <span className="hidden sm:inline">
                {status === "conflict" || staleDraft
                  ? "Resolve"
                  : requireApproval
                    ? "Propose changes"
                    : "Save changes"}
              </span>
              <span className="sr-only sm:hidden">
                {requireApproval ? "Propose changes" : "Save"}
              </span>
            </Button>
          </>
        }
      />

      <div className="nocs-scroll min-h-0 flex-1 overflow-y-auto">
        <DocumentCoverBanner
          presentation={presentation}
          canEdit={Boolean(onOpenPicker)}
          onOpenPicker={onOpenPicker}
        />
        <div
          className={cn(
            "mx-auto w-full max-w-[788px] px-6 pb-28 sm:px-10",
            hasCover ? "pt-8 md:pt-10" : "pt-10 md:pt-12"
          )}
        >
          <div className="w-full max-w-[708px]">
            <header className="group/doc-header">
              <DocumentIconAndControls
                presentation={presentation}
                canEdit={Boolean(onOpenPicker)}
                onOpenPicker={onOpenPicker}
              />
              {mode === "visual" ? (
                <input
                  ref={titleInputRef}
                  type="text"
                  dir="auto"
                  aria-label="Document title"
                  value={hasHeading ? headingText : title}
                  onChange={(event) => updateTitle(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault()
                      visualRef.current?.focusStart()
                    }
                  }}
                  placeholder="Untitled document"
                  className="w-full border-0 bg-transparent text-[2rem] leading-[1.2] font-bold tracking-[-0.025em] text-foreground outline-none placeholder:text-foreground/20 sm:text-[2.375rem] sm:leading-[1.18]"
                />
              ) : (
                <h1
                  dir="auto"
                  className="text-[2rem] leading-[1.2] font-bold tracking-[-0.025em] text-foreground sm:text-[2.375rem] sm:leading-[1.18]"
                >
                  {title}
                </h1>
              )}
              <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-muted-foreground">
                <span>
                  {words} {words === 1 ? "word" : "words"}
                  {mode === "markdown" ? ` · ${lines} lines` : ""}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {mode === "markdown"
                    ? `Plain Markdown source · ${mod}S to save`
                    : mode === "visual"
                      ? `Type / for blocks · ${mod}S to save`
                      : "Reader preview"}
                </span>
              </div>
            </header>

            <EditorStatusBanners
              modeNotice={modeNotice}
              requireApproval={requireApproval}
              approvalSourceName={approvalSourceName}
              notice={notice}
              status={status}
              staleDraft={staleDraft}
              conflictRevision={conflictRevision}
              message={message}
              onViewLatest={() => void viewLatest()}
              onCompareDraft={() => void compareDraft()}
              onOpenOverwrite={() => setOverwriteOpen(true)}
              onOpenReload={() => setReloadOpen(true)}
              onOpenDiscard={() => setDiscardOpen(true)}
            />

            <div className="mt-6">
              {mode === "markdown" ? (
                <div className="overflow-hidden rounded-xl border border-border bg-muted/30 transition-colors focus-within:border-primary/60 focus-within:bg-background">
                  <textarea
                    ref={textareaRef}
                    aria-label="Raw Markdown"
                    value={markdown}
                    onChange={(event) => updateMarkdown(event.target.value)}
                    onKeyDown={onSourceKeyDown}
                    spellCheck={false}
                    className="nocs-scroll min-h-[calc(100dvh-16rem)] w-full resize-y bg-transparent px-4 py-4 font-mono text-[13.5px] leading-[1.7] text-foreground outline-none"
                  />
                </div>
              ) : null}

              {mode === "visual" ? (
                <TiptapEditor
                  ref={visualRef}
                  key={`visual-${revision}`}
                  initialMarkdown={body}
                  onChange={(nextBody) =>
                    updateMarkdown(
                      hasHeading ? combineHeadingAndBody(headingText, nextBody) : nextBody
                    )
                  }
                />
              ) : null}

              {mode === "preview" ? (
                <div className="pb-8">
                  <Markdown content={body} />
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      <EditorDialogs
        markdown={markdown}
        latest={latest}
        resolving={resolving}
        cancelOpen={cancelOpen}
        setCancelOpen={setCancelOpen}
        guardHref={guardHref}
        setGuardHref={setGuardHref}
        overwriteOpen={overwriteOpen}
        setOverwriteOpen={setOverwriteOpen}
        reloadOpen={reloadOpen}
        setReloadOpen={setReloadOpen}
        discardOpen={discardOpen}
        setDiscardOpen={setDiscardOpen}
        latestOpen={latestOpen}
        setLatestOpen={setLatestOpen}
        compareOpen={compareOpen}
        setCompareOpen={setCompareOpen}
        onDiscardAndExit={() => {
          setCancelOpen(false)
          clearStoredDraft(document.id)
          finishExit()
        }}
        onCancelAndLeave={cancelAndLeave}
        onLeaveEditor={leaveEditor}
        onCompareDraft={() => void compareDraft()}
        onSaveOverLatest={() => void saveOverLatest()}
        onReloadLatest={() => void reloadLatest()}
        onDiscardDraft={discardDraft}
      />
    </div>
  )
}
