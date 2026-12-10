import Link from "next/link"
import { ArrowUpRightIcon, BotIcon, FolderOpenIcon, LockIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { CreateDialogs } from "@/components/documents/create-dialogs"
import {
  FolderListTable,
  type FolderListRow,
} from "@/components/documents/folder-list-table"
import type { FolderRowAuthor } from "@/components/documents/folder-row-menu"
import { PageTopBar } from "@/components/shell/page-top-bar"
import type { FolderView as FolderViewData, TreeNode } from "@/server/documents/service"
import { formatRelativeTime, resolveDocumentTitle } from "@/lib/display"

function treeNodeToRow(
  workspaceSlug: string,
  node: TreeNode,
  authors?: Record<string, FolderRowAuthor>,
  parentLabel?: string,
  parentHref?: string
): FolderListRow {
  const href =
    node.kind === "folder"
      ? `/w/${workspaceSlug}/f/${node.id}`
      : `/w/${workspaceSlug}/d/${node.id}`
  const title =
    node.kind === "folder"
      ? node.name
      : resolveDocumentTitle(node.title, node.name)
  return {
    id: node.id,
    kind: node.kind,
    title,
    href,
    updatedAt: node.updatedAt ?? new Date().toISOString(),
    canEdit: Boolean(node.canEdit),
    editHref:
      node.kind === "document" && node.canEdit
        ? `/w/${workspaceSlug}/d/${node.id}/edit?mode=visual`
        : undefined,
    historyHref:
      node.kind === "document" ? `/w/${workspaceSlug}/d/${node.id}/history` : undefined,
    accessHref: node.canManage
      ? `/w/${workspaceSlug}/${node.kind === "folder" ? "f" : "d"}/${node.id}/access`
      : undefined,
    downloadHref:
      node.kind === "document" ? `/api/documents/${node.id}/raw` : undefined,
    author: node.kind === "document" ? authors?.[node.path] : undefined,
    presentation: node.presentation ?? null,
    locationLabel: parentLabel,
    locationHref: parentHref,
    children:
      node.kind === "folder" && node.children
        ? node.children.map((child) =>
            treeNodeToRow(workspaceSlug, child, authors, node.name, href)
          )
        : undefined,
  }
}

function collectRecentDocs(
  workspaceSlug: string,
  nodes: TreeNode[],
  authors: Record<string, FolderRowAuthor> | undefined,
  parentLabel: string,
  parentHref: string,
  out: FolderListRow[]
): void {
  for (const node of nodes) {
    if (node.kind === "document") {
      out.push(treeNodeToRow(workspaceSlug, node, authors, parentLabel, parentHref))
    } else if (node.children) {
      const folderHref = `/w/${workspaceSlug}/f/${node.id}`
      collectRecentDocs(workspaceSlug, node.children, authors, node.name, folderHref, out)
    }
  }
}

export function FolderListContent({
  workspaceSlug,
  view,
  authors,
  workspaceTreeRoot,
  showCreateActions = false,
}: {
  workspaceSlug: string
  view: FolderViewData
  authors?: Record<string, FolderRowAuthor>
  workspaceTreeRoot?: TreeNode
  showCreateActions?: boolean
}) {
  const isRoot = view.folder.path === ""
  const folders = view.children.filter((child) => child.kind === "folder")
  const documents = view.children
    .filter((child) => child.kind === "document")
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
  const ordered = [...folders, ...documents]

  const pageTitle = view.folder.name || view.breadcrumbs[0]?.name || "Workspace"

  const recentDocs: FolderListRow[] | undefined =
    isRoot && workspaceTreeRoot?.children
      ? (() => {
          const docs: FolderListRow[] = []
          collectRecentDocs(
            workspaceSlug,
            workspaceTreeRoot.children,
            authors,
            pageTitle,
            `/w/${workspaceSlug}`,
            docs
          )
          return docs.sort(
            (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
          )
        })()
      : undefined

  const rows: FolderListRow[] =
    isRoot && workspaceTreeRoot?.children
      ? workspaceTreeRoot.children.map((child) =>
          treeNodeToRow(workspaceSlug, child, authors, pageTitle, `/w/${workspaceSlug}`)
        )
      : ordered.map((child) => {
          const href =
            child.kind === "folder"
              ? `/w/${workspaceSlug}/f/${child.id}`
              : `/w/${workspaceSlug}/d/${child.id}`
          const title =
            child.kind === "folder"
              ? child.name
              : resolveDocumentTitle(child.title, child.name)
          return {
            id: child.id,
            kind: child.kind,
            title,
            href,
            updatedAt: child.updatedAt,
            canEdit: child.canEdit,
            editHref:
              child.kind === "document" && child.canEdit
                ? `/w/${workspaceSlug}/d/${child.id}/edit?mode=visual`
                : undefined,
            historyHref:
              child.kind === "document"
                ? `/w/${workspaceSlug}/d/${child.id}/history`
                : undefined,
            accessHref: child.canManage
              ? `/w/${workspaceSlug}/${child.kind === "folder" ? "f" : "d"}/${child.id}/access`
              : undefined,
            downloadHref:
              child.kind === "document" ? `/api/documents/${child.id}/raw` : undefined,
            author: child.kind === "document" ? authors?.[child.path] : undefined,
            presentation: child.presentation ?? null,
          }
        })

  const totalDocsCount = recentDocs ? recentDocs.length : documents.length
  const countLabel =
    rows.length === 0 && totalDocsCount === 0
      ? "Empty folder"
      : [
          folders.length > 0
            ? `${folders.length} folder${folders.length === 1 ? "" : "s"}`
            : null,
          totalDocsCount > 0
            ? `${totalDocsCount} document${totalDocsCount === 1 ? "" : "s"}`
            : null,
        ]
          .filter(Boolean)
          .join(" · ")

  const agentEditedDocs = (recentDocs ?? rows.filter((row) => row.kind === "document"))
    .filter((doc) => doc.author?.actorType === "agent")
    .slice(0, 5)

  return (
    <div className="mx-auto w-full max-w-[1120px] px-6 pb-24 pt-7 sm:px-10 md:px-12">
      <header className="flex flex-wrap items-center justify-between gap-4 pb-5">
        <div className="min-w-0">
          <h1 className="truncate text-[1.875rem] leading-[1.2] font-bold tracking-[-0.025em] text-foreground">
            {pageTitle}
          </h1>
          <p className="mt-1 text-[13px] text-muted-foreground">
            {isRoot ? "Workspace · " : ""}
            {countLabel}
          </p>
        </div>
        {showCreateActions && view.folder.canEdit ? (
          <CreateDialogs workspaceSlug={workspaceSlug} folderId={view.folder.id} />
        ) : null}
      </header>

      {agentEditedDocs.length > 0 ? (
        <section
          aria-label="Recent agent edits"
          className="mb-6 rounded-xl border border-primary/20 bg-accent-subtle/40 px-4 py-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BotIcon className="size-3.5 text-primary" aria-hidden="true" />
              <h2 className="text-[13px] font-semibold text-foreground">Recent agent edits</h2>
              <span className="rounded-full bg-accent-subtle px-2 py-0.5 text-[11px] font-medium text-accent-subtle-foreground">
                {agentEditedDocs.length}
              </span>
            </div>
            <span className="hidden text-[12px] text-muted-foreground sm:inline">
              Latest authorized changes by AI agents
            </span>
          </div>
          <ul className="mt-2.5 divide-y divide-border/70 border-t border-border/70">
            {agentEditedDocs.map((doc) => {
              const diffHref = doc.author?.revision
                ? `/w/${workspaceSlug}/d/${doc.id}/history?revision=${encodeURIComponent(doc.author.revision)}`
                : doc.historyHref ?? doc.href
              return (
                <li
                  key={doc.id}
                  className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 py-2 text-[13px]"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <Link
                        href={doc.href}
                        className="truncate font-medium text-foreground hover:underline"
                      >
                        {doc.title}
                      </Link>
                      {doc.locationLabel && doc.locationLabel !== pageTitle ? (
                        <span className="truncate text-[12px] text-muted-foreground">
                          in {doc.locationLabel}
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-0.5 text-[12px] text-muted-foreground">
                      Updated by agent · {doc.author?.name}
                      {doc.author?.source === "mcp" ? " via MCP" : ""} ·{" "}
                      {formatRelativeTime(doc.updatedAt)}
                    </p>
                  </div>
                  <Link
                    href={diffHref}
                    className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border bg-background px-3 py-1 text-[12px] font-medium text-foreground shadow-2xs transition-colors hover:bg-accent"
                  >
                    <span>Review diff</span>
                    <ArrowUpRightIcon className="size-3 text-muted-foreground" aria-hidden="true" />
                  </Link>
                </li>
              )
            })}
          </ul>
        </section>
      ) : null}

      {rows.length === 0 && (!recentDocs || recentDocs.length === 0) ? (
        <div className="flex flex-col items-start border-t border-border/80 py-14">
          <div className="flex size-9 items-center justify-center rounded-[6px] bg-secondary text-muted-foreground">
            <FolderOpenIcon className="size-4" />
          </div>
          <h2 className="mt-3 text-[15px] font-semibold text-foreground">This folder is empty</h2>
          <p className="mt-1 max-w-md text-[13.5px] leading-6 text-muted-foreground">
            {view.folder.canEdit
              ? "Create a document or folder to organize this space. Documents are stored as Markdown files."
              : "An editor can add the first document here."}
          </p>
        </div>
      ) : (
        <FolderListTable folderName={pageTitle} rows={rows} recentDocs={recentDocs} />
      )}
    </div>
  )
}

export function FolderView({
  workspaceSlug,
  view,
  authors,
  workspaceTreeRoot,
}: {
  workspaceSlug: string
  view: FolderViewData
  authors?: Record<string, FolderRowAuthor>
  workspaceTreeRoot?: TreeNode
}) {
  const crumbs = view.breadcrumbs.map((crumb, index) => ({
    label: crumb.name,
    href:
      index === view.breadcrumbs.length - 1
        ? undefined
        : index === 0
          ? `/w/${workspaceSlug}`
          : `/w/${workspaceSlug}/f/${crumb.id}`,
  }))

  return (
    <div className="flex h-full min-h-0 flex-col bg-background">
      <PageTopBar
        crumbs={crumbs}
        borderless
        actions={
          view.folder.canManage ? (
            <Button
              variant="outline"
              size="sm"
              className="h-7.5 gap-1.5 rounded-full border-border bg-background px-3 text-[13px] font-medium text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.03)] hover:bg-accent"
              render={
                <Link
                  href={`/w/${workspaceSlug}/f/${view.folder.id}/access`}
                  aria-label="Access"
                />
              }
            >
              <LockIcon className="size-3.5 text-muted-foreground" />
              <span className="hidden sm:inline">Access</span>
            </Button>
          ) : null
        }
      />

      <div className="nocs-scroll min-h-0 flex-1 overflow-y-auto">
        <FolderListContent
          workspaceSlug={workspaceSlug}
          view={view}
          authors={authors}
          workspaceTreeRoot={workspaceTreeRoot}
          showCreateActions
        />
      </div>
    </div>
  )
}
