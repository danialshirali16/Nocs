"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { FilePlus2Icon, FolderPlusIcon } from "lucide-react"

import { createDocumentAction, createFolderAction } from "@/app/actions/documents"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"

export function CreateDialogs({
  workspaceSlug,
  folderId,
}: {
  workspaceSlug: string
  folderId: string
}) {
  const router = useRouter()
  const folderInputRef = React.useRef<HTMLInputElement>(null)
  const docInputRef = React.useRef<HTMLInputElement>(null)
  const [docOpen, setDocOpen] = React.useState(false)
  const [folderOpen, setFolderOpen] = React.useState(false)
  const [filename, setFilename] = React.useState("")
  const [markdown, setMarkdown] = React.useState("")
  const [folderName, setFolderName] = React.useState("")
  const [error, setError] = React.useState<string | null>(null)
  const [pending, setPending] = React.useState(false)

  async function submitDocument(event: React.FormEvent) {
    event.preventDefault()
    setPending(true)
    setError(null)
    const result = await createDocumentAction({
      folderId,
      filename,
      markdown,
      idempotencyKey: crypto.randomUUID(),
    })
    setPending(false)
    if (!result.ok) {
      setError(result.error.message)
      docInputRef.current?.focus()
      return
    }
    setDocOpen(false)
    router.push(`/w/${workspaceSlug}/d/${result.documentId}/edit`)
    router.refresh()
  }

  async function submitFolder(event: React.FormEvent) {
    event.preventDefault()
    setPending(true)
    setError(null)
    const result = await createFolderAction({ parentId: folderId, name: folderName })
    setPending(false)
    if (!result.ok) {
      setError(result.error.message)
      folderInputRef.current?.focus()
      return
    }
    setFolderOpen(false)
    router.push(`/w/${workspaceSlug}/f/${result.id}`)
    router.refresh()
  }

  return (
    <div className="flex items-center gap-1.5">
      <Button
        variant="outline"
        size="sm"
        className="h-8 gap-1.5 rounded-full border-border bg-background px-3 text-[13px] font-medium text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.03)] hover:bg-accent"
        onClick={() => {
          setError(null)
          setFolderOpen(true)
        }}
        aria-label="New folder"
      >
        <FolderPlusIcon className="size-3.5 text-muted-foreground" />
        <span className="hidden sm:inline">New folder</span>
      </Button>
      <Button
        size="sm"
        className="h-8 gap-1.5 rounded-full bg-primary px-3.5 text-[13px] font-medium text-primary-foreground shadow-[0_1px_2px_rgba(17,122,70,0.2)] hover:bg-primary/90"
        onClick={() => {
          setError(null)
          setDocOpen(true)
        }}
        aria-label="New document"
      >
        <FilePlus2Icon className="size-3.5" />
        <span>New document</span>
      </Button>

      <Dialog open={folderOpen} onOpenChange={setFolderOpen}>
        <DialogContent className="bg-panel">
          <form onSubmit={submitFolder} className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle>New folder</DialogTitle>
              <DialogDescription>
                Folders inherit access from their parent unless you change it later.
              </DialogDescription>
            </DialogHeader>
            <Field name="folder-name" data-invalid={Boolean(error)}>
              <FieldLabel>Folder name</FieldLabel>
              <Input
                ref={folderInputRef}
                value={folderName}
                onValueChange={setFolderName}
                aria-invalid={Boolean(error)}
                aria-describedby={error ? "create-folder-error" : undefined}
                placeholder="Planning"
                required
                autoFocus
              />
              <FieldDescription>Use a short name without slashes.</FieldDescription>
            </Field>
            {error ? <FieldError id="create-folder-error">{error}</FieldError> : null}
            <DialogFooter>
              <Button variant="outline" type="button" onClick={() => setFolderOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={pending}>
                {pending ? "Creating…" : "Create folder"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={docOpen} onOpenChange={setDocOpen}>
        <DialogContent className="bg-panel sm:max-w-lg">
          <form onSubmit={submitDocument} className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle>New document</DialogTitle>
              <DialogDescription>
                Saved as a Markdown file in this folder with full version history.
              </DialogDescription>
            </DialogHeader>
            <Field name="filename" data-invalid={Boolean(error)}>
              <FieldLabel>File name</FieldLabel>
              <Input
                ref={docInputRef}
                value={filename}
                onValueChange={setFilename}
                aria-invalid={Boolean(error)}
                aria-describedby={error ? "create-document-error" : undefined}
                placeholder="release-notes.md"
                required
                autoFocus
              />
            </Field>
            <Field name="markdown">
              <FieldLabel>Starting Markdown</FieldLabel>
              <Textarea
                value={markdown}
                onValueChange={setMarkdown}
                rows={8}
                className="font-mono text-base sm:text-sm"
                placeholder={"# Title\n\nStart writing…"}
              />
            </Field>
            {error ? <FieldError id="create-document-error">{error}</FieldError> : null}
            <DialogFooter>
              <Button variant="outline" type="button" onClick={() => setDocOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={pending}>
                {pending ? "Creating…" : "Create document"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
