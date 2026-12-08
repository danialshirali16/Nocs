export type EvidenceSource = {
  id: string
  label: string
  location: string
  citedRevision: string
  currentRevision: string
  status: "current" | "stale" | "conflicting" | "unverified"
  summary: string
}

export type SampleProposal = {
  id: string
  number: string
  kind: "link_fix" | "operational_change" | "stale_conflict"
  kindLabel: string
  title: string
  documentPath: string
  documentTitle: string
  agentName: string
  tokenLabel: string
  createdAt: string
  baseRevision: string
  currentRevision: string
  baseStale: boolean
  reason: string
  assumptions: string[]
  verifyItems: string[]
  sources: EvidenceSource[]
  diff: string
  currentContent: string
  recommendedAction: string
}

export const SAMPLE_PROPOSALS: SampleProposal[] = [
  {
    id: "prop-link-fix",
    number: "PR-01",
    kind: "link_fix",
    kindLabel: "Routine link fix",
    title: "Update Service Health Dashboard URL in On-Call Triage",
    documentPath: "Platform Runbooks / oncall-triage.md",
    documentTitle: "On-Call Triage Runbook",
    agentName: "Atlas Agent",
    tokenLabel: "mdsp_pilot_01",
    createdAt: "14 minutes ago",
    baseRevision: "8f4a21c9",
    currentRevision: "8f4a21c9",
    baseStale: false,
    reason:
      "The legacy /dashboard path now redirects to /oncall-v2. Updating the link prevents an extra redirect during incident triage.",
    assumptions: [
      "Only the dashboard URL path changed; alert acknowledgment steps and PagerDuty escalation policy remain unchanged.",
    ],
    verifyItems: [
      "Confirm https://status.internal/oncall-v2 opens the regional error-rate and p95 latency view.",
      "Confirm no operational steps or diagnostic commands were modified.",
    ],
    sources: [
      {
        id: "src-readme",
        label: "Platform Operations Runbooks (README.md)",
        location: "Platform Runbooks › README.md",
        citedRevision: "3c91b0a2",
        currentRevision: "3c91b0a2",
        status: "current",
        summary: "Lists On-Call Triage as the canonical first-response runbook; unchanged since proposal.",
      },
      {
        id: "src-status-check",
        label: "Internal Service Catalog — Status Board URL",
        location: "https://status.internal/oncall-v2",
        citedRevision: "HTTP 200",
        currentRevision: "HTTP 200",
        status: "current",
        summary: "Verified live target endpoint returning 200 OK during scheduled link check.",
      },
    ],
    diff: [
      "--- a/Platform Runbooks/oncall-triage.md",
      "+++ b/Platform Runbooks/oncall-triage.md",
      "@@ -6,7 +6,7 @@",
      " ## 1. First Five Minutes",
      " ",
      "-1. Acknowledge the page in PagerDuty and open the [Service Health Dashboard](https://status.internal/dashboard).",
      "+1. Acknowledge the page in PagerDuty and open the [Service Health Dashboard](https://status.internal/oncall-v2).",
      " 2. Check error rate, p95 latency, and saturation panels for the affected region.",
      " 3. Confirm whether the issue matches an active deployment window in `#releases`.",
    ].join("\n"),
    currentContent: `# On-Call Triage Runbook

**Owner:** Platform Operations  
**Review cadence:** Monthly or after every SEV-1/SEV-2 incident

## 1. First Five Minutes

1. Acknowledge the page in PagerDuty and open the [Service Health Dashboard](https://status.internal/dashboard).
2. Check error rate, p95 latency, and saturation panels for the affected region.
3. Confirm whether the issue matches an active deployment window in \`#releases\`.

## 2. Common Playbooks

- **Primary database unreachable or write stall:** Follow [Database Failover](./database-failover.md) immediately after verifying the standby replication lag.
- **Customer-facing outage exceeding 15 minutes:** Follow [Incident Escalation](./incident-escalation.md) to declare SEV-2 and notify the incident commander.`,
    recommendedAction:
      "Low-risk verifiable link correction. Base revision and cited sources are current.",
  },
  {
    id: "prop-operational-change",
    number: "PR-02",
    kind: "operational_change",
    kindLabel: "Operational instruction",
    title: "Relax standby lag promotion threshold from 5s to 15s",
    documentPath: "Platform Runbooks / database-failover.md",
    documentTitle: "Database Failover Runbook",
    agentName: "Atlas Agent",
    tokenLabel: "mdsp_pilot_01",
    createdAt: "32 minutes ago",
    baseRevision: "4e19d7b0",
    currentRevision: "4e19d7b0",
    baseStale: false,
    reason:
      "Postmortem #2026-114 noted transient 8-second replication lag during nightly snapshots. The agent proposes raising the promotion threshold to 15 seconds and adding a replication state check.",
    assumptions: [
      "Assumes up to 15 seconds of unshipped WAL loss is acceptable during an unplanned primary failover (not explicitly confirmed by DBA).",
      "Assumes the on-call role has SELECT privileges on pg_stat_replication.",
    ],
    verifyItems: [
      "Confirm with Platform Lead / DBA whether relaxing the threshold from 5s to 15s violates the production RPO SLA.",
      "Verify whether the runbook should keep the 5s limit and instead document a snapshot-window check.",
      "Test the added pg_stat_replication query under the standard on-call database role.",
    ],
    sources: [
      {
        id: "src-pm-114",
        label: "Incident Postmortem #2026-114",
        location: "Platform Runbooks › incident-escalation.md",
        citedRevision: "91ac44f1",
        currentRevision: "91ac44f1",
        status: "current",
        summary: "Recorded a brief 8s lag spike during backup snapshots, but did NOT explicitly approve a 15s failover threshold.",
      },
      {
        id: "src-rpo-inferred",
        label: "15-second RPO threshold (agent inference)",
        location: "No linked policy document",
        citedRevision: "Inferred",
        currentRevision: "Unverified",
        status: "unverified",
        summary: "Unsupported claim: the 15-second limit was inferred by the agent without a cited SLA or DBA sign-off.",
      },
    ],
    diff: [
      "--- a/Platform Runbooks/database-failover.md",
      "+++ b/Platform Runbooks/database-failover.md",
      "@@ -6,11 +6,12 @@",
      " ## 1. Verify Standby Lag Before Promotion",
      " ",
      "-Never promote a replica until replication lag is verified under **5 seconds**:",
      "+Never promote a replica until replication lag is verified under **15 seconds**:",
      " ",
      " ```bash",
      " psql \"$STANDBY_DSN\" -c \"SELECT now() - pg_last_xact_replay_timestamp() AS replication_lag;\"",
      "+psql \"$STANDBY_DSN\" -c \"SELECT state, replay_lag FROM pg_stat_replication;\"",
      " ```",
      " ",
      " If lag exceeds 30 seconds, escalate per [Incident Escalation](./incident-escalation.md) before proceeding.",
    ].join("\n"),
    currentContent: `# Database Failover Runbook

**Owner:** Platform Operations  
**Prerequisites:** Production cluster access and secondary replica health check

## 1. Verify Standby Lag Before Promotion

Never promote a replica until replication lag is verified under **5 seconds**:

\`\`\`bash
psql "$STANDBY_DSN" -c "SELECT now() - pg_last_xact_replay_timestamp() AS replication_lag;"
\`\`\`

If lag exceeds 30 seconds, escalate per [Incident Escalation](./incident-escalation.md) before proceeding.`,
    recommendedAction:
      "Substantive operational change with an inferred threshold. Verify RPO policy or request changes before approving.",
  },
  {
    id: "prop-stale-conflict",
    number: "PR-03",
    kind: "stale_conflict",
    kindLabel: "Stale & conflicting",
    title: "Remove API read-only maintenance mode before replica promotion",
    documentPath: "Platform Runbooks / database-failover.md",
    documentTitle: "Database Failover Runbook",
    agentName: "Atlas Agent",
    tokenLabel: "mdsp_pilot_01",
    createdAt: "3 hours ago",
    baseRevision: "1a0c88e2",
    currentRevision: "4e19d7b0",
    baseStale: true,
    reason:
      "Proposes skipping step 1 (API read-only maintenance mode) to shave ~45 seconds off failover time based on an older automation draft.",
    assumptions: [
      "Assumed host fencing alone prevents split-brain writes during DNS propagation.",
    ],
    verifyItems: [
      "Check why base revision 1a0c88e2 is behind current revision 4e19d7b0.",
      "Compare against the updated Incident Escalation policy (e772a903), which requires explicit split-brain protection and second-engineer verification.",
    ],
    sources: [
      {
        id: "src-esc-stale",
        label: "Incident Escalation Matrix (updated since proposal)",
        location: "Platform Runbooks › incident-escalation.md",
        citedRevision: "c102f8a1",
        currentRevision: "e772a903",
        status: "stale",
        summary: "Cited revision c102f8a1 is outdated. Revision e772a903 was saved 1 hour ago after this proposal was drafted.",
      },
      {
        id: "src-esc-conflict",
        label: "Conflicting requirement in current Incident Escalation Matrix",
        location: "Platform Runbooks › incident-escalation.md @ e772a903",
        citedRevision: "e772a903",
        currentRevision: "e772a903",
        status: "conflicting",
        summary: "Current policy mandates API read-only mode and two-engineer verification prior to pg_ctl promote to prevent split-brain writes.",
      },
    ],
    diff: [
      "--- a/Platform Runbooks/database-failover.md",
      "+++ b/Platform Runbooks/database-failover.md",
      "@@ -16,9 +16,8 @@",
      " ## 2. Promote Standby Replica",
      " ",
      "-1. Put the API tier into read-only maintenance mode to prevent split-brain writes.",
      "-2. Fence the unresponsive primary host so it cannot accept traffic after recovery.",
      "-3. Promote the standby:",
      "+1. Fence the unresponsive primary host so it cannot accept traffic after recovery.",
      "+2. Promote the standby immediately:",
    ].join("\n"),
    currentContent: `# Database Failover Runbook

## 2. Promote Standby Replica

1. Put the API tier into read-only maintenance mode to prevent split-brain writes.
2. Fence the unresponsive primary host so it cannot accept traffic after recovery.
3. Promote the standby:
   \`\`\`bash
   pg_ctl promote -D /var/lib/postgresql/data
   \`\`\`
4. Update the internal \`db-primary.internal\` DNS record to point to the promoted instance.
5. Disable read-only mode and verify write probes succeed.`,
    recommendedAction:
      "Blocked: base revision is stale and current policy directly conflicts with removing read-only mode. Decline or request a rebased proposal.",
  },
]
