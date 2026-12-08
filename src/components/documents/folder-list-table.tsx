"use client"

import * as React from "react"
import {
  ArrowDownAZIcon,
  ClockIcon,
  FileTextIcon,
  FolderIcon,
  LayersIcon,
  LockIcon,
  SearchIcon,
  UserIcon,
  XIcon,
} from "lucide-react"

import {
  FolderRowItem,
  type FolderRowAuthor,
} from "@/components/documents/folder-row-menu"
import { cn } from "cn"

export type FolderListRow = {
  id: string
  kind: "folder" | "document"
  title: string
  href: string
  updatedAt: string
  canEdit: boolean
  editHref?: string
  historyHref?: string
  accessHref?: string
  downloadHref?: string
  author?: FolderRowAuthor
  locationLabel?: string
  locationHref?: string
  children?: FolderListRow[]
}

type FilterTab = "recents" | "all" | "folders" | "documents" | "readonly"

const PAGE_SIZE = 50

function flattenVisibleTree(
  rows: FolderListRow[],
  expandedIds: Set<string>,
  depth = 0
): Array<{ row: FolderListRow; depth: number }> {
  const result: Array<{ row: FolderListRow; depth: number }> = []
  for (const row of rows) {
    result.push({ row, depth })
    if (row.kind === "folder" && row.children && row.children.length > 0 && expandedIds.has(row.id)) {
      result.push(...flattenVisibleTree(row.children, expandedIds, depth + 1))
    }
  }
  return result
}

export function FolderListTable({
  folderName,
  rows,
  recentDocs,
}: {
  folderName: string
  rows: FolderListRow[]
  recentDocs?: FolderListRow[]
}) {
  const isWorkspaceLibrary = Boolean(recentDocs && recentDocs.length > 0)
  const [filter, setFilter] = React.useState("")
  const [sort, setSort] = React.useState<"updated" | "name">("updated")
  const [tab, setTab] = React.useState<FilterTab>(isWorkspaceLibrary ? "recents" : "all")
  const [expandedIds, setExpandedIds] = React.useState<Set<string>>(() => new Set())
  const [limit, setLimit] = React.useState(PAGE_SIZE)

  const folderCount = React.useMemo(
    () => rows.filter((row) => row.kind === "folder").length,
    [rows]
  )
  const docCount = React.useMemo(
    () => rows.filter((row) => row.kind === "document").length,
    [rows]
  )
  const readOnlyDocs = React.useMemo(() => {
    const source = isWorkspaceLibrary ? recentDocs ?? [] : rows
    return source.filter((row) => row.kind === "document" && !row.canEdit)
  }, [isWorkspaceLibrary, recentDocs, rows])

  const tabs = React.useMemo(() => {
    const items: Array<{ id: FilterTab; label: string; icon: React.ReactNode }> = []
    if (isWorkspaceLibrary) {
      items.push({
        id: "recents",
        label: "Recents",
        icon: <ClockIcon className="size-3.5" />,
      })
      items.push({
        id: "folders",
        label: "Folders",
        icon: <FolderIcon className="size-3.5" />,
      })
    } else {
      items.push({
        id: "all",
        label: "All",
        icon: <ClockIcon className="size-3.5" />,
      })
      if (folderCount > 0 && docCount > 0) {
        items.push({
          id: "folders",
          label: "Folders",
          icon: <FolderIcon className="size-3.5" />,
        })
        items.push({
          id: "documents",
          label: "Documents",
          icon: <FileTextIcon className="size-3.5" />,
        })
      }
    }
    if (readOnlyDocs.length > 0) {
      items.push({
        id: "readonly",
        label: "Read only",
        icon: <LockIcon className="size-3.5" />,
      })
    }
    return items
  }, [isWorkspaceLibrary, folderCount, docCount, readOnlyDocs.length])

  const activeTab: FilterTab = tabs.some((item) => item.id === tab)
    ? tab
    : (tabs[0]?.id ?? "all")

  const showLocationColumn =
    isWorkspaceLibrary && (activeTab === "recents" || activeTab === "readonly")

  const query = filter.trim().toLowerCase()

  const visibleEntries = React.useMemo(() => {
    const byName = (a: FolderListRow, b: FolderListRow) =>
      a.title.localeCompare(b.title, undefined, { numeric: true, sensitivity: "base" })
    const byUpdated = (a: FolderListRow, b: FolderListRow) =>
      new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()

    const matchesQuery = (row: FolderListRow) =>
      !query ||
      row.title.toLowerCase().includes(query) ||
      (row.author?.name.toLowerCase().includes(query) ?? false) ||
      (row.locationLabel?.toLowerCase().includes(query) ?? false)

    if (activeTab === "recents" && recentDocs) {
      const filtered = recentDocs.filter(matchesQuery)
      const sorted = sort === "name" ? [...filtered].sort(byName) : [...filtered].sort(byUpdated)
      return sorted.map((row) => ({ row, depth: 0 }))
    }

    if (activeTab === "readonly") {
      const filtered = readOnlyDocs.filter(matchesQuery)
      const sorted = sort === "name" ? [...filtered].sort(byName) : [...filtered].sort(byUpdated)
      return sorted.map((row) => ({ row, depth: 0 }))
    }

    const baseRows = rows.filter((row) => {
      if (activeTab === "folders") return row.kind === "folder"
      if (activeTab === "documents") return row.kind === "document"
      return true
    })

    // When filtering by text inside a hierarchical folder tab, flatten matching items cleanly
    if (query) {
      const matched = baseRows.filter(matchesQuery)
      const folders = matched.filter((r) => r.kind === "folder")
      const docs = matched.filter((r) => r.kind === "document")
      const ordered = [
        ...(sort === "name" ? [...folders].sort(byName) : folders),
        ...(sort === "name" ? [...docs].sort(byName) : [...docs].sort(byUpdated)),
      ]
      return ordered.map((row) => ({ row, depth: 0 }))
    }

    const folders = baseRows.filter((r) => r.kind === "folder")
    const docs = baseRows.filter((r) => r.kind === "document")
    const orderedTop = [
      ...(sort === "name" ? [...folders].sort(byName) : folders),
      ...(sort === "name" ? [...docs].sort(byName) : [...docs].sort(byUpdated)),
    ]
    return flattenVisibleTree(orderedTop, expandedIds)
  }, [rows, recentDocs, readOnlyDocs, activeTab, query, sort, expandedIds])

  const pagedEntries = visibleEntries.slice(0, limit)
  const remaining = visibleEntries.length - pagedEntries.length
  const totalCount = isWorkspaceLibrary ? Math.max(rows.length, recentDocs?.length ?? 0) : rows.length

  function toggleExpand(id: string) {
    setExpandedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  return (
    <div>
      {/* Notion Library-style pill tabs + compact inline filter & sort controls */}
      {totalCount > 0 ? (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1" role="tablist" aria-label="Filter view">
            {tabs.map((item) => {
              const selected = activeTab === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => {
                    setTab(item.id)
                    setLimit(PAGE_SIZE)
                  }}
                  className={cn(
                    "inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-[13px] transition-colors",
                    selected
                      ? "bg-secondary font-medium text-foreground"
                      : "text-muted-foreground hover:bg-accent/70 hover:text-foreground"
                  )}
                >
                  <span className={cn(selected ? "text-foreground" : "text-muted-foreground")}>
                    {item.icon}
                  </span>
                  <span>{item.label}</span>
                </button>
              )
            })}
          </div>

          <div className="flex items-center gap-1.5">
            {totalCount > 1 ? (
              <>
                <div className="relative flex items-center">
                  <SearchIcon
                    aria-hidden="true"
                    className="pointer-events-none absolute left-2 size-3.5 text-muted-foreground"
                  />
                  <input
                    type="text"
                    value={filter}
                    onChange={(event) => {
                      setFilter(event.target.value)
                      setLimit(PAGE_SIZE)
                    }}
                    placeholder={`Filter in ${folderName}…`}
                    aria-label={`Filter in ${folderName}`}
                    className="h-7 w-44 rounded-[6px] border border-transparent bg-transparent pl-7 pr-6 text-[13px] text-foreground outline-none transition-colors placeholder:text-muted-foreground/80 hover:bg-accent/60 focus:border-border focus:bg-background sm:w-52"
                  />
                  {filter ? (
                    <button
                      type="button"
                      aria-label="Clear filter"
                      onClick={() => setFilter("")}
                      className="absolute right-1.5 inline-flex size-4 items-center justify-center rounded-sm text-muted-foreground hover:text-foreground"
                    >
                      <XIcon className="size-3" />
                    </button>
                  ) : null}
                </div>

                <div
                  role="radiogroup"
                  aria-label="Sort items"
                  className="inline-flex items-center rounded-[6px] p-0.5 text-[12.5px]"
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={sort === "updated"}
                    onClick={() => setSort("updated")}
                    className={cn(
                      "inline-flex h-7 items-center gap-1 rounded-[5px] px-2 transition-colors",
                      sort === "updated"
                        ? "bg-secondary font-medium text-foreground"
                        : "text-muted-foreground hover:bg-accent/70 hover:text-foreground"
                    )}
                  >
                    <ClockIcon className="size-3.5" />
                    <span>Updated</span>
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={sort === "name"}
                    onClick={() => setSort("name")}
                    className={cn(
                      "inline-flex h-7 items-center gap-1 rounded-[5px] px-2 transition-colors",
                      sort === "name"
                        ? "bg-secondary font-medium text-foreground"
                        : "text-muted-foreground hover:bg-accent/70 hover:text-foreground"
                    )}
                  >
                    <ArrowDownAZIcon className="size-3.5" />
                    <span>Name</span>
                  </button>
                </div>
              </>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Full-width flat Notion Library table (no boxed card wrapper) */}
      <div>
        <div className="hidden h-9 items-center gap-3 border-b border-border/80 px-2 text-[12px] font-normal text-muted-foreground sm:flex">
          <span className="flex min-w-0 flex-1 items-center gap-1.5">
            <FileTextIcon aria-hidden="true" className="size-3.5 opacity-75" />
            <span>Page name</span>
          </span>
          <span className="hidden w-[216px] shrink-0 items-center gap-1.5 md:flex">
            <UserIcon aria-hidden="true" className="size-3.5 opacity-75" />
            <span>Updated by</span>
          </span>
          <span className="hidden w-[136px] shrink-0 items-center gap-1.5 lg:flex">
            {showLocationColumn ? (
              <>
                <FolderIcon aria-hidden="true" className="size-3.5 opacity-75" />
                <span>Location</span>
              </>
            ) : (
              <>
                <LayersIcon aria-hidden="true" className="size-3.5 opacity-75" />
                <span>Type</span>
              </>
            )}
          </span>
          <span className="flex w-[112px] shrink-0 items-center justify-end gap-1.5">
            <ClockIcon aria-hidden="true" className="size-3.5 opacity-75" />
            <span>Last edited</span>
          </span>
          <span className="w-[82px] shrink-0" aria-hidden="true" />
        </div>

        {pagedEntries.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <p className="text-[13.5px] text-muted-foreground">
              {filter ? `No items match “${filter}”.` : "No items in this view."}
            </p>
            {filter || activeTab !== (isWorkspaceLibrary ? "recents" : "all") ? (
              <button
                type="button"
                onClick={() => {
                  setFilter("")
                  setTab(isWorkspaceLibrary ? "recents" : "all")
                }}
                className="mt-2 rounded-[5px] px-2.5 py-1 text-[13px] font-medium text-primary hover:bg-accent"
              >
                Reset filters
              </button>
            ) : null}
          </div>
        ) : (
          <div>
            {pagedEntries.map(({ row, depth }) => (
              <FolderRowItem
                key={`${activeTab}-${row.id}`}
                title={row.title}
                href={row.href}
                kind={row.kind}
                updatedAt={row.updatedAt}
                canEdit={row.canEdit}
                editHref={row.editHref}
                historyHref={row.historyHref}
                accessHref={row.accessHref}
                downloadHref={row.downloadHref}
                author={row.author}
                locationLabel={row.locationLabel}
                locationHref={row.locationHref}
                showLocationColumn={showLocationColumn}
                depth={depth}
                expandable={
                  !query &&
                  row.kind === "folder" &&
                  Boolean(row.children && row.children.length > 0)
                }
                expanded={expandedIds.has(row.id)}
                onToggleExpand={() => toggleExpand(row.id)}
                childCount={
                  row.kind === "folder" && row.children ? row.children.length : undefined
                }
              />
            ))}
          </div>
        )}

        {remaining > 0 ? (
          <div className="mt-3 flex justify-center">
            <button
              type="button"
              onClick={() => setLimit((prev) => prev + PAGE_SIZE)}
              className="rounded-[6px] px-3 py-1.5 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              Show more ({remaining} remaining)
            </button>
          </div>
        ) : null}
      </div>
    </div>
  )
}
