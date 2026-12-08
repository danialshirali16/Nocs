"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { RotateCcwIcon } from "lucide-react"

import { restoreVersionAction } from "@/app/actions/documents"
import { Button } from "@/components/ui/button"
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
}: {
  documentId: string
  targetRevision: string
  baseRevision: string
  workspaceSlug: string
  label?: string
  compact?: boolean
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
    try {
      sessionStorage.setItem(`folio:restored:${documentId}`, result.revision)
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
          <AlertDialogTitle>Restore this version? This creates a new revision.</AlertDialogTitle>
          <AlertDialogDescription>
            Restore revision while keeping the current version and full history intact. The restored
            content becomes the new current revision.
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
            {pending ? "Restoring…" : "Restore as new revision"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
