"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { FilePlus2Icon, FolderPlusIcon } from "lucide-react"

import { createDocumentAction, createFolderAction } from "@/app/actions/documents"
import type { ShellEditableFolder } from "@/components/shell/shell-types"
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
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "cn"

export function GlobalCreateDialog({
  open,
  onOpenChange,
  workspaceSlug,
  editableFolders,
  defaultFolderId,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  workspaceSlug: string
  editableFolders: ShellEditableFolder[]
  defaultFolderId?: string | null
}) {
  const router = useRouter()
  const [kind, setKind] = React.useState<"document" | "folder">("document")
  const resolvedDefault = React.useMemo(() => {
    if (defaultFolderId && editableFolders.some((f) => f.id === defaultFolderId)) {
      return defaultFolderId
    }
    return editableFolders[0]?.id ?? ""
  }, [defaultFolderId, editableFolders])

  const [folderOverride, setFolderOverride] = React.useState<string | null>(null)
  const [filename, setFilename] = React.useState("")
  const [markdown, setMarkdown] = React.useState("")
  const [folderName, setFolderName] = React.useState("")
  const [error, setError] = React.useState<string | null>(null)
  const [pending, setPending] = React.useState(false)

  const folderId =
    folderOverride && editableFolders.some((f) => f.id === folderOverride)
      ? folderOverride
      : resolvedDefault

  function handleOpenChange(next: boolean) {
    if (!next) {
      setFolderOverride(null)
      setError(null)
    }
    onOpenChange(next)
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (!folderId) {
      setError("Choose a destination folder.")
      return
    }
    setPending(true)
    setError(null)

    if (kind === "document") {
      const result = await createDocumentAction({
        folderId,
        filename,
        markdown,
        idempotencyKey: crypto.randomUUID(),
      })
      setPending(false)
      if (!result.ok) {
        setError(result.error.message)
        return
      }
      setFilename("")
      setMarkdown("")
      onOpenChange(false)
      router.push(`/w/${workspaceSlug}/d/${result.documentId}/edit`)
      router.refresh()
      return
    }

    const result = await createFolderAction({
      parentId: folderId,
      name: folderName,
    })
    setPending(false)
    if (!result.ok) {
      setError(result.error.message)
      return
    }
    setFolderName("")
    onOpenChange(false)
    router.push(`/w/${workspaceSlug}/f/${result.id}`)
    router.refresh()
  }

  const selectedFolderLabel =
    editableFolders.find((folder) => folder.id === folderId)?.label ?? "Select folder"

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="bg-panel sm:max-w-lg">
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>Create in workspace</DialogTitle>
            <DialogDescription>
              Choose where to place a new Markdown document or folder. Access inherits from the
              destination folder.
            </DialogDescription>
          </DialogHeader>

          <div
            role="tablist"
            aria-label="Item type"
            className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={kind === "document"}
              onClick={() => {
                setKind("document")
                setError(null)
              }}
              className={cn(
                "flex h-8 items-center justify-center gap-1.5 rounded-md text-[13px] font-medium transition-colors",
                kind === "document"
                  ? "bg-background text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <FilePlus2Icon className="size-3.5" aria-hidden="true" />
              Document
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={kind === "folder"}
              onClick={() => {
                setKind("folder")
                setError(null)
              }}
              className={cn(
                "flex h-8 items-center justify-center gap-1.5 rounded-md text-[13px] font-medium transition-colors",
                kind === "folder"
                  ? "bg-background text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <FolderPlusIcon className="size-3.5" aria-hidden="true" />
              Folder
            </button>
          </div>

          <Field name="destination-folder">
            <FieldLabel>Destination folder</FieldLabel>
            <Select
              value={folderId}
              onValueChange={(value) => {
                if (typeof value === "string") setFolderOverride(value)
              }}
            >
              <SelectTrigger aria-label="Destination folder" className="w-full">
                <SelectValue placeholder="Choose folder">{selectedFolderLabel}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {editableFolders.map((folder) => (
                    <SelectItem key={folder.id} value={folder.id} label={folder.label}>
                      {folder.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </Field>

          {kind === "document" ? (
            <>
              <Field name="global-filename" data-invalid={Boolean(error)}>
                <FieldLabel>File name</FieldLabel>
                <Input
                  value={filename}
                  onValueChange={setFilename}
                  aria-invalid={Boolean(error)}
                  placeholder="incident-playbook.md"
                  required
                  autoFocus
                />
              </Field>
              <Field name="global-markdown">
                <FieldLabel>Starting Markdown</FieldLabel>
                <Textarea
                  value={markdown}
                  onValueChange={setMarkdown}
                  rows={6}
                  className="font-mono text-base sm:text-sm"
                  placeholder={"# Title\n\nStart writing…"}
                />
              </Field>
            </>
          ) : (
            <Field name="global-folder-name" data-invalid={Boolean(error)}>
              <FieldLabel>Folder name</FieldLabel>
              <Input
                value={folderName}
                onValueChange={setFolderName}
                aria-invalid={Boolean(error)}
                placeholder="Runbooks"
                required
                autoFocus
              />
              <FieldDescription>Use a short name without slashes.</FieldDescription>
            </Field>
          )}

          {error ? <FieldError>{error}</FieldError> : null}

          <DialogFooter>
            <Button variant="outline" type="button" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending || editableFolders.length === 0}>
              {pending
                ? "Creating…"
                : kind === "document"
                  ? "Create document"
                  : "Create folder"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
