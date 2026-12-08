# Incident Escalation Matrix

Use this matrix during active outages alongside [On-Call Triage](./oncall-triage.md).

## Severity Tiers

| Severity | Customer Impact | Initial Response | Escalation Target |
| --- | --- | --- | --- |
| SEV-1 | Complete service outage or data-loss risk | 10 minutes | Engineering Manager + VP Infrastructure |
| SEV-2 | Degraded core workflow or single-region failover | 15 minutes | Platform Team Lead |
| SEV-3 | Minor internal tooling issue with workaround | Next business day | On-call engineer |

## Escalation Steps

1. Open an incident channel named `#inc-YYYYMMDD-<short-slug>`.
2. Post current impact, affected services, and next status update time (every 30 minutes for SEV-1/SEV-2).
3. If database promotion is required, assign a second engineer to verify [Database Failover](./database-failover.md) before executing promotion commands.
4. Return to [Platform Operations Runbooks](./README.md) after the postmortem to keep links current.
