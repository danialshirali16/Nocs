import type { TreeItemData } from "@ui-sdk/react/tree"

import type { ShellTreeNode } from "@/components/shell/shell-types"
import { resolveDocumentTitle } from "@/lib/display"
import type { ItemPresentation } from "@/lib/presentation"

export type NocsTreeItem = TreeItemData & {
  kind: "folder" | "document"
  canEdit?: boolean
  canManage?: boolean
  presentation?: ItemPresentation | null
}

const SIDEBAR_STORAGE_KEY = "nocs:sidebar"
const sidebarListeners = new Set<() => void>()

export function subscribeSidebar(callback: () => void): () => void {
  sidebarListeners.add(callback)
  const onStorage = (event: StorageEvent) => {
    if (event.key === SIDEBAR_STORAGE_KEY) callback()
  }
  window.addEventListener("storage", onStorage)
  return () => {
    sidebarListeners.delete(callback)
    window.removeEventListener("storage", onStorage)
  }
}

export function getSidebarCollapsedSnapshot(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === "collapsed"
  } catch {
    return false
  }
}

export function getSidebarCollapsedServerSnapshot(): boolean {
  return false
}

export function setSidebarCollapsedStored(next: boolean): void {
  try {
    window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? "collapsed" : "expanded")
  } catch {
    // Private browsing can disable localStorage.
  }
  for (const listener of sidebarListeners) listener()
}

function expandedStorageKey(slug: string): string {
  return `nocs:tree-expanded:${slug}`
}

const treeListeners = new Set<() => void>()

export function subscribeTreeExpansion(callback: () => void): () => void {
  treeListeners.add(callback)
  const onStorage = (event: StorageEvent) => {
    if (event.key?.startsWith("nocs:tree-expanded:")) callback()
  }
  window.addEventListener("storage", onStorage)
  return () => {
    treeListeners.delete(callback)
    window.removeEventListener("storage", onStorage)
  }
}

export function readStoredExpandedRaw(slug: string): string | null {
  try {
    return window.localStorage.getItem(expandedStorageKey(slug))
  } catch {
    return null
  }
}

export function writeStoredExpanded(slug: string, ids: string[]): void {
  try {
    window.localStorage.setItem(expandedStorageKey(slug), JSON.stringify(ids))
  } catch {
    // Ignore storage failures.
  }
  for (const listener of treeListeners) listener()
}

export function itemHref(slug: string, node: ShellTreeNode): string {
  return node.kind === "folder" ? `/w/${slug}/f/${node.id}` : `/w/${slug}/d/${node.id}`
}

export function toTreeItems(slug: string, nodes: ShellTreeNode[]): NocsTreeItem[] {
  return nodes.map((node) => ({
    value: node.id,
    label:
      node.kind === "document"
        ? resolveDocumentTitle(node.title, node.name)
        : node.name,
    href: itemHref(slug, node),
    kind: node.kind,
    canEdit: node.canEdit,
    canManage: node.canManage,
    presentation: node.presentation ?? null,
    children: node.children ? toTreeItems(slug, node.children) : undefined,
  }))
}

export function collectFolders(nodes: ShellTreeNode[]): string[] {
  const result: string[] = []
  for (const node of nodes) {
    if (node.kind === "folder") result.push(node.id)
    if (node.children) result.push(...collectFolders(node.children))
  }
  return result
}

export function ancestorFolderIds(nodes: ShellTreeNode[], targetId: string): string[] {
  for (const node of nodes) {
    if (node.id === targetId) return []
    if (node.children) {
      const path = ancestorFolderIds(node.children, targetId)
      if (path.length > 0 || node.children.some((child) => child.id === targetId)) {
        return [node.id, ...path]
      }
    }
  }
  return []
}

export function hrefById(items: TreeItemData[], map: Map<string, string | undefined>): void {
  for (const item of items) {
    map.set(item.value, item.href)
    if (item.children) hrefById(item.children, map)
  }
}

export function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true
  return target.isContentEditable || Boolean(target.closest("[contenteditable='true']"))
}
