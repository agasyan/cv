// `npm run verify`: test, type-check, build, then check every resume version, the layout and the phone scan.
// Prints only what is wrong.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { extractText } from 'unpdf';
import { PDF_MAX_PAGES } from '../src/resume/variants.ts';
import { checkPage } from './check-page.js';
import { buildPreviews, failure, openBrowser, PREVIEW_DIR, serve } from './site.js';

const PDF_SECTIONS = ['Summary', 'Experience', 'Skills', 'Education'];
// Indonesian mobile numbers (08…, 628…) and any +<country code> number, with or without separators.
const PHONE = /(?<!\d)(?:\+?62[\s().-]*8|08)\d(?:[\s().-]*\d){6,}|\+\d{1,3}(?:[\s().-]*\d){8,}/;
const TEXT_FILE = /\.(astro|css|example|html|js|json|jsonc|md|mjs|py|svg|toml|ts|txt|xml|ya?ml)$|^[^.]+$|_headers$/;

const problems = [];
const expect = (ok, message) => ok || problems.push(message);

// The two builds share Astro's image cache, so they run one after the other, beside the tests and the type check.
const build = failure('npm', ['run', 'build']);
const steps = {
  'npm test': failure('npm', ['test']),
  'npm run check': failure('npm', ['run', 'check']),
  'npm run build': build,
  'The build of all versions': build.then((failed) => (failed ? null : buildPreviews())),
};
const outputs = await Promise.all(Object.values(steps));
const failed = Object.keys(steps).filter((_, i) => outputs[i]);
if (failed.length) {
  console.error(`${outputs.filter(Boolean).join('\n\n')}\n\nverify: ${failed.join(', ')} failed.`);
  process.exit(1);
}

if (existsSync('.env')) process.loadEnvFile('.env');
const ownPhone = (process.env.RESUME_PHONE ?? '').replace(/\D/g, '').replace(/^(62|0)/, '');

function checkNoPhone(file, text) {
  const hasOwn = ownPhone.length >= 7 && text.replace(/[\s().+-]/g, '').includes(ownPhone);
  expect(!hasOwn && !PHONE.test(text), `${file} contains a phone number.`);
}

// Whitespace is ignored when comparing text: lines wrap differently.
const squash = (text) => text.replace(/\s/g, '');
const ENTITIES = { '&#39;': "'", '&quot;': '"', '&lt;': '<', '&gt;': '>', '&amp;': '&' };
const htmlText = (html) => html.replace(/<[^>]+>/g, '').replace(/&(#39|quot|lt|gt|amp);/g, (entity) => ENTITIES[entity]).trim();

/** The page's links work, and the PDFs fit their page budget and say what the page says. */
async function checkVersion(dir, page, fullPdf, compactPdf) {
  const pageFile = path.join(dir, page, 'index.html');
  const html = readFileSync(pageFile, 'utf8');
  for (const [, link] of html.matchAll(/(?:href|src)="(\/[^"#?]*)/g)) {
    expect(existsSync(path.join(dir, link)), `${pageFile} links to ${link}, which was not built.`);
  }
  const email = html.match(/href="mailto:([^"]+)"/)?.[1];
  expect(email, `${pageFile} has no email link.`);
  const bullets = [...html.matchAll(/<ul data-bullets[^>]*>(.*?)<\/ul>/gs)]
    .flatMap(([, list]) => [...list.matchAll(/<li[^>]*>(.*?)<\/li>/gs)])
    .map(([, item]) => htmlText(item));
  expect(bullets.length > 0, `${pageFile} has no resume bullets.`);

  for (const [name, maxPages] of [[fullPdf, PDF_MAX_PAGES.full], [compactPdf, PDF_MAX_PAGES.compact]]) {
    const file = path.join(dir, name);
    const { totalPages, text } = await extractText(new Uint8Array(readFileSync(file)), { mergePages: true });
    expect(totalPages <= maxPages, `${file} has ${totalPages} pages; the limit is ${maxPages}.`);
    checkNoPhone(file, text);
    const missing = [...PDF_SECTIONS, email, ...(name === fullPdf ? bullets : [])].filter(
      (words) => words && !squash(text).includes(squash(words)),
    );
    for (const words of missing) problems.push(`${file}: missing or broken in the selectable text: "${words}"`);
  }
}

const versions = readdirSync(path.join(PREVIEW_DIR, 'v'));
await checkVersion('dist', '', 'resume.pdf', 'resume-compact.pdf');
for (const id of versions) await checkVersion(PREVIEW_DIR, `v/${id}`, `resume/${id}.pdf`, `resume/${id}-compact.pdf`);
for (const dir of ['dist/v', 'dist/resume']) expect(!existsSync(dir), `${dir} is preview-only but is in the production build.`);

const built = readdirSync('dist', { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => path.join(entry.parentPath, entry.name));
const tracked = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' })
  .split('\0')
  .filter((file) => file && file !== 'package-lock.json' && existsSync(file));
for (const file of [...built, ...tracked]) {
  if (TEXT_FILE.test(path.basename(file))) checkNoPhone(file, readFileSync(file, 'utf8'));
}

for (const file of tracked) expect(!file.startsWith('applications/'), `${file} is private: a tailored resume must not be in git.`);

const browser = await openBrowser();
if (browser) {
  const site = await serve('dist');
  problems.push(...(await checkPage(browser, `${site.url}/`, 'The page')));
  problems.push(...(await checkPage(browser, `${site.url}/404.html`, 'The 404 page')));
  site.close();
  await browser.close();
}

if (problems.length) {
  console.error(`verify: ${problems.length} problem(s)\n${problems.map((p) => `- ${p}`).join('\n')}`);
  process.exit(1);
}
console.log(`verify: all checks pass for ${versions.length} versions${browser ? '' : '. Layout not checked: Playwright is not installed'}.`);
