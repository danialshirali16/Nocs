"use client"

import type * as React from "react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"

export function EditorLinkDialog({
  open,
  onOpenChange,
  url,
  onUrlChange,
  onSubmit,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  url: string
  onUrlChange: (value: string) => void
  onSubmit: (event: React.FormEvent) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-panel sm:max-w-sm">
        <form onSubmit={onSubmit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>Edit link</DialogTitle>
            <DialogDescription>
              Enter a URL to link the selected text, or leave empty to remove the link.
            </DialogDescription>
          </DialogHeader>
          <Field name="link-url">
            <FieldLabel>URL</FieldLabel>
            <Input
              type="url"
              value={url}
              onValueChange={onUrlChange}
              placeholder="https://example.com"
              autoFocus
            />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit">Apply</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
