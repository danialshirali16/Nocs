# Nocs `v0.2.1` Assisted Pilot — Qualification & Lightweight IT Sign-Off (T12)

**Applies to:** `v0.2.1` single-instance self-hosted draft-only pilots (30–45 days)  
**Scope:** Routine operational runbooks and SOPs only (no secrets, credentials, HR/payroll, or regulated PII)

---

## 1. Fast Qualification & Disqualify-Early Checklist

Run this 5-minute check on the first discovery call **before** scheduling installation. If any red-flag item is a hard day-one requirement, keep the team on sample data or disqualify cleanly rather than burning pilot support hours:

### Qualify In (Target Beachhead ICP)
- [ ] **Team size & profile:** 10–50 person platform, SRE, ops, or technical support team (or a self-contained squad inside a larger company).
- [ ] **Real recurring workflow:** At least one operational runbook folder updated weekly/bi-weekly (so two real update cycles occur inside 30–45 days).
- [ ] **Browser-based reviewer:** At least one document owner/reviewer who does not want to review Markdown via Git branches/PRs.
- [ ] **Clear roles named upfront:**
  - **Document owner / browser reviewer:** `___________________________`
  - **Server / access operator:** `___________________________`
  - **Authorized budget owner:** `___________________________`
- [ ] **Self-hosting fit:** Operator can run a single Docker Compose container behind HTTPS (no PostgreSQL or Redis DBA required).
- [ ] **MCP client readiness:** Team uses Claude Code, Cursor, or another MCP Streamable HTTP client with Bearer tokens.

### Disqualify Early (Not a Fit for `v0.2.1` Pilots)
- [ ] **Mandatory day-one SSO (OIDC/SAML) or SCIM** → Deferred to P2 (`T21`). Do not start a `v0.2.1` pilot.
- [ ] **Mandatory day-one interactive MCP OAuth 2.1** → Deferred to P2 (`T22`). `v0.2.1` uses expiring, revocable Bearer tokens.
- [ ] **Mandatory day-one real-time co-editing** → Deferred to P3 (`T27`).
- [ ] **Docs must stay authoritative inside a code Git repo & all reviewers already love PRs** → Git PRs are already the right tool.
- [ ] **Mandatory day-one pre-publication approval gate on canonical files** → Keep prospect on sample data (`/prototype/review`) and record a **`v0.3` Business LOI** (`docs/pilots/pilot-agreement-and-v03-loi.md`) rather than deploying `v0.2.1` on live canonical docs.
- [ ] **Scope includes secrets, HR/payroll, legal, or long-lived regulated PII** → Out of scope for `v0.2.1` routine-runbook pilots (requires the Enterprise security addendum in [`docs/security/mcp-client-data-flow-and-it-signoff.md`](../security/mcp-client-data-flow-and-it-signoff.md) including multi-hop `X25519MLKEM768` verification).

---

## 2. Pre-Kickoff Baseline Intake (Record Before Install)

Capture these numbers **before** migrating the pilot folder so post-pilot gains are measured against the team's actual baseline:

| Baseline Field | Recorded Value |
| --- | --- |
| **Organization & Team** | |
| **Current runbook tool** (GitHub/GitLab PRs, Confluence, Notion, Wiki.js, Google Docs, etc.) | |
| **Selected pilot runbook folder** (file count & approximate update cadence) | |
| **Most recent real runbook edit** (what changed & date) | |
| **Baseline steps from edit to reviewed/published** (exact click/CLI count) | |
| **Baseline wall-clock time** (authoring + review + undo if needed) | |
| **Top current pain point** (Git PR friction, stale copies, repo sprawl for private sibling docs, DB ops overhead, unverified AI edits) | |
| **MCP client & model provider** (e.g., Claude Code `2.x` + approved commercial/VPC Claude endpoint) | |
| **Agreed pilot scope** (1 canonical/draft folder, 1 named agent account, 1 browser reviewer, 30–45 days) | |
| **Agreed commercial terms** (`US$750` setup + recovery rehearsal credited toward `US$1,200–$2,400/yr` Business + Support) | |

---

## 3. Lightweight One-Page IT Sign-Off (`v0.2.1` Routine Runbooks)

> **Note:** For long-lived sensitive documents requiring multi-hop hybrid post-quantum TLS (`X25519MLKEM768`) verification across every connector and model hop, use the full **Enterprise Security Addendum** in [`docs/security/mcp-client-data-flow-and-it-signoff.md`](../security/mcp-client-data-flow-and-it-signoff.md). This lightweight sheet covers **routine operational runbooks** for `v0.2.1` assisted pilots.

### Architecture & Data Path Summary
1. **Customer-hosted single container (`nocs:0.2.1`):** Runs on customer infrastructure behind HTTPS (`deploy/docker-compose.https.yml` + Caddy or customer reverse proxy). Stores plain UTF-8 `.md` files + local Git history + SQLite metadata (`/data/nocs.db`) on one `0700` volume.
2. **Zero outbound LLM calls from Nocs:** Nocs never connects to any external SaaS or model API. Only the customer's chosen MCP client retrieves authorized runbook text and sends it to the customer's approved model endpoint. (Optional `NOCS_AGENT_EDIT_WEBHOOK_URL`, if enabled by the operator, sends metadata + `reviewDiffUrl` only — never document body text.)
3. **Strict access & instant kill-switch:** Deny-by-default login; agent tokens default to `read` scope; write scope is opted-in for **one approved draft folder** only; sibling private folders stay invisible (`404` / `0` search hits across web & MCP); token revocation or account deactivation blocks the very next request.
4. **Clean exit & fast recovery:** Every edit is an ordinary UTF-8 `.md` file (`pnpm export:markdown` exports standalone Markdown anytime); verified Docker clean-volume restore RTO is **`1.68 s`** (RPO `0` for stopped snapshots).

### Sign-Off Checklist
- [ ] **Permitted document category confirmed:** Routine operational runbooks / SOPs only. No credentials, API keys, HR/payroll, or regulated PII in the pilot folder.
- [ ] **Single approved draft folder designated:** Direct agent writes are scoped strictly to folder `______________________`; all other folders remain read-only or hidden to the agent.
- [ ] **Approved MCP client & model provider:** `______________________` (commercial / zero-training terms verified by customer IT).
- [ ] **HTTPS origin pinned:** `NOCS_BASE_URL`, `NOCS_ALLOWED_ORIGINS`, and `NOCS_ALLOWED_HOSTS` set to customer's HTTPS hostname; `NOCS_SEED_DEMO=0`.
- [ ] **Backup & recovery owner confirmed:** Restricted `0700`/`0600` backup target configured and clean restore rehearsed with operator.

**IT / Security Approver:** ______________________  **Title:** ______________________  **Date:** ____________
