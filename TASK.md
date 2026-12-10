# Nocs — Micro-Task Queue (`TASK.md`)

This file contains small, self-contained improvement tasks designed for fast/lightweight coding models (such as `deepseek-v4.1-flash`).

## Rules for the Agent

1. **Work on ONE task at a time** unless the user explicitly asks for multiple tasks.
2. **Read every file listed under "Files to read" before editing anything.**
3. **Stay strictly within the listed files.** Do not modify unrelated files, database migrations (`src/server/db/migrations.ts`), ACL logic (`src/server/acl/`), or Git recovery code (`src/server/documents/reconcile.ts`).
4. **Follow project conventions:**
   - Use `@/` path aliases for imports under `src/`.
   - Use `cn` from `"cn"` (not `@/lib/utils`).
   - Do **not** add `"use server"` to helper files that export types or synchronous functions; Next.js requires `"use server"` files to export only `async` functions.
5. **Run the exact Verification commands** after finishing a task. Do not mark a task `[x]` until every verification command exits with code `0`.
6. When done, change `- [ ]` to `- [x]` on that task's heading in this file and report a short summary of what changed and what tests passed.

### Suggested Prompt to Give `deepseek-v4.1-flash`

> Read `AGENTS.md` and `TASK.md`. Complete **T-26** only. Follow its file scope and mark it `[x]` after its checks pass.

## SVG and icon improvements

Nocs uses an inline SVG for its brand mark and bundled Lucide SVGs for its built-in page icons. Each task below can be done independently.

For browser checks, reuse a local demo or start one with fresh demo data.

```bash
nocs_svg_data=$(mktemp -d)
NOCS_DATA_DIR="$nocs_svg_data" pnpm seed >/dev/null
NOCS_DATA_DIR="$nocs_svg_data" pnpm dev
```

For picker checks, sign in as `editor@nocs.local` with the README demo password at `http://localhost:3000`. Open **Release Notes → 2026 Q4 Release Notes**, then **More document actions → Customize appearance → Page icon**.

### - [x] T-26 Add the branded SVG favicon

- **Why it matters.** Browser tabs still show the Next.js starter icon even though the app already has a Nocs mark.
- **Read.** `src/components/shared/nocs-mark.tsx`, `DESIGN.md` (Identity), and `node_modules/next/dist/docs/app/api-reference/file-conventions/metadata/app-icons.md`.
- **Edit.** Add `src/app/icon.svg` and remove `src/app/favicon.ico`.
- **Steps.** Make a standalone SVG with `xmlns`, a `0 0 24 24` viewBox, an emerald `#117a46` rounded square, and the same three document paths as `NocsMark`. Use explicit white strokes so the file renders independently of the app theme. Let Next.js generate the icon link through its file convention.
- **Verify.** Run `pnpm build`. Open `/login` in a fresh browser session and confirm its `rel="icon"` link points to the new SVG and the SVG URL returns HTTP 200 with `image/svg+xml`. The tab should show the emerald document mark at its normal size.

### - [x] T-27 Expose the selected icon and color to assistive technology

- **Why it matters.** The icon and color buttons in the picker show selection visually. A screen reader can read their labels but has no programmatic selected state to announce.
- **Read.** `src/components/documents/presentation-picker.tsx` and the “Redesign UX” test in `e2e/app.spec.ts`.
- **Edit.** `src/components/documents/presentation-picker.tsx` and `e2e/app.spec.ts`.
- **Steps.** Add `aria-pressed={selected}` to the existing icon and color buttons. Reuse each loop's existing `selected` variable and keep the labels and click handlers. In the “Redesign UX” test, after choosing **Icon rocket** and before clicking **Done**, assert that **Icon rocket** and **Emerald** report `aria-pressed="true"` and **Icon folder** reports `aria-pressed="false"`.
- **Verify.** Run `pnpm typecheck`, `pnpm lint src/components/documents/presentation-picker.tsx e2e/app.spec.ts`, and `pnpm test:e2e --grep 'Redesign UX'` in order.

### - [x] T-28 Preserve the chosen SVG icon color on the active sidebar row

- **Why it matters.** The current-row CSS changes the color of every descendant SVG. That overrides the chosen badge color on a customized page while the page is open.
- **Read.** `src/app/globals.css` (the `.nocs-tree` rules), `src/components/shell/sidebar-tree.tsx`, and `src/components/shared/item-icon-badge.tsx`.
- **Edit.** `src/app/globals.css`.
- **Steps.** Narrow the `[data-current]` SVG selectors to the default icon directly inside the tree label and the chevron inside `[data-slot="tree-indicator"]`. Keep coverage for both existing tree-label structures. Let the SVG inside a custom badge inherit the badge's own color.
- **Verify.** Run `pnpm build`. Choose **Icon rocket** and **Violet**, navigate to another page, then return. The rocket in the sidebar should stay violet whether its page is open or closed, in both light and dark mode. Check that the default icon on an active page and the chevron on an active folder still use the current-row accent.

### - [x] T-29 Give the SVG icon picker room at narrow widths

- **Why it matters.** The picker uses eight columns of fixed 36 px buttons. At 320 px viewport width, the buttons are wider than their grid tracks and their click targets overlap.
- **Read.** `src/components/documents/presentation-picker.tsx` (the **Icons** grid) and `src/components/ui/dialog.tsx` (dialog width and padding).
- **Edit.** `src/components/documents/presentation-picker.tsx`.
- **Steps.** Change the icon grid to `grid-cols-6 sm:grid-cols-8`. Keep the existing button sizes, gap, and order.
- **Verify.** Run `pnpm lint src/components/documents/presentation-picker.tsx`. At 320 px and 390 px, confirm all 16 buttons fit with separate click targets and tab through to **Icon folder**. At a desktop width, check there are still eight columns.

---

## Group A — Quick Fixes & Code Deduplication

### - [x] T-01: Fix the ESLint warning in `LoginForm`
- **Why:** `pnpm lint` currently reports 1 warning (`@next/next/no-location-assign-relative-destination`) on `window.location.href = "/"` in `src/app/login/login-form.tsx`. Fixing it brings the entire repository to `0 errors, 0 warnings`.
- **Files to read:**
  - `src/app/login/login-form.tsx`
  - `tests/ui/login-agent.test.tsx`
- **Files to modify:**
  - `src/app/login/login-form.tsx`
- **Steps:**
  1. Import `useRouter` from `"next/navigation"`.
  2. Call `const router = useRouter()` inside `LoginForm`.
  3. Replace `window.location.href = "/"` (line 62) with:
     ```ts
     router.push("/")
     router.refresh()
     ```
  4. Check `tests/ui/login-agent.test.tsx`: if `useRouter` requires a mock in jsdom tests, check whether `pnpm test:ui` still passes as-is (if `next/navigation` is not mocked in `tests/ui/login-agent.test.tsx`, add a minimal `vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }))` in `tests/ui/login-agent.test.tsx`).
- **Do NOT change:** Validation logic, form inputs, labels, ARIA attributes, or `/api/auth/login` request payload.
- **Verification:**
  ```bash
  pnpm typecheck && pnpm lint && pnpm test:ui
  ```
  Confirm `pnpm lint` prints zero warnings and zero errors.

---

### - [x] T-02: Fix key-cleanup leak in `withKeyLock` and add unit tests
- **Why:** In `src/lib/mutex.ts`, `entry.tail` is assigned `previous.then(() => current)`, which is a new Promise distinct from `current`. Because line 34 checks `if (entry.tail === current) map.delete(key)`, the comparison is always `false` and lock keys are never removed from `globalThis.__nocsLocks`.
- **Files to read:**
  - `src/lib/mutex.ts`
- **Files to modify / create:**
  - Modify: `src/lib/mutex.ts`
  - Create: `tests/server/mutex.test.ts`
- **Steps:**
  1. In `src/lib/mutex.ts`, store the chained promise in a variable:
     ```ts
     const next = previous.then(() => current)
     entry.tail = next
     ```
  2. In the `finally` block, compare against `next`:
     ```ts
     if (entry.tail === next) map.delete(key)
     ```
  3. Create `tests/server/mutex.test.ts` using `vitest` (`describe`, `it`, `expect`) to test:
     - Two concurrent `withKeyLock("same-key", ...)` calls execute strictly in order (the second does not start until the first finishes).
     - Two calls with different keys can run concurrently.
     - If the first callback throws an error, the lock is still released and the next caller succeeds.
     - After all queued calls on a key finish, `(globalThis as { __nocsLocks?: Map<string, unknown> }).__nocsLocks?.has("test-key")` is `false`.
- **Do NOT change:** The function signature or export name `withKeyLock`.
- **Verification:**
  ```bash
  pnpm typecheck && pnpm lint && pnpm test tests/server/mutex.test.ts
  ```

---

### - [x] T-03: Deduplicate Server Action result types and error handling
- **Why:** All 5 files in `src/app/actions/` (`access.ts`, `admin.ts`, `documents.ts`, `proposals.ts`, `workspace-ux.ts`) define nearly identical `ActionResult<T>` / `Result<T>` types and `failure(error)` helper functions.
- **Files to read:**
  - `src/app/actions/access.ts`
  - `src/app/actions/admin.ts`
  - `src/app/actions/documents.ts`
  - `src/app/actions/proposals.ts`
  - `src/app/actions/workspace-ux.ts`
- **Files to create / modify:**
  - Create: `src/app/actions/shared.ts` *(do NOT put `"use server"` at the top of this file!)*
  - Modify: `src/app/actions/access.ts`, `src/app/actions/admin.ts`, `src/app/actions/documents.ts`, `src/app/actions/proposals.ts`, `src/app/actions/workspace-ux.ts`
- **Steps:**
  1. Create `src/app/actions/shared.ts` exporting:
     - `ActionError = { code: string; message: string; [key: string]: unknown }`
     - `ActionResult<T = Record<string, never>> = ({ ok: true } & T) | { ok: false; error: ActionError }`
     - `actionFailure(logTag: string, error: unknown): { ok: false; error: ActionError }` that checks `isAppError(error)` and returns `{ ok: false, error: { code: error.code, message: error.message, ...(error.details ?? {}) } }`, otherwise logs `console.error(logTag, error)` and returns `{ ok: false, error: { code: "internal_error", message: "Something went wrong" } }`.
  2. Replace the local `Result`/`ActionResult` types and `failure()` functions in all 5 action files with imports from `@/app/actions/shared`, preserving each file's existing log tag (`"[nocs:acl]"`, `"[nocs:admin]"`, `"[nocs:action]"`, `"[nocs:proposal]"`, `"[nocs:ux-action]"`).
- **Do NOT change:** Any exported action name, parameter types, return shape, `revalidatePath` call, or `"use server"` directive in the 5 action files.
- **Verification:**
  ```bash
  pnpm typecheck && pnpm lint && pnpm test
  ```

---

### - [x] T-04: Extract duplicated agent webhook helper in `src/server/documents/write.ts`
- **Why:** `createDocument`, `updateDocument`, and `restoreDocument` in `src/server/documents/write.ts` each duplicate the exact same 16-line block that checks `actor.user.is_agent || actor.source === "mcp"`, looks up the workspace, and calls `notifyAgentDocumentWrite(...)`.
- **Files to read:**
  - `src/server/documents/write.ts`
  - `tests/server/webhook.test.ts`
- **Files to modify:**
  - `src/server/documents/write.ts`
- **Steps:**
  1. Add a private helper function `maybeNotifyAgentWrite` at the top of `src/server/documents/write.ts`:
     ```ts
     function maybeNotifyAgentWrite(input: {
       actor: Actor
       event: "document.agent_created" | "document.agent_updated"
       workspaceId: string
       documentId: string
       documentPath: string
       revision: string
       baseRevision: string | null
     }): void { ... }
     ```
  2. Replace the 3 repeated `if (actor.user.is_agent || actor.source === "mcp")` blocks in `createDocument`, `updateDocument`, and `restoreDocument` with calls to `maybeNotifyAgentWrite(...)`.
- **Do NOT change:** Event names (`"document.agent_created"` / `"document.agent_updated"`), webhook payload fields, Git commit logic, or idempotency behavior.
- **Verification:**
  ```bash
  pnpm typecheck && pnpm lint && pnpm test tests/server/webhook.test.ts tests/server/documents.test.ts tests/server/proposals.test.ts
  ```

---

### - [x] T-05: Extract `LinkDialog` from `src/components/editor/tiptap-editor.tsx`
- **Why:** `tiptap-editor.tsx` is still 790 lines. Moving its inline link-editing modal into `src/components/editor/tiptap/link-dialog.tsx` matches the existing `tiptap/` subcomponent structure (`slash-menu.tsx`, `bubble-toolbar.tsx`, `block-actions-menu.tsx`).
- **Files to read:**
  - `src/components/editor/tiptap-editor.tsx` (lines 1–60 and lines 740–790)
- **Files to create / modify:**
  - Create: `src/components/editor/tiptap/link-dialog.tsx`
  - Modify: `src/components/editor/tiptap-editor.tsx`
- **Steps:**
  1. Create `src/components/editor/tiptap/link-dialog.tsx` (`"use client"`) exporting `EditorLinkDialog` with props:
     - `open: boolean`
     - `onOpenChange: (open: boolean) => void`
     - `url: string`
     - `onUrlChange: (value: string) => void`
     - `onSubmit: (event: React.FormEvent) => void`
  2. Move the `<Dialog open={linkOpen} ...>` JSX block (lines 760–787) into `EditorLinkDialog`.
  3. Replace the inline `<Dialog>` in `tiptap-editor.tsx` with `<EditorLinkDialog ... />` and remove now-unused `Button`, `Dialog*`, `Field*`, and `Input` imports from `tiptap-editor.tsx`.
- **Do NOT change:** Dialog copy, input `type="url"`, placeholder, `autoFocus`, or `applyLink` handler logic.
- **Verification:**
  ```bash
  pnpm typecheck && pnpm lint
  ```

---

## Group B — Pure-Function Unit Test Coverage

> Note: `vitest.config.ts` automatically runs all files matching `tests/server/**/*.test.ts` in Node. These pure-function tests do **not** need `seedDemoData()` and will run in milliseconds.

### - [x] T-06: Add unit tests for `src/lib/display.ts`
- **Why:** `src/lib/display.ts` powers document titles, Persian/English language detection, heading extraction for the outline rail, Markdown stripping, and relative dates across the app, and currently has no dedicated unit test file.
- **Files to read:**
  - `src/lib/display.ts`
- **Files to create:**
  - `tests/server/display.test.ts`
- **Steps:**
  1. Write unit tests covering:
     - `displayDocumentTitle`: strips `.md`, title-cases hyphen/underscore names (`"2026-q4-release.md"` → `"2026 Q4 Release"`), preserves plain names without `-`/`_`, handles `".md"`.
     - `versionOrdinal`: newest index `0` of `5` → `"Version 5"`, oldest index `4` of `5` → `"Version 1"`.
     - `textLanguage`: returns `"fa"` for Persian/Arabic text (`"راهنمای تیم"`) and `"en"` for ASCII English.
     - `resolveDocumentTitle`: uses trimmed title when present, falls back to `displayDocumentTitle(filename)` when empty/null.
     - `stripMarkdownToPlainText`: strips bold, italic, links, inline code, headings, list markers, and tables cleanly.
     - `folderPathOf`: returns `""` for root files and parent folder path for nested paths.
     - `slugifyHeading`: lowercases, strips punctuation, collapses hyphens, supports Unicode/Persian letters, returns `"section"` for empty/punctuation-only input.
     - `extractHeadings`: extracts H2 and H3 only (ignores H1 and H4), ignores headings inside ```` ``` ```` and `~~~` fenced code blocks, deduplicates repeated headings with `-2`, `-3` suffixes.
     - `formatRelativeTime` and `formatDateTime`: return `""` for invalid date strings; `formatRelativeTime` returns `"just now"` for `new Date().toISOString()`.
- **Verification:**
  ```bash
  pnpm typecheck && pnpm lint && pnpm test tests/server/display.test.ts
  ```

---

### - [x] T-07: Add unit tests for `src/lib/text-diff.ts`
- **Why:** `diffLines()` powers the draft conflict comparison dialog (`DraftDiff`). Adding unit tests locks down line numbering, CRLF handling, and addition/deletion counts.
- **Files to read:**
  - `src/lib/text-diff.ts`
- **Files to create:**
  - `tests/server/text-diff.test.ts`
- **Steps:**
  1. Write unit tests for `diffLines(before, after)` covering:
     - Identical multi-line strings → `additions: 0`, `deletions: 0`, `approximate: false`, all lines `kind: "same"`.
     - Pure insertion of new lines → accurate `additions` count and `newNumber` values (`oldNumber` undefined on added lines).
     - Pure deletion of lines → accurate `deletions` count and `oldNumber` values (`newNumber` undefined on removed lines).
     - Mid-file replacement keeping unchanged prefix and suffix lines as `kind: "same"`.
     - CRLF (`\r\n`) vs LF (`\n`) normalization produces `0` additions and `0` deletions when text is otherwise identical.
     - Empty `before` or empty `after` edge cases.
- **Verification:**
  ```bash
  pnpm typecheck && pnpm lint && pnpm test tests/server/text-diff.test.ts
  ```

---

### - [x] T-08: Add unit tests for `src/lib/presentation.ts`
- **Why:** `normalizePresentationInput` validates user-chosen covers, Lucide icons, emojis, and colors before persisting to SQLite.
- **Files to read:**
  - `src/lib/presentation.ts`
- **Files to create:**
  - `tests/server/presentation.test.ts`
- **Steps:**
  1. Read all exported functions in `src/lib/presentation.ts` carefully.
  2. Write unit tests covering:
     - Type guards (`isCoverPresetId`, `isCuratedIconId`, `isIconColorId`) for valid and invalid values.
     - `normalizePresentationInput` for:
       - All-null/empty input returning `{ ok: true, value: null }`.
       - Valid cover preset only.
       - Valid `lucide` icon + color (and default color when omitted).
       - Valid `emoji` icon (and verifying `iconColor` is normalized to `null` if applicable).
       - Invalid cover preset, unknown icon ID, invalid icon kind, or oversized/invalid emoji returning `{ ok: false, message }`.
     - Helper functions like `coverClassFor` / `iconColorClassFor` (match exact exported function names in `src/lib/presentation.ts`).
- **Verification:**
  ```bash
  pnpm typecheck && pnpm lint && pnpm test tests/server/presentation.test.ts
  ```

---

### - [x] T-09: Add unit tests for `src/server/documents/paths.ts`
- **Why:** `paths.ts` enforces filename safety, path traversal protection, and title derivation for both web and MCP document creation.
- **Files to read:**
  - `src/server/documents/paths.ts`
- **Files to create:**
  - `tests/server/paths.test.ts`
- **Steps:**
  1. Write unit tests covering:
     - `normalizeName`:
       - Appends `.md` to document names when missing; does not double-append `.md`.
       - Keeps folder names without `.md`.
       - Rejects (throws `InvalidInputError`) empty strings, >120 chars, control characters, `/` or `\`, `.` or `..`, leading `.`, trailing dot/space, reserved names (`CON`, `nul.md`, `COM1`, `node_modules`).
     - `pathKeyOf`, `joinPath`, `pathKeyFor`: NFC normalization and case-insensitive lowercasing.
     - `assertSafeRelativePath`: splits safe paths, normalizes backslashes, rejects empty paths, `..`, hidden segments (`.git`), and `.nocs-tmp-` segments.
     - `documentTitleFromName` and `titleFromMarkdown`: extracts `# Heading` or falls back to filename title.
- **Verification:**
  ```bash
  pnpm typecheck && pnpm lint && pnpm test tests/server/paths.test.ts
  ```

---

### - [x] T-10: Add expired-entry pruning and unit tests for `src/server/auth/rate-limit.ts`
- **Why:** `src/server/auth/rate-limit.ts` only deletes an expired rate-limit entry when that same `ip|email` key retries. Under spray attacks with unique emails/IPs, expired entries accumulate in memory.
- **Files to read:**
  - `src/server/auth/rate-limit.ts`
  - `src/server/config.ts`
- **Files to modify / create:**
  - Modify: `src/server/auth/rate-limit.ts`
  - Create: `tests/server/rate-limit.test.ts`
- **Steps:**
  1. In `src/server/auth/rate-limit.ts`, add a small helper `pruneExpired(map, now)` that deletes entries with `now >= entry.resetAt` whenever `map.size >= 500`, and call it inside `recordLoginFailure`.
  2. Create `tests/server/rate-limit.test.ts` using `vi.useFakeTimers()` (and `vi.useRealTimers()` in `afterEach`) to test:
     - `loginKey("1.2.3.4", "User@Example.com")` equals `loginKey("1.2.3.4", "user@example.com")`.
     - Allows attempts below `config.loginMaxAttempts` and throws `AppError` with `code === "rate_limited"` and `status === 429` once `config.loginMaxAttempts` failures are recorded.
     - After advancing time past `config.loginWindowMinutes * 60_000`, `assertLoginAllowed` succeeds again.
     - `clearLoginFailures(key)` immediately resets the counter.
- **Do NOT change:** Error code (`"rate_limited"`), HTTP status (`429`), or exported function signatures.
- **Verification:**
  ```bash
  pnpm typecheck && pnpm lint && pnpm test tests/server/rate-limit.test.ts
  ```

---

### - [x] T-11: Add unit tests for `src/lib/markdown-fidelity.ts`
- **Why:** `checkMarkdownFidelity()` decides whether a document can safely open in the visual TipTap editor or must stay in raw Markdown mode to avoid data loss.
- **Files to read:**
  - `src/lib/markdown-fidelity.ts`
- **Files to create:**
  - `tests/server/markdown-fidelity.test.ts`
- **Steps:**
  1. Write unit tests verifying:
     - Standard Markdown (headings, paragraphs, bold/italic, bullet/numbered lists, fenced code blocks, blockquotes) returns `{ ok: true }`.
     - Raw HTML block (`<div>hello</div>`) returns `{ ok: false }` with `reason` mentioning `"inline or block HTML"`.
     - YAML frontmatter (`---\ntitle: Demo\n---\n\nBody`) returns `{ ok: false }` with `reason` mentioning `"frontmatter"` (case-insensitive).
     - Reference-style links (`[Nocs][1]\n\n[1]: https://example.com`) return `{ ok: false }` with `reason` mentioning `"reference-style links"`.
- **Verification:**
  ```bash
  pnpm typecheck && pnpm lint && pnpm test tests/server/markdown-fidelity.test.ts
  ```

---

## Group C — UI Component Tests & Documentation Sync

### - [x] T-12: Add jsdom UI tests for shared components (`tests/ui/shared-components.test.tsx`)
- **Why:** `tests/ui/` currently only tests the login form (`login-agent.test.tsx`). Adding fast component tests for shared UI primitives protects accessibility and state rendering.
- **Files to read:**
  - `tests/ui/login-agent.test.tsx`
  - `tests/ui/setup.ts`
  - `src/components/shared/save-status.tsx`
  - `src/components/shared/empty-state.tsx`
  - `src/components/shared/technical-details.tsx`
- **Files to create:**
  - `tests/ui/shared-components.test.tsx`
- **Steps:**
  1. Mirror the testing imports and setup pattern from `tests/ui/login-agent.test.tsx` (`@testing-library/react`, `vitest`).
  2. Add tests for:
     - `SaveStatus`: renders expected status text for `"saving"`, `"saved"`, `"conflict"`, `"error"`, and dirty `"idle"` states (match exact labels from `src/components/shared/save-status.tsx`).
     - `EmptyState`: renders title, description, and optional action content.
     - `TechnicalDetails`: renders collapsed by default (or expandable toggle) and shows all `[label, value]` rows when opened.
- **Do NOT modify:** Any component implementation unless you discover an actual bug (and if so, report it instead of making unrequested UI changes).
- **Verification:**
  ```bash
  pnpm typecheck && pnpm lint && pnpm test:ui
  ```

---

### - [x] T-13: Update `README.md` Repository Layout section
- **Why:** After refactoring the project file structure (`src/server/db/repos/`, `src/hooks/`, `src/components/editor/tiptap/`, `scripts/{ops,docker,verify}/`, `docs/specs/`), the `## Repository layout` section in `README.md` is slightly out of date.
- **Files to read:**
  - `README.md` (lines 275–298)
- **Files to modify:**
  - `README.md`
- **Steps:**
  1. Update the `## Repository layout` tree in `README.md` to include:
     - `src/server/db/` (SQLite client, migrations, and domain repositories in `repos/`)
     - `src/server/documents/` (paths, Git wrapper, split read/write/history/workspace-ux services, reconciliation)
     - `src/server/evidence/` and `src/server/proposals/` (structured edit evidence & protected proposal workflows)
     - `src/hooks/` and `src/lib/` (shared React hooks and pure Markdown/diff/presentation utilities)
     - `scripts/ops/`, `scripts/docker/`, `scripts/verify/`
     - `docs/specs/` (design specs, product brief)
  2. Keep the tree concise (around 15–20 lines), matching the existing formatting style in `README.md`.
- **Do NOT change:** Any other section of `README.md`.
- **Verification:**
  ```bash
  git diff README.md
  ```

---

## Group D — Wave 2: Further Deduplication & Component Decomposition

### - [x] T-14: Deduplicate workspace presentation map loading in `src/server/documents/`
- **Why:** Building a `Map<string, ItemPresentation | null>` from `listWorkspacePresentations(workspaceId)` is duplicated 4 times across `src/server/documents/read.ts` (`workspaceTree`, `listFolder`) and `src/server/documents/workspace-ux.ts` (`listPinnedItems`, `listRecentDocuments`).
- **Files to read:**
  - `src/server/documents/common.ts`
  - `src/server/documents/read.ts`
  - `src/server/documents/workspace-ux.ts`
- **Files to modify:**
  - `src/server/documents/common.ts`
  - `src/server/documents/read.ts`
  - `src/server/documents/workspace-ux.ts`
- **Steps:**
  1. In `src/server/documents/common.ts`, import `listWorkspacePresentations` from `@/server/db/repo` and export:
     ```ts
     export function loadPresentationMap(workspaceId: string): Map<string, ItemPresentation | null> {
       const presentations = new Map<string, ItemPresentation | null>()
       for (const row of listWorkspacePresentations(workspaceId)) {
         presentations.set(row.item_id, toItemPresentation(row))
       }
       return presentations
     }
     ```
  2. Replace all 4 inline loops in `read.ts` and `workspace-ux.ts` with `const presentations = loadPresentationMap(...)`.
  3. Remove now-unused `listWorkspacePresentations` / `toItemPresentation` / `ItemPresentation` imports where no longer needed.
- **Do NOT change:** Any exported function signature, ACL check, or return shape.
- **Verification:**
  ```bash
  pnpm typecheck && pnpm lint && pnpm test tests/server/workspace-ux.test.ts tests/server/documents.test.ts
  ```

---

### - [x] T-15: Deduplicate post-commit document/search sync in `src/server/documents/write.ts`
- **Why:** `createDocument`, `updateDocument`, and `restoreDocument` in `src/server/documents/write.ts` repeat the same `upsertDocument` + `touchItem` + `updateSearchIndex` sequence 5 times.
- **Files to read:**
  - `src/server/documents/write.ts`
- **Files to modify:**
  - `src/server/documents/write.ts`
- **Steps:**
  1. Add a private helper `syncPublishedDocument` near the top of `src/server/documents/write.ts`:
     ```ts
     function syncPublishedDocument(input: {
       itemId: string
       workspaceId: string
       fallbackTitle: string
       content: string
       contentHash: string
       revision: string
     }): void {
       upsertDocument({
         itemId: input.itemId,
         contentHash: input.contentHash,
         revision: input.revision,
         size: Buffer.byteLength(input.content, "utf8"),
       })
       touchItem(input.itemId)
       updateSearchIndex({
         itemId: input.itemId,
         workspaceId: input.workspaceId,
         title: titleFromMarkdown(input.content, input.fallbackTitle),
         content: input.content,
       })
     }
     ```
  2. Replace the 5 repeated `upsertDocument` + `touchItem` + `updateSearchIndex` blocks inside `tx(() => { ... })` with calls to `syncPublishedDocument(...)`.
- **Do NOT change:** Any `tx()` boundaries, Git commit calls, write intent/idempotency calls, or proposal routing logic.
- **Verification:**
  ```bash
  pnpm typecheck && pnpm lint && pnpm test tests/server/documents.test.ts tests/server/recovery.test.ts tests/server/proposals.test.ts
  ```

---

### - [x] T-16: Extract `SidebarContextMenu` from `src/components/shell/app-shell.tsx`
- **Why:** `src/components/shell/app-shell.tsx` is 802 lines; extracting the right-click tree context menu keeps `SidebarContent` concise and easier to maintain.
- **Files to read:**
  - `src/components/shell/app-shell.tsx` (lines 450–575)
- **Files to create / modify:**
  - Create: `src/components/shell/sidebar-context-menu.tsx`
  - Modify: `src/components/shell/app-shell.tsx`
- **Steps:**
  1. Create `src/components/shell/sidebar-context-menu.tsx` (`"use client"`) exporting `SidebarContextMenu` with clean props for `menuRef`, `item`, `x`, `y`, `activeSlug`, `isPinned`, `onClose`, `onTogglePin`, and `onNavigate(href: string)`.
  2. Move the floating `role="menu"` context menu JSX (Open, Pin/Unpin, Edit, History, Access, Download Markdown) into `SidebarContextMenu`.
  3. Render `<SidebarContextMenu ... />` inside `app-shell.tsx` and remove any imports from `app-shell.tsx` that are no longer used there.
- **Do NOT change:** Any menu item label, `role="menuitem"`, keyboard arrow-key handling, or route URLs.
- **Verification:**
  ```bash
  pnpm typecheck && pnpm lint
  ```

---

### - [x] T-17: Extract `EditorStatusBanners` from `src/components/editor/document-editor-core.tsx`
- **Why:** `src/components/editor/document-editor-core.tsx` is 853 lines; extracting the status/conflict/stale-draft/error banners trims ~120 lines of JSX cleanly.
- **Files to read:**
  - `src/components/editor/document-editor-core.tsx` (lines 650–785)
- **Files to create / modify:**
  - Create: `src/components/editor/editor-status-banners.tsx`
  - Modify: `src/components/editor/document-editor-core.tsx`
- **Steps:**
  1. Create `src/components/editor/editor-status-banners.tsx` (`"use client"`) exporting `EditorStatusBanners` that renders the 6 conditional banners (`modeNotice`, `requireApproval && !notice`, `notice`, `status === "conflict"`, `staleDraft && status !== "conflict"`, and `message`).
  2. Pass the required values and callbacks (`onViewLatest`, `onCompareDraft`, `onOpenOverwrite`, `onOpenReload`, `onOpenDiscard`) from `DocumentEditorCore`.
  3. Remove unused imports from `document-editor-core.tsx` if any become unused.
- **Do NOT change:** Any `role="alert"`, `role="status"`, button labels, or copy text.
- **Verification:**
  ```bash
  pnpm typecheck && pnpm lint
  ```

---

## Group E — Wave 2: Server & Security Utility Tests

### - [x] T-18: Add unit tests for `src/server/errors.ts`
- **Why:** Every API route, Server Action, and MCP tool relies on `AppError` subclasses and `publicError()` to map errors safely without leaking internal stack traces.
- **Files to read:**
  - `src/server/errors.ts`
- **Files to create:**
  - `tests/server/errors.test.ts`
- **Steps:**
  1. Write Vitest tests covering:
     - All error classes (`AppError`, `NotFoundError`, `ForbiddenError`, `ConflictError`, `InvalidInputError`, `UnauthorizedError`, `ScopeRequiredError`) — verify `.code`, `.status`, `.message`, `.details`, and `isAppError(err) === true`.
     - `isAppError` returns `false` for plain `Error`, strings, `null`, and plain objects.
     - `publicError(appErr)` preserves `code`, `message`, `status`, and `details`.
     - `publicError(new Error("db path leaked"))` sanitizes to `{ code: "internal_error", message: "Something went wrong", status: 500 }`.
- **Verification:**
  ```bash
  pnpm typecheck && pnpm lint && pnpm test tests/server/errors.test.ts
  ```

---

### - [x] T-19: Add unit tests for `src/server/auth/password.ts`
- **Why:** Password hashing and constant-time verification are security-critical and currently lack direct unit tests for malformed hash strings.
- **Files to read:**
  - `src/server/auth/password.ts`
- **Files to create:**
  - `tests/server/password.test.ts`
- **Steps:**
  1. Write Vitest tests covering:
     - `hashPassword("secret-123")` produces a `scrypt$...` string with 6 `$`-delimited parts, and two hashes of the same password differ (unique random salt).
     - `verifyPassword("secret-123", hash)` returns `true`; `verifyPassword("wrong", hash)` returns `false`.
     - `verifyPassword("x", null)`, `verifyPassword("x", "")`, `verifyPassword("x", "bcrypt$1$2$3$4$5")`, `verifyPassword("x", "scrypt$abc$8$1$aa$bb")`, and truncated hash strings all return `false` without throwing.
- **Verification:**
  ```bash
  pnpm typecheck && pnpm lint && pnpm test tests/server/password.test.ts
  ```

---

### - [x] T-20: Add unit tests for `src/server/http.ts`
- **Why:** `assertSameOrigin`, `noStore`, `jsonResponse`, and `errorResponse` enforce CSRF origin checks and private no-store cache headers on API endpoints.
- **Files to read:**
  - `src/server/http.ts`
  - `src/server/config.ts`
- **Files to create:**
  - `tests/server/http.test.ts`
- **Steps:**
  1. Write Vitest tests covering:
     - `assertSameOrigin`: allows requests with no `Origin` header, allows requests with an `Origin` present in `config.allowedOrigins`, and throws `AppError` (`code: "forbidden_origin"`, `status: 403`) for a disallowed origin (`"https://evil.example"`).
     - `noStore`: sets `cache-control: private, no-store` and `vary: Cookie, Authorization` while preserving custom headers passed in.
     - `jsonResponse({ ok: true }, 201)`: returns status `201`, JSON body `{ ok: true }`, and `noStore` headers.
     - `errorResponse(new ConflictError("abc123"))`: returns status `409` with `{ error: { code: "conflict", message: ..., currentRevision: "abc123" } }`.
     - `errorResponse(new Error("secret"))`: returns status `500` with `{ error: { code: "internal_error", message: "Something went wrong" } }`.
- **Verification:**
  ```bash
  pnpm typecheck && pnpm lint && pnpm test tests/server/http.test.ts
  ```

---

### - [x] T-21: Add unit tests for `normalizeSearchText` in `src/server/search/index.ts`
- **Why:** `normalizeSearchText` normalizes Arabic/Persian character variants (`ي`→`ی`, `ك`→`ک`, ZWNJ→space) and whitespace before FTS5 indexing.
- **Files to read:**
  - `src/server/search/index.ts`
- **Files to create:**
  - `tests/server/search-normalize.test.ts`
- **Steps:**
  1. Write Vitest tests for `normalizeSearchText` covering:
     - Collapsing multiple spaces, tabs, and newlines, and trimming leading/trailing whitespace.
     - Converting Arabic yeh (`ي`) to Persian yeh (`ی`) and Arabic kaf (`ك`) to Persian kaf (`ک`).
     - Replacing ZWNJ (`\u200c`) with a space (`"می\u200cشود"` → `"می شود"`).
     - NFC Unicode normalization (decomposed `"e\u0301"` equals composed `"é"`).
- **Verification:**
  ```bash
  pnpm typecheck && pnpm lint && pnpm test tests/server/search-normalize.test.ts
  ```

---

## Group F — Wave 2: Frontend Storage & UI Component Tests

> Note: `vitest.ui.config.ts` runs all files matching `tests/ui/**/*.test.tsx` in jsdom.

### - [x] T-22: Add jsdom tests for `src/components/editor/draft-storage.ts`
- **Why:** Browser draft persistence (`readDraft`, `writeDraft`, `clearStoredDraft`, `hasStoredDraft`) and heading helpers (`splitLeadingHeading`, `combineHeadingAndBody`) protect users from losing edits.
- **Files to read:**
  - `src/components/editor/draft-storage.ts`
- **Files to create:**
  - `tests/ui/draft-storage.test.tsx`
- **Steps:**
  1. Clear `window.localStorage` in `beforeEach`.
  2. Test `writeDraft`, `readDraft`, `hasStoredDraft`, and `clearStoredDraft` (including legacy `nocs:draft:<id>:<rev>` key migration and cleanup).
  3. Test `splitLeadingHeading` and `combineHeadingAndBody` with leading `# Title`, missing heading, multiline bodies, and empty title.
- **Verification:**
  ```bash
  pnpm typecheck && pnpm lint && pnpm test:ui
  ```

---

### - [x] T-23: Add jsdom tests for `src/components/shell/sidebar-storage.ts`
- **Why:** Sidebar collapse state, tree expansion persistence, and tree traversal helpers (`toTreeItems`, `collectFolders`, `ancestorFolderIds`, `hrefById`) run on every workspace page.
- **Files to read:**
  - `src/components/shell/sidebar-storage.ts`
- **Files to create:**
  - `tests/ui/sidebar-storage.test.tsx`
- **Steps:**
  1. Clear `window.localStorage` in `beforeEach`.
  2. Test `setSidebarCollapsedStored` / `getSidebarCollapsedSnapshot` / `subscribeSidebar` (subscriber notified on change and unsubscribed cleanly).
  3. Test `writeStoredExpanded` / `readStoredExpandedRaw`.
  4. Test `toTreeItems`, `collectFolders`, `ancestorFolderIds` (nested folders & missing ID), `hrefById`, and `isEditableElement` (`<input>`, `<textarea>`, `contentEditable`, plain `<div>`).
- **Verification:**
  ```bash
  pnpm typecheck && pnpm lint && pnpm test:ui
  ```

---

### - [x] T-24: Add jsdom UI tests for `DiffView`, `diffStats`, and `DraftDiff`
- **Why:** Diff rendering is core to History review and conflict resolution.
- **Files to read:**
  - `src/components/history/diff-view.tsx`
  - `src/components/editor/draft-diff.tsx`
- **Files to create:**
  - `tests/ui/diff-components.test.tsx`
- **Steps:**
  1. Test `diffStats` on empty diffs, multi-hunk unified diffs, and diffs with `diff --git` / `---` / `+++` headers.
  2. Test `<DiffView diff="" />` renders `"No changes between these versions."`.
  3. Test `<DiffView diff={sampleUnifiedDiff} />` renders hunk headers, added lines, and removed lines.
  4. Test `<DraftDiff latest="line 1\nline 2" draft="line 1\nline 3" />` renders added/removed lines and summary counts cleanly.
- **Verification:**
  ```bash
  pnpm typecheck && pnpm lint && pnpm test:ui
  ```

---

### - [x] T-25: Add jsdom UI tests for `ActorAttribution` and `access-helpers`
- **Why:** `ActorAttribution` and `access-helpers` render identity badges, AI agent labels, and plain-language ACL decision reasons across Reading, History, and Access screens.
- **Files to read:**
  - `src/components/shared/actor-attribution.tsx`
  - `src/components/access/access-helpers.tsx`
- **Files to create:**
  - `tests/ui/attribution-and-access.test.tsx`
- **Steps:**
  1. Test `actorKind`, `sourceLabel` (`"full"` vs `"non-web"`), `actorTypeLabel`, and `describeActor` from `actor-attribution.tsx`.
  2. Test `<ActorAttribution />` rendering for a human web user and an AI agent via MCP (verifying `"AI agent"` and `"via MCP"` appear).
  3. Test `reasonText`, `principal`, `capabilityLabel`, `<CapabilityBadge />`, `<EffectBadge />`, and `<NewFilePreviewSection />` from `access-helpers.tsx`.
- **Verification:**
  ```bash
  pnpm typecheck && pnpm lint && pnpm test:ui
  ```
