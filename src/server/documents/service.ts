export {
  resolveWorkspace,
  rootItem,
  type AgentActivityItemView,
  type DocumentView,
  type DocumentWriteResult,
  type FolderView,
  type PinnedItemView,
  type RecentDocumentView,
  type RevisionView,
  type TreeNode,
} from "@/server/documents/common"
export {
  documentMeta,
  folderAccess,
  listFolder,
  listVisibleWorkspaces,
  readDocument,
  searchDocuments,
  visibleWorkspaceItems,
  workspaceTree,
} from "@/server/documents/read"
export {
  createDocument,
  createFolder,
  restoreDocument,
  updateDocument,
} from "@/server/documents/write"
export {
  documentDiff,
  documentHistory,
  folderDocumentAuthors,
  readDocumentAtRevision,
} from "@/server/documents/history"
export {
  getDocumentPresentation,
  isPinnedForActor,
  listPinnedItems,
  listRecentDocuments,
  markAgentInboxSeen,
  recordDocumentView,
  setPinState,
  updateItemPresentation,
  workspaceAgentActivity,
} from "@/server/documents/workspace-ux"
