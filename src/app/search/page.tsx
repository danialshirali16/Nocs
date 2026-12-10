import Link from "next/link"
import { notFound } from "next/navigation"
import { LockIcon, SearchIcon } from "lucide-react"

import { AppShell } from "@/components/shell/app-shell"
import { PageTopBar } from "@/components/shell/page-top-bar"
import { PlatformKbd } from "@/components/shared/platform-kbd"
import {
  SearchResultRowContent,
  type SearchResultItem,
} from "@/components/shell/search-result-row"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { pageActor } from "@/server/auth/current"
import { getItem, getWorkspaceBySlug } from "@/server/db/repo"
import { listVisibleWorkspaces, searchDocuments } from "@/server/documents/service"
import { loadShell } from "@/server/shell"
import { isAppError } from "@/server/errors"

export const dynamic = "force-dynamic"

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; workspace?: string }>
}) {
  const query = await searchParams
  const actor = await pageActor()
  const workspaces = listVisibleWorkspaces(actor)
  if (workspaces.length === 0) notFound()
  const active =
    workspaces.find((workspace) => workspace.slug === query.workspace) ?? workspaces[0]
  const ws = getWorkspaceBySlug(active.slug)
  if (!ws) notFound()
  const shell = await loadShell(active.slug)

  const text = (query.q ?? "").trim()
  let results: SearchResultItem[] = []
  let count: number | undefined
  let error: string | null = null
  if (text) {
    try {
      const page = searchDocuments(actor, ws.id, {
        query: text,
        includeCount: true,
        limit: 50,
      })
      results = page.results.map((result) => {
        const item = getItem(result.documentId)
        return {
          ...result,
          filename: item?.name,
          path: item ? item.path.split("/").slice(0, -1).join(" › ") : "",
          updatedAt: item?.updated_at,
        }
      })
      count = page.count
    } catch (caught) {
      error = isAppError(caught)
        ? caught.message
        : "Unable to run search. Check your query and try again."
    }
  }

  return (
    <AppShell
      user={shell.user}
      workspaces={shell.workspaces}
      workspaceId={shell.workspace.id}
      activeSlug={shell.workspace.slug}
      root={shell.root}
      pins={shell.pins}
      agentActivity={shell.agentActivity}
      editableFolders={shell.editableFolders}
    >
      <div className="flex h-full min-h-0 flex-col bg-background">
        <PageTopBar
          borderless
          crumbs={[{ label: active.name, href: `/w/${active.slug}` }, { label: "Search" }]}
        />
        <div className="nocs-scroll min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-[860px] px-6 pb-24 pt-7 sm:px-10">
            <header>
              <h1 className="text-[1.75rem] leading-9 font-bold tracking-[-0.025em] text-foreground">
                Search
              </h1>
              <p className="mt-1 text-[13.5px] text-muted-foreground">
                Titles and Markdown content in {active.name}. Results respect your access.
              </p>
            </header>

            <form method="get" action="/search" className="mt-5 flex items-center gap-2">
              <input type="hidden" name="workspace" value={active.slug} />
              <div className="relative min-w-0 flex-1">
                <SearchIcon
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                />
                <Input
                  name="q"
                  defaultValue={text}
                  placeholder={`Search ${active.name}…`}
                  aria-label="Search documents"
                  autoFocus
                  className="h-9 pl-9 text-base sm:text-sm"
                />
              </div>
              <Button type="submit" size="lg">
                Search
              </Button>
            </form>

            <div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
              <LockIcon className="size-3.5" aria-hidden="true" />
              Restricted documents are excluded from results and counts.
            </div>

            {error ? (
              <p
                role="alert"
                className="mt-5 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2.5 text-xs text-destructive"
              >
                {error}
              </p>
            ) : null}

            {!text ? (
              <div className="mt-8 rounded-lg border border-dashed border-border px-5 py-8">
                <p className="text-sm font-medium">Find a document</p>
                <p className="mt-1 max-w-md text-[13px] leading-6 text-muted-foreground">
                  Search matches document titles and content. Use{" "}
                  <PlatformKbd
                    keyName="K"
                    className="inline-flex h-5 items-center rounded border border-border bg-muted px-1.5 font-mono text-[11px]"
                  />{" "}
                  anywhere in Nocs to search without leaving the page.
                </p>
              </div>
            ) : (
              <>
                <p className="mt-6 text-xs text-muted-foreground">
                  {count ?? results.length} authorized result
                  {(count ?? results.length) === 1 ? "" : "s"} for “{text}”
                </p>
                {results.length === 0 ? (
                  <div className="mt-3 rounded-lg border border-dashed border-border px-5 py-8">
                    <p className="text-sm font-medium">No matches</p>
                    <p className="mt-1 max-w-md text-[13px] leading-6 text-muted-foreground">
                      Try a shorter word, or check that you can open the folder you expect. Hidden
                      documents never appear here.
                    </p>
                  </div>
                ) : (
                  <ul className="mt-2 divide-y divide-border/70 border-t border-border/80">
                    {results.map((result) => (
                      <li key={result.documentId}>
                        <Link
                          href={`/w/${active.slug}/d/${result.documentId}`}
                          className="group flex items-start gap-2.5 px-2 py-3 transition-colors hover:bg-accent/60"
                        >
                          <SearchResultRowContent
                            result={result}
                            query={text}
                            showUpdated
                          />
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  )
}
