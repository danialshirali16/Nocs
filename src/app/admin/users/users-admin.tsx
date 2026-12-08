"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import {
  BotIcon,
  MoreHorizontalIcon,
  PlusIcon,
  SearchIcon,
  ShieldIcon,
  UserCheckIcon,
  UserXIcon,
  XIcon,
} from "lucide-react"

import {
  createUserAction,
  promoteUserAction,
  setUserActiveAction,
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { toast } from "@/components/ui/toast"
import { cn } from "cn"

type UserRow = {
  id: string
  name: string
  email: string
  isAdmin: boolean
  isAgent: boolean
  active: boolean
}

type Filter = "all" | "people" | "agents" | "inactive"

export function UsersAdmin({ users }: { users: UserRow[] }) {
  const router = useRouter()
  const [createOpen, setCreateOpen] = React.useState(false)
  const [filter, setFilter] = React.useState<Filter>("all")
  const [search, setSearch] = React.useState("")
  const [name, setName] = React.useState("")
  const [email, setEmail] = React.useState("")
  const [password, setPassword] = React.useState("")
  const [isAgent, setIsAgent] = React.useState(false)
  const [isAdmin, setIsAdmin] = React.useState(false)
  const [pending, setPending] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  async function create(event: React.FormEvent) {
    event.preventDefault()
    setPending(true)
    setError(null)
    const result = await createUserAction({
      name,
      email,
      password: isAgent ? undefined : password,
      isAgent,
      isAdmin,
    })
    setPending(false)
    if (!result.ok) {
      setError(result.error.message)
      return
    }
    setName("")
    setEmail("")
    setPassword("")
    setIsAgent(false)
    setIsAdmin(false)
    setCreateOpen(false)
    toast.success("Account created")
    router.refresh()
  }

  async function toggleActive(user: UserRow) {
    setPending(true)
    setError(null)
    const result = await setUserActiveAction(user.id, !user.active)
    setPending(false)
    if (!result.ok) setError(result.error.message)
    else {
      toast.success(user.active ? `${user.name} deactivated` : `${user.name} activated`)
      router.refresh()
    }
  }

  async function toggleAdmin(user: UserRow) {
    setPending(true)
    setError(null)
    const result = await promoteUserAction(user.id, !user.isAdmin)
    setPending(false)
    if (!result.ok) setError(result.error.message)
    else {
      toast.success(
        user.isAdmin ? `Removed admin role from ${user.name}` : `${user.name} is now an admin`
      )
      router.refresh()
    }
  }

  const peopleCount = users.filter((u) => !u.isAgent).length
  const agentsCount = users.filter((u) => u.isAgent).length
  const inactiveCount = users.filter((u) => !u.active).length

  const query = search.trim().toLowerCase()
  const filtered = users.filter((user) => {
    if (filter === "people" && user.isAgent) return false
    if (filter === "agents" && !user.isAgent) return false
    if (filter === "inactive" && user.active) return false
    if (query) {
      return (
        user.name.toLowerCase().includes(query) ||
        user.email.toLowerCase().includes(query)
      )
    }
    return true
  })

  return (
    <div>
      <header className="flex flex-wrap items-start justify-between gap-4 pb-6">
        <div className="min-w-0">
          <h1 className="text-[1.625rem] leading-8 font-bold tracking-[-0.02em] text-foreground">
            People &amp; agents
          </h1>
          <p className="mt-1 max-w-xl text-[13.5px] leading-5 text-muted-foreground">
            Manage organization accounts and AI agent service identities. Deactivation invalidates
            sessions and tokens on the next request.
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
          <PlusIcon className="size-3.5" /> New account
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

      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Filter accounts" className="flex flex-wrap items-center gap-1">
          {(
            [
              ["all", `All (${users.length})`],
              ["people", `People (${peopleCount})`],
              ["agents", `AI agents (${agentsCount})`],
              ["inactive", `Inactive (${inactiveCount})`],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={filter === value}
              onClick={() => setFilter(value)}
              className={cn(
                "inline-flex h-7 items-center rounded-full px-2.5 text-[12.5px] transition-colors",
                filter === value
                  ? "bg-secondary font-medium text-foreground"
                  : "text-muted-foreground hover:bg-accent/70 hover:text-foreground"
              )}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="relative flex w-full items-center sm:w-56">
          <SearchIcon
            aria-hidden="true"
            className="pointer-events-none absolute left-2 size-3.5 text-muted-foreground"
          />
          <input
            type="text"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Filter by name or email…"
            aria-label="Filter accounts"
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

      <div>
        <div className="hidden h-9 items-center gap-4 border-b border-border/80 px-1 text-[12px] font-normal text-muted-foreground sm:grid sm:grid-cols-[1fr_108px_104px_88px_36px]">
          <span>Member</span>
          <span>Type</span>
          <span>Role</span>
          <span>Status</span>
          <span aria-hidden="true" />
        </div>
        {filtered.length === 0 ? (
          <p className="py-10 text-center text-[13.5px] text-muted-foreground">
            No matching accounts.
          </p>
        ) : (
          <ul className="divide-y divide-border/65">
            {filtered.map((user) => (
              <li
                key={user.id}
                className="flex flex-wrap items-center gap-3 px-1 py-2.5 transition-colors hover:bg-accent/50 sm:grid sm:grid-cols-[1fr_108px_104px_88px_36px] sm:gap-4"
              >
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <IdentityAvatar
                    name={user.name}
                    kind={user.isAgent ? "agent" : "person"}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-[13.5px] font-medium text-foreground">
                      {user.name}
                    </p>
                    <p className="truncate text-[12px] text-muted-foreground">{user.email}</p>
                  </div>
                </div>
                <div>
                  {user.isAgent ? (
                    <span className="inline-flex h-5 items-center gap-1 rounded bg-[#e7f3f8] px-1.5 text-[11px] font-medium text-[#2383e2] dark:bg-[#1e3142] dark:text-[#79b8ff]">
                      <BotIcon aria-hidden="true" className="size-3" />
                      AI agent
                    </span>
                  ) : (
                    <span className="text-[12.5px] text-muted-foreground">Person</span>
                  )}
                </div>
                <div>
                  {user.isAdmin ? (
                    <span className="inline-flex h-5 items-center rounded bg-secondary px-1.5 text-[11px] font-medium text-foreground">
                      Org admin
                    </span>
                  ) : (
                    <span className="text-[12.5px] text-muted-foreground">Member</span>
                  )}
                </div>
                <div>
                  <span className="inline-flex items-center gap-1.5 text-[12.5px]">
                    <span
                      className={cn(
                        "size-1.5 rounded-full",
                        user.active ? "bg-success" : "bg-muted-foreground/45"
                      )}
                    />
                    <span className={user.active ? "text-foreground" : "text-muted-foreground"}>
                      {user.active ? "Active" : "Inactive"}
                    </span>
                  </span>
                </div>
                <div className="ml-auto flex justify-end sm:ml-0">
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      render={
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          aria-label={`Manage ${user.name}`}
                          disabled={pending}
                          className="size-7 rounded-[5px] text-muted-foreground hover:bg-secondary hover:text-foreground"
                        />
                      }
                    >
                      <MoreHorizontalIcon className="size-4" />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-48">
                      {!user.isAgent ? (
                        <>
                          <DropdownMenuItem onClick={() => void toggleAdmin(user)}>
                            <ShieldIcon />
                            {user.isAdmin ? "Remove org admin" : "Make org admin"}
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                        </>
                      ) : null}
                      <DropdownMenuItem
                        variant={user.active ? "destructive" : "default"}
                        data-agent-confirm={
                          user.active
                            ? "Deactivates this account and invalidates its sessions and tokens on the next request"
                            : undefined
                        }
                        onClick={() => void toggleActive(user)}
                      >
                        {user.active ? <UserXIcon /> : <UserCheckIcon />}
                        {user.active ? "Deactivate account" : "Activate account"}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="bg-panel sm:max-w-md">
          <form onSubmit={create} className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle>New account</DialogTitle>
              <DialogDescription>
                Create a person account or a passwordless AI agent service identity.
              </DialogDescription>
            </DialogHeader>
            <Field name="name">
              <FieldLabel>Name</FieldLabel>
              <Input
                value={name}
                onValueChange={setName}
                placeholder={isAgent ? "Release Assistant" : "Jordan Lee"}
                required
                autoFocus
              />
            </Field>
            <Field name="email">
              <FieldLabel>Email</FieldLabel>
              <Input
                type="email"
                value={email}
                onValueChange={setEmail}
                placeholder={isAgent ? "agent.release@folio.local" : "jordan@folio.local"}
                required
              />
            </Field>
            {!isAgent ? (
              <Field name="password">
                <FieldLabel>Initial password</FieldLabel>
                <Input type="password" value={password} onValueChange={setPassword} required />
                <FieldDescription>Share it through a secure channel.</FieldDescription>
              </Field>
            ) : null}
            <div className="divide-y divide-border/70 border-y border-border/70">
              <label className="flex items-center justify-between gap-3 py-3 text-[13px]">
                <span>
                  <span className="block font-medium text-foreground">AI agent identity</span>
                  <span className="block text-xs text-muted-foreground">
                    Service account with no password; authenticates via MCP token.
                  </span>
                </span>
                <Switch
                  checked={isAgent}
                  onCheckedChange={(value) => {
                    const next = Boolean(value)
                    setIsAgent(next)
                    if (next) setIsAdmin(false)
                  }}
                />
              </label>
              <label className="flex items-center justify-between gap-3 py-3 text-[13px]">
                <span>
                  <span className="block font-medium text-foreground">
                    Organization administrator
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    Can manage accounts, groups, and workspaces.
                  </span>
                </span>
                <Switch
                  checked={isAdmin}
                  disabled={isAgent}
                  onCheckedChange={(value) => setIsAdmin(Boolean(value))}
                />
              </label>
            </div>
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
                {pending ? "Creating…" : "Create account"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
