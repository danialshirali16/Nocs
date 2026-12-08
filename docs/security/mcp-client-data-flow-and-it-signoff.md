# Qualified MCP Client Setup, Data Flow & Customer IT Sign-Off

**Applies to:** MD Space / Folio `v0.2.0` private pilots  
**Last qualified:** 8 December 2026  
**Qualification evidence:** [docs/handoff-evidence/mcp-qualification.json](../handoff-evidence/mcp-qualification.json)

---

## 1. Qualified Client, Protocol & Model Profile

| Layer | Qualified Version / Setup | Notes |
| --- | --- | --- |
| **Workspace Host (MCP Server)** | MD Space / Folio `v0.2.0` (`@modelcontextprotocol/server` `2.4.0`, Streamable HTTP `POST /api/mcp`) | Self-hosted on customer infrastructure. Protocol revision **2026-07-28** (with stateless 2025 fallback). Makes **zero** outbound calls to external SaaS or model APIs. |
| **Verified MCP Transport SDK** | `@modelcontextprotocol/client` `2.4.0` (`pnpm verify:mcp-qualify`) | Verified **10/10** end-to-end scoped draft-edit, ACL boundary, Git trailer, and instant revocation checks against a private production instance. |
| **Recommended Pilot Operator Client** | **Claude Code `2.1.339`** (HTTP MCP transport) | Connects directly to `https://<your-host>/api/mcp` with `Authorization: Bearer <token>`. |
| **Model Provider (Customer-Selected)** | **Claude Sonnet 4.6** via customer-approved commercial / zero-data-retention endpoint (Anthropic Commercial API, AWS Bedrock, or Google Vertex AI) — or a customer-hosted VPC model behind an HTTP-MCP-capable client | Customer IT selects and approves the exact model provider, data-residency region, and retention policy **before** importing live customer documents. |

### Client configuration (Claude Code `2.1.339`)

Store the Bearer token in the operator's OS keychain or an environment variable (`FOLIO_MCP_TOKEN`) — never commit it to a repository:

```bash
claude mcp add --transport http folio https://docs.example.com/api/mcp \
  --header "Authorization: Bearer ${FOLIO_MCP_TOKEN}"
```

Verify the endpoint only exposes the four document tools (`search_documents`, `read_document`, `create_document`, `update_document`) and uses a dedicated named AI agent token scoped to one approved draft folder.

---

## 2. End-to-End Data Flow & Trust Boundaries

```text
┌────────────────────────────────────────────────────────────────────────────┐
│  1. CUSTOMER SERVER (Private Host / VPC)                                   │
│                                                                            │
│   [Caddy HTTPS Proxy] ──▶ [MD Space / Folio v0.2.0]                        │
│                             ├─ /data/workspaces/<id>/repo/*.md + .git      │
│                             ├─ /data/mdspace.db (ACLs, SHA-256 token hash) │
│                             └─ Zero outbound SaaS or LLM API calls         │
└───────────────────────────────────▲────────────────────────────────────────┘
                                    │ HTTPS (TLS 1.2+)
                                    │ POST /api/mcp + Authorization: Bearer
                                    │ Returns ONLY ACL-authorized snippets / .md
┌───────────────────────────────────▼────────────────────────────────────────┐
│  2. MCP CONNECTOR (Operator Workstation or Pilot Runner)                   │
│                                                                            │
│   [Claude Code 2.1.339 / @modelcontextprotocol/client 2.4.0]               │
│     ├─ Holds scoped Bearer token (mdsp_...) in OS keychain / 0600 config   │
│     ├─ Calls search_documents, read_document, create_document,             │
│     │  update_document (with baseRevision + idempotencyKey)                │
│     └─ Forwards ONLY retrieved authorized text + user prompt to LLM        │
└───────────────────────────────────▲────────────────────────────────────────┘
                                    │ HTTPS (Customer-Approved Model API)
                                    │ Prompt + authorized draft text ONLY
┌───────────────────────────────────▼────────────────────────────────────────┐
│  3. MODEL PROVIDER (Customer-Approved Commercial / VPC Endpoint)           │
│                                                                            │
│   [e.g., Claude Sonnet 4.6 on Bedrock / Vertex / Commercial Zero-Retention]│
│     ├─ Processes authorized draft text to produce proposed Markdown edit   │
│     └─ NEVER sees hidden folders, ACL tables, passwords, or raw tokens     │
└────────────────────────────────────────────────────────────────────────────┘
```

### What crosses each boundary

| Data item | Customer Server | MCP Client | Model Provider |
| --- | :---: | :---: | :---: |
| Authorized draft `.md` content & search snippets | Stored | Received on tool call | Sent only when included in active prompt |
| Unauthorized / hidden folders & documents (e.g., HR) | Stored | **Never sent** (404 / omitted from search) | **Never sent** |
| Raw Bearer token (`mdsp_...`) | Never stored (SHA-256 hash only) | Stored locally (keychain / `0600`) | **Never sent** |
| User passwords, sessions, ACL rules, audit logs | Stored (`mdspace.db`) | **Never exposed via MCP** | **Never sent** |
| Git authorship & token ID trailers | Written server-side only | Cannot spoof | Cannot spoof |

---

## 3. Credential Storage, Scope & Instant Revocation

- **Dedicated identity:** Create a named AI agent service account (`Administration → People & agents`). Agent accounts have no password and cannot sign in to the browser UI.
- **Read-only by default:** New agent tokens default to `read` scope in both UI (`/settings/tokens`) and API (`POST /api/tokens`). Write scope requires explicit opt-in and selecting one **Approved draft folder**.
- **Short lifetime:** Set pilot agent token expiry to **30 days** (maximum 365 days). Rotate before expiry.
- **Zero-secret audit trail:** Token creation, revocation, ACL changes, and account deactivation are logged in `audit_events` with actor/target IDs and timestamps — never raw token values or document bodies.
- **Instant kill-switch (effective on the very next request):**
  - Revoke token in `Settings → Tokens & MCP` (`DELETE /api/tokens/:id`), **or**
  - Remove agent from its folder rule / group, **or**
  - Deactivate the agent account in `Administration → People & agents`.

---

## 4. Permitted vs. Prohibited Document Categories (Pilot Policy)

| Category | Permitted in Agent-Accessible Folders? | Guidance |
| --- | :---: | --- |
| Internal platform/support runbooks & SOPs (non-sensitive) | **Yes** | Primary pilot scope; place editable drafts in one approved draft folder. |
| Release checklists, troubleshooting guides, onboarding docs | **Yes** | Review every agent edit via browser diff; restore in one click if needed. |
| Production secrets, API keys, certificates, credentials | **No** | Never store secrets in Markdown documents. |
| HR, payroll, compensation, legal privilege records | **No** | Keep in separate restricted folders with inheritance off and no agent `view` grant (or outside the pilot workspace). |
| Regulated PII / PHI / PCI customer data | **No** | Exclude from pilot unless model provider BAA/DPA and data residency are separately approved by IT/Legal. |

---

## 5. Recorded Live Qualification Evidence (8 December 2026)

Executed `pnpm verify:mcp-qualify` ([scripts/qualify-mcp-draft-edit.ts](../../scripts/qualify-mcp-draft-edit.ts)) against a clean production build (`v0.2.0`):

- **10 / 10 checks passed** ([mcp-qualification.json](../handoff-evidence/mcp-qualification.json)):
  1. Private instance `/api/health` reachable (`version: 0.2.0`).
  2. Default agent token minted as `read`-only when `scope` is omitted.
  3. Read-only agent token blocked from creating drafts.
  4. Explicit draft-folder-scoped `write` token minted for one approved `Runbook Drafts` folder.
  5. Hidden `HR` sibling folder returned empty search results and `not_found` on direct read.
  6. In-scope draft creation (`oncall-triage.md`) succeeded inside `Runbook Drafts`.
  7. In-scope link correction (`update_document` with `baseRevision` and `idempotencyKey`) committed a new Git revision.
  8. Out-of-scope write to `Handbook` rejected with `forbidden`.
  9. Real UTF-8 `.md` file persisted with server-verified `MdSpace-Actor-Type: agent`, `MdSpace-Source: mcp`, and `MdSpace-Token` trailers.
  10. Token revocation via `DELETE /api/tokens/:id` blocked the very next MCP request immediately.

---

## 6. One-Page Customer IT / Security Sign-Off Checklist

Complete before importing customer documents into a `v0.2` private pilot.

### A. Hosting, Network & Transport
- [ ] MD Space is deployed on customer-controlled infrastructure behind HTTPS (Caddy or internal reverse proxy) with `FOLIO_BASE_URL`, `FOLIO_ALLOWED_ORIGINS`, and `FOLIO_ALLOWED_HOSTS` pinned to the deployment origin.
- [ ] Host port `3000` is not publicly exposed (`deploy/docker-compose.https.yml` or loopback firewall).
- [ ] `FOLIO_SEED_DEMO=0` and default demo accounts do not exist on the pilot instance.
- [ ] **Long-lived sensitive documents (hybrid TLS 1.3 gate):** If the pilot carries documents that must remain confidential for years, run the workflow from the supported browser and MCP client against the deployed hostname and verify every external connection (browser → proxy, MCP client → proxy, and MCP connector → model provider) negotiates **TLS 1.3 with `X25519MLKEM768`** (or another IT-approved post-quantum hybrid key exchange). Record client versions, TLS termination points, and negotiated groups below, and repeat whenever the client, proxy, or model path changes. If any required hop falls back to classical key exchange or cannot be verified, keep that workflow on sample data until the path passes:
  - Browser (`____________`) → Proxy (`____________`): TLS `______` / Group `________________`
  - MCP client (`____________`) → Proxy (`____________`): TLS `______` / Group `________________`
  - MCP connector → Model provider (`____________`): TLS `______` / Group `________________`

### B. Client, Model Provider & Data Path
- [ ] Named MCP client and version approved: `______________________________` (e.g. Claude Code `2.1.339`)
- [ ] Model provider, model ID, and retention terms (zero-data-retention / enterprise DPA) approved: `______________________________`
- [ ] IT owner confirmed MD Space makes no outbound model calls and only authorized draft text retrieved by the MCP client is sent to the model provider.

### C. Credentials, Permissions & Kill-Switch
- [ ] Dedicated named AI agent service account created (no password login).
- [ ] Token lifetime bounded (`≤ 30 days`) and stored in OS keychain / `0600` host secret store (not in Git).
- [ ] Agent write access restricted to **one approved draft folder**: `______________________________`
- [ ] Operator inspected **"Effective access for newly created files"** on the draft folder and verified unauthorized folders (e.g. HR/private branches) remain hidden.
- [ ] Operator verified instant token revocation blocks the next MCP call.

### D. Document Classification & Recovery
- [ ] Approved document categories confirmed (non-sensitive operational runbooks/SOPs only; no secrets, HR, or regulated PII/PHI/PCI).
- [ ] Restricted backup storage (`0700` / uid `10001`), backup schedule (RPO), and clean-restore procedure verified with assigned operator.

### E. Named Pilot Roles & Approval

| Role | Name | Email / Contact | Signature & Date |
| --- | --- | --- | --- |
| **Document Owner / Reviewer** | | | |
| **Assigned Operator** | | | |
| **Customer IT / Security Owner** | | | |
