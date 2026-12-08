# On-Call Triage Runbook

**Owner:** Platform Operations  
**Review cadence:** Monthly or after every SEV-1/SEV-2 incident

## 1. First Five Minutes

1. Acknowledge the page in PagerDuty and open the [Service Health Dashboard](https://status.internal/dashboard).
2. Check error rate, p95 latency, and saturation panels for the affected region.
3. Confirm whether the issue matches an active deployment window in `#releases`.

## 2. Common Playbooks

- **Primary database unreachable or write stall:** Follow [Database Failover](./database-failover.md) immediately after verifying the standby replication lag.
- **Customer-facing outage exceeding 15 minutes:** Follow [Incident Escalation](./incident-escalation.md) to declare SEV-2 and notify the incident commander.

## 3. Quick Diagnostic Commands

```bash
kubectl -n prod get pods --field-selector=status.phase!=Running
kubectl -n prod logs deploy/api --since=10m | grep -i "timeout" | tail -n 30
```

## 4. Handoff Checklist

- [ ] Incident timeline updated in `#incidents`
- [ ] Root cause or mitigation link recorded
- [ ] Follow-up action items assigned before shift end
