# Nocs Product Roadmap

**Updated priorities · 8 December 2026 (Post-`v0.2.0` four-role review)**

## Product focus

**Nocs helps small platform, ops, and support teams (10–50 people) maintain private Markdown runbooks on their own server.** A named agent works in a restricted folder. The document owner checks the exact change in the browser and can restore an earlier version without Git. Target teams with non-Git browser reviewers, mixed-sensitivity folders (where splitting into separate Git repos creates sprawl), and no dedicated PostgreSQL/Redis DBA. Start with one frequently updated runbook or SOP, one browser-based reviewer, and an operator who controls the installation. The likely champion owns the runbook; the operator controls the server and access rules; the team lead or engineering manager is the likely budget owner. These roles and the segment are hypotheses.

Use the sample runbook to show the workflow from setup through restore. Lead with Nocs's verified advantages over Git PRs, Wiki.js 3, Folio Wiki (MIT), and Thousand: **single-container operation with ~1–2s full recovery**, **A3-verified sibling-folder confidentiality inside one workspace**, **zero-Git browser diff and 2-click undo**, and (in `v0.3`) **evidence-backed verification** (ACL-filtered source citations plus stale-source and inferred-claim blocking). When docs must ship with code and all reviewers already use pull requests, Git is a strong fit. When mandatory pre-publication approval, SSO, or live co-editing is a day-one requirement, qualify it explicitly against the current release (and disqualify SSO/OAuth-mandatory prospects early during `v0.2` pilots).

## Plans and revenue model

**Free** is open source on GitHub (`github.com/danialshirali16/Nocs`). Teams can install and run it on their own infrastructure at no charge and without a member cap. Licensing and the OSS-vs-commercial boundary are finalized in `T11a` before building paid `v0.3` features.

The launch packaging focuses on **three tiers** (dropping the unscheduled Pro tier until Business demand is proven). Paid plans are billed in USD per self-hosted installation, with no per-member charge:

| Plan | Price hypothesis (per installation) | Best for | Included at release of the plan | Proposed call to action |
| --- | --- | --- | --- | --- |
| **Free** | **$0** | Teams that want to self-host | Private workspaces, Markdown editing and export, Git history and restore, groups, file and folder permissions, and scoped MCP access | Install from GitHub |
| **Business** | **US\$100–\$200/mo** or **US\$1,200–\$2,400/yr** (bundled with support during pilots; price to validate in `T12`) | Organizations that need evidence-backed control over how agent edits go live | Everything in Free, plus (`v0.3`) ACL-filtered source-backed proposals, required human approval for protected runbooks, and delegated folder administration | Request a Business pilot |
| **Enterprise** | Custom annual quote | Organizations with specific IT, compliance, or hosting requirements | Everything in Business, plus SSO / LDAP / Active Directory (`T21`), attributable audit log exports (`T20`), retention controls (`T23`), hybrid PQC TLS security addendum, dedicated private managed hosting, and contracted support/recovery | Discuss your deployment |

Test **Business** first at B2B-viable governance pricing aligned with the support hypothesis rather than underpricing software next to setup fees. Quote bounded onboarding (`US\$750` setup + recovery rehearsal, credited toward an annual agreement) and managed hosting separately. **Custom document properties & reusable runbook templates** (former Pro candidate), **custom roles**, **databases/formulas**, and **GAC** are deferred until Business validates (`T32` / later).

## What the research changed

- **Git and established wikis set the baseline.** GitLab has an agent-authored runbook change reviewed through its existing merge-request workflow. Thousand already combines Git-backed Markdown and folder access (hosted). Wiki.js 3.0 (Nov 2026) supports built-in MCP `suggest_edit` and `review:pages`, and Folio Wiki (MIT) already offers an "On Review" diff queue (requiring PostgreSQL + Redis). Because basic diff queues are already free elsewhere, Nocs must differentiate on single-service reliability, verified A3 sibling-folder confidentiality, and **evidence-backed operational verification** in `v0.3`. [GitLab runbook change](https://gitlab.com/gitlab-com/runbooks/-/merge_requests/12286) · [Thousand on Product Hunt](https://www.producthunt.com/products/thousand) · [Wiki.js MCP](https://docs.js.wiki/dev/mcp) · [Folio Wiki review workflow](https://foliowiki.online/use-cases/#weekly-agent-reports) · [Agency workflow on X](https://x.com/dan__rosenthal/status/2106023180863221839)
- **Prove one authoritative copy and predictable permissions early.** People described copying between tools and ending up with stale copies. They also asked whether agent-created files start private or inherit access from their destination. Bring an existing Markdown folder to the pilot, agree where edits belong, and demonstrate who can see a newly created file. [Duplicated documents on X](https://x.com/itsscatto/status/2115707745802350942) · [Liminal discussion](https://www.producthunt.com/products/liminal-4)
- **Test whether the reviewer can verify a material change.** Plaid moved its internal Markdown docs out of Git after reporting stale guidance, poor search, and contribution friction. Its team described a workflow in development where people or agents propose changes and a human checks the evidence. Product Hunt discussions also distinguish verifiable link fixes from substantive instructions that need a proposal and a source. Use both cases in the prototype and `v0.3`. [Plaid Engineering](https://engineering.plaid.com/rebuilding-trust-in-our-internal-documentation-3997154cd1f4) · [XWiki discussion](https://www.producthunt.com/p/xwiki/would-you-let-an-ai-agent-edit-your-company-s-knowledge-base) · [Composer discussion](https://www.producthunt.com/products/composer-3)
- **Price the support work and validate payment separately.** Dendron’s founder reported strong individual use and weak demand for paid team plans. Mem’s founder reported that multiple iterations failed to produce a sustainable business. Use public research to choose what to test. Record payment and repeat use only when actual teams reach those milestones. [Dendron founder retrospective](https://kevinslin.com/2024/04/11/ycw21-to-ycw24/) · [Mem founder statement](https://www.reddit.com/r/MemIt/comments/1xy4m3a/mem_is_shutting_down_on_january_15_2027/)

## Starting point

All **11 P0 tasks (`T01`–`T11`)** are complete and verified on the `v0.2.0` release candidate: 48/48 server tests (including A3 hidden-vs-absent confidentiality and crash recovery), 1/1 UI test, 8/8 Playwright E2E tests, 18/18 MCP smoke checks, 10/10 MCP draft-folder qualification checks, sample-folder migration/export, clean host backup/restore (`1,453 ms` RTO), Docker clean-install/upgrade/rollback rehearsal (`1,764 ms` RTO), and a live Docker wiped-FTS restart (`0` → `6` indexed rows with A3 preserved). The repository is now public at `github.com/danialshirali16/Nocs` and fully standardized to **Nocs** (`NOCS_*` env vars, `nocs.db`, `Nocs-*` Git trailers, `nocs_` tokens). [Release gate report](handoff-evidence/v0.2.0-release-gate.md) · [Benchmark scorecard](benchmarks/private-runbook-benchmark.md) · [Confidentiality tests](../tests/server/search.test.ts) · [Recovery tests](../tests/server/recovery.test.ts) · [Startup hook](../src/instrumentation.ts)

Before starting external `T12` pilots, a short **`v0.2.1` pre-pilot sprint (`T11a`–`T11c`)** closes post-rename Docker/CI/license hygiene, cuts browser diff review from 4 clicks to 3, adds a lightweight recent-agent-edits handoff indicator, and completes live Docker competitor comparisons. There are no current customers or buyers; live pilot repeat usage and willingness to pay remain open hypotheses for `T12`. [Access and Git history](../README.md#access-model)

## Priorities and readiness checks

Ranks give the proposed order across categories. Release readiness, each buyer’s permission to use customer documents, and paid adoption have separate checks.

### P0 · Benchmark the workflow and prepare for private pilots *(Completed — `v0.2.0`)*

| Rank | Category | Feature or characteristic | Ready when |
| ---: | --- | --- | --- |
| 1 | Go-to-market and product | **Benchmark one private runbook update with sample data.** Compare Nocs with a Git pull request and Wiki.js 3 using the same files, roles, and edit. Compare any future prospect’s actual setup when known. | Record setup time, reviewer steps and time, whether the reviewer verifies the change unaided, access outcomes, and recovery time. Record unsupported controls and identify the situations where Nocs earns a trial. |
| 2 | Security and privacy | **Reverify restricted search and document access in the release build.** Check visible results, ranking, counts, pagination, direct access, history, diffs, and downloads against current permissions. | For an unauthorized identity, a hidden record and an absent record give equivalent visible responses across browser and MCP. Cover stale index data and changed memberships. |
| 3 | Reliability and deployment | **Rehearse write recovery and retries.** Verify what happens when a write stops between Markdown, Git, and metadata. Document and exercise recovery and reindex. | A retry leaves one consistent revision or preserves the previous revision. An operator can rebuild search and explain the recovery procedure using the tested runbook. |
| 4 | Reliability and deployment | **Package and restore a private installation.** Provide a versioned Docker release, HTTPS setup, restricted backup storage, an upgrade rollback, and an assigned operator. | A second person can install from the guide and restore files, Git history, groups, and permissions onto a clean instance. Record the recovery time and potential data loss with the pilot operator. |
| 5 | Organization and teams | **Prove what a named agent and each role can see.** Default agent credentials to read-only. Grant writes to one approved draft folder. Show what a new file inherits and what a direct rule changes. Assign a document owner, reviewer, and operator. | The operator can predict who can find or open an agent-created file, verify that with allowed and denied roles, and show that token revocation or offboarding is effective on the next relevant request. |
| 6 | Security and privacy | **Qualify one client and model setup.** Document where the workspace, connector, and model process document content. | The named client and version can make an in-scope draft edit. The customer’s IT owner accepts the credential setup, data path, and document categories before live use. |
| 7 | Product and agent workflows | **Prove one source of truth and a usable exit.** Rehearse migration and export with a representative sample folder. After the customer-data gate passes, bring over one existing Markdown folder with operator help. Verify filenames and relative links, name the canonical location, and switch the old copy to reference-only if moving the workflow. | The team can say where to edit, where the agent reads, and how to leave. A document owner opens the exported Markdown outside Nocs. The operator verifies that a full restore preserves history and access metadata. |
| 8 | Design and UI | **Make browser review usable without Git.** Demonstrate attributed history, diff, and restore on a real save using sample data. Separately prototype a protected update showing the agent, exact diff, source, and what the reviewer should verify. | A reviewer can inspect and undo a draft change unaided, distinguish a supported change from one with stale or conflicting evidence, and use the main controls by keyboard and on a narrow screen. |

**Gate for customer documents (`v0.2` routine runbook pilots).** Pass the `v0.2.1` release checks (`T11a`). For each pilot, confirm a recurring workflow of **routine operational runbooks** (no secrets, HR, or regulated PII), a document owner, an operator, and a named reviewer. Get lightweight IT approval for the document categories, one approved draft folder, and model data path before importing content. Keep teams that require pre-publication approval on sample data (`/prototype/review`) until `v0.3` passes `T18`. Multi-hop hybrid PQC TLS (`X25519MLKEM768`) verification is handled as an **Enterprise security addendum** for long-lived sensitive documents rather than blocking small-team `v0.2` pilots.

### P1 · Prove that teams will repeat and pay

| Rank | Category | Feature or characteristic | Ready when |
| ---: | --- | --- | --- |
| 8.5 | Engineering, Design & GTM | **Close `v0.2.1` pre-pilot hygiene, CI, and reviewer handoff polish.** Re-verify Docker on `nocs`, add `LICENSE` + GitHub Actions CI, default `/history` to `Changes`, add a quiet recent-agent-edits indicator, complete live Docker competitor runs, and polish `390×844` on-call reading. | `v0.2.1` passes CI and Docker checks cleanly, browser diff review takes 3 clicks, and reviewers immediately see recent agent edits. |
| 9 | Go-to-market | **Run founder-led outreach and 30–45 day assisted pilots.** Target 10–50 person ops/support teams with non-Git reviewers and mixed-sensitivity folders. Use one real workflow, one draft folder, one agent, and one human reviewer across two update cycles. | Record outreach funnel, quote outcome, first browser-reviewed edit, second update cycle, support hours, and paid `v0.3` Business commitments separately. |
| 10 | Product and agent workflows | **Attach ACL-filtered edit evidence to proposals & revisions.** Store `(source_item_id, source_revision)` references (never cached excerpts), reason, assumptions, and verification points; filter sources at read time via `effectiveView` and detect stale sources. | A reviewer can trace an edit to authorized sources only, spot unsupported/inferred claims, and see stale-source warnings immediately when a cited source changes. |
| 11 | Product and agent workflows | **Enforce proposal-only approval on protected files and folders (`v0.3` atomic slice with Ranks 10 & 12).** Keep direct writes in drafts. Route protected browser and MCP writes into `proposals` + `publishProposal()` under `withKeyLock(workspaceId)` with explicit MCP contract and `Nocs-Proposal`/`Nocs-Approver` Git trailers. | An independent, authorized human approves the exact proposed revision before canonical `.md` and search change. Base-revision drift or unresolved conflicts block publication; prior revisions remain restorable. |
| 12 | Design and UI | **Make evidence-backed publication decisions unmistakably clear.** Anchor diff hunks to cited sources, disable approval on stale revisions or unresolved conflicting/inferred claims, keep actions accessible on `390×844`, and show full proposal/approver lineage in History. | A reviewer verifies evidence without hunting across panels, cannot accidentally publish stale or conflicting changes, and sees the full decision lineage in History. [Compendium discussion](https://www.producthunt.com/products/compendium-2) |
| 13 | Organization and teams | **Delegate folder policy, visual "View as" preview, and reviewer assignment.** Let delegated folder owners preview the actual sidebar tree, hidden sibling folders, and new-file inheritance for any user/agent before saving rules. | A delegated owner manages one team’s scope visually, assigns reviewers, and all out-of-scope or self-escalation attempts remain blocked. |
| 14 | Product and agent workflows | **Remove verified migration and document-management friction.** Add guided import, link/front-matter checks, and safe rename/move/archive with historical Git path lookup so pre-rename diffs and restores stay intact. Show permission changes before a move. | A team migrates or reorganizes a folder, keeps stable IDs and full pre-rename Git diff/restore history, and previews exact ACL changes before moving. |

**Pilot service & Business pricing to test.** Quote **US\$750** for a bounded setup and recovery rehearsal (credited toward an annual agreement). Test **US\$1,200–\$2,400/yr** for a **Business + Support annual bundle** per installation (no seat cap), tracking setup fees, draft-only support agreements, and `v0.3` Business software commitments separately.

**Gate for `v0.3` engineering & broader rollout.**
- **Before building `T13–T15` (`v0.3`):** Secure at least **2 paid `v0.3` Business commitments or signed LOIs** from `T12` proving buyers will pay specifically for *evidence-backed protected approval* (not just draft-only support).
- **Broader rollout targets (first 5 started pilots):** 4 completing a browser-reviewed edit within 7 days, 3 completing two real update cycles, and 2 paying for or signing an annual agreement. If teams return to existing tools, record whether switching effort, review effort, access, operator availability, or price explains it.

### P2 · Expand where a buyer has a defined rollout need

| Rank | Category | Feature or characteristic | Ready when |
| ---: | --- | --- | --- |
| 15 | Go-to-market | **Expand through a second team or workflow.** Publish a verified self-hosting quickstart and a consented customer case study showing a repeated workflow and measured review-time gains (with `Nocs` trademark/domain already screened in `T11a`). | A paying customer expands to a second team/workflow and support effort per installation is understood. Use the case study to test technical communities or integrator referrals. [Folio Wiki](https://foliowiki.online/) |
| 16 | Security and privacy | **Export attributable audit events.** Extend `audit_events` with indexed `workspace_id`, `source`, `token_id`, and `revision` columns; emit events outside rolled-back transactions; export JSONL/CSV for authorized admins without bodies or raw credentials. | A security owner exports events and reconstructs who accessed, proposed, approved, and published any selected revision (including rejected writes). |
| 17 | Organization and teams | **Integrate employee identity and offboarding.** Prioritize OIDC/SAML SSO and group mapping for a named buyer; add SCIM when account volume warrants it. | The customer verifies join, role change, and immediate session/token revocation on departure with its identity provider. |
| 18 | Security and privacy | **Support interactive MCP OAuth 2.1 for validated clients.** Expose `/.well-known/oauth-protected-resource` metadata and enforce identical resource ACLs and live revocation in `actorFromAuthInfo`. | The named client signs in via OAuth 2.1, exercises expected scopes, and loses access immediately when disconnected or offboarded. |
| 19 | Security and privacy | **Define retention and deletion across copies & Enterprise PQC addendum.** Cover working files, Git history, search, exports, audit logs, and backups, plus the hybrid PQC TLS (`X25519MLKEM768`) verification addendum for long-lived sensitive data. | A customer demonstrates what archive, deletion, and restore keep and who can access them, and Enterprise IT can verify multi-hop hybrid TLS where required. |
| 20 | Reliability and deployment | **Publish supported workloads, single-process limits, and operating commitments.** Benchmark hundreds/thousands of docs, search latency, concurrent WAL checkpointing under single-process `withKeyLock`, and recovery times; add alerts, signed images, SBOM, and patching SLA. | Single-replica limits are documented in `docker-compose.yml`, operators receive backup/readiness alerts, and published benchmarks + signed releases back `v1.0.0`. |

Move a P2 item forward when a named buyer makes it a deployment condition. Agree on the specific identity provider, client version, retention rule, or operating limit before committing delivery.

### P3 · Build when a recurring need warrants it

| Rank | Category | Opportunity | Signal to prioritize |
| ---: | --- | --- | --- |
| 21 | Product and agent workflows | Direct Git integration | Several buyers need their existing repository to stay authoritative. Test read or one-way sync first. Support two-way writes when conflict handling and repository access boundaries are verified. |
| 22 | Design and UI | Real-time co-editing | People and agents repeatedly need to edit the same document at the same time, and the draft and revision workflow materially slows the work. |
| 23 | Design and UI | Full RTL localization | A bilingual cohort reports recurring interface-language friction. Keep testing native filenames and mixed-direction content in relevant pilots. [Current Markdown and RTL support](../README.md#markdown-support-and-rtl) |
| 24 | Reliability and deployment | Multi-replica operation and high availability | Measured load or an agreed availability requirement exceeds the tested single-instance setup. |
| 25 | Product and agent workflows | Semantic search or public sharing | Customers repeatedly encounter a specific discovery or publishing problem that scoped text search and private review cannot address. |
| 26 | Reliability and deployment | Hosted edition | Qualified buyers repeatedly decline the supported self-hosted option because they lack an operator, and their data policy allows hosted deployment. |
| 27 | Product and Design | Custom document properties & reusable runbook templates (Deferred Pro candidate) | Multiple paying Business/pilot teams repeatedly ask for structured runbook metadata (owner, service, last-verified date) and reusable runbook templates. |

If a pilot fails because the customer’s repository must stay authoritative, bring forward a small integration trial on sample data. Keep two-way writes gated on explicit review of conflicts and access boundaries.

## Product characteristics to preserve

- **Portable source and history.** A successful content-changing save writes ordinary UTF-8 Markdown and an attributed Git revision. A rollback creates a new revision. Customers can keep and read their documents independently of the app. [Product brief](specs/product-brief.md#file-storage-and-web-editing)
- **Customer-controlled deployment and access.** Keep core editing and search runnable without external SaaS or a model API. Enforce current access on every web and MCP path. Document the separate data path of a connected model. [Deployment brief](specs/product-brief.md#deployment-and-operations)
- **Usable browser review.** Preserve raw Markdown, readable preview, visual editing where it preserves the source, accessible controls, and clear save, conflict, and restore states. [Markdown support](../README.md#markdown-support-and-rtl)

## Release stages

Each release has a defined scope and its own readiness checks.

| Release | Earliest stage | Who it is for | Safe scope & prerequisites |
| --- | --- | --- | --- |
| **`v0.1` · Discovery & Sample-Data Preview** | Completed (`T01`–`T09`) | Internal reviewers and prospective teams | Shows the browser and MCP workflow with sample data; labels `/prototype/review` as a sample-data prototype. |
| **`v0.2.0` · First Private Pilot Release** | Completed & tagged (`T11`) | Internal release candidate verification | Verified confidentiality, startup/write recovery, HTTPS + backup/restore, token scope, MCP draft edit, and Docker rehearsals. |
| **`v0.2.1` · Pilot-Ready Public Repo & Handoff Polish** | `T11a`–`T11c` complete | First 5 assisted draft-only pilot teams | Re-verifies Docker on the renamed `nocs` image, adds `LICENSE` + GitHub Actions CI, cuts browser diff review to 3 clicks, adds recent-agent-edits handoff cues, finishes live Docker competitor checks, and polishes `390×844` on-call mobile reading. |
| **`v0.3` · Protected Runbook Release** | 2+ `T12` Business commitments qualify the work and `T18` verifies `T13`–`T15` | Teams that need evidence-backed human approval before an agent’s change goes live | Ships atomic evidence-backed proposals, ACL-filtered source citations, stale/conflicting approval blocking, and full History lineage across browser and MCP. |
| **`v1.0` · Public Self-Hosted GA** | `T25` verifies readiness for the documented deployment profiles | Broader self-hosted market | Backed by cleared `Nocs` branding, verified OSS quickstart, consented customer case study, signed images, workload/concurrency limits, and any identity/audit/retention features advertised per profile. |
| **`v1.x+` · Demand-Driven Expansion** | **Selective P3** (**T26–T32**) | Customers with validated scale or workflow constraints | Pulled in individually only when recurring buyer demand triggers a P3 signal (Git sync, real-time co-editing, full RTL UI, HA/multi-replica, semantic search/public links, hosted edition, or runbook properties/templates). |

---

## Execution task list

Task IDs track execution. Existing IDs (`T01`–`T31`) are preserved; pre-pilot `v0.2.1` tasks are tracked as `T11a`–`T11c` and the deferred Pro templates/properties candidate as `T32`.

### P0 · Benchmark the workflow and prepare for private pilots *(Completed — `v0.2.0`)*

- [x] **T01 · `[Design / UI]` Close remaining UI polish from the redesign** *(Prep for `v0.1` / Rank 8)*
  - Replace leftover non-Notion hex values in `src/app/global-error.tsx` (`#4c42bc`, `#1c2130`, `#646e81`) with the active neutral/Notion palette.
  - Prevent `"Manage access"` label truncation in the 3-column effective-access summary cards in `src/components/access/access-panel.tsx`.
  - Align `src/app/page.tsx`, `src/app/w/[workspace]/not-found.tsx`, and `src/app/w/[workspace]/error.tsx` with the borderless top bar and `NocsMark`.
  - **Done when:** All fallback screens and the Access panel pass visual inspection in light/dark mode and narrow viewports with zero truncation or off-palette colors.

- [x] **T02 · `[Engineering / Security]` Fix restricted-search confidentiality & pagination (Rank 2 / A3)**
  - Refactor `src/server/search/query.ts` so effective `view` authorization is resolved **before** producing visible rankings, counts, cursors, and pagination boundaries (eliminate raw unfiltered FTS offsets, fixed 50-batch scan cutoffs, and corpus leaks from hidden rows).
  - Verify equivalent visible responses between hidden records and non-existent records across browser search, `/api/search`, direct document/folder routes, history, diffs, raw downloads, and MCP tools.
  - Add automated tests covering hidden-doc pagination boundaries, stale index entries, and live group/ACL membership changes.
  - **Done when:** Unauthorized callers receive identical results, counts, cursors, and error shapes whether hidden documents exist or not, across web and MCP.

- [x] **T03 · `[Engineering / Reliability]` Wire automatic startup reconciliation & FTS self-healing (Rank 3)**
  - Run `reconcileAll()` (or automatic empty/corrupt FTS detection + rebuild) automatically on server startup (`src/instrumentation.ts` or server bootstrap) so restarting with a cleared or stale index recovers without manual intervention.
  - Add crash-simulation tests interrupting writes between `.md` working tree, Git commit, SQLite metadata, and `write_intents`, verifying idempotent retries leave either one clean revision or the prior revision intact.
  - **Done when:** Restarting against a wiped FTS table automatically restores search, and simulated partial-write failures recover cleanly on retry and startup.

- [x] **T04 · `[Ops / Reliability]` Write and rehearse the write-recovery & reindex runbook (Rank 3)**
  - Document step-by-step operator procedures for inspecting pending `write_intents`, running `scripts/ops/reindex.ts`, checking SQLite integrity, and verifying Git/DB alignment.
  - Rehearse the procedure end-to-end against a broken test dataset and record exact commands and expected output.
  - **Done when:** An operator can follow the written runbook to rebuild search and recover from a simulated interrupted write without reading application source code.

- [x] **T05 · `[Ops / Packaging]` Package a versioned private Docker release with HTTPS & rollback (Rank 4)**
  - Produce a versioned container image build/release flow (`Dockerfile`, `docker-compose.yml`), add a production reverse-proxy HTTPS template (Caddy or Nginx), document restricted backup storage permissions, and write an upgrade + rollback procedure.
  - Add a clean-instance installation and backup/restore rehearsal test verifying `.md` files, Git history, users, groups, and ACLs match pre-backup state, recording measured RTO and RPO.
  - **Done when:** A second person can deploy from the guide, upgrade/rollback cleanly, and restore a full backup onto a fresh volume with recorded recovery metrics.

- [x] **T06 · `[Engineering / Org]` Enforce read-only-by-default agent credentials & predictable inheritance (Rank 5)**
  - Default new agent tokens to `read` scope in UI (`src/app/settings/tokens`) and API/scripts, requiring explicit opt-in and target folder selection for draft write access.
  - Add an explicit "Effective access for newly created files" explanation/preview in folder access views so operators can predict who can see an agent-created document before granting write access.
  - Verify immediate revocation and account/group offboarding on the very next web and MCP request via automated tests.
  - **Done when:** Operators can create a read-only-by-default agent, grant write access to one draft folder, predict and verify visibility for allowed/denied roles, and confirm instant revocation.

- [x] **T07 · `[Security / Docs]` Qualify one MCP client & model setup and document data paths (Rank 6)**
  - Select one concrete MCP client and model version, test an end-to-end in-scope draft edit against a private instance, and document exact data flow (workspace host, MCP connector, model provider, credential storage, and permitted document categories).
  - Create a one-page IT/security sign-off checklist for pilot customers.
  - Document the hybrid PQC TLS (`X25519MLKEM768`) verification procedure for long-lived sensitive documents (now positioned as an Enterprise security addendum in `T23` so small-team `v0.2` routine runbook pilots are not blocked by third-party LLM TLS stacks).
  - **Done when:** The named MCP client and version pass an end-to-end scoped draft edit and the data-flow and credential checklist is ready for customer IT.

- [x] **T08 · `[Engineering / Product]` Build sample-folder migration & clean Markdown export rehearsal (Rank 7)**
  - Provide a reproducible import script/workflow for bringing an existing Markdown folder into a workspace while checking filenames, UTF-8 encoding, and relative links, plus an export command that emits clean standalone `.md` files (and optional full backup archive).
  - Rehearse migrating a realistic sample runbook folder, opening the exported Markdown in an external editor, and verifying a full restore keeps Git history and ACLs intact.
  - **Done when:** A sample Markdown folder imports cleanly with verified links, exports as standalone readable Markdown, and round-trips through backup/restore without losing history or permissions.

- [x] **T09 · `[Design / UI]` Prototype evidence-backed proposed update review on sample data (Rank 8)**
  - Use the same sample runbook as T10. Show a routine link correction and a proposed change to an operational instruction. Show the agent, exact diff, source link or revision, assumptions, and what the reviewer should verify. Include a stale or conflicting source example.
  - Test browsing, editing, read-only, conflict, history, diff, restore, keyboard navigation, focus states, and narrow viewports (`390×844`) end-to-end.
  - **Done when:** A tester acting as document owner can inspect and restore a saved edit unaided and can explain why they would approve or decline the proposed operational change.

- [x] **T10 · `[GTM / Product]` Benchmark the private runbook workflow (Rank 1)**
  - Use public team examples and competitor docs to define the baseline. Use a sample Markdown folder with an internal link, a private sibling folder, a named agent, and a document owner who reviews in the browser. Run the same update in Nocs, a Git pull request workflow, and Wiki.js 3. Add Folio Wiki or Thousand if relevant to the specific deployment comparison.
  - Record the product version, setup steps and operator time, time and steps from ready workspace to unaided review, verification errors, support minutes, access outcomes, and time to undo the edit. Measure full installation recovery separately where comparable. Record where a tool needs extra configuration or where a capability is unavailable. Label prototype results separately from current product results.
  - **Done when:** The sample-data scorecard records the measured differences, any uncertain comparisons, and where each tool fits.

- [x] **T11 · `[Gate Check]` Verify technical readiness & tag `v0.2`**
  - Verify T02–T08 on a single release candidate using type checking, lint, build, server/UI/end-to-end tests, MCP smoke, A3 confidentiality checks, a production container restart with a cleared sample search index, and a Docker backup/restore rehearsal.
  - Tag **`v0.2.0`** as the **First Private Pilot Release** if the technical checks pass. Apply the separate customer-data gate before each pilot.

---

### Pre-P1 · Pilot-Ready Release Hygiene, CI & Reviewer Handoff *(Target: `v0.2.1` before `T12`)*

- [x] **T11a · `[Ops / Engineering / Legal]` Post-rename Docker re-verification, `LICENSE`, GitHub Actions CI, and `v0.2.1` tag (Rank 8.5)**
  - Re-run `./scripts/docker/docker-rehearse.sh` and the cleared-FTS container restart check on the renamed `nocs:0.2.1` image (`HEAD` is ahead of pre-rename `v0.2.0` tag).
  - Add a repository `LICENSE` file, review `"private"` in `package.json`, define the OSS-vs-commercial license boundary before building paid `v0.3` features, and perform early trademark/domain screening on **`Nocs`** (pulled forward from `T19` since the GitHub repo is already public).
  - Add `.github/workflows/ci.yml` running `typecheck`, `lint`, `test:all`, `verify:mcp`, and Docker build verification on PRs and pushes to `main`.
  - **Done when:** Green CI runs on GitHub, `LICENSE` and OSS/commercial boundaries are committed, `nocs:0.2.1` passes both live Docker rehearsals, and **`v0.2.1`** is tagged.

- [x] **T11b · `[Design / Product]` Ship 1-day pre-pilot browser review & agent-handoff polish (Rank 8.5)**
  - Default `src/app/w/[workspace]/d/[docId]/history/page.tsx` (`RevisionDetailTabs`) to `"changes"` whenever `revisions.length >= 2`, cutting browser diff inspection from 4 clicks to 3.
  - Replace leftover `#e7f3f8` / `#2383e2` badges in `history/page.tsx` and `src/app/prototype/review/proposal-review-prototype.tsx` with `DESIGN.md` palette tokens.
  - Add a lightweight **"Recent agent edits"** indicator/feed (quiet `"Updated by agent · Review diff"` banner + direct diff permalink, plus an optional outbound write webhook) so pilot reviewers spot async MCP edits within the 7-day activation target without hunting.
  - **Done when:** Browser diff inspection takes 3 clicks, zero off-palette blue badges remain, and a reviewer immediately sees and opens a newly saved agent edit via a direct diff link.

- [x] **T11c · `[GTM / Design]` Complete live Docker competitor runs & `390×844` on-call mobile reading pass (Rank 8.5)**
  - Run Wiki.js 3.0 and Folio Wiki containers locally against `docs/sample-runbooks/platform-runbooks/` (now that Docker Desktop is available) to replace documented-only timings in `docs/benchmarks/private-runbook-benchmark.md` with measured setup, click count, A3 restricted-search, and restore numbers before quoting them to pilots.
  - Polish `390×844` live-incident mobile reading (one-tap code-block copy, compact section jump, visible freshness timestamp) so Nocs works cleanly during outages, not just desktop review.
  - **Done when:** Benchmark scorecard includes live Docker numbers for Wiki.js 3 and Folio Wiki, and `390×844` reading view passes mobile usability checks with zero horizontal overflow.

---

### P1 · Prove that teams will repeat and pay *(Paid draft pilots on `v0.2.1`. Protected release on `v0.3` when validated.)*

- [ ] **T12 · `[GTM / Pilots]` Run founder-led outreach and 30–45 day assisted pilots (Rank 9)**
  - Execute a concrete pilot acquisition motion: 30 targeted founder-led outreaches to 10–50 person ops/support teams using Claude Code/MCP (with non-Git reviewers, mixed-sensitivity folders, and no Postgres/Redis DBA) plus a 2-minute demo and pilot CTA in `README.md`.
  - Keep `v0.2.1` IT sign-off lightweight (scope strictly to routine operational runbooks — no secrets, HR, or regulated PII; keep hybrid PQC TLS in the Enterprise addendum) and disqualify SSO/OAuth-mandatory prospects early.
  - When a team qualifies, record a recent runbook change, baseline review steps/time in its current tool, operator, document owner, and budget owner. Use one real workflow, one draft folder, one agent, and one human reviewer.
  - Log time to first browser review, draft to sign-off, second completed update cycle, support hours, setup fees (`US\$750`), and annual Business+Support commitments (`US\$1,200–\$2,400/yr`) separately. Explicitly test whether **evidence-backed verification** (`/prototype/review`) — not just basic approval — drives paid `v0.3` Business commitments.
  - **Pilot launch kit ready (`[ ]` remains open until external cohort results are logged):** [Qualification & IT Sign-Off](pilots/pilot-qualification-and-it-signoff.md) · [Outreach Playbook & Cohort Tracker](pilots/outreach-playbook-and-cohort-tracker.md) · [Cohort CSV](pilots/pilot-cohort-tracker.csv) · [Pilot Agreement & `v0.3` LOI](pilots/pilot-agreement-and-v03-loi.md).
  - **Done when:** Outcomes against the rollout gate are recorded for the first cohort, and at least **2 paid `v0.3` Business commitments/LOIs** validate building `T13–T15`.

- [x] **T13 · `[Engineering / Product]` Add ACL-filtered structured edit evidence metadata to proposals & revisions (Rank 10)**
  - Add a `proposal_citations` table storing internal references strictly as `(source_item_id, source_revision)` — never cached titles, paths, or excerpts — alongside external source URLs, reason, assumptions, and reviewer verification points.
  - Resolve and filter all internal citations through `effectiveView` at read time so ACL changes or revocations immediately redact unauthorized source titles, paths, and excerpts.
  - Detect and flag when a cited internal source document's `current_revision` has advanced since the proposal was created, and label unverified/inferred agent claims explicitly.
  - **Done when:** Reviewers trace material edits to authorized sources only, unauthorized users never learn about restricted cited docs, and stale-source and inferred-claim flags trigger automatically.

- [x] **T14 · `[Engineering / Product]` Implement proposal-only approval policies for protected files & folders (Rank 11)**
  - Build `T13 + T14 + T15` as one atomic `v0.3` slice (do not ship a bare diff queue without evidence verification).
  - Add opt-in folder/document protection (`require_approval`), a `proposals` table, and a dedicated `publishProposal()` path under `withKeyLock(workspaceId)` that re-checks `lastTouchRevision` and writes `Nocs-Proposal` and `Nocs-Approver` Git trailers on publication while keeping direct writes for draft folders.
  - Lock down the MCP contract upfront: explicitly decide and document whether protected `update_document` returns `{ status: "proposed", proposalId }` or introduces a dedicated `propose_update` tool so connected MCP clients do not break.
  - Route protected writes (including restores by non-approvers) across both browser and MCP into pending proposals tied to `baseRevision` without mutating the canonical `.md` file or search index until an independent authorized human approves.
  - **Done when:** Protected writes across web and MCP require independent human approval before canonical content or search updates, stale proposals require fresh review, and prior revisions remain restorable.

- [ ] **T15 · `[Design / UI]` Build the evidence-backed proposal review, conflict, and decision UX (Rank 12)**
  - Anchor diff hunks directly to cited sources/excerpts so reviewers verify claims in context (avoiding disconnected evidence sidebars).
  - Disable **Approve & publish** on both stale `baseRevision` AND unresolved `conflicting` sources or unconfirmed `Inferred · verify` claims (requiring explicit reviewer verification acknowledgment), while keeping **Decline** and **Request changes** available.
  - Keep decision controls accessible on `390×844` without scrolling past long diffs, add a focused review queue once pilot handoff volume grows, and show full lineage in History (proposal ID, agent, and approving human).
  - **Done when:** A reviewer verifies evidence in context, cannot accidentally publish stale or conflicting changes, uses all controls via keyboard and on `390×844`, and sees the full decision lineage in History.

- [ ] **T16 · `[Engineering / Org]` Enhance delegated folder policy, visual "View as" preview & reviewer assignment (Rank 13)**
  - Build a visual `"View as user/agent/group"` preview in the Access panel (using `DESIGN.md`'s plain-language Access voice) that previews the actual sidebar tree, hidden sibling folders, and new-file inheritance before saving rules.
  - Add explicit reviewer assignment per protected folder/document while preserving existing non-escalation and scope-boundary enforcement.
  - **Done when:** A delegated owner visually verifies who can see what before saving, assigns reviewers without admin help, and all out-of-scope or self-escalation attempts remain blocked.

- [ ] **T17 · `[Engineering / Product]` Add pilot-validated document management & guided import (Rank 14)**
  - Implement in the order pilots hit blockers: guided Markdown folder import with link & front-matter diagnostics, plus safe document/folder rename, move (with pre-move permission diff preview), and archive.
  - Resolve the `src/server/documents/git.ts` pre-rename path-coupling prerequisite: add historical path lookup (or a `document_revisions` index) so `lastTouchRevision`, `showFile`, `diffFile`, and `isRevisionInHistory` work seamlessly across renames/moves alongside atomic `git mv` + `items.path_key` updates.
  - **Done when:** Teams import and reorganize representative folders with stable document IDs, intact pre-rename Git diffs/restores, and pre-move ACL diff previews.

- [ ] **T18 · `[Gate Check]` Verify protected publication & tag `v0.3` when validated**
  - Verify `T13–T15` together with protected paths, authorized approval, stale revisions, conflicting/inferred evidence gating, ACL-filtered source visibility, publication, and restore across browser and MCP. Tag **`v0.3.0`** once this workflow is verified end-to-end.
  - Apply the broader-rollout gate to commercial expansion independently. Pull forward `T16` or `T17` when a team’s rollout depends on it.

---

### P2 · Expand where a buyer has a defined rollout need *(Target: `v1.0` Public Self-Hosted GA)*

- [ ] **T19 · `[GTM / Brand]` Publish verified self-hosting quickstart, plan comparison, and customer case study (Rank 15)**
  - Building on `T11a`'s `Nocs` trademark/domain clearance and public `LICENSE`, publish a clean self-hosting quickstart verified on a fresh host without a paid subscription, clear plan comparison docs, and one consented customer case study showing a repeated workflow and measured review-time gains.
  - **Done when:** Quickstart is verified on a fresh host, plan boundaries are documented clearly, and a paying customer expands to a second team or workflow.

- [ ] **T20 · `[Engineering / Security]` Implement attributable audit event log & restricted export (Rank 16)**
  - Extend `audit_events` (`src/server/db/migrations.ts`) with indexed `workspace_id`, `source`, `token_id`, and `revision` columns, and emit append-only audit events outside rolled-back `tx()` calls so rejected/failed attempts are also captured.
  - Record document views/downloads, writes, proposals, approvals, restores, ACL/policy changes, and token/auth events without document bodies or raw credentials; restrict JSONL/CSV query/export to authorized security/org admins.
  - **Done when:** A security owner exports events and reconstructs who accessed, proposed, approved, rejected, and published any selected revision.

- [ ] **T21 · `[Engineering / Org]` Integrate SSO & group-based provisioning/offboarding (Rank 17)**
  - Add OIDC/SAML sign-in and group-claim mapping for a named buyer's identity provider; add SCIM or scheduled sync if account volume requires automated deprovisioning.
  - Ensure IdP offboarding revokes active web sessions and personal tokens immediately on next request.
  - **Done when:** Join, role/group change, and departure are verified end-to-end against the buyer's identity provider.

- [ ] **T22 · `[Engineering / Security]` Support interactive MCP OAuth 2.1 for validated clients (Rank 18)**
  - Implement MCP OAuth 2.1 authorization alongside Bearer tokens, exposing `/.well-known/oauth-protected-resource` discovery metadata and enforcing identical workspace/folder ACLs, scopes, and live revocation checks inside `actorFromAuthInfo`.
  - **Done when:** The target MCP client discovers metadata, authenticates via OAuth 2.1, exercises scoped tools, and loses access immediately when disconnected or deprovisioned.

- [ ] **T23 · `[Engineering / Security]` Define retention/deletion semantics & Enterprise hybrid PQC TLS addendum (Rank 19)**
  - Specify and implement exact lifecycle behavior across working `.md` files, Git history, FTS index, exports, audit logs, and backups for archive vs. hard deletion.
  - Maintain the Enterprise security addendum for long-lived sensitive documents requiring verified TLS 1.3 with `X25519MLKEM768` (or another approved hybrid group) across browser, proxy, MCP client, and external model hops.
  - **Done when:** A customer tests archive, deletion, and restore to verify which copies remain and who can access them, and Enterprise IT has a repeatable hybrid-TLS verification procedure.

- [ ] **T24 · `[Ops / Reliability]` Benchmark workloads, bound single-process concurrency, harden supply chain & add alerts (Rank 20)**
  - Explicitly document single-process SQLite + `withKeyLock` limits in `docker-compose.yml` (one Node process per volume prior to `T29`) and benchmark realistic scale (hundreds/thousands of docs, search latency, concurrent agent writes, WAL checkpointing under load, and backup/restore duration).
  - Add signed Docker images, SBOM/dependency inventory, patching SLA, and health/backup/write-readiness alerts.
  - **Done when:** Single-replica limits are documented, operators receive actionable backup/readiness alerts, and published benchmarks + signed releases back the `v1.0.0` GA tag.

- [ ] **T25 · `[Gate Check]` Release `v1.0.0` Public Self-Hosted GA**
  - Complete support and deployment documentation, security, recovery, and upgrade checks for all advertised deployment profiles. Verify any identity, audit, or retention features those profiles require before tagging **`v1.0.0`**.
  - Verify fresh self-hosted Free installation from `github.com/danialshirali16/Nocs` under the committed open-source license.

---

### P3 · Build only when a recurring buyer need warrants it *(Target: `v1.x+`)*

- [ ] **T26 · `[Product / Engineering]` Direct Git repository integration (Rank 21)** — Start with read/one-way sync trial on sample data when buyers require an external repo as source of truth; gate two-way writes on conflict and ACL verification.
- [ ] **T27 · `[Design / Engineering]` Real-time co-editing (Rank 22)** — Build only if concurrent human/agent editing repeatedly bottlenecks the draft-and-revision workflow.
- [ ] **T28 · `[Design / Engineering]` Full RTL interface localization (Rank 23)** — Localize full UI chrome beyond current mixed-direction Markdown/RTL support when a bilingual cohort reports recurring UI-language friction.
- [ ] **T29 · `[Ops / Engineering]` Multi-replica operation & high availability (Rank 24)** — Replace in-process workspace mutex and local SQLite locking with shared coordination only when load or SLA exceeds single-instance limits.
- [ ] **T30 · `[Product / Engineering]` Semantic search or public sharing (Rank 25)** — Add only when scoped FTS and private review fail a recurring discovery or publishing job.
- [ ] **T31 · `[Ops / GTM]` Hosted edition (Rank 26)** — Build only if qualified buyers repeatedly decline supported self-hosting due to lack of an operator and allow vendor-hosted data.
- [ ] **T32 · `[Product / Design]` Custom document properties & reusable runbook templates (Rank 27 · Deferred Pro candidate)** — Add structured runbook front-matter properties (owner, service, last-verified date) and reusable templates only if paying pilot/Business teams repeatedly request them.
