# T12 Founder-Led Outreach Playbook, 2-Minute Demo Script & Cohort Tracker

**Target:** 30 targeted founder-led outreaches → 5 qualified 30–45 day assisted pilots → **4/5** completing a browser-reviewed edit within 7 days, **3/5** completing 2 real update cycles, and **2+ paid `v0.3` Business commitments/LOIs** to unlock `T13–T15`.  
**Machine-Readable Tracker:** [`docs/pilots/pilot-cohort-tracker.csv`](pilot-cohort-tracker.csv)

---

## 1. Target Beachhead ICP & Where to Find 30 Prospects

Target **10–50 person platform, SRE, DevOps, and technical support teams** with all four signals:
1. Already using **Claude Code, Cursor, or another MCP client** for operational/runbook tasks.
2. Have **non-Git runbook reviewers** (support leads, NOC managers, incident commanders, ops analysts) who dislike GitHub/GitLab PR friction.
3. Keep **mixed-sensitivity folders** (e.g., on-call runbooks alongside restricted incident comp, security, or customer-escalation docs) and don't want repo sprawl.
4. Prefer **one Docker container** over managing PostgreSQL + Redis for an internal wiki.

**Where to source the first 30 outreach targets:**
- **10 targets:** Engineering/SRE leads posting in Claude Code / MCP / DevOps communities about syncing runbooks or letting agents draft incident docs.
- **10 targets:** Self-hosters / platform leads comparing Wiki.js, Outline, BookStack, or Git-backed docs in Reddit (`r/selfhosted`, `r/sre`, `r/devops`), Hacker News, and Product Hunt threads.
- **10 targets:** Warm founder-network referrals (CTOs, VP Eng, Support Ops leads at 10–50 person startups).

---

## 2. Three Concise Outreach Templates

### Template A — Direct Email / DM to Platform or Support Lead Using Claude Code / MCP
> **Subject:** Quick question on how your team reviews agent-edited runbooks
>
> Hi [Name] — saw your post about using [Claude Code / MCP] with your team's internal docs.
>
> Quick question: when an agent updates a runbook today, do your non-Git reviewers have to approve a pull request, or are you copying Markdown between a wiki and Git?
>
> I built **Nocs** (open source, Apache-2.0, single Docker container — no Postgres/Redis): real `.md` files + Git history on your own server, strict folder-level privacy inside one workspace, read-only-by-default MCP tokens scoped to one draft folder, and a 3-click browser diff + 2-click undo (`1.7s` full clean restore).
>
> I'm onboarding 5 small ops/support teams for a 30–45 day hands-on pilot on one real runbook folder. Happy to send a 2-minute video or walk you through it live — worth a quick look?

### Template B — Community Reply (Git PR Friction / Wiki Sprawl / Repo Sprawl Thread)
> We hit the exact same split: Git PRs work great for engineers, but non-Git ops/support owners bounce off branches and Revert PRs — and Git can't hide a confidential sibling folder inside the same repo without splitting into separate repos.
>
> We open-sourced **Nocs** (`github.com/danialshirali16/Nocs`, Apache-2.0) specifically for this: one Docker container (SQLite + plain `.md` + local Git), deny-by-default folder permissions (`404` on hidden branches across search & MCP), and a browser diff/restore flow with `Recent agent edits` permalinks. If you're open to testing it on one sample runbook folder, happy to help you set it up and compare it against your current workflow.

### Template C — Warm Founder Referral Ask
> Hey [Name] — quick ask. We just tagged `v0.2.1` of **Nocs**, an open-source self-hosted Markdown runbook workspace built for small ops/support teams using AI agents via MCP. We're looking for 3–5 teams (10–50 people) who have a regularly updated runbook, a non-Git reviewer, and want hands-on help running a 30–45 day pilot on their own server. Anyone in your network complaining about stale runbooks or Git PR friction for ops docs?

---

## 3. Exact 2-Minute Live Demo Script (`Platform Runbooks` Sample)

Use the live `v0.2.1` instance loaded with `docs/sample-runbooks/platform-runbooks/` and a private sibling folder (`Executive Incident Comp`):

1. **0:00–0:25 · Single-container & clean files:** Show `docker-compose.yml` (1 container, no Postgres/Redis, `1.68 s` clean-volume restore) and confirm files on disk are plain UTF-8 `.md` with standard Git history.
2. **0:25–0:55 · Strict sibling confidentiality & scoped agent edit:**
   - Show the **Access** panel's *"Effective access for newly created files"* preview and read-only-by-default agent token UI.
   - Trigger an MCP link-fix edit (`oncall-triage.md`: `/dashboard` → `/oncall-v2`) as a named agent scoped strictly to `Platform Runbooks`.
   - Show that the private sibling folder stays invisible (`0` search hits, `404` identical to absent) for both the agent and reviewer.
3. **0:55–1:30 · Zero-Git browser review, 2-click undo & mobile on-call view:**
   - Refresh Workspace Home as `Mei Chen`: point out **`Recent agent edits`** → click **`Review diff`** (1 click straight to the exact `-`/`+` Changes diff with `Atlas Agent · via MCP`).
   - Click **Restore** → **Restore as new revision** (2 clicks, non-destructive Git commit).
   - Briefly toggle `390×844` mobile view showing freshness pill, `Jump to section`, and one-tap code copy.
4. **1:30–2:00 · `v0.3` Evidence-Backed Prototype (`/prototype/review`) & WTP Probe:**
   - Open `/prototype/review` (explicitly labeled as a **sample-data prototype**, NOT shipping in `v0.2.1`).
   - Contrast **`PR-01`** (routine link fix), **`PR-02`** (substantive failover threshold change with **`Inferred · verify`** warning), and **`PR-03`** (stale revision + conflicting source with **Approval blocked**).
   - **Ask the critical `v0.3` validation questions (record verbatim in tracker):**
     1. *"Wiki.js 3 and Folio Wiki already offer free basic diff queues. Would you pay **US\$1,200–\$2,400/yr** specifically for **ACL-filtered source verification + blocking stale/inferred claims** before protected runbooks publish — or is draft-only + post-save restore enough?"*
     2. *"If we scope `v0.2.1` to one routine draft runbook folder for 30 days with **US\$750** setup + recovery rehearsal (credited toward an annual plan), who signs off on the data path and budget?"*

---

## 4. Outreach Funnel Tracker (Target: 30 Outreaches)

| # | Date | Company / Team | Contact & Role | Channel | Current Tool | MCP Client | Status (`Sent` / `Replied` / `Demo` / `Qualified` / `Disqualified` / `Pilot`) | Disqualify Reason / Key Note |
| ---: | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | | | | | | | | |
| 2 | | | | | | | | |
| 3 | | | | | | | | |
| … | *(Track all 30 rows in [`pilot-cohort-tracker.csv`](pilot-cohort-tracker.csv))* | | | | | | | |

---

## 5. First-Cohort Pilot Scoreboard (Gate Tracking — First 5 Started Pilots)

| Pilot ID | Team & Workflow | Kickoff Date | Baseline Review (steps / min) | Time to 1st Browser Review *(Gate: <= 7d, 4/5)* | Draft → Sign-off Time | 2nd Update Cycle Completed? *(Gate: 3/5)* | Support Hours Logged | Setup Fee Paid (`$750`) | Draft Support Renewed? | Paid `v0.3` Business Commitment / LOI? *(Gate: >= 2)* | Evidence Verification Needed (`Y/N` + Why) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| P01 | | | | | | | | | | | |
| P02 | | | | | | | | | | | |
| P03 | | | | | | | | | | | |
| P04 | | | | | | | | | | | |
| P05 | | | | | | | | | | | |

### Rollout & `v0.3` Investment Gate Summary
- **First browser-reviewed edit within 7 days:** `0 / 5` *(Target: `4 / 5`)*
- **Two real update cycles completed:** `0 / 5` *(Target: `3 / 5`)*
- **Paid setup (`US$750`) or annual support signed:** `0 / 5` *(Target: `2 / 5`)*
- **Paid `v0.3` Business commitments / signed LOIs for evidence-backed protected approval:** `0 / 2` *(Target: `>= 2` to unlock `T13–T15`)*
- **Churn / return-to-prior-tool reasons observed:** *(Record explicitly: switching effort, review effort, access, operator availability, missing SSO/OAuth, or price.)*
