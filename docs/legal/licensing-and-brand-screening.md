# Licensing, Open-Core Boundary & Early Brand Screening (T11a)

**Date:** 8 December 2026  
**Repository:** `https://github.com/danialshirali16/Nocs`  
**Core License:** Apache License 2.0 ([`LICENSE`](../../LICENSE))

---

## 1. Open-Source License (`Nocs Free`)

- All code currently in this repository (the entire `v0.2.x` self-hosted private Markdown runbook workspace, Git revisioning, file/folder ACLs, scoped MCP server, migration/export scripts, and Docker packaging) is licensed under the **Apache License 2.0** (`LICENSE`).
- Teams can install, modify, and self-host **Nocs Free** on their own infrastructure at **$0** with **no per-member cap**.
- **`package.json` `"private": true` note:** `"private": true` is intentionally retained in `package.json` alongside `"license": "Apache-2.0"` because Nocs is a standalone self-hosted Next.js application (deployed via Docker or `pnpm start`), not an npm library package; keeping `"private": true` prevents accidental `npm publish` without restricting open-source use under Apache-2.0.

---

## 2. OSS vs. Commercial Boundary (Defined Before `v0.3`)

To avoid licensing ambiguity before any paid `Business` (`v0.3`) or `Enterprise` code is written in `T13`–`T23`:

| Layer | Directory / Scope | License | Notes |
| --- | --- | --- | --- |
| **Nocs Free (Core)** | `src/`, `scripts/`, `deploy/`, `Dockerfile`, `docker-compose.yml` | **Apache-2.0** | Everything in `v0.2.x` stays Apache-2.0 forever (including private workspaces, UTF-8 `.md` + Git history, browser diff/restore, file/folder ACLs, groups, scoped read/write MCP tokens, backup/restore, and clean Markdown export). |
| **Nocs Business / Enterprise Modules** *(future `v0.3+`)* | Separate `ee/` directory (with its own `ee/LICENSE` commercial notice) or private commercial plugin/package | **Commercial subscription** | Reserved for paid organizational governance features once validated in `T12`: enforced evidence-backed approval on protected runbooks (`T13`–`T15`), delegated visual policy & reviewer assignment (`T16`), attributable audit exports (`T20`), SSO/SCIM (`T21`), interactive MCP OAuth (`T22`), and Enterprise retention/support add-ons. |

**Architectural rule:** `Nocs Free` must always compile, pass CI, and run cleanly with zero dependency on `ee/` or any external license server.

---

## 3. Early Trademark & Domain Screening for `Nocs`

Because `github.com/danialshirali16/Nocs` is now public, an initial public web screening was performed in `T11a` (not formal legal advice; formal counsel clearance remains required before `v1.0` GA):

### Existing Overlapping Marks / Domains Found
1. **`Folio Wiki` collision resolved:** Renaming from `Folio` to `Nocs` eliminates direct overlap with `foliowiki.online` (`github.com/evergreen-it-dev/folio`), an active MIT-licensed Git-first Markdown + MCP wiki.
2. **Existing `"Nocs"` / `"NOC"` uses to watch:**
   - **`nocs.app` / Nocs Design (Nocs AB):** Swedish wireless Hi-Fi audio hardware brand & companion mobile app (different class: audio hardware, but holds `nocs.app`).
   - **`nocs.io`:** Used by an IT consulting / software development firm specializing in infrastructure monitoring.
   - **`nocos.dev` (`NOCOS`):** AI-operated Network Operations Center (NOC) platform for MSPs (adjacent ops/AI space — visually/phonetically close).
   - **Historical mobile app `"Nocs"`:** Older iOS plain-text/Dropbox Markdown note editor (legacy, though historically in the notes category).
   - **Descriptiveness risk:** `"NOC"` is a standard industry acronym (*Network Operations Center*), which can raise descriptiveness objections in USPTO/EUIPO Class 9 (software) and Class 42 (IT/SaaS) for a standalone word mark.

### Practical Recommendations Before `v1.0` GA
- Keep **`Nocs`** as the working public product & repository name through `v0.2.1` and `T12` pilots.
- Secure a clear, unambiguous product domain (e.g., `getnocs.com`, `nocsdocs.com`, or `nocs.sh` — verify live registrar availability before launch) rather than competing for `nocs.app` / `nocs.io`.
- Before `v1.0` GA (`T19` / `T25`), run a formal USPTO/EUIPO Class 9 & Class 42 trademark clearance search (specifically assessing `NOCOS` and `nocs.io` proximity) and finalize trademark registration or a composite brand mark if counsel advises it.
