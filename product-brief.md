# MD Space Product Brief

## Product definition

**MD Space is a self-hosted workspace for maintaining private runbooks and standard operating procedures as Markdown.** People work in the browser, and AI agents work through MCP. They use the same authoritative `.md` files on the organization’s server. File and folder permissions control what each person or agent can see or change. Git records who made each saved change, and document owners can inspect the diff and restore a revision from the browser.

The initial audience is small platform and support teams with an existing Markdown runbook they update regularly, a document owner who reviews in the browser, and an operator responsible for the installation and access rules. Start with one runbook, one agent, and one reviewer.

**Reference scenario.** A named agent corrects a link in an approved draft runbook. The document owner opens the diff in the browser, sees which agent made the edit, and restores the earlier version if needed. The agent and reviewer have access to the draft while an unrelated private folder stays hidden from them in navigation, search, direct links, history, and MCP.

## Product goals

- **Keep one authoritative copy the team can take with it.** Use ordinary UTF-8 Markdown for the document body. Let the team open exported files outside MD Space and recover Git history and permissions from a full backup.
- **Make agent involvement visible and controllable.** Give the agent a named identity with revocable access. Let the document owner see exactly what changed and undo a bad edit in the browser.
- **Reduce the work of maintaining a runbook.** Compare the same sample update with a Git pull request and a self-hosted wiki. Measure setup, unaided browser review, and recovery while checking that access boundaries and review quality hold. In pilots, measure repeat usage and track purchases of support and plan subscriptions separately. [Roadmap and readiness checks](docs/ROADMAP.md#priorities-and-readiness-checks)

### Release scope

- **Sample-data preview.** Demonstrate scoped agent edits, Git attribution, browser diff, and restore. Authorized agent edits apply immediately and are reviewed after the save. Show protected approval separately as a prototype when available.
- **Private pilot.** After verifying confidentiality, recovery on a clean installation, and the agreed MCP client and model data path, use one approved draft folder for direct agent writes. Confirm the customer’s approved document scope before importing content.
- **Protected runbooks.** When buyer demand supports it, let agents propose a change with source evidence. An independent authorized reviewer approves that exact revision before the protected file or its search results change. Keep direct edits available in approved draft folders. [Release stages](docs/ROADMAP.md#release-stages)

## Distribution and plans

**Free** is the open-source edition for GitHub. It includes the core private runbook workflow and is free to install and use on the team’s own infrastructure, without a member cap.

**Pro** adds custom properties and templates. **Business** adds source-backed approval for protected runbooks and advanced team controls. **Enterprise** adds directory integration, private managed deployment options, and contracted support. Pro and Business have planned monthly and annual billing per self-hosted installation. Enterprise is quoted separately. [Plans and revenue model](docs/ROADMAP.md#plans-and-revenue-model)

## Users and workspace structure

| User | What they need to do |
|---|---|
| Reader | Find an authorized document through search or the folder tree and read it in the browser. |
| Author | Create folders and documents where permitted, edit Markdown, compare versions, and restore an earlier version. |
| Access manager | Review and configure access rules for the specific file or folder they have been assigned to manage. |
| Organization administrator | Manage accounts, groups, and memberships. Create workspaces and assign their administrators. |
| AI agent | Work with permitted documents through MCP as a dedicated service account or with the connecting user's delegated permissions. |

The first release assumes one organization per installation and multiple private workspaces. Content is organized as `Workspace → Folder → Document`. User groups represent teams. Agent service accounts are identities within the same membership and access model, and administrators can deactivate them.

## MVP requirements

### File storage and web editing

- Persist every successful creation and edit from the web or MCP as a UTF-8 `.md` file in durable storage. The file is the source of truth for the document body. The database may hold accounts, access rules, document IDs and paths, operational state, and a rebuildable search index.
- Let authorized users create folders and documents, find them in the folder tree, and read and edit Markdown in the browser. The core editor supports raw Markdown, a readable preview, and clear save and conflict states.
- Provide local full-text search over document titles and content. Document the maximum delay between a save and its appearance in search. Check current permissions before returning any result, including when the search index is behind.

### File and folder access

| Capability | What it permits |
|---|---|
| `view` | View a file or folder, see search results, read raw Markdown, and open version history and diffs. |
| `edit` | Create content in a destination folder, edit documents, and restore versions. Document operations also require `view`. |
| `manage_access` | Review and change access rules for the assigned file or folder. Editing its content requires a separate `edit` grant. |

- Support rules for individual users and groups on each file and folder. Inherit from the parent folder by default and let authorized managers disable inheritance at a specific item. Resolve each capability from the nearest level with a matching rule. At the same level, a deny takes precedence. When inheritance is disabled, stop at that level. Default to deny if there is no explicit grant.
- Require `view` on the ancestor folders as well as the document. A child rule cannot expose a document inside a hidden branch. A user who can view a folder can receive `edit` on a specific file independently. Show direct rules, inherited rules, and effective access in the access panel.
- Allow a delegated manager to change other users' `view` and `edit` rules within the assigned scope. Workspace administrators delegate `manage_access`. Prevent a delegated manager from increasing their own effective privileges through an ACL change, including through a group. Manage accounts and group memberships at the organization level.
- Apply one server-side authorization policy to web and MCP requests. Use it for the folder tree, search results and counts, previews, raw file downloads, version history, diffs, and lookups by ID. Apply membership changes, token revocation, and account deactivation by the next request.
- Enforce application ACLs on the web and MCP paths. Restrict direct access to repositories and disks through infrastructure controls for the service and infrastructure operators. If direct Git clone or sync is introduced later, use separate repositories for distinct confidentiality boundaries. [Git revision documentation](https://git-scm.com/docs/gitrevisions.html)

### Version history and authorship

- Use Git as the proposed versioning mechanism. Every successful save that changes content through the web or MCP creates a visible version of that document. History shows the date, author, and source of the change. An authorized user can compare two versions and, with `edit`, restore one as a new revision. [Git revert documentation](https://git-scm.com/docs/git-revert)
- Derive authorship from the authenticated session or verified credential. For agent writes, record the stable service account ID, or record the delegating user's ID together with a client or token identifier that can be traced to the agent. Accept author identity from trusted server context only. Log the IDs and timestamps of ACL and token lifecycle events, and keep document text and token values out of those logs.
- Require `baseRevision` for updates and restores. Return a conflict if the document has changed since it was read and preserve the newer revision. A successful operation must leave the file, its revision, and its metadata consistent. Define how to recover from interrupted writes and recognize retried requests after a dropped connection.

### MCP and authentication

Expose the built-in MCP server over Streamable HTTP on the organization's deployment domain. The MVP uses **named, expiring, revocable personal or service tokens** for clients that support Bearer authentication. Use `read` and `write` token scopes. Effective access is the intersection of the token's scope and the authenticated identity's current permission on the resource. Design an OAuth path with a self-hostable authorization provider for clients that need interactive sign-in. Document the supported protocol revision and the clients tested against the server. [MCP authorization](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization) · [MCP transports](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports)

| Tool | Main input | Expected output |
|---|---|---|
| `search_documents` | Workspace, query, optional cursor | Authorized results only, with document ID, title, snippet, and pagination cursor. |
| `read_document` | Document ID | Raw Markdown, document ID, and current revision. |
| `create_document` | Destination folder ID, filename, Markdown | Created document ID and committed revision. |
| `update_document` | Document ID, `baseRevision`, Markdown | Committed revision or a distinct conflict error. |

Document safe retries for write operations. Expose only the document service tools to agents. Reject invalid credentials at the authentication boundary. Return the same not-found response for a hidden document as for an absent one. Return a permission error when a caller can view a document but tries to write without permission. [MCP tools specification](https://modelcontextprotocol.io/specification/2026-07-28/server/tools)

### User experience

- Use a narrow sidebar for workspace selection, search, and the folder tree. Give the document a reading column with a comfortable line length. Show Edit, History, and Access according to the user's permissions. Open version and access details on demand to keep the reading view clear.
- Check headings, line spacing, code and table rendering, keyboard navigation, visible focus, and narrow layouts in real workflows. Use familiar wiki conventions with a distinct visual identity.
- Prioritize dark mode and visual editing alongside raw Markdown once the core requirements work. Preserve draft content when switching modes. Document the supported Markdown syntax and open content in raw mode when the visual editor cannot preserve its structure. Sample Persian and mixed-direction documents are useful for checking readability and right-to-left layout. [CommonMark](https://spec.commonmark.org/) · [GitHub Flavored Markdown](https://github.github.com/gfm/)

### Deployment and operations

Use Docker Compose and local storage for the default deployment. Setup, sign-in, search, version history, and MCP must run without SaaS or external model APIs. Document persistent storage for Markdown and Git, metadata and ACLs, HTTPS for network deployments, and consistent backup and restore. Prioritize reliable operation and recovery on one server. Later phases can consider real-time co-editing, public links, direct Git sync, semantic search, and SaaS multi-tenancy.

## Acceptance criteria

| ID | Scenario | Expected result |
|---|---|---|
| A1 | Create a document in the browser, edit it through MCP, and open the file on disk. | Both operations write to the same `.md` file, and the reading view shows the saved content. |
| A2 | Give a user `edit` on a folder they can already view. Disable inheritance for one document in that folder and give the same user `view` only on that document. | The user can read the document. Web and MCP edits are denied. |
| A3 | Place a document in a restricted branch. Give an unauthorized test account its ID or path. | The tree, search results and counts, direct lookups, history, diffs, and MCP reveal no information about the document. |
| A4 | A delegated manager changes a colleague's access in a folder they manage. | The rule takes effect within the assigned scope. Attempts to change access elsewhere or increase the manager's own privileges are denied. |
| A5 | A person and an agent edit the same document. The person restores an earlier version. | Git and the History view show each change's author and source, the diff, and the new restore revision. |
| A6 | Submit two updates to the same document using the same `baseRevision`. | One update is committed. The other returns a conflict and preserves the committed update. |
| A7 | Use a read-only token, then test revocation and removal of the token owner from the only group granting access. | The read-only token cannot write. Revocation and membership removal take effect by the next request. |
| A8 | Connect a compatible MCP client to the local deployment. | Search, read, create, and update work with actual test accounts under their assigned permissions. |
| A9 | Restart the application, then restore a backup onto a clean installation. | Files, history, group memberships, and ACLs survive. The search index can be rebuilt. |

## Implementation decisions to revisit if needed

Workspace isolation, private Git repositories, Bearer tokens for the first release, and the inheritance policy above are proposed implementation decisions. The implementation agent may document a simpler approach or one that fits the existing repository better while meeting all requirements. Before replacing Git or changing permission semantics, explain the impact on diffs, restoration, authorship, and confidentiality. Completion means demonstrating and testing the full workflow across the browser, the files on disk, version history, and MCP.
