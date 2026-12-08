# Database Failover Runbook

**Owner:** Platform Operations  
**Prerequisites:** Production cluster access and secondary replica health check

## 1. Verify Standby Lag Before Promotion

Never promote a replica until replication lag is verified under **5 seconds**:

```bash
psql "$STANDBY_DSN" -c "SELECT now() - pg_last_xact_replay_timestamp() AS replication_lag;"
```

If lag exceeds 30 seconds, escalate per [Incident Escalation](./incident-escalation.md) before proceeding.

## 2. Promote Standby Replica

1. Put the API tier into read-only maintenance mode to prevent split-brain writes.
2. Fence the unresponsive primary host so it cannot accept traffic after recovery.
3. Promote the standby:
   ```bash
   pg_ctl promote -D /var/lib/postgresql/data
   ```
4. Update the internal `db-primary.internal` DNS record to point to the promoted instance.
5. Disable read-only mode and verify write probes succeed.

## 3. Post-Failover Verification

- [ ] Application health checks return HTTP `200` across all replicas
- [ ] Replication rebuilt on a fresh standby node
- [ ] Return to [On-Call Triage](./oncall-triage.md) to close the incident handoff checklist
