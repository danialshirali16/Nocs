# MD Space Product Roadmap

**Proposed priorities · 8 December 2026**

## Product focus

**MD Space helps small platform and support teams maintain private Markdown runbooks on their own server.** A named agent works in a restricted folder. The document owner checks the exact change in the browser and can restore an earlier version. Start with one frequently updated runbook or SOP, one browser-based reviewer, and a team that can operate the installation. The likely champion owns the runbook. The operator controls the server and access rules. The team lead or engineering manager is the likely budget owner. These roles and the segment are hypotheses.

Use the sample runbook to show the workflow from setup through restore. Lead with the current capability of scoped agent edits, browser review, and recovery on the team’s server. The advantage to test is less work for the document owner while retaining file ownership and access boundaries. When docs must ship with code and all reviewers already use pull requests, Git is a strong fit. When mandatory approval, SSO, or live co-editing is a day-one requirement, qualify it explicitly against the current release.

## Plans and revenue model

Release **Free** as open source on GitHub. Teams can install and run it on their own infrastructure at no charge and without a member cap. The table shows starting prices to test for the planned paid capabilities. Pro and Business are billed in USD per self-hosted installation, with no per-member charge.

| Plan | Billed monthly | Billed annually | Best for | Included at release of the plan | Proposed call to action |
| --- | ---: | ---: | --- | --- | --- |
| **Free** | **$0** | **$0** | Teams that want to self-host | Private workspaces, Markdown editing and export, Git history and restore, groups, file and folder permissions, and scoped MCP access | Install from GitHub |
| **Pro** | **$5** | **$50** | Teams that want consistent runbooks | Everything in Free, plus custom document properties and reusable templates | Explore Pro |
| **Business** | **$15** | **$150** | Organizations that need to control how changes go live | Everything in Pro, plus source-backed proposals, required human approval for protected runbooks, custom roles, delegated administration, and audit exports | Request a Business pilot |
| **Enterprise** | By quote | By quote | Organizations with specific IT or hosting requirements | Everything in Business, plus LDAP or Active Directory integration, dedicated private managed deployment options, and contracted support and recovery | Discuss your deployment |

Test **Business at $15 per month** first. Its core offer is direct agent edits in drafts and human approval of the exact change before it goes live in a protected runbook. Quote onboarding, hands-on support and recovery, and managed hosting separately from the software subscription.

Databases and formulas are a later candidate. GAC needs a definition before it is assigned to a plan.

## What the research changed

- **Git and established wikis set the baseline.** GitLab has an agent-authored runbook change reviewed through its existing merge-request workflow. Thousand already combines Git-backed Markdown and folder access. Wiki.js 3 supports MCP suggestions and Folio Wiki offers review before an agent’s change is applied. Test whether MD Space’s named agent accounts, browser review, and single-service deployment make the whole job easier. [GitLab runbook change](https://gitlab.com/gitlab-com/runbooks/-/merge_requests/12286) · [Thousand on Product Hunt](https://www.producthunt.com/products/thousand) · [Wiki.js MCP](https://docs.js.wiki/dev/mcp) · [Folio Wiki review workflow](https://foliowiki.online/use-cases/#weekly-agent-reports) · [Agency workflow on X](https://x.com/dan__rosenthal/status/2106023180863221839)
- **Prove one authoritative copy and predictable permissions early.** People described copying between tools and ending up with stale copies. They also asked whether agent-created files start private or inherit access from their destination. Bring an existing Markdown folder to the pilot, agree where edits belong, and demonstrate who can see a newly created file. [Duplicated documents on X](https://x.com/itsscatto/status/2115707745802350942) · [Liminal discussion](https://www.producthunt.com/products/liminal-4)
- **Test whether the reviewer can verify a material change.** Plaid moved its internal Markdown docs out of Git after reporting stale guidance, poor search, and contribution friction. Its team described a workflow in development where people or agents propose changes and a human checks the evidence. Product Hunt discussions also distinguish verifiable link fixes from substantive instructions that need a proposal and a source. Use both cases in the prototype. [Plaid Engineering](https://engineering.plaid.com/rebuilding-trust-in-our-internal-documentation-3997154cd1f4) · [XWiki discussion](https://www.producthunt.com/p/xwiki/would-you-let-an-ai-agent-edit-your-company-s-knowledge-base) · [Composer discussion](https://www.producthunt.com/products/composer-3)
- **Price the support work and validate payment separately.** Dendron’s founder reported strong individual use and weak demand for paid team plans. Mem’s founder reported that multiple iterations failed to produce a sustainable business. Use public research to choose what to test. Record payment and repeat use only when actual teams reach those milestones. [Dendron founder retrospective](https://kevinslin.com/2024/04/11/ycw21-to-ycw24/) · [Mem founder statement](https://www.reddit.com/r/MemIt/comments/1xy4m3a/mem_is_shutting_down_on_january_15_2027/)

## Starting point

The original review counted **8 of 9 MVP acceptance criteria** as met and found a restricted-search gap despite the handoff’s nine passes. Since then, T02 corrected restricted-search ranking and pagination and passed updated server and browser checks. T03’s startup wiring and service-level recovery tests passed in an isolated snapshot. Verify the fresh release starts and restores correctly in Docker before clearing the customer-data gate. [Acceptance criteria](../product-brief.md#acceptance-criteria) · [Handoff](HANDOFF.md) · [Confidentiality tests](../tests/server/search.test.ts) · [Recovery tests](../tests/server/recovery.test.ts) · [Startup hook](../src/instrumentation.ts)

The current app supports named agent credentials, file and folder permissions, local Markdown, Git attribution, browser diff and restore, and rejection of stale writes. Authorized writes update the file immediately. Source-backed proposals and enforced approval for protected paths are planned in P1. There are no current customers or buyers. The competitor benchmark, willingness to pay, and repeat usage are still open questions. [Access and Git history](../README.md#access-model)

## Priorities and readiness checks

Ranks give the proposed order across categories. Start the sample-data benchmark and prototype alongside the security and recovery work. Release readiness, each buyer’s permission to use customer documents, and paid adoption have separate checks.

### P0 · Benchmark the workflow and prepare for private pilots

| Rank | Category | Feature or characteristic | Ready when |
| ---: | --- | --- | --- |
| 1 | Go-to-market and product | **Benchmark one private runbook update with sample data.** Compare MD Space with a Git pull request and Wiki.js 3 using the same files, roles, and edit. Compare any future prospect’s actual setup when known. | Record setup time, reviewer steps and time, whether the reviewer verifies the change unaided, access outcomes, and recovery time. Record unsupported controls and identify the situations where MD Space earns a trial. |
| 2 | Security and privacy | **Reverify restricted search and document access in the release build.** Check visible results, ranking, counts, pagination, direct access, history, diffs, and downloads against current permissions. | For an unauthorized identity, a hidden record and an absent record give equivalent visible responses across browser and MCP. Cover stale index data and changed memberships. |
| 3 | Reliability and deployment | **Rehearse write recovery and retries.** Verify what happens when a write stops between Markdown, Git, and metadata. Document and exercise recovery and reindex. | A retry leaves one consistent revision or preserves the previous revision. An operator can rebuild search and explain the recovery procedure using the tested runbook. |
| 4 | Reliability and deployment | **Package and restore a private installation.** Provide a versioned Docker release, HTTPS setup, restricted backup storage, an upgrade rollback, and an assigned operator. | A second person can install from the guide and restore files, Git history, groups, and permissions onto a clean instance. Record the recovery time and potential data loss with the pilot operator. |
| 5 | Organization and teams | **Prove what a named agent and each role can see.** Default agent credentials to read-only. Grant writes to one approved draft folder. Show what a new file inherits and what a direct rule changes. Assign a document owner, reviewer, and operator. | The operator can predict who can find or open an agent-created file, verify that with allowed and denied roles, and show that token revocation or offboarding is effective on the next relevant request. |
| 6 | Security and privacy | **Qualify one client and model setup.** Document where the workspace, connector, and model process document content. | The named client and version can make an in-scope draft edit. The customer’s IT owner accepts the credential setup, data path, and document categories before live use. |
| 7 | Product and agent workflows | **Prove one source of truth and a usable exit.** Rehearse migration and export with a representative sample folder. After the customer-data gate passes, bring over one existing Markdown folder with operator help. Verify filenames and relative links, name the canonical location, and switch the old copy to reference-only if moving the workflow. | The team can say where to edit, where the agent reads, and how to leave. A document owner opens the exported Markdown outside MD Space. The operator verifies that a full restore preserves history and access metadata. |
| 8 | Design and UI | **Make browser review usable without Git.** Demonstrate attributed history, diff, and restore on a real save using sample data. Separately prototype a protected update showing the agent, exact diff, source, and what the reviewer should verify. | A reviewer can inspect and undo a draft change unaided, distinguish a supported change from one with stale or conflicting evidence, and use the main controls by keyboard and on a narrow screen. |

**Gate for customer documents.** Pass the release candidate checks in T11. For each pilot, confirm a recurring workflow, a document owner, an operator, and a named reviewer. Get customer approval for the document categories and data path before importing content. Use one approved draft folder for direct agent writes. Keep teams that require pre-publication approval on sample data until enforced approval passes its release checks and the customer confirms the setup.

### P1 · Prove that teams will repeat and pay

| Rank | Category | Feature or characteristic | Ready when |
| ---: | --- | --- | --- |
| 9 | Go-to-market | **Run time-boxed assisted pilots when a team qualifies.** Use one real workflow, one draft folder, one agent, and a human reviewer. Aim for 30–45 days to observe two update cycles. Offer a supported single installation and compare setup and review work with the team’s prior workflow. | Record the quote outcome, first browser-reviewed edit, second real update cycle, support hours, and annual purchase decision separately. |
| 10 | Product and agent workflows | **Attach evidence to proposed edits.** Start manually in the pilot. Pair each material change with the source or revision used, the reason for the edit, and what the reviewer should verify. Keep source information subject to access rules. | A reviewer can trace an edit to the source they are authorized to see, identify an unsupported or inferred claim, and tell when the source has changed since the proposal. |
| 11 | Product and agent workflows | **Enforce approval on protected files and folders when validated.** Keep direct writes in drafts. Build the minimum approval flow when a qualified buyer ties a pilot to it and the same-task comparison shows a shortcoming in their current review process. Apply the policy across browser and MCP. | An independent, authorized human approves the exact proposed revision before the canonical file and search result change. Changes to the base revision require a fresh review. The previous revision remains restorable. |
| 12 | Design and UI | **Make the publication decision clear.** Show the exact diff, revisions, agent, sources, and approval state. Display stale source and stale revision warnings. Add a review queue, notifications, or more advanced evidence tools when pilots surface those needs. | A reviewer can verify the evidence, approve or decline the change, and see which proposal, agent, and reviewer produced the published revision. [Compendium discussion](https://www.producthunt.com/products/compendium-2) |
| 13 | Organization and teams | **Delegate folder policy and reviewer assignment.** Give document owners an effective-access preview and authority within an assigned folder when centralized setup slows pilots. | A delegated owner can manage one team’s scope. Attempts to grant outside that scope or increase their own access are rejected. The assigned reviewer can decide on a protected change. |
| 14 | Product and agent workflows | **Remove verified migration and document-management friction.** Add guided import, link and front-matter checks, or rename, move, and archive in the order pilots report blockers. Show permission changes before a move. | A team can migrate or reorganize a representative folder, keep its document identity and history, and verify links and access. If the buyer must keep a separate repository authoritative, validate that constraint before proposing an integration. |

**Pilot service pricing to test.** Quote US$750 for a bounded setup and recovery rehearsal, credited toward annual support if purchased. Test US$1,200 per year for basic support and US$2,400 per year for hands-on upgrades and recovery help. These are service pricing hypotheses. Record service purchases and subscription commitments separately.

**Gate for broader rollout.** Proposed targets for the first five started pilots are four completing a browser-reviewed edit within seven days, three completing two real update cycles, and two paying for or signing an annual support agreement. Count pilots from the agreed kickoff and track installation to first review, draft to sign-off, corrections, and support hours. Measure subscription conversion separately when a plan is offered. If teams return to their existing tools, record whether switching effort, review effort, access, operator availability, or price explains it. These measures govern expansion and can be evaluated on the supported draft-only release.

### P2 · Expand where a buyer has a defined rollout need

| Rank | Category | Feature or characteristic | Ready when |
| ---: | --- | --- | --- |
| 15 | Go-to-market | **Expand through a second team or workflow.** Offer supported onboarding and recovery. Choose and screen a public name before launch because a similar product already uses Folio Wiki. Publish a quickstart and a consented case study once a customer repeats the workflow. | A paying customer expands usage and support effort per installation is understood. Use the case study to test technical communities or integrator referrals. [Folio Wiki](https://foliowiki.online/) |
| 16 | Security and privacy | **Export attributable audit events.** Record document access, writes, approvals, policy changes, and credential events with actor, target, time, and revision as applicable. Restrict export access and keep document bodies and credentials out of event records. | A security owner can reconstruct who accessed, proposed, approved, and published a selected revision. |
| 17 | Organization and teams | **Integrate employee identity and offboarding.** Prioritize SSO and group mapping for a named buyer. Add automated provisioning when account volume warrants it. | The customer verifies join, role change, and departure with its identity provider. |
| 18 | Security and privacy | **Support interactive MCP OAuth for validated clients.** Apply the same resource permissions and revocation as the Bearer-token path. | The named client signs in through an approved provider, exercises the expected scopes, and loses access when disconnected or offboarded. |
| 19 | Security and privacy | **Define retention and deletion across copies.** Cover working files, Git history, search, exports, and backups. | A customer can demonstrate what archive, deletion, and restore do, which copies remain, and who can access them. |
| 20 | Reliability and deployment | **Publish supported workloads and operating commitments.** Measure realistic document volume, search latency, agent writes, and recovery times. Add backup and readiness alerts, signed images, dependency inventory, and a patching process. | The operator can detect a backup or write-readiness failure, and the buyer can see which workloads and recovery commitments the release supports. |

Move a P2 item forward when a named buyer makes it a deployment condition. Agree on the specific identity provider, client version, retention rule, or operating limit before committing delivery. For the public release, publish which deployment profiles MD Space supports and verify the corresponding access, recovery, upgrade, and operating commitments.

### P3 · Build when a recurring need warrants it

| Rank | Category | Opportunity | Signal to prioritize |
| ---: | --- | --- | --- |
| 21 | Product and agent workflows | Direct Git integration | Several buyers need their existing repository to stay authoritative. Test read or one-way sync first. Support two-way writes when conflict handling and repository access boundaries are verified. |
| 22 | Design and UI | Real-time co-editing | People and agents repeatedly need to edit the same document at the same time, and the draft and revision workflow materially slows the work. |
| 23 | Design and UI | Full RTL localization | A bilingual cohort reports recurring interface-language friction. Keep testing native filenames and mixed-direction content in relevant pilots. [Current Markdown and RTL support](../README.md#markdown-support-and-rtl) |
| 24 | Reliability and deployment | Multi-replica operation and high availability | Measured load or an agreed availability requirement exceeds the tested single-instance setup. |
| 25 | Product and agent workflows | Semantic search or public sharing | Customers repeatedly encounter a specific discovery or publishing problem that scoped text search and private review cannot address. |
| 26 | Reliability and deployment | Hosted edition | Qualified buyers repeatedly decline the supported self-hosted option because they lack an operator, and their data policy allows hosted deployment. |

If the pilot fails because the customer’s repository must stay authoritative, bring forward a small integration trial on sample data. Keep two-way writes gated on explicit review of conflicts and access boundaries.

## Product characteristics to preserve

- **Portable source and history.** A successful content-changing save writes ordinary UTF-8 Markdown and an attributed Git revision. A rollback creates a new revision. Customers can keep and read their documents independently of the app. [Product brief](../product-brief.md#file-storage-and-web-editing)
- **Customer-controlled deployment and access.** Keep core editing and search runnable without external SaaS or a model API. Enforce current access on every web and MCP path. Document the separate data path of a connected model. [Deployment brief](../product-brief.md#deployment-and-operations)
- **Usable browser review.** Preserve raw Markdown, readable preview, visual editing where it preserves the source, accessible controls, and clear save, conflict, and restore states. [Markdown support](../README.md#markdown-support-and-rtl)

## Release stages

Each release has a defined scope and its own readiness checks.

| Release | Earliest stage | Who it is for | Safe scope & prerequisites |
| --- | --- | --- | --- |
| **`v0.1` · Discovery & Sample-Data Preview** | Current product demo, with the T09 concept shown when ready | Internal reviewers and prospective teams | Show the current browser and MCP workflow with sample data. Label the protected-change concept as a prototype. |
| **`v0.2` · First Private Pilot Release** | T11 verifies the release candidate | Up to five assisted teams on single self-hosted installations | Supports paid, draft-only pilots once each team passes its customer-data checks. Verify confidentiality, startup and write recovery, HTTPS and backup/restore, token scope, and one MCP client/model path. |
| **`v0.3` · Protected Runbook Release** | Buyer demand qualifies the work and T18 verifies T13–T15 | Teams that need independent review before an agent’s change goes live | Adds evidence-backed proposals and enforced human approval for protected paths across browser and MCP. Eligible draft-only teams can purchase annual support on `v0.2`. |
| **`v1.0` · Public Self-Hosted GA** | T25 verifies readiness for the documented deployment profiles | Broader self-hosted market | Publish Free on GitHub under its open-source license. Include a screened public name, tested security and recovery, and supported workload and upgrade guidance. Verify identity and compliance features required by each advertised deployment profile. |
| **`v1.x+` · Demand-Driven Expansion** | **Selective P3** (**T26–T31**) | Customers with validated scale or workflow constraints | Pulled in individually only when recurring buyer demand triggers a P3 signal (Git sync, real-time co-editing, full RTL UI, HA/multi-replica, semantic search/public links, or hosted edition). |

---

## Execution task list

Task IDs track execution. Use the ranks above for prioritization and run the sample-data benchmark and prototype in parallel with release verification.

### P0 · Benchmark the workflow and prepare for private pilots *(Target: `v0.2` First Private Pilot Release)*

- [x] **T01 · `[Design / UI]` Close remaining UI polish from the redesign** *(Prep for `v0.1` / Rank 8)*
  - Replace leftover non-Notion hex values in `src/app/global-error.tsx` (`#4c42bc`, `#1c2130`, `#646e81`) with the active neutral/Notion palette.
  - Prevent `"Manage access"` label truncation in the 3-column effective-access summary cards in `src/components/access/access-panel.tsx`.
  - Align `src/app/page.tsx`, `src/app/w/[workspace]/not-found.tsx`, and `src/app/w/[workspace]/error.tsx` with the borderless top bar and `FolioMark`.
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
  - Document step-by-step operator procedures for inspecting pending `write_intents`, running `scripts/reindex.ts`, checking SQLite integrity, and verifying Git/DB alignment.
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
  - Before approving documents that will remain sensitive for years, run the pilot workflow with the supported browser and MCP client on the deployed hostname. Record the client versions, TLS termination points, and negotiated key exchange for each external connection carrying those documents, including any connector-to-model connection. Repeat the check when the client, proxy, or provider path changes.
  - **Done when** the named MCP client and version pass an end-to-end scoped draft edit and the data-flow and credential checklist is ready for customer IT. Approve long-lived sensitive documents only after every required connection verifies TLS 1.3 with `X25519MLKEM768` or another approved hybrid group. If a required connection falls back to classical key exchange or cannot be verified, keep that workflow on sample data until the path passes.

- [x] **T08 · `[Engineering / Product]` Build sample-folder migration & clean Markdown export rehearsal (Rank 7)**
  - Provide a reproducible import script/workflow for bringing an existing Markdown folder into a workspace while checking filenames, UTF-8 encoding, and relative links, plus an export command that emits clean standalone `.md` files (and optional full backup archive).
  - Rehearse migrating a realistic sample runbook folder, opening the exported Markdown in an external editor, and verifying a full restore keeps Git history and ACLs intact.
  - **Done when:** A sample Markdown folder imports cleanly with verified links, exports as standalone readable Markdown, and round-trips through backup/restore without losing history or permissions.

- [x] **T09 · `[Design / UI]` Prototype evidence-backed proposed update review on sample data (Rank 8)**
  - Use the same sample runbook as T10. Show a routine link correction and a proposed change to an operational instruction. Show the agent, exact diff, source link or revision, assumptions, and what the reviewer should verify. Include a stale or conflicting source example.
  - Test browsing, editing, read-only, conflict, history, diff, restore, keyboard navigation, focus states, and narrow viewports (`390×844`) end-to-end.
  - **Done when** a tester acting as document owner can inspect and restore a saved edit unaided and can explain why they would approve or decline the proposed operational change.

- [x] **T10 · `[GTM / Product]` Benchmark the private runbook workflow (Rank 1)**
  - Use public team examples and competitor docs to define the baseline. Use a sample Markdown folder with an internal link, a private sibling folder, a named agent, and a document owner who reviews in the browser. Run the same update in MD Space, a Git pull request workflow, and Wiki.js 3. Add Folio Wiki or Thousand if relevant to the specific deployment comparison.
  - Record the product version, setup steps and operator time, time and steps from ready workspace to unaided review, verification errors, support minutes, access outcomes, and time to undo the edit. Measure full installation recovery separately where comparable. Record where a tool needs extra configuration or where a capability is unavailable. Label prototype results separately from current product results.
  - **Done when** the sample-data scorecard records the measured differences, any uncertain comparisons, and where each tool fits. Look for an easier review or setup with equivalent access and review outcomes. If the alternatives already serve the workflow well, narrow the target or revisit the proposed advantage before broadening scope.

- [x] **T11 · `[Gate Check]` Verify technical readiness & tag `v0.2`**
  - Verify T02–T08 on a single release candidate using type checking, lint, build, server/UI/end-to-end tests, MCP smoke, A3 confidentiality checks, a production container restart with a cleared sample search index, and a Docker backup/restore rehearsal.
  - Tag **`v0.2.0`** as the **First Private Pilot Release** if the technical checks pass. Apply the separate customer-data gate before each pilot.

---

### P1 · Prove that teams will repeat and pay *(Paid draft pilots on `v0.2`. Protected release on `v0.3` when validated.)*

- [ ] **T12 · `[GTM / Pilots]` Qualify and run 30–45 day assisted pilots (Rank 9)**
  - When a team participates, record a recent runbook change, review steps and time in its current tool, operator, document owner, and an authorized budget owner. Confirm the customer-data gate and agree on scope and pricing before kickoff. Use one real workflow, one draft folder, one agent, and one human reviewer.
  - Log time to first browser review and from draft to sign-off, the second completed update cycle, support hours, pilot fees, and whether the customer pays for or signs annual support. Record which prospects require pre-publication approval and whether they commit to piloting if it is available.
  - Test the Business offer first. Record whether protected approval drives a subscription commitment and track that outcome separately from setup and support fees.
  - **Done when** outcomes against the broader-rollout gate are recorded for the first cohort and the next investment decision reflects both paid adoption and the work required to support it.

- [ ] **T13 · `[Engineering / Product]` Add structured edit evidence metadata to proposals & revisions (Rank 10)**
  - Test sources, reasons, and verification notes manually with T09/T12. Once protected approval is validated, let proposals optionally carry a source link or internal document revision, a reason, assumptions, and the points a reviewer should verify.
  - Enforce ACL filtering on internal source references so unauthorized viewers never see restricted source titles, paths, or excerpts.
  - Detect and flag when a cited internal source document has changed since the proposal was created.
  - **Done when:** Reviewers can trace material edits to authorized sources, spot unsupported claims, and see stale-source warnings.

- [ ] **T14 · `[Engineering / Product]` Implement proposal-only approval policies for protected files & folders (Rank 11)**
  - Add an opt-in folder/document protection mode (`require_approval`) while keeping direct writes for draft folders.
  - Route agent (and optionally non-approver) writes on protected paths into a pending proposal tied to `baseRevision` without mutating the canonical `.md` file or search index until an independent authorized human approves.
  - Let an administrator configure an authorized reviewer for the first protected workflow. Delegate that setup later in T16 if needed.
  - Apply the policy consistently to browser and MCP write paths, including restore when available to a non-approver. Require a fresh review if `baseRevision` advances and keep the prior revision restorable.
  - **Done when:** Protected writes across web and MCP require independent human approval before canonical content or search updates, and stale proposals require fresh review.

- [ ] **T15 · `[Design / UI]` Build the proposal review, conflict, and decision UX (Rank 12)**
  - Show a diff, the exact base and latest revisions, agent identity, attached evidence, and stale source or stale revision warnings.
  - Add a focused review queue and lightweight pending-review indicators/notifications once handoff volume becomes a bottleneck in pilots.
  - Display full lineage in History (which proposal, agent, and approving human produced the published revision).
  - **Done when** the reviewer can approve or decline the exact proposed change, explain what changed or went stale, and see the publication decision in History.

- [ ] **T16 · `[Engineering / Org]` Enhance delegated folder policy & reviewer assignment (Rank 13)**
  - Add an effective-access preview ("View as user/agent/group") in the Access panel so delegated folder owners can verify scope impact before saving.
  - Add explicit reviewer assignment per protected folder/document while preserving existing non-escalation and scope-boundary enforcement.
  - **Done when:** A delegated owner can manage their team's folder rules and assign reviewers without admin help, and all out-of-scope or self-escalation attempts remain blocked.

- [ ] **T17 · `[Engineering / Product]` Add pilot-validated document management & guided import (Rank 14)**
  - Implement in the order pilots hit blockers: guided Markdown folder import with link & front-matter diagnostics, plus safe document/folder rename, move (with pre-move permission diff preview), and archive.
  - Preserve stable document IDs, Git history, and ACL consistency across renames and moves.
  - **Done when:** Teams can import and reorganize a representative folder while keeping identity/history intact and previewing exact access changes before any move.

- [ ] **T18 · `[Gate Check]` Verify protected publication & tag `v0.3` when validated**
  - Verify T13–T15 together with protected paths, authorized approval, stale revisions, source visibility, publication, and restore across browser and MCP. Tag **`v0.3.0`** once this workflow is verified end-to-end.
  - Apply the broader-rollout gate to commercial expansion independently. Pull forward T16 or T17 when a team’s rollout depends on it.

---

### P2 · Expand where a buyer has a defined rollout need *(Target: `v1.0` Public Self-Hosted GA)*

- [ ] **T19 · `[GTM / Brand]` Screen and finalize public product name, quickstart, and case study (Rank 15)**
  - Select and trademark/domain-screen a distinct public name to avoid overlap with `Folio Wiki`.
  - Publish a clean self-hosting quickstart and one consented customer case study showing a repeated workflow and measured review-time gains.
  - Prepare the public GitHub repository and open-source license for Free. Verify installation without a paid subscription and document the plan comparison.
  - **Done when:** Public branding is cleared, quickstart is verified on a fresh host, and a customer expands to a second team or workflow.

- [ ] **T20 · `[Engineering / Security]` Implement attributable audit event log & restricted export (Rank 16)**
  - Record append-only audit events for document views/downloads, writes, proposals, approvals, restores, ACL/policy changes, and token/auth events (actor, actor type, source, target ID, timestamp, revision).
  - Exclude document bodies and raw credentials from audit records; restrict query/export to authorized security/org admins (JSONL/CSV export).
  - **Done when:** A security owner can export events and reconstruct who accessed, proposed, approved, and published any selected revision.

- [ ] **T21 · `[Engineering / Org]` Integrate SSO & group-based provisioning/offboarding (Rank 17)**
  - Add OIDC/SAML sign-in and group-claim mapping for a named buyer's identity provider; add SCIM or scheduled sync if account volume requires automated deprovisioning.
  - Ensure IdP offboarding revokes active web sessions and personal tokens immediately on next request.
  - **Done when:** Join, role/group change, and departure are verified end-to-end against the buyer's identity provider.

- [ ] **T22 · `[Engineering / Security]` Support interactive MCP OAuth 2.1 for validated clients (Rank 18)**
  - Implement MCP OAuth authorization flow alongside Bearer tokens, enforcing identical workspace/folder ACLs, scopes, and immediate revocation on disconnect or offboarding.
  - **Done when:** The target MCP client authenticates via OAuth, exercises scoped tools, and loses access immediately when disconnected or deprovisioned.

- [ ] **T23 · `[Engineering / Security]` Define and implement retention, archive, and deletion semantics (Rank 19)**
  - Specify and implement exact lifecycle behavior across working `.md` files, Git history, FTS index, exports, audit logs, and backups for archive vs. hard deletion.
  - **Done when:** A customer can test archive, deletion, and restore and verify exactly which copies remain and who can access them.

- [ ] **T24 · `[Ops / Reliability]` Benchmark workloads, harden supply chain, and add operational alerts (Rank 20)**
  - Benchmark realistic scale (hundreds/thousands of docs, search latency, concurrent agent writes, backup/restore duration) and publish supported workload limits and RTO/RPO commitments.
  - Add signed Docker images, SBOM/dependency inventory, patching SLA, and health/backup/write-readiness alerts.
  - **Done when:** Operators receive actionable alerts on backup or write-readiness failures, and published benchmarks + signed releases back the `v1.0.0` GA tag.

- [ ] **T25 · `[Gate Check]` Release `v1.0.0` Public Self-Hosted GA**
  - Complete the public name, support and deployment documentation, and security, recovery, and upgrade checks for the advertised deployment profiles. Verify any identity, audit, or retention features those profiles require before tagging **`v1.0.0`**.
  - Publish the Free edition on GitHub with its open-source license and verified installation instructions.

---

### P3 · Build only when a recurring buyer need warrants it *(Target: `v1.x+`)*

- [ ] **T26 · `[Product / Engineering]` Direct Git repository integration (Rank 21)** — Start with read/one-way sync trial on sample data when buyers require an external repo as source of truth; gate two-way writes on conflict and ACL verification.
- [ ] **T27 · `[Design / Engineering]` Real-time co-editing (Rank 22)** — Build only if concurrent human/agent editing repeatedly bottlenecks the draft-and-revision workflow.
- [ ] **T28 · `[Design / Engineering]` Full RTL interface localization (Rank 23)** — Localize full UI chrome beyond current mixed-direction Markdown/RTL support when a bilingual cohort reports recurring UI-language friction.
- [ ] **T29 · `[Ops / Engineering]` Multi-replica operation & high availability (Rank 24)** — Replace in-process workspace mutex and local SQLite locking with shared coordination only when load or SLA exceeds single-instance limits.
- [ ] **T30 · `[Product / Engineering]` Semantic search or public sharing (Rank 25)** — Add only when scoped FTS and private review fail a recurring discovery or publishing job.
- [ ] **T31 · `[Ops / GTM]` Hosted edition (Rank 26)** — Build only if qualified buyers repeatedly decline supported self-hosting due to lack of an operator and allow vendor-hosted data.
