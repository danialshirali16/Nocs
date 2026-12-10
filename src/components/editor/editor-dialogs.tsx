"use client"

import { GitCompareIcon } from "lucide-react"

import { Markdown } from "@/components/documents/markdown"
import { DraftDiff } from "@/components/editor/draft-diff"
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

export type LatestSnapshot = {
  content: string
  revision: string
  title: string
}

export function EditorDialogs({
  markdown,
  latest,
  resolving,
  cancelOpen,
  setCancelOpen,
  guardHref,
  setGuardHref,
  overwriteOpen,
  setOverwriteOpen,
  reloadOpen,
  setReloadOpen,
  discardOpen,
  setDiscardOpen,
  latestOpen,
  setLatestOpen,
  compareOpen,
  setCompareOpen,
  onDiscardAndExit,
  onCancelAndLeave,
  onLeaveEditor,
  onCompareDraft,
  onSaveOverLatest,
  onReloadLatest,
  onDiscardDraft,
}: {
  markdown: string
  latest: LatestSnapshot | null
  resolving: boolean
  cancelOpen: boolean
  setCancelOpen: (open: boolean) => void
  guardHref: string | null
  setGuardHref: (href: string | null) => void
  overwriteOpen: boolean
  setOverwriteOpen: (open: boolean) => void
  reloadOpen: boolean
  setReloadOpen: (open: boolean) => void
  discardOpen: boolean
  setDiscardOpen: (open: boolean) => void
  latestOpen: boolean
  setLatestOpen: (open: boolean) => void
  compareOpen: boolean
  setCompareOpen: (open: boolean) => void
  onDiscardAndExit: () => void
  onCancelAndLeave: (discard: boolean) => void
  onLeaveEditor: (discard: boolean) => void
  onCompareDraft: () => void
  onSaveOverLatest: () => void
  onReloadLatest: () => void
  onDiscardDraft: () => void
}) {
  return (
    <>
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
              onClick={onDiscardAndExit}
            >
              Discard draft
            </Button>
            <AlertDialogCancel>Keep editing</AlertDialogCancel>
            <AlertDialogAction onClick={() => onCancelAndLeave(false)}>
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
              onClick={() => onLeaveEditor(true)}
            >
              Discard draft and leave
            </Button>
            <AlertDialogCancel>Keep editing</AlertDialogCancel>
            <AlertDialogAction onClick={() => onLeaveEditor(false)}>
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
                onCompareDraft()
              }}
            >
              <GitCompareIcon /> Compare first
            </Button>
            <AlertDialogAction
              disabled={resolving}
              onClick={onSaveOverLatest}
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
            <AlertDialogAction onClick={onReloadLatest}>Replace draft</AlertDialogAction>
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
            <AlertDialogAction onClick={onDiscardDraft}>Discard draft</AlertDialogAction>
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
            <Button onClick={onCompareDraft}>Compare with my draft</Button>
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
    </>
  )
}
