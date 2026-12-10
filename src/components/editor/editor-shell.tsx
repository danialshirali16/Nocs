"use client"

import * as React from "react"

import { PresentationPickerDialog } from "@/components/documents/presentation-picker"
import { DocumentEditorCore } from "@/components/editor/document-editor-core"
import type { TopBarCrumb } from "@/components/shell/page-top-bar"
import type { ItemPresentation } from "@/lib/presentation"
import type { DocumentView } from "@/server/documents/service"

export function EditorShell({
  document,
  workspaceSlug,
  crumbs,
  initialMode = "markdown",
  requireApproval = false,
  approvalSourceName = null,
  initialPresentation = null,
}: {
  document: DocumentView
  workspaceSlug: string
  crumbs: TopBarCrumb[]
  initialMode?: "visual" | "markdown"
  requireApproval?: boolean
  approvalSourceName?: string | null
  initialPresentation?: ItemPresentation | null
}) {
  const [presentation, setPresentation] = React.useState<ItemPresentation | null>(
    initialPresentation
  )
  const [pickerState, setPickerState] = React.useState<{
    open: boolean
    tab: "cover" | "icon"
  }>({ open: false, tab: "cover" })

  return (
    <>
      <DocumentEditorCore
        document={document}
        workspaceSlug={workspaceSlug}
        crumbs={crumbs}
        variant="standalone"
        initialMode={initialMode}
        requireApproval={requireApproval}
        approvalSourceName={approvalSourceName}
        presentation={presentation}
        onOpenPicker={(tab) => setPickerState({ open: true, tab })}
      />
      <PresentationPickerDialog
        open={pickerState.open}
        onOpenChange={(open) => setPickerState((prev) => ({ ...prev, open }))}
        itemId={document.id}
        initialTab={pickerState.tab}
        value={presentation}
        onUpdated={setPresentation}
      />
    </>
  )
}
