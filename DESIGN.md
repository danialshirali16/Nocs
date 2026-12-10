# Nocs — Design

## Identity

**Emerald Workspace.** Nocs is a calm, crisp self-hosted workspace for private Markdown runbooks and scoped MCP AI agents. Documents stay pure UTF-8 `.md` files on disk, every save is an attributed Git revision, and people and agents work inside the same transparent, deny-by-default room.

The interface uses pure white paper surfaces, cool-neutral sidebar framing, crisp charcoal ink, and restrained **emerald** accents (`#117a46` light / `#34b876` dark) for active location, primary actions, and verified agent attribution. Optional document covers and page icons live in SQLite metadata so raw Markdown stays completely clean.

## Color tokens

Light (`:root`):

| Token | Value | Role |
| --- | --- | --- |
| `--background` | `#FFFFFF` | Document canvas |
| `--sidebar` | `#F7F7F6` | Navigation rail |
| `--foreground` | `#171918` | Primary ink |
| `--muted` / `--muted-foreground` | `#F4F5F4` / `#5C635F` | Subtle fills and secondary metadata |
| `--primary` | `#117A46` | Emerald: primary action, active mark, focus |
| `--primary-foreground` | `#FFFFFF` | Text on emerald |
| `--accent` | `#EFF1EF` | Hover / neutral tint |
| `--accent-subtle` / `--accent-subtle-foreground` | `#E7F6EE` / `#0E663A` | Active tree row, verified agent badge |
| `--destructive` | `#C0322D` | Clay-red: destructive, deny rules, errors |
| `--border` / `--sidebar-border` / `--ring` | `#E6E8E6` / `#ECECEA` / `#117A46` | Hairline rules and focus ring |
| `--radius` | `0.5rem` | Crisp modern corners (8px); pill geometry for top-bar and `New` controls |

Dark (`.dark`, and system preference via `prefers-color-scheme`): deep neutral charcoal `#141615`, raised sidebar `#191B1A`, crisp ink `#EEF0EE`, muted `#969E99`, bright emerald `#34B876` with `#091A11` foreground, and subtle emerald wash `#132B1F` with `#6EE0A4`.

Contrast checks (WCAG 2.1):

| Pair | Ratio |
| --- | --- |
| ink (`#171918`) on canvas (`#FFFFFF`) | 17.5:1 |
| muted (`#5C635F`) on canvas (`#FFFFFF`) | 6.1:1 |
| muted (`#5C635F`) on sidebar (`#F7F7F6`) | 5.7:1 |
| primary (`#117A46`) on canvas (`#FFFFFF`) | 5.45:1 |
| accent-subtle-fg (`#0E663A`) on accent-subtle (`#E7F6EE`) | 6.6:1 |
| destructive (`#C0322D`) on canvas (`#FFFFFF`) | 5.3:1 |
| dark ink (`#EEF0EE`) on dark canvas (`#141615`) | 15.8:1 |
| dark muted (`#969E99`) on dark canvas (`#141615`) | 6.5:1 |
| dark primary (`#34B876`) on dark canvas (`#141615`) | 7.6:1 |
| dark primary-fg (`#091A11`) on dark primary (`#34B876`) | 7.9:1 |

## Typography

- **Instrument Sans** — UI chrome, headings, and reading prose (`16px` / `1.625` body; tight tracking on document `H1` and section headings).
- **JetBrains Mono** — raw Markdown, code blocks, revision IDs, file paths, and inline code.
- **Vazirmatn** — Arabic-script fallback for Persian content with `unicode-bidi: plaintext` per block so RTL and mixed-direction runbooks remain natural.

All fonts are vendored as local `woff2` assets via `next/font/local`; nothing is fetched at runtime.

## Layout & Web-Native Shell

```
┌──────────────────┬─────────────────────────────────────────────────────────┐
│ [🟢 Product ⌄] 🔍🔔│ Home › … › Release Notes › Doc  [AA][AR] [Access] [🕒|★|⋮]│
│ [   ✎  New     ] │─────────────────────────────────────────────────────────│
│                  │ ░░░░░░░░ (Optional 76px Cover Strip) ░░░░░░░░░░░░░░░░░░ │
│  🏠 Home         │        [📄] (Optional 52px Icon Badge)                  │
│  🕒 Recents      │        2026 Q4 Release Notes                            │
│                  │        Updated 2h ago · Amina Rahimi · rev ca5a8259     │
│  Pinned          │                                                         │
│   📄 Runbook A   │        ## Introduction                                  │
│                  │        Click directly on desktop to edit inline;        │
│  Documents     3 │        raw Markdown, Preview, and History stay 1 click  │
│  ▸ 📁 Handbook   │        away.                                            │
│  ▾ 📁 Release    │                                                         │
│      📄 Q4 Notes │                                                         │
│                  │                                                         │
│  🔑 Tokens & MCP │                                                         │
│  🛡️ Admin        │                                                         │
│ ──────────────── │                                                         │
│ [AR] Amina  ☾ ?  │                                                         │
└──────────────────┴─────────────────────────────────────────────────────────┘
```

- **Web-native chrome**: No fake OS traffic lights or nested in-app browser tabs. Native browser tabs pair with `⌘K` search (with quick-jump Pinned & Recents), global `New`, `Recents`, SQLite-persisted `Pinned`, and the `🔔` **Agent Activity** inbox.
- **Inline click-to-edit with runbook safety**:
  - On desktop (`≥ 640px`), authorized editors can click prose or the document title (without dragging a selection or clicking links/buttons/code) to edit directly in place; `E` or the top-bar `Edit` button also activates editing.
  - On mobile (`< 640px`, `390×844` on-call reading), tap-to-edit is disabled so scrolling and tapping **Copy code** never trigger the keyboard accidentally.
  - Visual mode activates automatically when `checkMarkdownFidelity` passes; otherwise raw Markdown opens cleanly with an explanatory note.
- **Optional covers & icons**: Off by default, pure CSS / curated icons or single emoji, stored in SQLite (`item_presentation`) so `.md` files remain pure Markdown.

## Components & Accessibility

- Built on **shadcn/ui (`ui-sdk-nova`)** wrapping `@ui-sdk/react`, plus UI SDK `Tree` and `AgentBridge`.
- Visible `2px` emerald focus rings on all keyboard-reachable controls; `prefers-reduced-motion` disables transitions.
- Strict **A3 confidentiality**: hidden items return identical `404` / empty states across tree, pins, recents, agent inbox, search, history, diffs, raw downloads, and MCP.

## Voice

Plain verbs, sentence case, active voice. "Save changes" produces `"saved · <revision>"`. Conflicts state clearly what happened and offer "Reload latest", "Compare", or "Save over latest". Access text names the deciding rule rather than implying a verdict.
