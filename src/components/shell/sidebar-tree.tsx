"use client"

import Link from "next/link"
import { ChevronRightIcon } from "lucide-react"
import {
  TreeGroup,
  TreeItem,
  TreeItemIndicator,
  TreeItemLabel,
} from "@ui-sdk/react/tree"

import { ItemIconBadge } from "@/components/shared/item-icon-badge"
import type { NocsTreeItem } from "@/components/shell/sidebar-storage"

export function TreeRows({
  items,
  onContextItem,
}: {
  items: NocsTreeItem[]
  onContextItem: (item: NocsTreeItem, x: number, y: number) => void
}) {
  return (
    <>
      {items.map((item) => {
        const branch = Boolean(item.children && item.children.length > 0) || item.kind === "folder"
        return (
          <TreeItem key={item.value} value={item.value} branch={branch}>
            <TreeItemLabel
              render={
                <Link
                  href={item.href ?? "#"}
                  onContextMenu={(event) => {
                    event.preventDefault()
                    onContextItem(item, event.clientX, event.clientY)
                  }}
                  onKeyDown={(event) => {
                    if ((event.shiftKey && event.key === "F10") || event.key === "ContextMenu") {
                      event.preventDefault()
                      const rect = event.currentTarget.getBoundingClientRect()
                      onContextItem(item, rect.left + 16, rect.bottom + 4)
                    }
                  }}
                />
              }
            >
              {branch ? (
                <TreeItemIndicator>
                  <ChevronRightIcon className="size-3" />
                </TreeItemIndicator>
              ) : (
                <span className="inline-flex size-3 shrink-0" aria-hidden="true" />
              )}
              <ItemIconBadge
                presentation={item.presentation}
                kind={item.kind}
                size="xs"
              />
              <span className="min-w-0 flex-1 truncate text-left">
                <bdi>{item.label}</bdi>
              </span>
            </TreeItemLabel>
            {branch && item.children && item.children.length > 0 ? (
              <TreeGroup>
                <TreeRows
                  items={item.children as NocsTreeItem[]}
                  onContextItem={onContextItem}
                />
              </TreeGroup>
            ) : null}
          </TreeItem>
        )
      })}
    </>
  )
}
