// `npm run verify`: type-check, build, then check the output in dist/ and scan the repo for phone numbers.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { extractText } from 'unpdf';

const PDF_PAGES = { 'resume.pdf': [1, 2], 'resume-compact.pdf': [1, 1] };
const PDF_SECTIONS = ['Summary', 'Experience', 'Skills', 'Education'];
// Indonesian mobile numbers (08…, 628…) and any +<country code> number, with or without separators.
const PHONE = /(?<!\d)(?:\+?62[\s().-]*8|08)\d(?:[\s().-]*\d){6,}|\+\d{1,3}(?:[\s().-]*\d){8,}/;
const TEXT_FILE = /\.(astro|css|example|html|js|json|jsonc|md|mjs|py|svg|toml|ts|txt|xml|ya?ml)$|^[^.]+$|_headers$/;

const problems = [];
const expect = (ok, message) => ok || problems.push(message);

for (const script of ['check', 'build']) {
  try {
    execFileSync('npm', ['run', script], { stdio: 'inherit' });
  } catch {
    console.error(`verify: npm run ${script} failed.`);
    process.exit(1);
  }
}

if (existsSync('.env')) process.loadEnvFile('.env');
const ownPhone = (process.env.RESUME_PHONE ?? '').replace(/\D/g, '').replace(/^(62|0)/, '');

function checkNoPhone(file, text) {
  const hasOwn = ownPhone.length >= 7 && text.replace(/[\s().+-]/g, '').includes(ownPhone);
  expect(!hasOwn && !PHONE.test(text), `${file} contains a phone number.`);
}

const built = readdirSync('dist', { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => path.join(entry.parentPath, entry.name));
const tracked = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' })
  .split('\0')
  .filter((file) => file && file !== 'package-lock.json' && existsSync(file));
for (const file of [...built, ...tracked]) {
  if (TEXT_FILE.test(path.basename(file))) checkNoPhone(file, readFileSync(file, 'utf8'));
}

const html = readFileSync('dist/index.html', 'utf8');
const email = html.match(/href="mailto:([^"]+)"/)?.[1];
expect(email, 'dist/index.html has no email link.');
for (const [, link] of html.matchAll(/(?:href|src)="(\/[^"#?]*)/g)) {
  expect(existsSync(path.join('dist', link)), `dist/index.html links to ${link}, which was not built.`);
}
for (const dir of ['dist/v', 'dist/resume']) expect(!existsSync(dir), `${dir} is dev-only but was built.`);

// Every bullet on the page must be in the full PDF, word for word. Whitespace is ignored: lines wrap differently.
const squash = (text) => text.replace(/\s/g, '');
const decode = (text) => text.replaceAll('&#39;', "'").replaceAll('&quot;', '"').replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&');
const bullets = [...html.matchAll(/<ul data-bullets[^>]*>(.*?)<\/ul>/gs)]
  .flatMap(([, list]) => [...list.matchAll(/<li[^>]*>(.*?)<\/li>/gs)])
  .map(([, item]) => decode(item.replace(/<[^>]+>/g, '')).trim());
expect(bullets.length > 0, 'dist/index.html has no resume bullets.');

for (const [name, [min, max]] of Object.entries(PDF_PAGES)) {
  const file = `dist/${name}`;
  const { totalPages, text } = await extractText(new Uint8Array(readFileSync(file)), { mergePages: true });
  expect(totalPages >= min && totalPages <= max, `${file} has ${totalPages} pages; expected ${min} to ${max}.`);
  checkNoPhone(file, text);
  for (const word of [...PDF_SECTIONS, email]) {
    expect(!word || text.includes(word), `${file}: "${word}" is missing from the selectable text.`);
  }
  if (name === 'resume.pdf') {
    for (const b of bullets) expect(squash(text).includes(squash(b)), `${file}: this bullet is missing or broken: "${b}"`);
  }
}

if (problems.length) {
  console.error(`\nverify: ${problems.length} problem(s)\n${problems.map((p) => `- ${p}`).join('\n')}`);
  process.exit(1);
}
console.log('\nverify: types, build, page budgets, PDF text, links and phone scan all pass.');
