"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { RotateCcwIcon } from "lucide-react"

import { restoreVersionAction } from "@/app/actions/documents"
import { Button } from "@/components/ui/button"
import { toast } from "@/components/ui/toast"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"

export function RestoreButton({
  documentId,
  targetRevision,
  baseRevision,
  workspaceSlug,
  label = "Restore this version",
  compact = false,
  requiresApproval = false,
}: {
  documentId: string
  targetRevision: string
  baseRevision: string
  workspaceSlug: string
  label?: string
  compact?: boolean
  requiresApproval?: boolean
}) {
  const router = useRouter()
  const [pending, setPending] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [open, setOpen] = React.useState(false)

  async function restore() {
    setPending(true)
    setError(null)
    const result = await restoreVersionAction({
      documentId,
      targetRevision,
      baseRevision,
      idempotencyKey: crypto.randomUUID(),
    })
    setPending(false)
    if (!result.ok) {
      setError(result.error.message)
      return
    }
    if (result.status === "proposed") {
      setOpen(false)
      toast.success("Restore submitted for approval")
      router.refresh()
      return
    }
    try {
      sessionStorage.setItem(`nocs:restored:${documentId}`, result.revision)
    } catch {
      // Ignore storage failures.
    }
    setOpen(false)
    router.push(`/w/${workspaceSlug}/d/${documentId}`)
    router.refresh()
  }

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger
        render={<Button variant="outline" size={compact ? "xs" : "sm"} />}
      >
        <RotateCcwIcon /> {label}
      </AlertDialogTrigger>
      <AlertDialogContent className="bg-panel">
        <AlertDialogHeader>
          <AlertDialogTitle>
            {requiresApproval
              ? "Propose restoring this version?"
              : "Restore this version? This creates a new revision."}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {requiresApproval
              ? "This document requires approval before publishing. Submitting creates a restore proposal without changing the published version until an independent approver publishes it."
              : "Restore revision while keeping the current version and full history intact. The restored content becomes the new current revision."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={() => void restore()} disabled={pending}>
            {pending
              ? requiresApproval
                ? "Submitting…"
                : "Restoring…"
              : requiresApproval
                ? "Submit restore proposal"
                : "Restore as new revision"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
