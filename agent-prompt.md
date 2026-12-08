# Implementation Agent Prompt

You are the implementation agent for this project. Build a working MVP for an organization-hosted document workspace where people use the browser and AI agents use MCP to work on the same Markdown files. Read the full [product brief](document-workspace-product-brief-en.md) first. Use acceptance criteria A1 through A9 as the delivery contract. If the brief is attached in chat, use that version.

## Non-negotiable requirements

1. **Real Markdown files.** Persist document creation and edits from the browser and MCP as `.md` files and treat those files as the source of truth. A database can hold metadata and indexes. The core web workflow includes folder navigation, search, reading, document creation, raw Markdown editing, and preview.
2. **Granular access.** Implement accounts, groups, and the distinct `view`, `edit`, and `manage_access` capabilities on files and folders. Follow the brief's inheritance and override rules. Use one server-side authorization policy for the web, search, history, diffs, and MCP.
3. **Version history.** Record versions, diffs, restores, and verified human or agent authorship for saved changes. Git is the default. A restore creates a new revision. Use `baseRevision` to detect concurrent edits.
4. **Working MCP integration.** Implement Streamable HTTP and the `search_documents`, `read_document`, `create_document`, and `update_document` tools. Bind requests to an authenticated identity. Check token scope and current ACLs on every call. Derive authorship on the server.
5. **Self-hosted operation.** Provide a repeatable local installation with persistent data. Keep core workflows runnable without external cloud services.

## Implementation sequence

1. **Inspect the repository.** Identify existing conventions, entry points, tests, and deployment options. If starting from an empty repository, choose the smallest stack that supports the full workflow. Document reversible assumptions and continue through to a runnable delivery. Ask the project owner for a decision only if it would change the product direction or if an operational step would be irreversible.
2. **Connect the browser workflow to Git.** Start with two groups that have different access rights, one restricted folder, and one test agent. An authorized user should be able to create and edit a document in the browser and see the result both on disk and in History. Enforce ACLs on this workflow before exposing it through MCP.
3. **Complete history and MCP.** Implement diffs, restores, concurrency checks, and authorship through the shared document service. Connect a real MCP client to the local server and exercise all four tools with read-only and write-enabled tokens. Cover filesystem boundaries, ID validation, token revocation, and recovery from interruptions between saving a file and recording its revision.
4. **Review the interface in a browser.** Build and exercise the reading, folder navigation, editing, History, and Access views with representative sample data. Cover save, conflict, and error states. Prioritize visual editing and dark mode after the core workflows are working. Give the interface a distinct visual identity.
5. **Verify a clean installation.** Start the application using its own documentation. Run the acceptance scenarios through the browser and MCP, create a backup, and restore it onto a clean installation. Use sample accounts and data for the evidence.

## Deliverables

- Runnable code, local deployment configuration, and sample data for two groups, a delegated access manager, and an agent.
- A README with setup instructions, data paths, backup and restore, access configuration, and a connection example for an MCP client you actually tested.
- Automated tests for allowed and denied access, exclusion of confidential results, access revocation, concurrent writes, restoration, and authorship. Also exercise the main browser and MCP workflows on a running deployment.
- A short handoff report with the outcome of A1 through A9, the test commands, material assumptions, and any remaining limitations. Mark each criterion **Passed**, **Failed**, or **Untested**, and include one piece of evidence for each.

Use the official specifications for Streamable HTTP and authorization. Record your SDK version and the MCP protocol revision the implementation supports in the README. [MCP transports](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports) · [MCP authorization](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization)
