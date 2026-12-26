// `npm run look`: pictures of the page and the PDFs in .look/, to see a change.
//   npm run look -- 2026-10            another version
//   npm run look -- --compare main     what looks different from a branch or commit, for every version
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { buildPreviews, openBrowser, PREVIEW_DIR, serve } from './site.js';

const OUT = '.look';
const VIEWS = [
  { name: 'phone', width: 390, height: 844 },
  { name: 'desktop', width: 1280, height: 900 },
];

const { values, positionals } = parseArgs({ allowPositionals: true, options: { compare: { type: 'string' } } });

function fail(message) {
  throw new Error(message);
}

process.on('uncaughtException', ({ message }) => {
  console.error(`look: ${message}`);
  process.exit(1);
});

async function build(cwd) {
  const output = await buildPreviews(cwd);
  if (output) fail(`the build failed.\n${output}`);
}

/** Takes every picture of the given versions from the preview build in `root`. */
async function shoot(browser, root, versions, out) {
  mkdirSync(out, { recursive: true });
  const dir = path.join(root, PREVIEW_DIR);
  const site = await serve(dir);
  for (const id of versions) {
    await Promise.all(
      VIEWS.flatMap(({ name, ...viewport }) =>
        ['light', 'dark'].map(async (colorScheme) => {
          const page = await browser.newPage({ viewport, colorScheme });
          await page.goto(`${site.url}/v/${id}/`);
          await page.evaluate(async () => {
            await document.fonts.ready;
            // The date changes with every commit, so it is not a difference.
            document.querySelector('footer time')?.replaceChildren('date');
          });
          await page.screenshot({ path: path.join(out, `${id}-${name}-${colorScheme}.png`), fullPage: true });
          await page.close();
        }),
      ),
    );
    for (const pdf of [id, `${id}-compact`]) {
      const { error, status } = spawnSync('pdftoppm', ['-r', '110', '-png', path.join(dir, 'resume', `${pdf}.pdf`), path.join(out, `${pdf}-pdf`)]);
      if (error || status) fail('pdftoppm is needed for the PDF pictures (package poppler-utils, or poppler in Homebrew).');
    }
  }
  site.close();
}

const browser = (await openBrowser()) ?? fail('Playwright is needed. Cloud sessions have it; elsewhere run: npm install -g playwright');
rmSync(OUT, { recursive: true, force: true });
await build('.');
const all = readdirSync(path.join(PREVIEW_DIR, 'v')).sort();

if (values.compare) {
  const base = mkdtempSync(path.join(tmpdir(), 'cv-look-'));
  try {
    execFileSync('git', ['worktree', 'add', '--quiet', '--detach', base, values.compare]);
    const lockfile = (dir) => readFileSync(path.join(dir, 'package-lock.json'), 'utf8');
    if (lockfile('.') === lockfile(base)) symlinkSync(path.resolve('node_modules'), path.join(base, 'node_modules'));
    else execFileSync('npm', ['ci', '--no-audit', '--no-fund', '--loglevel=error'], { cwd: base });
    await build(base);
    if (!existsSync(path.join(base, PREVIEW_DIR, 'v'))) fail(`${values.compare} is too old to compare: it has no preview build.`);
    const before = readdirSync(path.join(base, PREVIEW_DIR, 'v'));
    await shoot(browser, base, before, `${OUT}/before`);
  } finally {
    execFileSync('git', ['worktree', 'remove', '--force', base]);
  }
  await shoot(browser, '.', all, `${OUT}/after`);
  const read = (side, file) => (existsSync(`${OUT}/${side}/${file}`) ? readFileSync(`${OUT}/${side}/${file}`) : Buffer.alloc(0));
  const files = [...new Set([...readdirSync(`${OUT}/before`), ...readdirSync(`${OUT}/after`)])].sort();
  const changed = files.filter((file) => !read('before', file).equals(read('after', file)));
  console.log(
    changed.length
      ? `look: ${changed.length} of ${files.length} pictures differ from ${values.compare}. See ${OUT}/before/ and ${OUT}/after/:\n${changed.join('\n')}`
      : `look: all ${files.length} pictures are identical to ${values.compare}.`,
  );
} else {
  const id = positionals[0] ?? all.at(-1);
  if (!all.includes(id)) fail(`there is no version ${id}. Versions: ${all.join(', ')}.`);
  await shoot(browser, '.', [id], OUT);
  console.log(`look: ${readdirSync(OUT).map((file) => `${OUT}/${file}`).join('\n      ')}`);
}
await browser.close();
