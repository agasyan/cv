// `npm run tailor`: resumes tailored to one job. They stay private: outside git, never on the site.
//   npm run tailor                         the list so far
//   npm run tailor -- new 26dec-acme       start one from the published version
//   npm run tailor -- 26dec-acme           check it, build both PDFs, and report
//   npm run tailor -- 26dec-acme --phone   with RESUME_PHONE from .env in the contact line
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { extractText } from 'unpdf';
import { renderResumePdf } from '../src/pdf/render.ts';
import { getPublished } from '../src/resume/load.ts';
import { allText, applicationsDir, findKeywords, loadTailored, tailoringTemplate } from '../src/resume/tailor.ts';
import { pdfFileName } from '../src/resume/variants.ts';

const DIR = applicationsDir();
const POSTING_TODO = 'TODO: paste the job posting here.\n';

process.on('uncaughtException', ({ message }) => {
  console.error(`tailor: ${message}`);
  process.exit(1);
});

function list() {
  const names = existsSync(DIR) ? readdirSync(DIR).filter((name) => existsSync(path.join(DIR, name, 'resume.yaml'))) : [];
  if (names.length === 0) return console.log('tailor: none yet. Start with: npm run tailor -- new 26dec-acme');
  for (const name of names.sort()) {
    try {
      const { company, role, url } = loadTailored(name).tailoring;
      console.log([name, company, role, url].filter(Boolean).join(' · '));
    } catch (error) {
      console.log(`${name} · ${error.message}`);
    }
  }
}

function create(name) {
  if (!/^[a-z0-9]+(-[a-z0-9]+)+$/.test(name ?? '')) throw new Error('name it like 26dec-acme: lowercase letters, numbers and hyphens.');
  const dir = path.join(DIR, name);
  if (existsSync(dir)) throw new Error(`${dir} already exists.`);
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, 'resume.yaml'), tailoringTemplate(getPublished()));
  writeFileSync(path.join(dir, 'posting.md'), POSTING_TODO);
  console.log(`tailor: fill in ${dir}/posting.md and ${dir}/resume.yaml, then run: npm run tailor -- ${name}`);
}

/** Pictures of the PDFs in .look/, where `pdftoppm` is installed. */
function takePictures(name, files) {
  const out = path.join('.look', name);
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  for (const [variant, file] of Object.entries(files)) spawnSync('pdftoppm', ['-r', '110', '-png', file, path.join(out, variant)]);
  return readdirSync(out).map((picture) => path.join(out, picture));
}

async function build(name, withPhone) {
  if (!existsSync(path.join(DIR, name, 'resume.yaml'))) throw new Error(`there is no ${name} in ${DIR}. Start with: npm run tailor -- new ${name}`);
  const { version, base, tailoring, rewordings, leftOut } = loadTailored(name);
  let phone;
  if (withPhone) {
    if (existsSync('.env')) process.loadEnvFile('.env');
    phone = process.env.RESUME_PHONE?.trim();
    if (!phone) throw new Error('--phone needs RESUME_PHONE in .env (see .env.example).');
  }

  const files = {};
  const texts = { base: allText(base) };
  for (const variant of ['full', 'compact']) {
    const pdf = await renderResumePdf(version, { variant, phone });
    files[variant] = path.join(DIR, name, pdfFileName(version, variant));
    writeFileSync(files[variant], pdf);
    texts[variant] = (await extractText(pdf, { mergePages: true })).text;
  }

  const lines = [`tailor: ${name} for ${tailoring.role} at ${tailoring.company}`, ...Object.values(files), ...takePictures(name, files)];
  const add = (title, items) => items.length > 0 && lines.push('', title, ...items.map((item) => `- ${item}`));

  const keywords = findKeywords(tailoring.keywords, texts);
  add('Asked for, and in both PDFs:', keywords.both);
  add('Asked for, and only in the 2-page PDF:', keywords.full);
  add('Asked for and in the base resume, but left out here:', keywords.leftOut);
  add('Asked for, but not in the resume. Ask the owner; never add it without proof:', keywords.gap);
  add(
    'Reworded. Check that each says the same as before:',
    rewordings.map(({ where, was, now, newWords }) => `${where}\n    was: ${was}\n    now: ${now}\n    new words: ${newWords.join(', ') || 'none'}`),
  );
  add('Left out:', leftOut);

  const postingFile = path.join(DIR, name, 'posting.md');
  const posting = existsSync(postingFile) ? readFileSync(postingFile, 'utf8') : '';
  const todo = [];
  if ([tailoring.company, tailoring.role].includes('TODO')) todo.push('company and role are still TODO.');
  if (!posting.trim() || posting === POSTING_TODO) todo.push('posting.md is empty.');
  else {
    const { gap } = findKeywords(tailoring.keywords, { full: posting, compact: posting, base: '' });
    if (gap.length > 0) todo.push(`the posting does not say: ${gap.join(', ')}.`);
  }
  if (tailoring.keywords.length === 0) todo.push('keywords is empty, so nothing was compared with the posting.');
  add('To fix:', todo);
  console.log(lines.join('\n'));
}

const { values, positionals } = parseArgs({ allowPositionals: true, options: { phone: { type: 'boolean' } } });
const [first, second] = positionals;
if (!first) list();
else if (first === 'new') create(second);
else await build(first, values.phone);
