import type { ItemPresentation } from "@/lib/presentation"

export type ShellUser = {
  id: string
  name: string
  email: string
  isAdmin: boolean
  isAgent: boolean
}

export type ShellWorkspace = {
  slug: string
  name: string
}

export type ShellTreeNode = {
  id: string
  kind: "folder" | "document"
  name: string
  title?: string
  path: string
  canEdit?: boolean
  canManage?: boolean
  presentation?: ItemPresentation | null
  children?: ShellTreeNode[]
}

export type ShellPinnedItem = {
  id: string
  kind: "folder" | "document"
  title: string
  href: string
  pinnedAt: string
  presentation: ItemPresentation | null
}

export type ShellAgentActivityItem = {
  documentId: string
  title: string
  locationLabel: string | null
  revision: string
  authorName: string
  source: string | null
  date: string
  diffHref: string
  documentHref: string
  unread: boolean
}

export type ShellAgentActivity = {
  items: ShellAgentActivityItem[]
  unreadCount: number
  lastSeenAt: string | null
}

export type ShellEditableFolder = {
  id: string
  label: string
  path: string
}
