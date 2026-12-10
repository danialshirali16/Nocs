import { beforeEach, describe, expect, it, vi } from "vitest"

import {
  ancestorFolderIds,
  collectFolders,
  getSidebarCollapsedServerSnapshot,
  getSidebarCollapsedSnapshot,
  hrefById,
  isEditableElement,
  readStoredExpandedRaw,
  setSidebarCollapsedStored,
  subscribeSidebar,
  toTreeItems,
  writeStoredExpanded,
} from "@/components/shell/sidebar-storage"
import type { ShellTreeNode } from "@/components/shell/shell-types"

const tree: ShellTreeNode[] = [
  {
    id: "f1",
    kind: "folder",
    name: "Folder One",
    path: "Folder One",
    canEdit: true,
    canManage: false,
    children: [
      {
        id: "f2",
        kind: "folder",
        name: "Nested",
        path: "Folder One/Nested",
        children: [
          {
            id: "d4",
            kind: "document",
            name: "deep.md",
            path: "Folder One/Nested/deep.md",
          },
        ],
      },
      {
        id: "d1",
        kind: "document",
        name: "notes.md",
        title: "My Notes",
        path: "Folder One/notes.md",
      },
      {
        id: "d2",
        kind: "document",
        name: "untitled.md",
        path: "Folder One/untitled.md",
      },
    ],
  },
  {
    id: "d3",
    kind: "document",
    name: "readme.md",
    title: "  ",
    path: "readme.md",
  },
]

beforeEach(() => {
  window.localStorage.clear()
})

describe("sidebar collapse state", () => {
  it("reads and persists the collapsed state", () => {
    expect(getSidebarCollapsedSnapshot()).toBe(false)
    expect(getSidebarCollapsedServerSnapshot()).toBe(false)

    setSidebarCollapsedStored(true)
    expect(getSidebarCollapsedSnapshot()).toBe(true)
    expect(window.localStorage.getItem("nocs:sidebar")).toBe("collapsed")

    setSidebarCollapsedStored(false)
    expect(getSidebarCollapsedSnapshot()).toBe(false)
    expect(window.localStorage.getItem("nocs:sidebar")).toBe("expanded")
  })

  it("notifies subscribers and unsubscribes cleanly", () => {
    const listener = vi.fn()
    const unsubscribe = subscribeSidebar(listener)

    setSidebarCollapsedStored(true)
    expect(listener).toHaveBeenCalledTimes(1)

    window.dispatchEvent(new StorageEvent("storage", { key: "nocs:sidebar" }))
    expect(listener).toHaveBeenCalledTimes(2)

    unsubscribe()
    setSidebarCollapsedStored(false)
    window.dispatchEvent(new StorageEvent("storage", { key: "nocs:sidebar" }))
    expect(listener).toHaveBeenCalledTimes(2)
  })
})

describe("tree expansion storage", () => {
  it("writes and reads the expanded ids", () => {
    expect(readStoredExpandedRaw("ws")).toBeNull()

    writeStoredExpanded("ws", ["f1", "f2"])

    expect(readStoredExpandedRaw("ws")).toBe('["f1","f2"]')
    expect(JSON.parse(readStoredExpandedRaw("ws") ?? "[]")).toEqual(["f1", "f2"])
    expect(readStoredExpandedRaw("other")).toBeNull()
  })
})

describe("tree helpers", () => {
  it("maps shell tree nodes to tree items", () => {
    const items = toTreeItems("ws", tree)

    expect(items[0]).toMatchObject({
      value: "f1",
      label: "Folder One",
      href: "/w/ws/f/f1",
      kind: "folder",
      canEdit: true,
      canManage: false,
      presentation: null,
    })
    expect(items[0]?.children?.[0]).toMatchObject({
      value: "f2",
      label: "Nested",
      href: "/w/ws/f/f2",
      kind: "folder",
    })

    const children = items[0]?.children ?? []
    expect(children[1]).toMatchObject({ value: "d1", label: "My Notes", href: "/w/ws/d/d1" })
    expect(children[2]).toMatchObject({ value: "d2", label: "untitled", href: "/w/ws/d/d2" })
    expect(items[1]).toMatchObject({ value: "d3", label: "readme", href: "/w/ws/d/d3" })
    expect(items[1]?.children).toBeUndefined()
  })

  it("collects folder ids depth-first", () => {
    expect(collectFolders(tree)).toEqual(["f1", "f2"])
  })

  it("finds ancestor folders and handles missing ids", () => {
    expect(ancestorFolderIds(tree, "d1")).toEqual(["f1"])
    expect(ancestorFolderIds(tree, "d4")).toEqual(["f1", "f2"])
    expect(ancestorFolderIds(tree, "missing")).toEqual([])
    expect(ancestorFolderIds(tree, "f1")).toEqual([])
  })

  it("collects hrefs by id", () => {
    const items = toTreeItems("ws", tree)
    const map = new Map<string, string | undefined>()

    hrefById(items, map)

    expect(map.get("f1")).toBe("/w/ws/f/f1")
    expect(map.get("f2")).toBe("/w/ws/f/f2")
    expect(map.get("d1")).toBe("/w/ws/d/d1")
    expect(map.get("d4")).toBe("/w/ws/d/d4")
    expect(map.get("d3")).toBe("/w/ws/d/d3")
  })

  it("detects editable elements", () => {
    const input = document.createElement("input")
    const textarea = document.createElement("textarea")
    const select = document.createElement("select")
    const editable = document.createElement("div")
    editable.setAttribute("contenteditable", "true")
    const nested = document.createElement("span")
    editable.appendChild(nested)
    const plain = document.createElement("div")

    expect(isEditableElement(input)).toBe(true)
    expect(isEditableElement(textarea)).toBe(true)
    expect(isEditableElement(select)).toBe(true)
    expect(isEditableElement(editable)).toBe(true)
    expect(isEditableElement(nested)).toBe(true)
    expect(isEditableElement(plain)).toBe(false)
    expect(isEditableElement(null)).toBe(false)
    expect(isEditableElement(document)).toBe(false)
  })
})
