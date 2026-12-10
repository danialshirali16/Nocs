import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowLeftIcon } from "lucide-react"

import { AccessPanel } from "@/components/access/access-panel"
import { DocumentCoverBanner } from "@/components/documents/document-presentation"
import { FolderListContent } from "@/components/documents/folder-view"
import { ReaderArticle, type LatestRevision } from "@/components/documents/reading-view"
import { ReaderScrollMemory } from "@/components/documents/reader-scroll-memory"
import { PageTopBar, type TopBarCrumb } from "@/components/shell/page-top-bar"
import { Button } from "@/components/ui/button"
import { pageActor } from "@/server/auth/current"
import {
  effectiveManage,
  explainAccess,
  loadAclContext,
  previewNewFileAccess,
  resolveApprovalPolicy,
} from "@/server/acl/resolve"
import { getItem, getWorkspaceById, listGroups, listUsers } from "@/server/db/repo"
import {
  documentHistory,
  folderDocumentAuthors,
  getDocumentPresentation,
  listFolder,
  readDocument,
} from "@/server/documents/service"
import type { ItemPresentation } from "@/lib/presentation"
import { displayDocumentTitle } from "@/lib/display"

export async function AccessScreen({
  workspaceSlug,
  workspaceId,
  itemId,
}: {
  workspaceSlug: string
  workspaceId: string
  itemId: string
}) {
  const actor = await pageActor()
  const item = getItem(itemId)
  if (!item || item.workspace_id !== workspaceId) notFound()
  const ctx = loadAclContext(actor.userId, workspaceId)
  if (!effectiveManage(ctx, itemId).allowed) notFound()
  const workspace = getWorkspaceById(workspaceId)
  if (!workspace) notFound()
  const explanation = explainAccess(ctx, itemId)
  const approvalPolicy = resolveApprovalPolicy(ctx, itemId)
  const users = listUsers()
    .filter((user) => user.active)
    .map((user) => ({
      id: user.id,
      name: user.name,
      email: user.email,
      isAgent: Boolean(user.is_agent),
    }))
  const groups = listGroups().map((group) => ({ id: group.id, name: group.name }))

  const isDocument = item.kind === "document"
  const newFilePreview = isDocument ? undefined : previewNewFileAccess(workspaceId, itemId)
  let document: Awaited<ReturnType<typeof readDocument>> | null = null
  let latest: LatestRevision | null = null
  let presentation: ItemPresentation | null = null
  let folderView: Awaited<ReturnType<typeof listFolder>> | null = null
  let folderAuthors: Record<
    string,
    { name: string; actorType: string | null; source: string | null }
  > = {}

  const canView = explanation.effective.view.allowed
  if (isDocument && canView) {
    try {
      document = await readDocument(actor, itemId)
      presentation = getDocumentPresentation(actor, itemId)
      const history = await documentHistory(actor, itemId)
      const revision = history.revisions[0]
      if (revision) {
        latest = {
          revision: revision.revision,
          authorName: revision.authorName,
          actorType: revision.actorType,
          source: revision.source,
          date: revision.date,
        }
      }
    } catch {
      document = null
      latest = null
    }
  } else if (!isDocument && canView) {
    try {
      folderView = listFolder(actor, itemId)
      const docPaths = folderView.children
        .filter((child) => child.kind === "document")
        .map((child) => child.path)
      const authorMap = await folderDocumentAuthors(actor, workspaceId, docPaths)
      folderAuthors = Object.fromEntries(authorMap.entries())
    } catch {
      folderView = null
    }
  }

  const heading = document ? /^#\s+(.+)$/m.exec(document.content)?.[1]?.trim() : null
  const itemTitle = document
    ? heading || displayDocumentTitle(document.name)
    : item.kind === "document"
      ? displayDocumentTitle(item.name)
      : item.name
  const isRootFolder = !isDocument && item.path === ""
  const closeHref = isDocument
    ? `/w/${workspaceSlug}/d/${itemId}`
    : isRootFolder
      ? `/w/${workspaceSlug}`
      : `/w/${workspaceSlug}/f/${itemId}`

  const pathFolders = item.path ? item.path.split("/").slice(0, -1) : []
  const folderLabel = isRootFolder
    ? workspace.name
    : pathFolders.length > 0
      ? `${workspace.name} › ${pathFolders.join(" › ")}`
      : workspace.name

  const crumbs: TopBarCrumb[] = isRootFolder
    ? [{ label: workspace.name, href: `/w/${workspaceSlug}` }, { label: "Access" }]
    : [
        { label: workspace.name, href: `/w/${workspaceSlug}` },
        ...pathFolders.map((label) => ({ label })),
        { label: itemTitle, href: closeHref },
        { label: "Access" },
      ]

  const panel = (
    <AccessPanel
      item={{
        id: item.id,
        name: itemTitle,
        folderLabel,
        kind: item.kind,
      }}
      direct={explanation.direct.map((entry) => ({
        id: entry.id,
        principalType: entry.principal_type,
        principalId: entry.principal_id,
        capability: entry.capability,
        effect: entry.effect,
      }))}
      inherited={explanation.inherited.map((ancestor) => ({
        id: ancestor.item.id,
        name: ancestor.item.name,
        entries: ancestor.entries.map((entry) => ({
          id: entry.id,
          principalType: entry.principal_type,
          principalId: entry.principal_id,
          capability: entry.capability,
          effect: entry.effect,
        })),
      }))}
      effective={explanation.effective}
      newFilePreview={newFilePreview}
      users={users}
      groups={groups}
      isWorkspaceAdmin={ctx.isWorkspaceAdmin}
      inheritAcl={item.inherit_acl === 1}
      hasParent={Boolean(item.parent_id)}
      approvalPolicy={approvalPolicy}
      closeHref={closeHref}
    />
  )

  return (
    <div className="flex h-full min-h-0 flex-col bg-background">
      <PageTopBar
        borderless
        crumbs={crumbs}
        actions={
          <Button
            variant="ghost"
            size="sm"
            className="h-7 gap-1.5 rounded-[5px] px-2 text-[13px] font-normal text-foreground/85 hover:bg-accent"
            render={
              <Link
                href={closeHref}
                aria-label={isDocument ? "Back to document" : "Back to folder"}
              />
            }
          >
            <ArrowLeftIcon className="size-3.5 text-muted-foreground" />
            <span className="hidden sm:inline">
              {isDocument ? "Back to document" : "Back to folder"}
            </span>
          </Button>
        }
      />

      {document ? (
        <div className="flex min-h-0 flex-1 border-t border-border/75">
          <ReaderScrollMemory
            documentId={document.id}
            className="nocs-scroll hidden min-w-0 flex-1 overflow-y-auto lg:block"
          >
            <DocumentCoverBanner presentation={presentation} />
            <div className="mx-auto w-full max-w-[788px] px-6 pb-28 pt-10 sm:px-10 md:pt-12">
              <ReaderArticle document={document} latest={latest} presentation={presentation} />
            </div>
          </ReaderScrollMemory>
          <aside className="flex min-h-0 w-full shrink-0 flex-col border-border/80 bg-background lg:w-[392px] lg:border-l">
            {panel}
          </aside>
        </div>
      ) : folderView ? (
        <div className="flex min-h-0 flex-1 border-t border-border/75">
          <div className="nocs-scroll hidden min-w-0 flex-1 overflow-y-auto lg:block">
            <FolderListContent
              workspaceSlug={workspaceSlug}
              view={folderView}
              authors={folderAuthors}
            />
          </div>
          <aside className="flex min-h-0 w-full shrink-0 flex-col border-border/80 bg-background lg:w-[392px] lg:border-l">
            {panel}
          </aside>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 justify-center border-t border-border/75">
          <div className="flex min-h-0 w-full max-w-[392px] flex-col border-border/80 bg-background md:border-x">
            {panel}
          </div>
        </div>
      )}
    </div>
  )
}
