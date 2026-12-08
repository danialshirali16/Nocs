# Folio — Design

## Identity

**Reading Room.** Folio is a working desk for an organization's documents, not a dashboard. The interface should feel like a well-kept reading room: paper, ink, a card catalog, a ruled margin, and restrained moss-green marks for the things that matter. Agents are part of the same room, so the interface is deliberately legible to them too.

The identity avoids the default generated-editorial recipe (near-`#F4F1EA` paper + serif + terracotta). Paper here is `#F2F1EA`, action is **moss**, clay appears only for destructive and conflict states, and monospace is confined to raw Markdown and revision metadata. There are no gradients, glass panels, or uniform rounded-card grids.

## Color tokens

Light (`:root`):

| Token | Value | Role |
| --- | --- | --- |
| `--background` | `#F2F1EA` | Page paper |
| `--foreground` | `#1B1F1A` | Ink |
| `--card` / `--popover` | `#F7F6F0` / `#FBFAF5` | Raised surfaces |
| `--primary` | `#2F5A3A` | Moss: action, active tree row, links |
| `--primary-foreground` | `#F7F5EE` | Text on moss |
| `--muted` / `--muted-foreground` | `#E9E7DC` / `#5E635A` | Quiet fills and secondary text |
| `--accent` | `#E3E7DD` | Hover / selected tint |
| `--destructive` | `#A9502F` | Clay: destructive, conflict, errors |
| `--border` / `--input` / `--ring` | `#D8D6CB` / `#C9C7BB` / `#3E6B49` | Rules, control edges, focus |
| `--radius` | `0.375rem` | Square-ish corners (6px) |

Dark (`.dark`, and system preference through `prefers-color-scheme`): forest ink `#12160F`, warm paper text `#E9E6DA`, card `#171C14`, moss lightened to `#8FB79A` with `#10150F` on it, clay `#D98763`. Dark mode is its own character, not an inversion.

Contrast checks (WCAG 2.1):

| Pair | Ratio |
| --- | --- |
| ink on paper | 14.75:1 |
| muted on paper | 5.44:1 |
| muted on muted | 4.97:1 |
| moss on paper | 7.01:1 |
| paper on moss | 7.28:1 |
| clay on paper | 4.79:1 |
| text on dark | 14.64:1 |
| muted on dark | 8.13:1 |
| light moss on dark | 8.20:1 |
| dark on light moss | 8.28:1 |
| clay on dark | 6.62:1 |

## Typography

- **Newsreader** — document titles and reading. Optical sizing on; body 17px / 1.72; headings 1.16 line-height with slight negative tracking. Serif body is deliberate: this is a reading product.
- **Instrument Sans** — UI chrome, labels, controls, tables' headers.
- **JetBrains Mono** — raw Markdown, revisions, commit hashes, the small metadata line under a title.
- **Vazirmatn** — Arabic-script fallback for Persian content, so RTL documents keep a designed typeface rather than a system fallback.

All fonts are vendored as woff2 and loaded with `next/font/local`; nothing is fetched at runtime.

Type scale: 4xl/5xl document title, 3xl page title, xl section heading, sm body UI, 0.68–0.7rem mono metadata. Small labels are sentence-case, not tracked-out all-caps. The one deliberate all-caps treatment is the tiny mono eyebrow (`RELEASE NOTES`, `SETTINGS`) — it marks place, not decoration.

## Layout

```
┌──────────────┬────────────────────────────────────────────┐
│ FOLIO        │  ← Back to folder                 Edit  ⋯  │
│ [Product  ▾] │  RELEASE NOTES                             │
│ ⌕ Search ⌘K  │  2026 Q4 Release Notes          ← serif    │
│              │  rev c3542053 · updated 6 Dec · 1 KB       │
│ ▾ Handbook   │  ─────────────────────────────────────     │
│   onboarding │  │  The product team ships…                │
│ ▾ Release    │  │                                        │
│   2026 Q3    │  │  ## What changed                       │
│ ▸ 2026 Q4    │  │  • Search respects access…             │
│   HR    🔒   │  │                                        │
│              │  │  ## Rollout                            │
│ ☾  Amina  ▾  │  │  | Group | Window |                    │
└──────────────┴────────────────────────────────────────────┘
```

- A 17rem card-catalog sidebar: workspace select, search, tree, theme and account at the foot. It collapses to a 3.5rem rail and becomes a sheet under 768px.
- The reading column is ~68ch inside a ruled left margin. A small moss dot marks the top of the rule; revision metadata sits above it. The rule is structure, not ornament.
- Edit, History, and Access are toolbar actions; history/access open as their own pages so the reading view stays quiet.
- Folder pages use hairline-divided rows, folders first, with a mono revision line under each document. No card grid.

## Components

- **shadcn/ui generated on the UI SDK base** (`components.json` style `ui-sdk-nova`). Every interactive shadcn component wraps `@ui-sdk/react`; generated wrappers live in `src/components/ui`.
- **UI SDK directly** for the folder `Tree`, and for the agent bridge (`createAgent` + `registerTools`).
- Utility classes carry the Reading Room tokens. `@layer ui-sdk;` is declared first; `web.css` is intentionally not imported because the shadcn wrappers already supply the control look.
- The visual editor (TipTap) is a page-level surface, never inside a dialog. Its toolbar uses the generated Toggle/Button parts, so agents can operate formatting.
- Reading markup is server-rendered from `react-markdown` + GFM; raw HTML is skipped. Reading blocks use `unicode-bidi: plaintext` for per-paragraph direction.

## Motion and states

Motion is limited to state feedback: tree expansion, popup enter/exit, and the save status line. No page-load choreography. Focus is a 3px moss ring. Disabled controls keep their label and reduce contrast; invalid fields use clay. Empty states explain the next action in plain language.

## Voice

Plain verbs, sentence case, active voice. "Save" produces "saved · `<revision>`". A conflict says what happened and offers "Reload latest" or "Review diff"; it never says "Oops". Access text states the deciding rule ("Allowed by a rule at Release Notes") rather than implying a verdict.
