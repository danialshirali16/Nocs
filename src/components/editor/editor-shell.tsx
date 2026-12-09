"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import {
  AlertCircleIcon,
  CircleAlertIcon,
  Code2Icon,
  EyeIcon,
  GitCompareIcon,
  Loader2Icon,
  SaveIcon,
  TypeIcon,
  XIcon,
} from "lucide-react"

import {
  loadDocumentForEditAction,
  saveDocumentAction,
} from "@/app/actions/documents"
import { Markdown } from "@/components/documents/markdown"
import { DraftDiff } from "@/components/editor/draft-diff"
import { TiptapEditor, type TiptapEditorHandle } from "@/components/editor/tiptap-editor"
import { SaveStatus, type SaveState } from "@/components/shared/save-status"
import { PageTopBar, type TopBarCrumb } from "@/components/shell/page-top-bar"
import { cn } from "cn"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { toast } from "@/components/ui/toast"
import { useNavigationGuard } from "@/hooks/use-navigation-guard"
import { usePlatformKey } from "@/hooks/use-platform-key"
import { checkMarkdownFidelity } from "@/lib/markdown-fidelity"
import type { DocumentView } from "@/server/documents/service"

type Mode = "visual" | "markdown" | "preview"

const MODES: Array<{ value: Mode; label: string; icon: React.ReactNode }> = [
  { value: "visual", label: "Visual", icon: <TypeIcon className="size-3.5" /> },
  { value: "markdown", label: "Markdown", icon: <Code2Icon className="size-3.5" /> },
  { value: "preview", label: "Preview", icon: <EyeIcon className="size-3.5" /> },
]

type DraftRecord = {
  markdown: string
  baseRevision: string
  savedAt: number
}

function draftKey(documentId: string): string {
  return `nocs:draft:${documentId}`
}

function clearDrafts(documentId: string): void {
  try {
    const key = draftKey(documentId)
    window.localStorage.removeItem(key)
    const legacyPrefix = `${key}:`
    for (let index = window.localStorage.length - 1; index >= 0; index -= 1) {
      const candidate = window.localStorage.key(index)
      if (candidate?.startsWith(legacyPrefix)) window.localStorage.removeItem(candidate)
    }
  } catch {
    // Storage can be unavailable.
  }
}

function readDraft(documentId: string, currentRevision: string): DraftRecord | null {
  try {
    const raw = window.localStorage.getItem(draftKey(documentId))
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DraftRecord>
      if (typeof parsed.markdown === "string") {
        return {
          markdown: parsed.markdown,
          baseRevision:
            typeof parsed.baseRevision === "string" ? parsed.baseRevision : currentRevision,
          savedAt: typeof parsed.savedAt === "number" ? parsed.savedAt : 0,
        }
      }
    }

    const prefix = `${draftKey(documentId)}:`
    const legacyKeys: string[] = []
    for (let index = 0; index < window.localStorage.length; index += 1) {
      const candidate = window.localStorage.key(index)
      if (candidate?.startsWith(prefix)) legacyKeys.push(candidate)
    }
    const preferred =
      legacyKeys.find((candidate) => candidate === `${prefix}${currentRevision}`) ??
      legacyKeys[0]
    if (!preferred) return null
    const markdown = window.localStorage.getItem(preferred)
    const baseRevision = preferred.slice(prefix.length) || currentRevision
    if (typeof markdown !== "string") return null
    for (const legacy of legacyKeys) window.localStorage.removeItem(legacy)
    return { markdown, baseRevision, savedAt: 0 }
  } catch {
    return null
  }
}

function writeDraft(documentId: string, draft: DraftRecord): void {
  try {
    window.localStorage.setItem(draftKey(documentId), JSON.stringify(draft))
  } catch {
    // Ignore quota and private-mode failures.
  }
}

function splitLeadingHeading(markdown: string): {
  hasHeading: boolean
  headingText: string
  body: string
} {
  const match = /^#\s+([^\r\n]+)(?:\r?\n+|$)/.exec(markdown)
  if (!match) return { hasHeading: false, headingText: "", body: markdown }
  return {
    hasHeading: true,
    headingText: match[1]?.trim() ?? "",
    body: markdown.slice(match[0].length),
  }
}

function combineHeadingAndBody(headingText: string, body: string): string {
  const clean = headingText.replace(/\r?\n/g, " ").trim()
  if (!clean) return body
  return body ? `# ${clean}\n\n${body}` : `# ${clean}\n`
}

export function EditorShell({
  document,
  workspaceSlug,
  crumbs,
  initialMode = "markdown",
  requireApproval = false,
  approvalSourceName = null,
}: {
  document: DocumentView
  workspaceSlug: string
  crumbs: TopBarCrumb[]
  initialMode?: "visual" | "markdown"
  requireApproval?: boolean
  approvalSourceName?: string | null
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
  const textareaRef = React.useRef<HTMLTextAreaElement>(null)
  const visualRef = React.useRef<TiptapEditorHandle>(null)
  const documentHref = `/w/${workspaceSlug}/d/${document.id}`
  const { hasHeading, headingText, body } = splitLeadingHeading(markdown)
  const title = headingText || document.title
  const dirty = markdown !== savedMarkdown && markdown !== submittedProposal?.markdown
  const staleDraft = Boolean(draftBaseRevision && draftBaseRevision !== revision)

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
    const timer = window.setTimeout(() => {
      if (!dirty && !staleDraft) {
        clearDrafts(document.id)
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
      clearDrafts(document.id)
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
      clearDrafts(document.id)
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
    clearDrafts(document.id)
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
    router.push(documentHref)
  }

  function leaveEditor(discard: boolean) {
    const target = guardHref
    setGuardHref(null)
    if (discard) clearDrafts(document.id)
    else persistDraftNow()
    if (target) router.push(target)
  }

  function discardDraft() {
    clearDrafts(document.id)
    setDiscardOpen(false)
    setConflictRevision(null)
    setDraftBaseRevision(null)
    setMarkdown(savedMarkdown)
    setStatus("idle")
    setNotice(null)
    router.push(documentHref)
    router.refresh()
  }

  function cancelAndLeave(discard: boolean) {
    setCancelOpen(false)
    if (discard) clearDrafts(document.id)
    else persistDraftNow()
    router.push(documentHref)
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
              className="inline-flex h-7 items-center rounded-[6px] bg-secondary/80 p-0.5 sm:mr-1"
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
                      "inline-flex h-6 items-center gap-1 rounded-[5px] px-1.5 text-[12.5px] transition-colors sm:px-2",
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
            <SaveStatus state={status} dirty={dirty} savedAt={savedAt} className="sm:mr-1" />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 gap-1 rounded-[5px] px-2 text-[13px] font-normal text-foreground/85 hover:bg-accent"
              onClick={chooseCancel}
              aria-label="Cancel"
            >
              <XIcon className="size-3.5 text-muted-foreground" />
              <span className="hidden sm:inline">Cancel</span>
            </Button>
            <Button
              type="button"
              size="sm"
              className="h-7 gap-1.5 rounded-[5px] bg-primary px-2.5 text-[13px] font-medium text-primary-foreground shadow-[0_1px_1px_rgba(0,0,0,0.06)] hover:bg-primary/90"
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
        <div className="mx-auto w-full max-w-[788px] px-6 pb-28 pt-10 sm:px-10 md:pt-14">
          <div className="w-full max-w-[708px]">
            <header>
              {mode === "visual" ? (
                <input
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
                  className="w-full border-0 bg-transparent text-[2rem] leading-[1.2] font-bold tracking-[-0.025em] text-foreground outline-none placeholder:text-foreground/20 sm:text-[2.5rem] sm:leading-[1.18]"
                />
              ) : (
                <h1
                  dir="auto"
                  className="text-[2rem] leading-[1.2] font-bold tracking-[-0.025em] text-foreground sm:text-[2.5rem] sm:leading-[1.18]"
                >
                  {title}
                </h1>
              )}
              <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-muted-foreground/85">
                <span>
                  {words} {words === 1 ? "word" : "words"}
                  {mode === "markdown" ? ` · ${lines} lines` : ""}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {mode === "markdown"
                    ? `Plain Markdown source · ${mod}S to save`
                    : mode === "visual"
                      ? "Type / for blocks · Select text to format"
                      : "Reader preview"}
                </span>
              </div>
            </header>

            {modeNotice ? (
              <div
                role="status"
                className="mt-4 flex items-start gap-2 rounded-[6px] border border-border bg-muted/70 px-3 py-2 text-[12.5px] leading-5 text-foreground"
              >
                <AlertCircleIcon className="mt-0.5 size-3.5 shrink-0 text-warning" />
                <span>{modeNotice}</span>
              </div>
            ) : null}

            {requireApproval && !notice ? (
              <div
                role="status"
                className="mt-4 flex items-start gap-2 rounded-[6px] border border-border bg-muted/70 px-3 py-2 text-[12.5px] leading-5 text-muted-foreground"
              >
                <AlertCircleIcon className="mt-0.5 size-3.5 shrink-0 text-primary" />
                <span>
                  Approval required
                  {approvalSourceName ? ` (${approvalSourceName})` : ""}. Submitting sends a
                  proposal for independent human review without changing the published version.
                </span>
              </div>
            ) : null}

            {notice ? (
              <div
                role="status"
                className="mt-4 flex items-start gap-2 rounded-[6px] border border-border bg-muted/70 px-3 py-2 text-[12.5px] leading-5 text-muted-foreground"
              >
                <AlertCircleIcon className="mt-0.5 size-3.5 shrink-0" />
                <span>{notice}</span>
              </div>
            ) : null}

            {status === "conflict" ? (
              <div
                role="alert"
                className="mt-4 rounded-[8px] border border-destructive/30 bg-diff-remove/70 px-4 py-3.5"
              >
                <p className="flex items-center gap-2 text-[13.5px] font-semibold text-destructive">
                  <CircleAlertIcon className="size-4 shrink-0" />
                  This document changed while you were editing. Your draft is still here.
                </p>
                <p className="mt-1 text-[12.5px] leading-5 text-foreground/80">
                  Compare your draft with the latest saved version, then choose how to continue.
                  Your draft will never overwrite newer content without your confirmation.
                </p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 rounded-[5px] bg-background px-2.5 text-[12.5px]"
                    onClick={() => void viewLatest()}
                  >
                    View latest
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 rounded-[5px] bg-background px-2.5 text-[12.5px]"
                    onClick={() => void compareDraft()}
                  >
                    <GitCompareIcon className="size-3.5" /> Compare draft
                  </Button>
                  <Button
                    size="sm"
                    className="h-7 rounded-[5px] bg-primary px-2.5 text-[12.5px] text-primary-foreground hover:bg-primary/90"
                    onClick={() => setOverwriteOpen(true)}
                  >
                    Save draft over latest
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 rounded-[5px] px-2.5 text-[12.5px] hover:bg-background/60"
                    onClick={() => setReloadOpen(true)}
                  >
                    Reload latest
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 rounded-[5px] px-2.5 text-[12.5px] hover:bg-background/60"
                    onClick={() => setDiscardOpen(true)}
                  >
                    Discard draft
                  </Button>
                </div>
                {conflictRevision ? (
                  <p className="mt-2 text-[11.5px] text-muted-foreground">
                    A newer version is available. Comparing or saving over latest uses that
                    current revision.
                  </p>
                ) : null}
              </div>
            ) : null}

            {staleDraft && status !== "conflict" ? (
              <div
                role="status"
                className="mt-4 flex flex-wrap items-center gap-2 rounded-[6px] border border-warning/30 bg-muted/70 px-3 py-2 text-[12.5px] leading-5 text-foreground"
              >
                <AlertCircleIcon className="size-3.5 shrink-0 text-warning" />
                <span className="min-w-0 flex-1">
                  This draft is based on an older version of the document.
                </span>
                <Button variant="outline" size="xs" onClick={() => void compareDraft()}>
                  Compare
                </Button>
                <Button variant="ghost" size="xs" onClick={() => setReloadOpen(true)}>
                  Reload latest
                </Button>
              </div>
            ) : null}

            {message ? (
              <p role="alert" className="mt-4 flex items-start gap-2 text-xs text-destructive">
                <CircleAlertIcon className="mt-0.5 size-4 shrink-0" /> {message}
              </p>
            ) : null}

            <div className="mt-6">
              {mode === "markdown" ? (
                <div className="overflow-hidden rounded-[6px] border border-border bg-muted/30 transition-colors focus-within:border-primary/60 focus-within:bg-background">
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

      <AlertDialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <AlertDialogContent className="bg-panel data-[size=default]:sm:max-w-[540px]">
          <AlertDialogHeader>
            <AlertDialogTitle>Leave without saving?</AlertDialogTitle>
            <AlertDialogDescription>
              Your draft is kept in this browser unless you discard it. Leaving does not create a
              revision.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <Button
              variant="destructive"
              className="sm:mr-auto"
              onClick={() => {
                setCancelOpen(false)
                clearDrafts(document.id)
                router.push(documentHref)
              }}
            >
              Discard draft
            </Button>
            <AlertDialogCancel>Keep editing</AlertDialogCancel>
            <AlertDialogAction onClick={() => cancelAndLeave(false)}>
              Leave and keep draft
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={guardHref !== null} onOpenChange={(open) => !open && setGuardHref(null)}>
        <AlertDialogContent className="bg-panel data-[size=default]:sm:max-w-[540px]">
          <AlertDialogHeader>
            <AlertDialogTitle>Leave this page with unsaved changes?</AlertDialogTitle>
            <AlertDialogDescription>
              Your draft is saved in this browser. You can continue from it when you return.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <Button
              variant="destructive"
              className="sm:mr-auto"
              onClick={() => leaveEditor(true)}
            >
              Discard draft and leave
            </Button>
            <AlertDialogCancel>Keep editing</AlertDialogCancel>
            <AlertDialogAction onClick={() => leaveEditor(false)}>
              Leave and keep draft
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={overwriteOpen} onOpenChange={setOverwriteOpen}>
        <AlertDialogContent className="bg-panel data-[size=default]:sm:max-w-[540px]">
          <AlertDialogHeader>
            <AlertDialogTitle>Save your draft over the latest version?</AlertDialogTitle>
            <AlertDialogDescription>
              The newer saved revision remains in history, and your draft is committed as the next
              revision. Review the comparison first if you need to reconcile changes.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={resolving}>Keep editing</AlertDialogCancel>
            <Button
              variant="outline"
              disabled={resolving}
              onClick={() => {
                setOverwriteOpen(false)
                void compareDraft()
              }}
            >
              <GitCompareIcon /> Compare first
            </Button>
            <AlertDialogAction
              disabled={resolving}
              onClick={() => void saveOverLatest()}
            >
              {resolving ? "Saving…" : "Save draft"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={reloadOpen} onOpenChange={setReloadOpen}>
        <AlertDialogContent className="bg-panel">
          <AlertDialogHeader>
            <AlertDialogTitle>Replace your draft with the latest version?</AlertDialogTitle>
            <AlertDialogDescription>
              The newer saved revision will replace your draft in the editor. Earlier revisions
              remain in History.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep my draft</AlertDialogCancel>
            <AlertDialogAction onClick={() => void reloadLatest()}>Replace draft</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={discardOpen} onOpenChange={setDiscardOpen}>
        <AlertDialogContent className="bg-panel">
          <AlertDialogHeader>
            <AlertDialogTitle>Discard your draft?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes the draft from this browser. The latest saved version stays in History.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep editing</AlertDialogCancel>
            <AlertDialogAction onClick={discardDraft}>Discard draft</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={latestOpen} onOpenChange={setLatestOpen}>
        <DialogContent className="flex max-h-[78vh] flex-col bg-panel sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Latest saved version</DialogTitle>
            <DialogDescription>
              Read the newer revision without discarding your draft.
            </DialogDescription>
          </DialogHeader>
          <div className="nocs-scroll min-h-0 flex-1 overflow-y-auto rounded-lg border border-border bg-background p-4">
            {latest ? <Markdown content={latest.content} compact /> : null}
          </div>
          <DialogFooter>
            <Button
              variant="ghost"
              onClick={async () => {
                if (!latest) return
                try {
                  await navigator.clipboard.writeText(latest.content)
                  toast.success("Latest Markdown copied to clipboard")
                } catch {
                  toast.error("Could not copy to clipboard")
                }
              }}
            >
              Copy latest Markdown
            </Button>
            <Button variant="outline" onClick={() => setLatestOpen(false)}>
              Close
            </Button>
            <Button onClick={() => void compareDraft()}>Compare with my draft</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={compareOpen} onOpenChange={setCompareOpen}>
        <DialogContent className="flex max-h-[86vh] flex-col bg-panel sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Compare your draft with the latest version</DialogTitle>
            <DialogDescription>
              Lines shown as removed come from the latest saved version; added lines are only in
              your draft. This comparison does not change either version.
            </DialogDescription>
          </DialogHeader>
          <div className="nocs-scroll min-h-0 flex-1 overflow-y-auto">
            {latest ? <DraftDiff latest={latest.content} draft={markdown} /> : null}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCompareOpen(false)}>
              Keep editing
            </Button>
            <Button
              onClick={() => {
                setCompareOpen(false)
                setOverwriteOpen(true)
              }}
            >
              Save draft over latest
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
