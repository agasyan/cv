# DESIGN.md: Agas Yanpratama resume

The design of the resume site and its PDFs, called "Index". Read it before any UI or PDF change, then run the checklist at the bottom. Content rules live in [`RESUME-BEST-PRACTICE-CONTENT.md`](RESUME-BEST-PRACTICE-CONTENT.md); voice in [`PERSONALIZED.md`](PERSONALIZED.md).

## Principle

A recruiter who only skims should leave with four things: who this is, what they achieved, where they worked, and what they know. The first screen answers the first three: an indigo masthead with the name and four key numbers, then a linked table of every job and degree. Skills come next. Below that, one grid: labels on the left, evidence on the right, a dark rule above each section.

## Tokens

Every color is in `src/design/tokens.ts`, for the page, the PDFs, the icon and `theme-color`. Classes use the names below (`bg-page`, `text-muted`). `npm test` checks contrast and that no other file holds a hex color. No muted text by opacity.

| Token | Light | Dark | Role |
|---|---|---|---|
| `page` | `#ffffff` | `#12141f` | Page |
| `ink` | `#14172a` | `#e3e5ee` | Text, 2px section rules |
| `muted` | `#555a70` (6.8:1) | `#a2a7bc` (7.7:1) | Dates, teams, stack |
| `line` | `#d6d9e4` | `#30354a` | 1px rules between entries |
| `accent` | `#2b3a8f` (10:1) | `#b3bdff` (10.2:1) | Section headings, employers in the table, bold metrics, bullets, focus ring |
| `tint` | `#eef0f9` | `#1e2233` | Table row hover, linked role |

The masthead (`.masthead`) redefines the same tokens, the same in light and dark: `#1f2a6b` band, white text, `#cdd3f3` muted (8.9:1), and `highlight` `#ffd27a` (9.2:1) for the key numbers only.

The photo is round; buttons have a 4px radius. No shadows, gradients, cards or badges.

## Typography

One family, **Schibsted Grotesk**. `src/web/assets/fonts/` holds the variable web font (400 to 900, Latin plus arrows). The Fontsource package lacks `→`, which the resume uses.

| Role | Size / weight |
|---|---|
| Name | `clamp(2.5rem, 8vw, 5.25rem)` / 800, line 0.98 |
| Key numbers | 1.75rem, 2.25rem from 1024px / 800 |
| Headline | 1.25rem, 1.5rem from 1024px / 600 |
| Section heading | 1.25rem / 700, accent |
| Company, project | 1.5rem / 700 |
| Job title | 1.125rem / 700 |
| Summary | First sentence 1.5rem / 700, the rest as body, max 40rem |
| Body, bullets | 1rem, 1.0625rem from 640px, line 1.6, max 38rem |
| Label column details | 0.9375rem, muted |

Dates use tabular figures and never wrap. Sentence case everywhere.

## Web page

Order: masthead (photo, name, headline, contacts, PDF buttons, key numbers, theme button), At a glance, Summary, Skills, Experience, Projects, Education, Publication, Certifications when present, footer. `Section.astro` and `Entry.astro` hold the grid; use them for anything new.

| Width | Layout |
|---|---|
| < 640px | One column. Photo 88px. Key numbers 2 × 2. LinkedIn and GitHub show as names. Glance rows show the title, then "Company · dates". |
| 640–1023px | Glance rows become three columns with dates on the right. Skills get two columns. |
| ≥ 1024px | 15rem label column, 3rem gap, content. The company label stays in view beside its bullets. |

- **Key numbers** come from `highlights` in the YAML. Every figure must also be in a bullet or the summary.
- **At a glance** is built from the YAML: one row per role, then one per degree. A role links to its section, which gets a tint behind its title.
- **Download PDF** is the only filled button; **1-page PDF** is outlined. Both are `.btn` in `src/web/styles.css`.
- **Motion:** none, except smooth scroll without reduced motion.
- **Versions are decided in code, never on the page:** `src/config.ts` sets the live one.
- **Local-only phone PDFs** show as a plain line under the buttons in `npm run dev`, never in a production build.
- The photo is web only.

## PDF

Two variants, both built from the same YAML: **full** (`/resume.pdf`, 2 pages max) and **compact** (`/resume-compact.pdf`, exactly 1 page). The layout is in `src/pdf/document.ts` and `blocks.ts`, the type sizes in `render.ts`; static Schibsted Grotesk weights are in `src/pdf/fonts/`.

- A4, one column, real selectable text, ATS-safe: no tables, text boxes, images or icons. Contact details sit in the body, not a header.
- **Type size adapts.** The build uses the largest size, from 10.4pt down, that fits the page budget (smallest: 9.4pt full, 9.2pt compact). It fails only if the smallest does not fit.
- Same look as the web, but formal: white paper with a thin indigo bar on top, a dark rule above each section, headings, metrics and bullets in accent, dates on the right. The first sentence of the summary is semibold. No key-numbers line: the figures already stand out in the bullets.
- Words with a hyphen or slash never break across lines, because text extraction would join them ("per-variant" becomes "pervariant").
- Bullets never split across pages, and a heading never sits alone at a page bottom.

| | Full | Compact |
|---|---|---|
| Summary | `summary` | `summaryCompact` |
| Bullets | all | the `compact` picks per role and project (default: the first) |
| Company stack lines, project tagline, publications, certifications | shown | left out |
| Skills | all groups | groups without `compact: false` |

## Accessibility

- WCAG AA contrast for every text pairing. `npm run verify` computes the ratios; update the ones in the token table when a color changes.
- Links are underlined (glance rows on hover). Every link and button is at least 44px tall.
- Skip link first in `<body>`. Visible focus rings. Dark mode follows the OS until the visitor picks one, and the choice persists.
- Slash-joined terms of 18+ characters may wrap after each slash. Bold metrics never wrap.
- Printing uses the light colors and hides the buttons, theme button and footer.

## Delivery checklist

`npm run verify` checks page limits, PDF text, contrast, sideways scroll, link and button height, and that the glance table is in view. Check by hand:

- [ ] The pictures from `npm run look` match this file, on phone and desktop, light and dark.
- [ ] On a phone the first two jobs sit below the key numbers, and no bullet splits across PDF pages.
- [ ] Keyboard use, focus and the theme button work in Chrome, WebKit and Firefox.
