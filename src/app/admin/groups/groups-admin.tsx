"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import {
  BotIcon,
  PlusIcon,
  SearchIcon,
  UserMinusIcon,
  UserPlusIcon,
  UsersRoundIcon,
  XIcon,
} from "lucide-react"

import { createGroupAction, setMembershipAction } from "@/app/actions/admin"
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
type Group = { id: string; name: string; members: UserOption[] }

export function GroupsAdmin({
  groups,
  users,
}: {
  groups: Group[]
  users: UserOption[]
}) {
  const router = useRouter()
  const [createOpen, setCreateOpen] = React.useState(false)
  const [search, setSearch] = React.useState("")
  const [name, setName] = React.useState("")
  const [pending, setPending] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [selection, setSelection] = React.useState<Record<string, string>>({})

  async function create(event: React.FormEvent) {
    event.preventDefault()
    setPending(true)
    setError(null)
    const result = await createGroupAction(name)
    setPending(false)
    if (!result.ok) {
      setError(result.error.message)
      return
    }
    setName("")
    setCreateOpen(false)
    toast.success("Group created")
    router.refresh()
  }

  async function setMember(groupId: string, userId: string, member: boolean) {
    setPending(true)
    setError(null)
    const result = await setMembershipAction(groupId, userId, member)
    setPending(false)
    if (!result.ok) {
      setError(result.error.message)
      return
    }
    if (member) {
      setSelection((current) => ({ ...current, [groupId]: "" }))
    }
    toast.success(member ? "Member added to group" : "Member removed from group")
    router.refresh()
  }

  const query = search.trim().toLowerCase()
  const filtered = query
    ? groups.filter(
        (group) =>
          group.name.toLowerCase().includes(query) ||
          group.members.some(
            (m) =>
              m.name.toLowerCase().includes(query) || m.email.toLowerCase().includes(query)
          )
      )
    : groups

  return (
    <div>
      <header className="flex flex-wrap items-start justify-between gap-4 pb-6">
        <div className="min-w-0">
          <h1 className="text-[1.625rem] leading-8 font-bold tracking-[-0.02em] text-foreground">
            Groups
          </h1>
          <p className="mt-1 max-w-xl text-[13.5px] leading-5 text-muted-foreground">
            Organize people and AI agents into teams for folder and document access rules.
            Membership changes apply on the next request.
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
          <PlusIcon className="size-3.5" /> New group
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

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <span className="text-[13px] text-muted-foreground">
          {filtered.length} group{filtered.length === 1 ? "" : "s"}
        </span>
        <div className="relative flex w-full items-center sm:w-56">
          <SearchIcon
            aria-hidden="true"
            className="pointer-events-none absolute left-2 size-3.5 text-muted-foreground"
          />
          <input
            type="text"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Filter groups or members…"
            aria-label="Filter groups"
            className="h-7 w-full rounded-[6px] border border-transparent bg-transparent pl-7 pr-6 text-[13px] text-foreground outline-none transition-colors placeholder:text-muted-foreground/80 hover:bg-accent/60 focus:border-border focus:bg-background"
          />
          {search ? (
            <button
              type="button"
              aria-label="Clear filter"
              onClick={() => setSearch("")}
              className="absolute right-1.5 inline-flex size-4 items-center justify-center rounded-sm text-muted-foreground hover:text-foreground"
            >
              <XIcon className="size-3" />
            </button>
          ) : null}
        </div>
      </div>

      <div className="space-y-9">
        {filtered.length === 0 ? (
          <p className="py-10 text-center text-[13.5px] text-muted-foreground">
            No matching groups.
          </p>
        ) : (
          filtered.map((group) => {
            const memberIds = new Set(group.members.map((member) => member.id))
            const available = users.filter((user) => !memberIds.has(user.id))
            return (
              <section key={group.id}>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/80 pb-2.5">
                  <div className="flex items-center gap-2">
                    <UsersRoundIcon className="size-4 text-muted-foreground" />
                    <h2 className="text-[15px] font-semibold text-foreground">{group.name}</h2>
                  </div>
                  <span className="text-[12.5px] text-muted-foreground">
                    {group.members.length} member{group.members.length === 1 ? "" : "s"}
                  </span>
                </div>

                <ul className="divide-y divide-border/65">
                  {group.members.map((member) => (
                    <li
                      key={member.id}
                      className="flex items-center gap-2.5 px-1 py-2.5 transition-colors hover:bg-accent/50"
                    >
                      <IdentityAvatar
                        name={member.name}
                        kind={member.isAgent ? "agent" : "person"}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-[13.5px] font-medium text-foreground">
                            {member.name}
                          </span>
                          {member.isAgent ? (
                            <span className="inline-flex h-4.5 items-center gap-0.5 rounded bg-[#e7f3f8] px-1.5 text-[10.5px] font-medium text-[#2383e2] dark:bg-[#1e3142] dark:text-[#79b8ff]">
                              <BotIcon aria-hidden="true" className="size-2.5" />
                              AI agent
                            </span>
                          ) : null}
                        </div>
                        <p className="truncate text-[12px] text-muted-foreground">{member.email}</p>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        aria-label={`Remove ${member.name} from ${group.name}`}
                        title={`Remove ${member.name}`}
                        onClick={() => void setMember(group.id, member.id, false)}
                        disabled={pending}
                        className="size-7 rounded-[5px] text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      >
                        <UserMinusIcon className="size-3.5" />
                      </Button>
                    </li>
                  ))}
                  {group.members.length === 0 ? (
                    <li className="py-3 text-xs text-muted-foreground">No members yet.</li>
                  ) : null}
                </ul>

                {available.length > 0 ? (
                  <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-border/65 pt-3">
                    <Select
                      value={selection[group.id] || undefined}
                      onValueChange={(value) =>
                        setSelection((current) => ({ ...current, [group.id]: value ?? "" }))
                      }
                    >
                      <SelectTrigger
                        aria-label={`Add a member to ${group.name}`}
                        className="h-8 w-64 rounded-[6px] bg-background text-[13px]"
                      >
                        <SelectValue placeholder="Add a person or agent…" />
                      </SelectTrigger>
                      <SelectContent>
                        {available.map((user) => (
                          <SelectItem key={user.id} value={user.id}>
                            {user.name}
                            {user.isAgent ? " · AI agent" : ""} · {user.email}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 rounded-[6px] text-[13px]"
                      disabled={!selection[group.id] || pending}
                      onClick={() => {
                        const userId = selection[group.id]
                        if (userId) void setMember(group.id, userId, true)
                      }}
                    >
                      <UserPlusIcon className="size-3.5 text-muted-foreground" /> Add member
                    </Button>
                  </div>
                ) : null}
              </section>
            )
          })
        )}
      </div>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="bg-panel sm:max-w-sm">
          <form onSubmit={create} className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle>New group</DialogTitle>
              <DialogDescription>
                Create a group to grant or restrict access across folders and documents.
              </DialogDescription>
            </DialogHeader>
            <Field name="group-name">
              <FieldLabel>Group name</FieldLabel>
              <Input
                value={name}
                onValueChange={setName}
                placeholder="design-team"
                required
                autoFocus
              />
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
                {pending ? "Creating…" : "Create group"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
