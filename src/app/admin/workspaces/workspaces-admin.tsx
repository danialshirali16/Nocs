"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowUpRightIcon, PlusIcon, UserPlusIcon } from "lucide-react"

import {
  assignWorkspaceAdminAction,
  createWorkspaceAction,
  unassignWorkspaceAdminAction,
} from "@/app/actions/admin"
import { IdentityAvatar } from "@/components/shared/identity-avatar"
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { toast } from "@/components/ui/toast"

type UserOption = { id: string; name: string; email: string; isAgent: boolean }
type Workspace = { id: string; name: string; slug: string; admins: UserOption[] }

export function WorkspacesAdmin({
  workspaces,
  users,
  selfId,
}: {
  workspaces: Workspace[]
  users: UserOption[]
  selfId: string
}) {
  const router = useRouter()
  const [createOpen, setCreateOpen] = React.useState(false)
  const [name, setName] = React.useState("")
  const [adminId, setAdminId] = React.useState(selfId)
  const [selection, setSelection] = React.useState<Record<string, string>>({})
  const [pending, setPending] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  async function create(event: React.FormEvent) {
    event.preventDefault()
    setPending(true)
    setError(null)
    const result = await createWorkspaceAction(name, [adminId])
    setPending(false)
    if (!result.ok) {
      setError(result.error.message)
      return
    }
    setName("")
    setCreateOpen(false)
    toast.success("Workspace created")
    router.push(`/w/${result.slug}`)
    router.refresh()
  }

  async function assign(workspaceId: string) {
    const userId = selection[workspaceId]
    if (!userId) return
    setPending(true)
    setError(null)
    const result = await assignWorkspaceAdminAction(workspaceId, userId)
    setPending(false)
    if (!result.ok) setError(result.error.message)
    else {
      setSelection((current) => ({ ...current, [workspaceId]: "" }))
      toast.success("Workspace administrator added")
      router.refresh()
    }
  }

  async function unassign(workspaceId: string, userId: string) {
    setPending(true)
    setError(null)
    const result = await unassignWorkspaceAdminAction(workspaceId, userId)
    setPending(false)
    if (!result.ok) setError(result.error.message)
    else {
      toast.success("Workspace administrator removed")
      router.refresh()
    }
  }

  return (
    <div>
      <header className="flex flex-wrap items-start justify-between gap-4 pb-6">
        <div className="min-w-0">
          <h1 className="text-[1.625rem] leading-8 font-bold tracking-[-0.02em] text-foreground">
            Workspaces
          </h1>
          <p className="mt-1 max-w-xl text-[13.5px] leading-5 text-muted-foreground">
            Each workspace is an isolated document repository and access boundary. Workspace
            administrators can manage access rules and delegate permissions.
          </p>
        </div>
        <Button
          size="sm"
          className="h-8 gap-1.5 rounded-[6px] bg-primary px-3 text-[13px] font-medium text-primary-foreground shadow-[0_1px_1px_rgba(0,0,0,0.06)] hover:bg-primary/90"
          onClick={() => {
            setError(null)
            setCreateOpen(true)
          }}
        >
          <PlusIcon className="size-3.5" /> New workspace
        </Button>
      </header>

      {error && !createOpen ? (
        <p
          role="alert"
          className="mb-5 rounded-[6px] border border-destructive/30 bg-diff-remove/60 px-3 py-2 text-xs text-destructive"
        >
          {error}
        </p>
      ) : null}

      <div className="space-y-9">
        {workspaces.map((workspace) => {
          const adminIds = new Set(workspace.admins.map((admin) => admin.id))
          const available = users.filter((user) => !user.isAgent && !adminIds.has(user.id))
          return (
            <section key={workspace.id}>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/80 pb-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex size-7 items-center justify-center rounded-[6px] bg-foreground text-xs font-semibold text-background">
                    {workspace.name.slice(0, 1).toUpperCase()}
                  </span>
                  <div>
                    <h2 className="text-[15px] font-semibold leading-5 text-foreground">
                      {workspace.name}
                    </h2>
                    <p className="font-mono text-[12px] text-muted-foreground">
                      /w/{workspace.slug}
                    </p>
                  </div>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 gap-1 rounded-[5px] border-border bg-background px-2.5 text-[12.5px] font-medium hover:bg-accent"
                  render={<Link href={`/w/${workspace.slug}`} />}
                >
                  Open workspace <ArrowUpRightIcon className="size-3.5 text-muted-foreground" />
                </Button>
              </div>

              <div className="pt-3">
                <p className="text-[12px] font-medium text-muted-foreground">
                  Workspace administrators
                </p>
                <ul className="mt-1 divide-y divide-border/65">
                  {workspace.admins.map((admin) => (
                    <li
                      key={admin.id}
                      className="flex items-center gap-2.5 py-2.5 transition-colors"
                    >
                      <IdentityAvatar name={admin.name} kind="person" size="sm" />
                      <div className="min-w-0 flex-1">
                        <span className="truncate text-[13.5px] font-medium text-foreground">
                          {admin.name}
                        </span>
                        <span className="ml-2 hidden text-[12.5px] text-muted-foreground sm:inline">
                          {admin.email}
                        </span>
                      </div>
                      <span className="inline-flex h-5 items-center rounded bg-secondary px-1.5 text-[11px] font-medium text-muted-foreground">
                        Admin
                      </span>
                      <Button
                        variant="ghost"
                        size="xs"
                        disabled={pending || workspace.admins.length <= 1}
                        onClick={() => void unassign(workspace.id, admin.id)}
                        className="h-7 rounded-[5px] text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      >
                        Remove
                      </Button>
                    </li>
                  ))}
                  {workspace.admins.length === 0 ? (
                    <li className="py-2.5 text-xs text-destructive">
                      No workspace administrator. Assign one to bootstrap access.
                    </li>
                  ) : null}
                </ul>
              </div>

              {available.length > 0 ? (
                <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-border/65 pt-3">
                  <Select
                    value={selection[workspace.id] || undefined}
                    onValueChange={(value) =>
                      setSelection((current) => ({ ...current, [workspace.id]: value ?? "" }))
                    }
                  >
                    <SelectTrigger
                      aria-label={`Add an administrator to ${workspace.name}`}
                      className="h-8 w-64 rounded-[6px] bg-background text-[13px]"
                    >
                      <SelectValue placeholder="Choose a person…" />
                    </SelectTrigger>
                    <SelectContent>
                      {available.map((user) => (
                        <SelectItem key={user.id} value={user.id}>
                          {user.name} · {user.email}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 rounded-[6px] text-[13px]"
                    disabled={!selection[workspace.id] || pending}
                    onClick={() => void assign(workspace.id)}
                  >
                    <UserPlusIcon className="size-3.5 text-muted-foreground" /> Add administrator
                  </Button>
                </div>
              ) : null}
            </section>
          )
        })}
      </div>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="bg-panel sm:max-w-md">
          <form onSubmit={create} className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle>New workspace</DialogTitle>
              <DialogDescription>
                Create a private workspace with its own folder hierarchy and version history.
              </DialogDescription>
            </DialogHeader>
            <Field name="workspace-name">
              <FieldLabel>Workspace name</FieldLabel>
              <Input
                value={name}
                onValueChange={setName}
                placeholder="Design"
                required
                autoFocus
              />
            </Field>
            <Field name="workspace-admin">
              <FieldLabel>Initial workspace administrator</FieldLabel>
              <Select value={adminId} onValueChange={(value) => setAdminId(value ?? selfId)}>
                <SelectTrigger aria-label="Workspace administrator" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {users
                    .filter((user) => !user.isAgent)
                    .map((user) => (
                      <SelectItem key={user.id} value={user.id}>
                        {user.name} · {user.email}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </Field>
            {error ? (
              <p role="alert" className="text-xs text-destructive">
                {error}
              </p>
            ) : null}
            <DialogFooter>
              <Button variant="outline" type="button" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={pending}>
                {pending ? "Creating…" : "Create workspace"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
