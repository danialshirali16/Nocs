# Nocs Assisted Pilot Summary & `v0.3` Business LOI Template (T12)

> **Purpose:** Simple, plain-English 1-page pilot scope + optional `v0.3` Business Letter of Intent (LOI) for `T12` assisted pilots. Review with counsel before signing any binding commercial contract.

---

## Part A · 30–45 Day Assisted Private Pilot (`v0.2.1`)

- **Customer:** `____________________________________`
- **Pilot Window:** `____________` to `____________` (30–45 calendar days)
- **Pilot Scope (Fixed):**
  1. Single self-hosted **Nocs `v0.2.1`** Docker installation behind HTTPS on Customer's server.
  2. One real operational runbook folder (routine operational runbooks only; no secrets, HR, or regulated PII).
  3. One named AI agent credential, defaulted to read-only and opted into writes for **one approved draft folder** only.
  4. One named browser-based document owner / reviewer and one designated server operator.
  5. Bounded onboarding & backup/restore rehearsal (verifying clean-instance recovery and standalone `.md` export).
- **What Is Included in `v0.2.1` Today:** Direct agent edits inside the approved draft folder, A3-verified folder confidentiality, named-agent Git attribution, `Recent agent edits` handoff cues, 3-click browser diff, and 2-click non-destructive restore. Pre-publication approval enforcement is **not** included in `v0.2.1`.
- **Pilot Onboarding Fee (Hypothesis to Test):** **US\$750** one-time fee covering guided installation, sample + real folder migration, ACL setup, and clean backup/restore rehearsal. **100% credited** toward an annual Business + Support subscription if Customer subscribes within 30 days of pilot completion.
- **Data Ownership & Clean Exit:** Customer owns 100% of its Markdown files, Git history, and infrastructure at all times. Customer can export plain standalone `.md` files (`pnpm export:markdown`) and discontinue use at any time with zero lock-in.

---

## Part B · Optional `v0.3` Business Letter of Intent (Validates `T13`–`T15`)

*Complete this section only if Customer requires **evidence-backed pre-publication approval** on protected runbooks (as demonstrated in `/prototype/review`) before expanding beyond draft-only use.*

Customer confirms that if Nocs delivers **`v0.3.0` (Protected Runbook Release)** containing:
1. Opt-in protected paths (`require_approval`) where agent/MCP and non-approver writes create pending proposals without modifying canonical `.md` files or search results until an independent authorized human approves;
2. ACL-filtered source citations (`source_item_id`, `source_revision`) that hide unauthorized cited docs and flag stale sources and unverified/inferred agent claims;
3. Automatic approval blocking when the base revision advances or cited evidence conflicts, plus full proposal/agent/approver lineage in Git History;

then Customer intends to purchase a **Nocs Business + Support** annual installation subscription (unlimited seats on Customer's self-hosted server) at **US\$________ / year** *(target test range: US\$1,200–\$2,400/yr, less the US\$750 credited pilot onboarding fee)* upon passing Customer's acceptance check of `v0.3.0`.

| Party | Name & Title | Signature | Date |
| --- | --- | --- | --- |
| **Customer (Budget Owner)** | | | |
| **Nocs** | | | |
