"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import {
  CheckIcon,
  CopyIcon,
  KeyRoundIcon,
  PlusIcon,
  TerminalIcon,
  Trash2Icon,
} from "lucide-react"

import { mintTokenAction, revokeTokenAction } from "@/app/actions/admin"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { toast } from "@/components/ui/toast"
import { cn } from "cn"

type TokenRow = {
  id: string
  name: string
  prefix: string
  scopes: string
  expiresAt: string
  revokedAt: string | null
  lastUsedAt: string | null
  createdAt: string
  ownerName: string
  ownerIsAgent: boolean
}

type AgentOption = { id: string; name: string; email: string }
type DraftFolderOption = { id: string; label: string }

function formatDate(value: string | null): string {
  if (!value) return "—"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "—"
  return new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(date)
}

export function TokenManager({
  tokens,
  selfId,
  selfName,
  agents,
  draftFolders,
  isAdmin,
}: {
  tokens: TokenRow[]
  selfId: string
  selfName: string
  agents: AgentOption[]
  draftFolders: DraftFolderOption[]
  isAdmin: boolean
}) {
  const router = useRouter()
  const [createOpen, setCreateOpen] = React.useState(false)
  const [filter, setFilter] = React.useState<"all" | "active" | "inactive">("all")
  const [name, setName] = React.useState("")
  const [scope, setScope] = React.useState<"read" | "write">("read")
  const [days, setDays] = React.useState("90")
  const [owner, setOwner] = React.useState(selfId)
  const [draftFolderId, setDraftFolderId] = React.useState<string>("existing")
  const [confirmAgentWrite, setConfirmAgentWrite] = React.useState(false)
  const [pending, setPending] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [created, setCreated] = React.useState<{ token: string; name: string } | null>(null)
  const [copied, setCopied] = React.useState(false)
  const [now] = React.useState(() => Date.now())

  const ownerIsAgent = agents.some((agent) => agent.id === owner)
  const needsAgentWriteOptIn = ownerIsAgent && scope === "write"

  function handleOwnerChange(nextOwner: string | null) {
    const resolved = nextOwner ?? selfId
    setOwner(resolved)
    if (agents.some((agent) => agent.id === resolved)) {
      // Enforce read-only by default whenever selecting an AI agent owner.
      setScope("read")
      setConfirmAgentWrite(false)
      setDraftFolderId(draftFolders[0]?.id ?? "existing")
    }
  }

  async function createToken(event: React.FormEvent) {
    event.preventDefault()
    if (needsAgentWriteOptIn && !confirmAgentWrite) {
      setError("Confirm write opt-in before minting a write-enabled agent token.")
      return
    }
    setPending(true)
    setError(null)
    const tokenName = name.trim() || `${scope} token`
    const result = await mintTokenAction({
      ownerUserId: owner,
      name: tokenName,
      scope,
      days: Number(days),
      ...(needsAgentWriteOptIn && draftFolderId !== "existing"
        ? { draftFolderId }
        : {}),
    })
    setPending(false)
    if (!result.ok) {
      setError(result.error.message)
      return
    }
    setCreated({ token: result.token, name: tokenName })
    setCopied(false)
    setName("")
    setScope("read")
    setConfirmAgentWrite(false)
    setCreateOpen(false)
    toast.success("Token created")
    router.refresh()
  }

  async function revoke(tokenId: string) {
    setPending(true)
    setError(null)
    const result = await revokeTokenAction(tokenId)
    setPending(false)
    if (!result.ok) {
      setError(result.error.message)
      return
    }
    toast.success("Token revoked")
    router.refresh()
  }

  const activeCount = tokens.filter(
    (t) => !t.revokedAt && new Date(t.expiresAt).getTime() > now
  ).length
  const inactiveCount = tokens.length - activeCount

  const visibleTokens = tokens.filter((t) => {
    const isActive = !t.revokedAt && new Date(t.expiresAt).getTime() > now
    if (filter === "active") return isActive
    if (filter === "inactive") return !isActive
    return true
  })

  return (
    <div>
      <header className="flex flex-wrap items-start justify-between gap-4 pb-6">
        <div className="min-w-0">
          <h1 className="text-[1.625rem] leading-8 font-bold tracking-[-0.02em] text-foreground">
            Tokens &amp; MCP
          </h1>
          <p className="mt-1 max-w-xl text-[13.5px] leading-5 text-muted-foreground">
            Create personal or AI agent Bearer tokens for MCP clients. Scope is intersected with the
            account&apos;s current access rules.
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
          <PlusIcon className="size-3.5" /> Create token
        </Button>
      </header>

      {created ? (
        <div
          data-agent-hidden
          className="mb-6 rounded-[8px] border border-primary/30 bg-[#e7f3f8]/60 p-4 dark:bg-[#1e3142]/45"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[13.5px] font-semibold text-foreground">
                Copy “{created.name}” now — it will not be shown again.
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Send it as an <code className="font-mono">Authorization: Bearer</code> header to{" "}
                <code className="font-mono">/api/mcp</code>.
              </p>
            </div>
            <Button
              variant="ghost"
              size="xs"
              onClick={() => setCreated(null)}
              className="text-muted-foreground"
            >
              Dismiss
            </Button>
          </div>
          <div className="mt-3 flex items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded-[6px] border border-border bg-background px-3 py-2 font-mono text-xs text-foreground">
              {created.token}
            </code>
            <Button
              variant="outline"
              size="sm"
              className="h-8 rounded-[6px] bg-background"
              aria-label="Copy token"
              onClick={async () => {
                await navigator.clipboard.writeText(created.token)
                setCopied(true)
                toast.success("Token copied to clipboard")
              }}
            >
              {copied ? <CheckIcon className="size-3.5" /> : <CopyIcon className="size-3.5" />}
              {copied ? "Copied" : "Copy"}
            </Button>
          </div>
        </div>
      ) : null}

      {error && !createOpen ? (
        <p
          role="alert"
          className="mb-5 rounded-[6px] border border-destructive/30 bg-diff-remove/60 px-3 py-2 text-xs text-destructive"
        >
          {error}
        </p>
      ) : null}

      {/* Section 1: Active & historical tokens */}
      <section>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/80 pb-2.5">
          <h2 className="text-[14.5px] font-semibold text-foreground">Personal &amp; agent tokens</h2>
          <div role="tablist" aria-label="Filter tokens" className="flex items-center gap-1">
            {(
              [
                ["all", `All (${tokens.length})`],
                ["active", `Active (${activeCount})`],
                ["inactive", `Revoked / Expired (${inactiveCount})`],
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
        </div>

        {visibleTokens.length === 0 ? (
          <div className="flex flex-col items-start py-10">
            <div className="flex size-9 items-center justify-center rounded-[6px] bg-secondary text-muted-foreground">
              <KeyRoundIcon className="size-4" />
            </div>
            <h3 className="mt-3 text-[14px] font-semibold text-foreground">
              {tokens.length === 0 ? "No tokens yet" : "No matching tokens"}
            </h3>
            <p className="mt-1 max-w-md text-[13px] leading-5 text-muted-foreground">
              {tokens.length === 0
                ? "Create a Bearer token to connect an MCP client or automate edits through an agent."
                : "Switch the filter above to view your other tokens."}
            </p>
            {tokens.length === 0 ? (
              <Button
                variant="outline"
                size="sm"
                className="mt-4 h-8 rounded-[6px]"
                onClick={() => setCreateOpen(true)}
              >
                <PlusIcon className="size-3.5" /> Create token
              </Button>
            ) : null}
          </div>
        ) : (
          <div>
            <div className="hidden h-9 items-center gap-4 border-b border-border/75 px-1 text-[12px] font-normal text-muted-foreground md:grid md:grid-cols-[1fr_104px_92px_118px_112px_84px]">
              <span>Token</span>
              <span>Scope</span>
              <span>Status</span>
              <span>Expires</span>
              <span>Last used</span>
              <span className="text-right">Action</span>
            </div>
            <ul className="divide-y divide-border/65">
              {visibleTokens.map((token) => {
                const expired = new Date(token.expiresAt).getTime() <= now
                const revoked = Boolean(token.revokedAt)
                const active = !expired && !revoked
                return (
                  <li
                    key={token.id}
                    className="flex flex-wrap items-center gap-3 px-1 py-3 transition-colors hover:bg-accent/50 md:grid md:grid-cols-[1fr_104px_92px_118px_112px_84px] md:gap-4"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="truncate text-[13.5px] font-medium text-foreground">
                          {token.name}
                        </p>
                        {token.ownerIsAgent ? (
                          <span className="inline-flex h-4.5 items-center rounded bg-[#e7f3f8] px-1.5 text-[10.5px] font-medium text-[#2383e2] dark:bg-[#1e3142] dark:text-[#79b8ff]">
                            AI agent · {token.ownerName}
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-0.5 font-mono text-[12px] text-muted-foreground">
                        mdsp_{token.prefix}…
                      </p>
                    </div>
                    <div>
                      <span className="inline-flex h-5 items-center rounded bg-secondary px-1.5 font-mono text-[11px] text-foreground/85">
                        {token.scopes}
                      </span>
                    </div>
                    <div>
                      <span className="inline-flex items-center gap-1.5 text-[12.5px]">
                        <span
                          className={cn(
                            "size-1.5 rounded-full",
                            active ? "bg-success" : "bg-muted-foreground/45"
                          )}
                        />
                        <span className={active ? "text-foreground" : "text-muted-foreground"}>
                          {revoked ? "Revoked" : expired ? "Expired" : "Active"}
                        </span>
                      </span>
                    </div>
                    <div className="text-[12.5px] text-muted-foreground">
                      {formatDate(token.expiresAt)}
                    </div>
                    <div className="text-[12.5px] text-muted-foreground">
                      {formatDate(token.lastUsedAt)}
                    </div>
                    <div className="ml-auto flex justify-end md:ml-0">
                      {!revoked ? (
                        <Button
                          variant="ghost"
                          size="xs"
                          data-agent-confirm="Revokes this token immediately"
                          disabled={pending}
                          onClick={() => void revoke(token.id)}
                          className="h-7 rounded-[5px] text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                        >
                          <Trash2Icon className="size-3.5" /> Revoke
                        </Button>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          </div>
        )}
      </section>

      {/* Section 2: MCP connection guide in flat Notion preferences style */}
      <section className="mt-10">
        <div className="border-b border-border/80 pb-2.5">
          <h2 className="text-[14.5px] font-semibold text-foreground">MCP integration</h2>
        </div>
        <details className="py-3">
          <summary className="flex cursor-pointer select-none items-center gap-2 text-[13.5px] font-medium text-foreground">
            <TerminalIcon className="size-4 text-muted-foreground" />
            Connect an MCP client
          </summary>
          <div className="mt-3 space-y-2.5 text-[13px] leading-5 text-muted-foreground">
            <p>
              Folio exposes Streamable HTTP MCP tools (<code>search_documents</code>,{" "}
              <code>read_document</code>, <code>create_document</code>,{" "}
              <code>update_document</code>) at <code>/api/mcp</code>.
            </p>
            <pre className="overflow-x-auto rounded-[6px] border border-border bg-code-bg p-3.5 font-mono text-[12px] leading-5 text-foreground">{`{
  "mcpServers": {
    "folio": {
      "type": "http",
      "url": "http://localhost:3000/api/mcp",
      "headers": { "Authorization": "Bearer <your-token>" }
    }
  }
}`}</pre>
          </div>
        </details>
      </section>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="bg-panel sm:max-w-md">
          <form onSubmit={createToken} className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle>Create a token</DialogTitle>
              <DialogDescription>
                Tokens authenticate MCP requests. Choose the minimum scope and lifetime needed.
              </DialogDescription>
            </DialogHeader>
            {isAdmin && agents.length > 0 ? (
              <Field name="owner">
                <FieldLabel>Token owner</FieldLabel>
                <Select value={owner} onValueChange={handleOwnerChange}>
                  <SelectTrigger aria-label="Token owner" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={selfId}>{selfName} (you)</SelectItem>
                    {agents.map((agent) => (
                      <SelectItem key={agent.id} value={agent.id}>
                        AI Agent · {agent.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldDescription>
                  {ownerIsAgent
                    ? "Agent credentials default to read-only. Enable write scope only when scoping to an approved draft folder."
                    : "Agent service accounts never sign in; admins mint tokens on their behalf."}
                </FieldDescription>
              </Field>
            ) : null}
            <Field name="token-name">
              <FieldLabel>Name</FieldLabel>
              <Input
                value={name}
                onValueChange={setName}
                placeholder="Release notes agent"
                required
                autoFocus
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field name="scope">
                <FieldLabel>Scope</FieldLabel>
                <Select
                  value={scope}
                  onValueChange={(value) => {
                    const next = value === "write" ? "write" : "read"
                    setScope(next)
                    if (next === "read") setConfirmAgentWrite(false)
                  }}
                >
                  <SelectTrigger aria-label="Token scope" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="read">Read only</SelectItem>
                    <SelectItem value="write">Read and write</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              <Field name="days">
                <FieldLabel>Expires in</FieldLabel>
                <Select value={days} onValueChange={(value) => setDays(value ?? "90")}>
                  <SelectTrigger aria-label="Token lifetime" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="7">7 days</SelectItem>
                    <SelectItem value="30">30 days</SelectItem>
                    <SelectItem value="90">90 days</SelectItem>
                    <SelectItem value="365">1 year</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            </div>
            {needsAgentWriteOptIn ? (
              <div className="space-y-3 rounded-[8px] border border-border bg-secondary/45 p-3">
                <Field name="draft-folder">
                  <FieldLabel>Approved draft folder</FieldLabel>
                  <Select
                    value={draftFolderId}
                    onValueChange={(value) => setDraftFolderId(value ?? "existing")}
                  >
                    <SelectTrigger aria-label="Approved draft folder" className="w-full bg-background">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {draftFolders.map((folder) => (
                        <SelectItem key={folder.id} value={folder.id}>
                          Grant edit on {folder.label}
                        </SelectItem>
                      ))}
                      <SelectItem value="existing">Use existing folder permissions only</SelectItem>
                    </SelectContent>
                  </Select>
                  <FieldDescription>
                    New documents created by this agent inherit the target folder&apos;s access rules.
                  </FieldDescription>
                </Field>
                <label className="flex cursor-pointer items-start gap-2 text-xs leading-4.5 text-foreground">
                  <input
                    type="checkbox"
                    checked={confirmAgentWrite}
                    onChange={(event) => setConfirmAgentWrite(event.target.checked)}
                    className="mt-0.5 size-3.5 rounded border-border accent-primary"
                  />
                  <span>
                    Explicitly allow this AI agent to create and edit documents within its permitted folders.
                  </span>
                </label>
              </div>
            ) : null}
            {error ? (
              <p role="alert" className="text-xs text-destructive">
                {error}
              </p>
            ) : null}
            <DialogFooter>
              <Button variant="outline" type="button" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={pending || (needsAgentWriteOptIn && !confirmAgentWrite)}
              >
                <KeyRoundIcon className="size-3.5" /> {pending ? "Creating…" : "Create token"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
