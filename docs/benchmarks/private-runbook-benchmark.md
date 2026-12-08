# Private Runbook Workflow Benchmark (T10 · Rank 1)

**Date:** 8 December 2026  
**Benchmark Harness:** `pnpm benchmark:runbook` (`scripts/benchmark-runbook-workflow.ts`)  
**Machine-Readable Evidence:** [`docs/handoff-evidence/t10-benchmark.json`](../handoff-evidence/t10-benchmark.json)  
**Sample Dataset:** [`docs/sample-runbooks/platform-runbooks/`](../sample-runbooks/platform-runbooks/) (`README.md`, `oncall-triage.md`, `database-failover.md`, `incident-escalation.md` — 4 UTF-8 Markdown files containing 10 valid relative internal links)

---

## 1. Test Scenario & Baselines

This benchmark evaluates one concrete private runbook workflow across five setups using the same files, roles, and edit:

- **Files:** `Platform Runbooks` folder containing relative internal links (e.g., `[Database Failover](./database-failover.md)` inside `oncall-triage.md`) alongside a **private sibling folder** (`Executive Incident Comp/comp-policy.md` containing canary token `CONFIDENTIAL-CANARY-9941`).
- **Roles:**
  - **Operator** — installs the system, imports the runbook folder, configures folder isolation, and issues agent credentials.
  - **Named AI Agent** (`Runbook Triage Agent`) — starts read-only, then receives scoped write permission strictly for `Platform Runbooks` (never the private sibling folder or unrelated folders).
  - **Document Owner / Browser Reviewer** (`Mei Chen`) — reviews the agent's edit in the browser without Git CLI tools, verifies authorship and exact diff, and undoes the edit cleanly.
- **Edit:** Update the Service Health Dashboard URL in `oncall-triage.md` from `https://status.internal/dashboard` to `https://status.internal/oncall-v2`.
- **Public baselines referenced:**
  - **Git pull request / merge request workflow** — modeled on real engineering runbook workflows such as [GitLab's `runbooks` merge requests](https://gitlab.com/gitlab-com/runbooks/-/merge_requests/12286) and [Plaid Engineering's internal documentation retrospective](https://engineering.plaid.com/rebuilding-trust-in-our-internal-documentation-3997154cd1f4) (which highlighted stale guidance, poor search, and contribution friction in Git-only docs).
  - **Wiki.js 3.0** — stable release (1 November 2026), [docs.js.wiki](https://docs.js.wiki/dev/mcp), built-in MCP server (disabled by default), PostgreSQL 17/18 + optional Git storage sync, `suggest_edit` / `review:pages` rules.
  - **Folio Wiki** — open-source MIT self-hosted workspace ([foliowiki.online](https://foliowiki.online/), `github.com/evergreen-it-dev/folio`), Git-first Markdown + PostgreSQL + Redis, built-in MCP server, **"On Review"** agent edit queue.
  - **Thousand** — Git-backed Markdown docs for humans and agents with folder-level access control and scoped agent tokens ([Product Hunt](https://www.producthunt.com/products/thousand)).

> **Measurement integrity note:** MD Space (`v0.2.0`) and local Git mechanics (`git 2.54.0`) were **measured live** by `pnpm benchmark:runbook` on this host (`Node v26.14.0`, macOS arm64). Because the local Docker daemon was not running on this machine during T10 (`dockerDaemonAvailableLocally: false`), Wiki.js 3.0, Folio Wiki, and GitHub/GitLab web forge UI timings are **documented baselines from official documentation**, not fabricated runtime numbers. Human wall-clock review minutes and pilot support minutes remain **open hypotheses to measure with real teams in T12**.

---

## 2. Master Sample-Data Scorecard

### 2A. Shipping Product Comparison (`Current Capabilities Only`)

| Metric | **MD Space (`v0.2.0`)** *(Measured live)* | **Git PR Workflow (`git 2.54.0` + GitHub/GitLab)** *(Local Git measured; forge UI documented)* | **Wiki.js `3.0`** *(Documented baseline; Docker pending)* | **Folio Wiki (MIT)** *(Documented baseline; Docker pending)* | **Thousand** *(Documented baseline)* |
| --- | --- | --- | --- | --- | --- |
| **Measurement basis** | Live isolated prod server + MCP client + Playwright browser | Live local Git CLI + documented GitHub/GitLab web UI | Official docs (`docs.js.wiki`, v3.0 Nov 2026) | Official docs & repo (`foliowiki.online`) | Public product listing (Product Hunt) |
| **Infrastructure footprint** | **1 service** (Node.js + SQLite + local `.md`/Git on one volume) | Hosted SaaS forge **or** self-hosted GitLab/Gitea + runner | **2+ services** (Node.js + PostgreSQL 17/18 + optional Git remote) | **3 services** (Fastify/React + PostgreSQL + Redis + Git) | Hosted / managed service (not single-container self-hosted) |
| **Authoritative body storage** | Ordinary UTF-8 `.md` files + local Git repo | Ordinary UTF-8 `.md` files in Git repo | **PostgreSQL database** (Git Storage is an async sync target) | Ordinary UTF-8 `.md` files in Git repo | Git-backed Markdown repositories |
| **Setup steps (operator)** | **6 steps** (start container, create workspace/admin, `import:folder` 4 docs / 10 links, restrict private sibling folder, create agent, mint scoped token) | **9+ steps** when private sibling exists (**must split into 2 repos**, configure `.github/CODEOWNERS`, branch protection ×2, team grants, fine-grained PAT/deploy key, MCP/Git connector) | **~8–10 steps** (provision Postgres 17/18 + Wiki.js 3, run setup wizard, import pages, configure group page rules Allow/Deny, enable MCP server, issue user PAT, configure optional Git sync) | **~7–9 steps** (provision Postgres + Redis + Folio Wiki via Compose, create space, import Markdown, configure page permissions, enable "On Review" queue, configure MCP OAuth/PAT) | **~4–6 steps** (connect Git repo, configure folder-level access rules, issue folder-scoped agent token) |
| **Setup time (automated / operator estimate)** | **2.57 s automated** (`seed` 923 ms, `import:folder` 592 ms, boot 665 ms); ~10–15 min human first-time install *(estimate, validate in T11/T12)* | **0.20 s local Git ops**; ~15–25 min human forge setup for split repos + CODEOWNERS + branch protection + agent auth *(estimate)* | ~20–35 min human install (Postgres 17/18 + Wiki.js 3 + MCP enablement + Git sync) *(uncertain; unmeasured locally)* | ~15–25 min human install (Postgres + Redis + Compose + review queue + MCP) *(uncertain; unmeasured locally)* | ~5–10 min SaaS onboarding *(uncertain; excludes self-hosting)* |
| **Ready workspace → exact diff inspection** | **4 clicks** (`Platform Runbooks` → `On-Call Triage Runbook` → `History` → `Changes`); **518 ms** automated Playwright | **6 forge UI clicks** (open PR → `Files changed` → inspect diff → `Review changes` → `Approve` → `Merge`); **100 ms** local `git diff` + merge | **~3–5 clicks** (open Suggestions / Review queue or Page History → diff) *(unmeasured locally)* | **~3–4 clicks** (open **"On Review"** queue → inspect line diff → Approve/Reject) *(unmeasured locally)* | Browser/Git PR review *(exact click count unverified publicly)* |
| **Unaided browser verification by non-Git owner** | **Yes (measured):** shows `Runbook Triage Agent`, `via MCP`, exact `-`/`+` lines, and working internal link (`./database-failover.md`) without Git concepts | **Partial / Friction:** non-Git owners frequently stumble on branches, merge conflicts, stale forks, and CODEOWNERS checks *(Plaid & GTM baseline)* | **Yes (documented):** browser History/Diff and Suggestion review UI require no Git CLI | **Yes (documented):** Notion-like UI + "On Review" diff queue requires no Git CLI | **Partial / Unverified:** aimed at Git-backed docs + agents; non-Git reviewer UX unmeasured |
| **Pre-publication approval gate (shipping today)** | **Not in `v0.2.0` (direct draft writes only; post-save review & restore).** Planned for Business / `v0.3` (see Section 3 prototype). | **Yes (native):** PR + protected `main` + CODEOWNERS blocks publish until human approves | **Yes (native):** `suggest_edit` MCP fallback + `review:pages` approval queue | **Yes (native):** space **"On Review"** queue holds agent edits for human approval | **Via Git PR / review workflow** *(exact enforcement unverified)* |
| **Private sibling folder confidentiality** | **Verified PASS (A3):** hidden from agent MCP search, MCP direct read (`404` = absent), reviewer nav, reviewer search, and reviewer direct URL (`404` = absent) | **FAILS in 1 repo (proven live):** `git clone` leaked `CONFIDENTIAL-CANARY-9941`. **Requires splitting into separate repos** (breaks simple relative links across siblings). | **Supported via group page rules** (`read:pages` Allow/Deny by path), but hidden-vs-absent search/count equivalence under stale indexes is **unverified locally** | **Supported via page-level inherited permissions**, but hidden-vs-absent search/count equivalence is **unverified locally** | **Core feature (documented):** folder-level access control on Git-backed Markdown; A3 equivalence **unverified** |
| **Agent credential safety** | **Verified PASS:** read-only default blocked write; explicit opt-in write scoped to `Platform Runbooks` only; out-of-scope write (`Handbook`) rejected `403`; stale `baseRevision` rejected `409`; revocation blocked next request | Requires manual fine-grained PAT / GitHub App / deploy key scoping per repository; no built-in folder-only write token in standard Git | PATs inherit user account permissions + narrow scopes; MCP server is disabled by default; requires manual group/path rule discipline | OAuth 2.1 or PATs across 50+ MCP tools; requires verifying per-folder write scoping | Folder-scoped agent tokens *(exact revocation timing unverified)* |
| **Undo / rollback time & steps** | **2 clicks** (`Restore` → `Restore as new revision`); **513 ms** automated Playwright; creates attributed non-destructive restore commit | **5 forge UI steps** (`Revert` button → creates Revert PR → open → approve if protected → merge); **49 ms** local `git revert` | **~2–3 clicks** in browser Page History → Revert *(unmeasured locally)* | **~2–3 clicks** in browser Git History → Revert *(unmeasured locally)* | Git revert / history *(unmeasured)* |
| **Verification errors observed** | **0** content/ACL errors. *UX finding during harness run:* opening `/history` defaults to `Preview` tab unless `?revision=` is passed, adding 1 extra click (`Changes` tab) to see the diff. | **1 architectural failure** in single-repo mode (private sibling leaked on clone); **0** diff/revert errors after split-repo workaround. | N/A (not executed locally) | N/A (not executed locally) | N/A (not executed locally) |
| **Observed support minutes** | **Open — 0 external pilots run yet** (track per installation in T12) | **Open — compare against prospect's current team baseline in T12** | **Open** (extra ops surface: Postgres 17/18 upgrades + Git sync drift) | **Open** (extra ops surface: Postgres + Redis + Git) | Vendor-managed (SaaS) |

---

## 3. Separately Labeled Prototype Results (`T09` · Planned for Business / `v0.3`)

> **Important boundary:** Results in this section are from the **in-memory sample-data prototype** at `/prototype/review` (`T09`). They are **not** shipping enforcement in `v0.2.0` and must always be presented separately from current `v0.2.0` behavior.

| Capability Tested in `/prototype/review` | Automated Harness Result | What It Tests Beyond Generic Diff Queues (Wiki.js 3 / Folio Wiki / Git PR) |
| --- | --- | --- |
| Clear prototype labeling (`Sample-data prototype`) | **PASS** (`clearlyLabeledAsPrototype: true`) | Prevents confusing simulated approval with `v0.2.0` draft-only writes |
| Routine link fix (`PR-01`, `oncall-triage.md`) | **PASS** (134 ms total prototype check across PR-01/02/03) | Current source badges + fast approval with simulated `Proposed by Agent · Approved by Reviewer` History lineage |
| Substantive operational change (`PR-02`, `database-failover.md`) | **PASS** (`flagsUnverifiedOperationalClaim: true`) | Explicitly separates verified source facts from **inferred / unverified claims** (`Inferred · verify`) and gives the reviewer a verification checklist |
| Stale base revision + conflicting evidence (`PR-03`, `incident-escalation.md`) | **PASS** (`blocksApproveOnStaleConflictingProposal: true`) | Disables **Approve & publish** when the underlying runbook advanced or a cited source conflicts, while keeping **Decline** / **Request changes** available |

**Why this separation matters:** Wiki.js 3.0 (`suggest_edit`) and Folio Wiki (`On Review`) already ship basic pre-publication diff queues today. If MD Space builds `v0.3` (`T13–T15`) as *just another line-diff approval queue*, it will only reach feature parity. The differentiated hypothesis to test in `T12` pilots is whether **evidence-backed, ACL-filtered source citations + stale-source & inferred-claim verification** measurably reduce reviewer verification errors on operational runbooks.

---

## 4. Full Installation Recovery Comparison (Measured Separately)

| System | What Is Backed Up | Measured / Documented Recovery | What Survives vs. What Is Missing |
| --- | --- | --- | --- |
| **MD Space (`v0.2.0`)** *(Measured live)* | Single `pnpm backup` directory (`0700`/`0600`): `mdspace.db` (users, groups, ACLs, tokens, metadata) + all workspace `.md` files & Git repos + `manifest.json` | **Backup:** `269 ms`<br>**Clean-instance restore + `pnpm diagnose` RTO:** **`965 ms`**<br>**RPO:** `0` (stopped snapshot) | **100% parity verified:** 11 docs, 13 Git commits, 3 groups, 15 ACL entries, 11 FTS rows, `diagnoseHealthy: true`. Standalone Markdown export (`pnpm export:markdown`) also verified openable outside MD Space in T08. |
| **Git PR Workflow (`git 2.54.0`)** *(Measured local Git)* | `git clone --mirror` of `runbooks-origin.git` | **Backup:** `26 ms`<br>**Restore:** `43 ms`<br>**HEAD parity:** verified | **Content & commits survive**, but **forge metadata is MISSING (`includesForgePermissionsAndBranchRules: false`)**: teams, repo ACLs, branch protection rules, open PR discussions, and PATs require separate forge backup or Terraform/IaC. |
| **Wiki.js `3.0`** *(Documented)* | PostgreSQL dump (`pg_dump`) **plus** Git Storage remote | Two-stage restore: provision Postgres 17/18 + `pg_restore`, restart Wiki.js, re-attach Git target & pull if DB dump lagged *(unmeasured locally)* | Database holds users/groups/ACLs/pages; Git holds synced Markdown only. Requires coordinating two state stores and verifying no sync conflict after restore. |
| **Folio Wiki (MIT)** *(Documented)* | PostgreSQL dump + Git repos + Redis (ephemeral/cache/queues) | Provision Postgres + Redis + app, restore Postgres + Git volume *(unmeasured locally)* | Plain Markdown/Git survives cleanly; permissions, review state, and SSO config live in PostgreSQL and must stay consistent with Git repo state. |

---

## 5. Unsupported Controls & Extra-Configuration Gaps

| Control / Requirement | MD Space (`v0.2.0`) | Git PR Workflow | Wiki.js `3.0` | Folio Wiki |
| --- | --- | --- | --- | --- |
| **Pre-publication approval on protected paths** | **Unsupported in `v0.2.0`** (draft folder direct writes only; planned `v0.3`) | Supported natively (branch protection + CODEOWNERS) | Supported natively (`suggest_edit` + `review:pages`) | Supported natively ("On Review" queue) |
| **Folder-level read confidentiality inside one workspace/repo** | **Supported & A3-verified** | **Unsupported in 1 repo** (requires repo-per-boundary split) | Supported via path page rules (A3 search leak equivalence unverified) | Supported via page ACLs (A3 search leak equivalence unverified) |
| **Zero external database / cache operations** | **Supported** (single container, SQLite + local Git) | Hosted SaaS or heavy self-hosted forge (GitLab/Gitea) | **Unsupported** (requires PostgreSQL 17/18) | **Unsupported** (requires PostgreSQL + Redis) |
| **SSO (OIDC/SAML) & SCIM provisioning** | **Unsupported in `v0.2.0`** (planned P2 / T21) | Supported (paid/enterprise tiers on GitHub/GitLab) | Supported natively | Supported natively |
| **Interactive MCP OAuth 2.1** | **Unsupported in `v0.2.0`** (Bearer tokens only; planned P2 / T22) | Depends on external MCP server | PATs (user-context) | Supported natively (OAuth 2.1 + PATs) |
| **Attributable audit log export (views/ACLs/tokens)** | **Partial in `v0.2.0`** (Git trailers + internal logs; export planned P2 / T20) | Enterprise tier audit logs | Supported in admin/logging | Supported natively |
| **Direct bidirectional sync with existing code Git repo** | **Unsupported in `v0.2.0`** (local authoritative Git; P3 / T26) | **Native** (the repo *is* the workspace) | Supported (Git Storage module) | Supported (Git-first) |

---

## 6. Uncertain Comparisons & Open Hypotheses

To avoid overclaiming before real customer pilots (`T12`), the following items remain **explicitly uncertain**:

1. **Live Wiki.js 3.0 & Folio Wiki container timings:** Docker Desktop daemon was not running locally during T10. Before publishing any external speed claims against Wiki.js 3.0 or Folio Wiki, run both containers locally against the same `docs/sample-runbooks/platform-runbooks/` folder and record actual setup minutes, click counts, A3 restricted-search behavior, and `pg_restore` RTO.
2. **Real human reviewer time & verification accuracy:** Automated Playwright execution took `518 ms` (review) + `513 ms` (undo), which measures UI responsiveness, **not** human cognitive verification time. Real document-owner timings, unaided success rate, and whether reviewers catch a subtle operational error (`PR-02` / `PR-03`) must be measured with external users in `T12`.
3. **One actionable UX friction spotted in MD Space during T10:** Clicking **History** on `oncall-triage.md` currently opens the `Preview` tab by default (`defaultTab={query.revision ? "changes" : "preview"}`), requiring a 4th click on **Changes** to see the diff. Switching the default tab to **Changes** when the document has `>= 2` revisions would drop browser diff review from **4 clicks to 3 clicks**.
4. **Support minutes per installation:** Still unknown (`0` pilots completed). Must be tracked separately from setup/subscription pricing during `T12`.
5. **Naming collision with `Folio Wiki`:** Confirmed during T10 research — `foliowiki.online` (`github.com/evergreen-it-dev/folio`) is an active, MIT-licensed, Git-first Markdown + MCP wiki with an "On Review" queue. Public branding **must** be renamed and screened before `v1.0` (`T19`).

---

## 7. Strategic Verdict: Where Each Tool Fits & Where MD Space Earns a Trial

The competitive check shows that **alternatives already serve parts of this workflow well** — so MD Space should **narrow its pilot positioning** rather than claiming generic superiority:

- **Choose a Git Pull Request workflow when:**
  - Runbooks must ship in lockstep with infrastructure/application code (CI checks, Terraform/Helm coupling), **and** every reviewer already works comfortably in GitHub/GitLab PRs, **and** repo-level boundaries match confidentiality boundaries.
- **Choose Wiki.js 3.0 when:**
  - The team wants a broad general-purpose wiki (multi-locale, rich auth/SSO out of the box, database-backed search/rendering, built-in `suggest_edit` queue) and is comfortable operating PostgreSQL 17/18 + Git sync.
- **Choose Folio Wiki when:**
  - The team wants a broader Notion/Confluence replacement with whiteboards, tables, SSO/SCIM, 50+ MCP tools, and an immediate line-diff **"On Review"** queue, and is comfortable operating PostgreSQL + Redis.
- **Choose Thousand when:**
  - The team wants hosted/managed Git-backed docs with folder-level agent access and does not require self-hosting on its own server.

### Where MD Space (`v0.2.0` → `v0.3`) Genuinely Earns a Private Pilot Trial

1. **Strict sibling-folder confidentiality without repo sprawl:** Small platform and support teams keeping mixed-sensitivity runbooks in one workspace where a named agent must edit one approved folder while sibling confidential folders remain **mathematically invisible across navigation, search, counts, pagination, direct URLs, and MCP** (verified A3).
2. **Lowest self-hosted operational footprint & fastest complete recovery:** Teams without a dedicated DBA/platform team for PostgreSQL + Redis who want **one container, plain UTF-8 `.md` files, local Git attribution, and ~1-second full clean-instance recovery** (including ACLs, groups, Git history, and search).
3. **Browser-native review & 2-click undo for non-Git runbook owners:** Document owners who refuse to wrestle with Git branches, rebase conflicts, and Revert PRs, and want immediate named-agent visibility (`Runbook Triage Agent · via MCP`), exact diff inspection, and non-destructive 2-click restore.
4. **Clear `v0.3` wedge to validate in `T12` (not just another diff queue):** Because Wiki.js 3 and Folio Wiki already offer basic pre-publication diff queues, MD Space's paid **Business (`v0.3`)** wedge should center on **evidence-backed operational review** — verifying cited internal sources (under the reviewer's ACLs), surfacing unverified/inferred agent claims, and automatically blocking approval when the base revision or cited source goes stale. Keep prospects requiring mandatory day-one pre-publication approval on sample data (`/prototype/review`) until `T12` validates paid willingness and `T13–T15` ship in `v0.3`.
