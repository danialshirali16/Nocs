export type Migration = {
  version: number
  sql: string
}

export const migrations: Migration[] = [
  {
    version: 1,
    sql: `
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL COLLATE NOCASE UNIQUE,
  name TEXT NOT NULL,
  password_hash TEXT,
  is_agent INTEGER NOT NULL DEFAULT 0,
  is_admin INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE groups (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL
);

CREATE TABLE group_members (
  group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (group_id, user_id)
);
CREATE INDEX idx_group_members_user ON group_members(user_id);

CREATE TABLE workspaces (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL
);

CREATE TABLE workspace_admins (
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (workspace_id, user_id)
);

CREATE TABLE items (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  parent_id TEXT REFERENCES items(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('folder', 'document')),
  name TEXT NOT NULL,
  path TEXT NOT NULL,
  path_key TEXT NOT NULL,
  inherit_acl INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (workspace_id, path_key)
);
CREATE INDEX idx_items_workspace_parent ON items(workspace_id, parent_id);
CREATE INDEX idx_items_workspace_kind ON items(workspace_id, kind);

CREATE TABLE documents (
  item_id TEXT PRIMARY KEY REFERENCES items(id) ON DELETE CASCADE,
  content_hash TEXT NOT NULL,
  current_revision TEXT,
  size INTEGER NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE acl_entries (
  id TEXT PRIMARY KEY,
  item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  principal_type TEXT NOT NULL CHECK (principal_type IN ('user', 'group')),
  principal_id TEXT NOT NULL,
  capability TEXT NOT NULL CHECK (capability IN ('view', 'edit', 'manage_access')),
  effect TEXT NOT NULL CHECK (effect IN ('allow', 'deny')),
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (item_id, principal_type, principal_id, capability)
);
CREATE INDEX idx_acl_item ON acl_entries(item_id);
CREATE INDEX idx_acl_principal ON acl_entries(principal_type, principal_id);

CREATE TABLE sessions (
  id_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL
);
CREATE INDEX idx_sessions_user ON sessions(user_id);

CREATE TABLE api_tokens (
  id TEXT PRIMARY KEY,
  owner_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  prefix TEXT NOT NULL UNIQUE,
  token_hash TEXT NOT NULL,
  scopes TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  last_used_at TEXT,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_tokens_owner ON api_tokens(owner_user_id);

CREATE TABLE write_intents (
  id TEXT PRIMARY KEY,
  request_id TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  actor_type TEXT NOT NULL,
  source TEXT NOT NULL,
  token_id TEXT,
  item_id TEXT,
  path TEXT,
  base_revision TEXT,
  content_hash TEXT,
  idempotency_key TEXT,
  request_hash TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL
);
CREATE INDEX idx_intents_request ON write_intents(request_id);
CREATE INDEX idx_intents_status ON write_intents(status);

CREATE TABLE write_requests (
  scope_id TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  request_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  response_json TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (scope_id, idempotency_key)
);

CREATE TABLE audit_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL,
  actor_user_id TEXT,
  actor_type TEXT,
  action TEXT NOT NULL,
  target_type TEXT,
  target_id TEXT,
  detail_json TEXT
);
CREATE INDEX idx_audit_at ON audit_events(at);
CREATE INDEX idx_audit_target ON audit_events(target_type, target_id);

CREATE VIRTUAL TABLE documents_fts USING fts5(
  item_id UNINDEXED,
  workspace_id UNINDEXED,
  title,
  content,
  tokenize='unicode61 remove_diacritics 2'
);

CREATE TABLE search_state (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  generation INTEGER NOT NULL DEFAULT 1
);
INSERT INTO search_state (id, generation) VALUES (1, 1);
`,
  },
  {
    version: 2,
    sql: `
CREATE TABLE proposals (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  base_revision TEXT NOT NULL,
  proposed_content TEXT NOT NULL,
  proposed_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'declined', 'changes_requested', 'superseded')),
  title TEXT NOT NULL DEFAULT '',
  reason TEXT NOT NULL DEFAULT '',
  assumptions_json TEXT NOT NULL DEFAULT '[]',
  verify_points_json TEXT NOT NULL DEFAULT '[]',
  proposer_user_id TEXT NOT NULL REFERENCES users(id),
  proposer_actor_type TEXT NOT NULL,
  proposer_source TEXT NOT NULL,
  proposer_token_id TEXT,
  reviewer_user_id TEXT REFERENCES users(id),
  decision_note TEXT,
  decided_at TEXT,
  published_revision TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX idx_proposals_workspace_status ON proposals(workspace_id, status, created_at DESC);
CREATE INDEX idx_proposals_item_status ON proposals(item_id, status, created_at DESC);
CREATE INDEX idx_proposals_published_rev ON proposals(item_id, published_revision);

CREATE TABLE revision_evidence (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  revision TEXT NOT NULL,
  proposal_id TEXT REFERENCES proposals(id) ON DELETE SET NULL,
  reason TEXT NOT NULL DEFAULT '',
  assumptions_json TEXT NOT NULL DEFAULT '[]',
  verify_points_json TEXT NOT NULL DEFAULT '[]',
  created_by TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL,
  UNIQUE (item_id, revision)
);
CREATE INDEX idx_revision_evidence_item ON revision_evidence(item_id, created_at DESC);

CREATE TABLE proposal_citations (
  id TEXT PRIMARY KEY,
  proposal_id TEXT REFERENCES proposals(id) ON DELETE CASCADE,
  revision_evidence_id TEXT REFERENCES revision_evidence(id) ON DELETE CASCADE,
  position INTEGER NOT NULL DEFAULT 0,
  kind TEXT NOT NULL CHECK (kind IN ('internal', 'external', 'inferred')),
  source_item_id TEXT,
  source_revision TEXT,
  external_url TEXT,
  external_label TEXT,
  claim_summary TEXT,
  stance TEXT NOT NULL DEFAULT 'supports' CHECK (stance IN ('supports', 'conflicting', 'unverified')),
  hunk_index INTEGER,
  created_at TEXT NOT NULL,
  CHECK (
    (proposal_id IS NOT NULL AND revision_evidence_id IS NULL)
    OR (proposal_id IS NULL AND revision_evidence_id IS NOT NULL)
  ),
  CHECK (
    (kind = 'internal' AND source_item_id IS NOT NULL AND source_revision IS NOT NULL AND external_url IS NULL AND external_label IS NULL AND claim_summary IS NULL AND stance IN ('supports', 'conflicting'))
    OR (kind = 'external' AND external_url IS NOT NULL AND source_item_id IS NULL AND source_revision IS NULL)
    OR (kind = 'inferred' AND claim_summary IS NOT NULL AND source_item_id IS NULL AND source_revision IS NULL AND external_url IS NULL AND external_label IS NULL AND stance = 'unverified')
  )
);
CREATE INDEX idx_citations_proposal ON proposal_citations(proposal_id, position);
CREATE INDEX idx_citations_revision_evidence ON proposal_citations(revision_evidence_id, position);
CREATE INDEX idx_citations_source_item ON proposal_citations(source_item_id);
`,
  },
  {
    version: 3,
    sql: `
ALTER TABLE items ADD COLUMN require_approval INTEGER NOT NULL DEFAULT 0;
ALTER TABLE proposals ADD COLUMN restore_of TEXT;
ALTER TABLE proposals ADD COLUMN verification_acknowledged_at TEXT;
`,
  },
  {
    version: 4,
    sql: `
CREATE TABLE user_pins (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  pinned_at TEXT NOT NULL,
  PRIMARY KEY (user_id, item_id)
);
CREATE INDEX idx_user_pins_user_ws ON user_pins(user_id, workspace_id, pinned_at DESC);

CREATE TABLE user_recent_views (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  viewed_at TEXT NOT NULL,
  PRIMARY KEY (user_id, item_id)
);
CREATE INDEX idx_user_recent_views_user_ws ON user_recent_views(user_id, workspace_id, viewed_at DESC);

CREATE TABLE item_presentation (
  item_id TEXT PRIMARY KEY REFERENCES items(id) ON DELETE CASCADE,
  cover_preset TEXT,
  icon_kind TEXT CHECK (icon_kind IN ('lucide', 'emoji')),
  icon_value TEXT,
  icon_color TEXT,
  updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE user_inbox_reads (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  last_seen_at TEXT NOT NULL,
  PRIMARY KEY (user_id, workspace_id)
);
`,
  },
]
