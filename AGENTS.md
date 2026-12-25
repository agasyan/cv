# AGENTS.md

Resume as code: `src/data/resumes/YYYY-MM.yaml` builds one web page and two PDFs with Astro and pdfmake. The README has the deploy steps.

## Commands

- `npm run verify`: every check, about 15 seconds. It prints only problems. Run it before each commit; it must pass before a merge.
- `npm test`: the resume data rules, in under a second.
- `npm run look`: pictures of the page and PDFs in `.look/`. Open them after any design change.
- `npm run look -- --compare main`: which pictures changed, for every version. A refactor must report none.
- `npm run dev`: site at `localhost:4321`, any version at `/v/<YYYY-MM>/`.

Cloud sessions run `npm ci` on start (`.claude/settings.json`).

## What to edit

| To change | Edit |
|---|---|
| Resume text | `src/data/resumes/<latest>.yaml` |
| A YAML field or content rule | `src/resume/schema.ts` |
| What is shown, and what the 1-page PDF leaves out | `src/resume/view.ts`: the page and both PDFs only draw this |
| Page order | `src/components/ResumePage.astro` |
| Top band: photo, name, buttons, key numbers | `src/components/Masthead.astro` |
| Jobs table at the top | `src/components/Glance.astro` |
| Other page sections | `Experience`, `Projects`, `Skills`, `Reference` (education, publications, certifications) in `src/components/`, on the shared `Section` and `Entry` grid |
| Web colors, print styles | `src/styles/global.css`; `verify` names the copies to update |
| PDF layout and type sizes | `src/pdf/build.ts`: one layout for both PDFs |
| Dates, links, `**metric**` markup | `src/resume/text.ts` |
| Live version | `src/config.ts` |
| Page limits, PDF file names | `src/resume/variants.ts` |
| Checks | `scripts/verify.js`, `check-page.js`, `check-colors.js` |

## Rules

- **Facts:** never invent or guess a number, date, title or skill. Every figure needs a source; ask when unsure.
- **Privacy:** this repo is public. No phone number, internal ticket IDs, client names, confidential projects or other people's data in files, commit messages or PRs. The phone lives only in the gitignored `.env`.
- **Versions:** published resume files are history: add a new `YYYY-MM.yaml` instead of editing an older one. `src/config.ts` picks the live version, never the page.
- **PDFs:** full is at most 2 pages, compact exactly 1. Selectable text, one column, no tables or images. Over budget: change the `compact` picks or shorten bullets.
- **Deploy:** only `npm run deploy` on `main`, only when asked. It writes and commits `deploy.json`; never edit that by hand.
- **Free plans only:** no GitHub Actions or paid services.

## Read first

- Web or PDF design: `guidelines/DESIGN.md`.
- Resume text: `guidelines/RESUME-BEST-PRACTICE-CONTENT.md`, then `guidelines/PERSONALIZED.md` for the owner's voice.
- Keep comments to what the code cannot say, and add no new Markdown files.
