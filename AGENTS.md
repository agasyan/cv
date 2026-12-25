# AGENTS.md

Resume as code: `src/data/resumes/YYYY-MM.yaml` builds one web page and two PDFs with Astro and pdfmake. The README has the file map, the YAML fields and the deploy steps.

## Commands

- `npm run verify`: every check. Run it before each commit; it must pass before a merge.
- `npm run dev`: site at `localhost:4321`, any version at `/v/<YYYY-MM>/`, its PDFs at `/resume/<YYYY-MM>.pdf` and `-compact.pdf`.
- Cloud sessions run `npm ci` on start (`.claude/settings.json`).

## Rules

- **Facts:** never invent or guess a number, date, title or skill. Every figure needs a source; ask when unsure.
- **Privacy:** this repo is public. No phone number, internal ticket IDs, client names, confidential projects or other people's data in files, commit messages or PRs. The phone lives only in the gitignored `.env`.
- **Versions:** published resume files are history: add a new `YYYY-MM.yaml` instead of editing an older one. `src/config.ts` picks the live version, never the page.
- **PDFs:** full is at most 2 pages, compact exactly 1. Selectable text, one column, no tables or images. Over budget: change the `compact` picks or shorten bullets.
- **Deploy:** only `npm run deploy` on `main`, only when asked. It writes and commits `deploy.json`; never edit that by hand.
- **Free plans only:** no GitHub Actions or paid services.

## Read first

- Web or PDF design: `guidelines/DESIGN.md`. Check phone and desktop, light and dark.
- Resume text: `guidelines/RESUME-BEST-PRACTICE-CONTENT.md`, then `guidelines/PERSONALIZED.md` for the owner's voice.
- Keep comments to what the code cannot say, and add no new Markdown files.
