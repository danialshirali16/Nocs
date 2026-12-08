"use client"

import * as React from "react"
import { toast } from "@/components/ui/toast"

export function RestoreToastListener({
  documentId,
  latestAuthor,
}: {
  documentId: string
  latestAuthor: string | null
}) {
  React.useEffect(() => {
    const key = `folio:restored:${documentId}`
    try {
      const value = sessionStorage.getItem(key)
      if (!value) return
      sessionStorage.removeItem(key)
      toast.success("Version restored as a new revision", {
        description: latestAuthor
          ? `Current revision authored by ${latestAuthor}.`
          : "The document now shows the restored content.",
      })
    } catch {
      // Ignore storage errors.
    }
  }, [documentId, latestAuthor])

  return null
}
