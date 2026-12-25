/**
 * A resume tailored to one job: a published version with bullets reordered, left out or reworded.
 * The file can only say those things, so employers, titles and dates stay as they are, and every
 * number and name in new wording must already be in the base version.
 */
import { existsSync } from 'node:fs';
import path from 'node:path';
import { z } from 'astro/zod';
import { getVersions, readYaml, type ResumeVersion } from './load.ts';
import { bullet, resumeSchema, text, type Resume } from './schema.ts';
import { slug } from './text.ts';

/** Private: outside git. Projects on claude.ai keep files in a shared folder, because a cloud session's own disk is erased. */
export const applicationsDir = () =>
  process.env.CV_APPLICATIONS_DIR ||
  (existsSync('/mnt/project-files/') ? '/mnt/project-files/cv-applications' : 'applications');

const bulletNumber = z.number().int().positive();

const tailoringSchema = z.strictObject({
  /** The version it starts from, such as `2026-12`. */
  base: text,
  /** For the overview only; never printed in the PDFs. */
  company: text,
  role: text,
  url: z.url().optional(),
  /** What the posting asks for. `PostgreSQL | Postgres` accepts either spelling. */
  keywords: z.array(text).default([]),
  headline: text.optional(),
  summary: text.optional(),
  summaryCompact: text.optional(),
  /** By role or project id, such as `wego-2026-01`. An entry that is not listed stays as it is. */
  entries: z
    .record(
      z.string(),
      z.strictObject({
        /** The bullets to show, most relevant first: base numbers, or a base number with new wording. */
        bullets: z.array(z.union([bulletNumber, z.strictObject({ from: bulletNumber, text: bullet })])).min(1).optional(),
        /** How many of them, from the top, the 1-page PDF keeps. Default: the ones the base keeps. */
        onePage: z.number().int().nonnegative().optional(),
      }),
    )
    .default({}),
  leaveOutProjects: z.array(text).default([]),
  /** Replaces the skills list. Every item must be a skill or stack item of the base. */
  skills: resumeSchema.shape.skills.optional(),
});

export type Tailoring = z.infer<typeof tailoringSchema>;

export interface Rewording {
  where: string;
  was: string;
  now: string;
  /** Words that are not in the original: the ones to check for a changed meaning. */
  newWords: string[];
}

export interface Tailored {
  version: ResumeVersion;
  base: Resume;
  tailoring: Tailoring;
  rewordings: Rewording[];
  leftOut: string[];
}

const wordsIn = (s: string) => s.match(/[\p{L}\d][\p{L}\d+#]*(?:\.\p{L}+)*/gu) ?? [];
/** Numbers with the signs and units that change their meaning: "~11%", "5+ year", "1–8%", "12 month". */
const figuresIn = (s: string) =>
  [...s.replaceAll('**', '').matchAll(/(~?\d+(?:[.,:–]\d+)*[+%]*)(?:[\s-]*(year|yr|month|week|day|hour|minute|second|ms|rps)s?\b)?/gi)].map(
    ([, figure, unit]) => (unit ? `${figure} ${unit.toLowerCase().replace('yr', 'year')}` : figure),
  );

/** Numbers and names in `now` that `evidence` does not have. A capital that only starts a sentence is not a name. */
export function unsupported(now: string, evidence: string): string[] {
  const known = new Set(wordsIn(evidence).map((w) => w.toLowerCase()));
  const figures = new Set(figuresIn(evidence).flatMap((figure) => [figure, figure.split(' ')[0]]));
  const names = now
    .replaceAll('**', '')
    .split(/(?<=[.:;!?])\s+/)
    .flatMap((sentence) => wordsIn(sentence).filter((w, i) => (i === 0 ? /.\p{Lu}/u : /\p{Lu}/u).test(w)))
    .filter((w) => !known.has(w.toLowerCase()));
  return [...new Set([...figuresIn(now).filter((n) => !figures.has(n)), ...names])];
}

function reword(where: string, was: string, now: string): Rewording {
  const known = new Set(wordsIn(was).map((w) => w.toLowerCase()));
  return { where, was, now, newWords: [...new Set(wordsIn(now).map((w) => w.toLowerCase()))].filter((w) => !known.has(w)) };
}

/** All text of a resume, the evidence for a headline or summary. */
export const allText = ({ profile, summary, summaryCompact, highlights, experience, projects, skills, education, publications, certifications }: Resume) =>
  [
    profile.headline,
    summary,
    summaryCompact,
    ...highlights.map((h) => `${h.value} ${h.label}`),
    ...experience.flatMap((e) => [
      e.company,
      e.descriptor,
      e.location,
      ...(e.stack ?? []),
      ...e.roles.flatMap((r) => [r.title, r.team, ...r.bullets]),
    ]),
    ...projects.flatMap((p) => [p.name, p.tagline, ...p.stack, ...p.bullets]),
    ...skills.flatMap((s) => [s.group, ...s.items]),
    ...education.flatMap((e) => [e.school, e.degree]),
    ...publications.flatMap((p) => [p.title, p.venue]),
    ...certifications,
  ]
    .filter(Boolean)
    .join('\n')
    .replaceAll('**', '');

/** Everything a tailoring can name, with the facts new wording may use besides its own bullet. */
export const entriesOf = (resume: Resume) => [
  ...resume.experience.flatMap((e) =>
    e.roles.map((role) => ({
      id: `${slug(e.company)}-${role.start}`,
      label: `${role.title}, ${e.company}`,
      facts: [e.company, e.descriptor, e.stack?.join(', '), role.title, role.team].filter(Boolean).join('\n'),
      entry: role as { bullets: string[]; compact?: number[] },
    })),
  ),
  ...resume.projects.map((p) => ({
    id: slug(p.name),
    label: p.name,
    facts: [p.name, p.tagline, p.stack.join(', ')].join('\n'),
    entry: p as { bullets: string[]; compact?: number[] },
  })),
];

/** Applies a tailoring to its base. Throws with every problem at once. */
export function applyTailoring(base: Resume, t: Tailoring): Pick<Tailored, 'rewordings' | 'leftOut'> & { data: Resume } {
  const problems: string[] = [];
  const rewordings: Rewording[] = [];
  const leftOut: string[] = [];
  const data = structuredClone(base);
  data.highlights = []; // Only the web page shows them.

  const checkFacts = (where: string, now: string, evidence: string, source: string) => {
    const missing = unsupported(now, evidence);
    if (missing.length > 0) problems.push(`${where}: "${missing.join('", "')}" is not in ${source}`);
  };

  const everything = allText(base);
  const setText = (field: 'headline' | 'summary' | 'summaryCompact', was: string, set: (now: string) => void) => {
    const now = t[field];
    if (now === undefined || now === was) return;
    if (field !== 'headline') checkFacts(field, now, everything, 'the base resume');
    rewordings.push(reword(field, was, now));
    set(now);
  };
  // Every word counts here, also the first: "Staff Engineer" would claim a title.
  const titleWords = new Set(wordsIn(everything).map((w) => w.toLowerCase()));
  const newTitle = wordsIn(t.headline ?? '').filter((w) => !titleWords.has(w.toLowerCase()));
  if (newTitle.length > 0) problems.push(`headline: "${newTitle.join('", "')}" is not in the base resume`);
  setText('headline', base.profile.headline, (now) => (data.profile.headline = now));
  setText('summary', base.summary, (now) => (data.summary = now));
  setText('summaryCompact', base.summaryCompact ?? base.summary, (now) => (data.summaryCompact = now));

  const entries = entriesOf(data);
  const ids = entries.map((e) => e.id);
  for (const id of Object.keys(t.entries)) {
    if (!ids.includes(id)) problems.push(`entries: there is no "${id}". Use one of: ${ids.join(', ')}`);
  }
  for (const { id, facts, entry } of entries) {
    const change = t.entries[id];
    if (!change) continue;
    const source = entry.bullets;
    if (change.bullets) {
      const picks = change.bullets.map((b) => (typeof b === 'number' ? { from: b, text: undefined } : b));
      const numbers = picks.map((p) => p.from);
      if (new Set(numbers).size !== numbers.length) problems.push(`${id}: a bullet is used twice (${numbers.join(', ')})`);
      const kept = numbers.flatMap((from, i) => ((entry.compact ?? [1]).includes(from) ? [i + 1] : []));
      entry.bullets = picks.flatMap(({ from, text: now }) => {
        const was = source[from - 1];
        if (was === undefined) {
          problems.push(`${id}: there is no bullet ${from} (1–${source.length})`);
          return [];
        }
        if (now === undefined || now === was) return [was];
        checkFacts(`${id}, bullet ${from}`, now, `${was}\n${facts}`, 'that bullet or its company');
        rewordings.push(reword(`${id}, bullet ${from}`, was, now));
        return [now];
      });
      entry.compact = kept.length > 0 || entry.compact?.length === 0 ? kept : [1];
      const unused = source.flatMap((_, i) => (numbers.includes(i + 1) ? [] : [i + 1]));
      if (unused.length > 0) leftOut.push(`${id}: bullet ${unused.join(', ')}`);
    }
    if (change.onePage !== undefined) {
      if (change.onePage > entry.bullets.length) problems.push(`${id}: onePage is ${change.onePage}, but it has ${entry.bullets.length} bullets`);
      entry.compact = entry.bullets.slice(0, change.onePage).map((_, i) => i + 1);
    }
  }

  for (const id of t.leaveOutProjects) {
    if (!base.projects.some((p) => slug(p.name) === id)) problems.push(`leaveOutProjects: there is no project "${id}"`);
    leftOut.push(`project ${id}`);
  }
  data.projects = data.projects.filter((p) => !t.leaveOutProjects.includes(slug(p.name)));

  if (t.skills) {
    const known = [...base.skills.flatMap((s) => s.items), ...[...base.experience, ...base.projects].flatMap((e) => e.stack ?? [])];
    const items = t.skills.flatMap((s) => s.items);
    const unknown = items.filter((item) => !known.includes(item));
    if (unknown.length > 0) problems.push(`skills: "${unknown.join('", "')}" is not a skill or stack item in the base resume`);
    if (new Set(items).size !== items.length) problems.push('skills: an item is listed twice');
    const dropped = base.skills.flatMap((s) => s.items).filter((item) => !items.includes(item));
    if (dropped.length > 0) leftOut.push(`skills: ${dropped.join(', ')}`);
    data.skills = t.skills;
  }

  if (problems.length > 0) throw new Error(problems.map((p) => `- ${p}`).join('\n'));
  return { data: resumeSchema.parse(data), rewordings, leftOut };
}

/** Reads `<dir>/<name>/resume.yaml`. */
export function loadTailored(name: string, dir = applicationsDir()): Tailored {
  const file = path.join(dir, name, 'resume.yaml');
  const tailoring = readYaml(file, tailoringSchema);
  const base = getVersions().find((v) => v.id === tailoring.base);
  if (!base) throw new Error(`${file} starts from "${tailoring.base}", which is not a version in src/data/resumes`);
  try {
    const { data, ...changes } = applyTailoring(base.data, tailoring);
    return { version: { ...base, id: name, isPublished: false, data }, base: base.data, tailoring, ...changes };
  } catch (error) {
    throw new Error(`${file} is not valid:\n${(error as Error).message}`);
  }
}

/** A new resume.yaml that changes nothing yet, with the base's bullets as numbered comments. */
export function tailoringTemplate({ id, data }: ResumeVersion): string {
  const quote = (s: string) => JSON.stringify(s);
  const entries = entriesOf(data).map(({ id: entryId, label, entry }) =>
    [
      `  # ${label}`,
      ...entry.bullets.map((b, i) => `  #   ${i + 1}. ${b}`),
      `  ${entryId}:`,
      `    bullets: [${entry.bullets.map((_, i) => i + 1).join(', ')}]`,
      ...(entry.compact ? [`    # The 1-page PDF now keeps ${entry.compact.join(', ') || 'none'}. To keep the first 2 of the list instead, add: onePage: 2`] : []),
    ].join('\n'),
  );
  return `# Change only what makes the resume fit the posting better. Never add a fact: a gap stays a gap.
# Reword a bullet with { from: 2, text: "..." }; its numbers and names must be in the original.
base: ${quote(id)}
company: TODO
role: TODO
# url: https://...
keywords: [] # What the posting asks for, in its own words. Alternatives: "PostgreSQL | Postgres"

# headline: ${quote(data.profile.headline)}
# summary: ${quote(data.summary)}
# summaryCompact: ${quote(data.summaryCompact ?? data.summary)}

entries:
${entries.join('\n\n')}

leaveOutProjects: [] # ${data.projects.map((p) => slug(p.name)).join(', ')}

# skills: # Uncomment to reorder or leave out. compact: false hides a group on the 1-page PDF.
${data.skills
  .map((s) => `#   - group: ${quote(s.group)}\n${s.compact === false ? '#     compact: false\n' : ''}#     items: [${s.items.map(quote).join(', ')}]`)
  .join('\n')}
`;
}

export type KeywordStatus = 'both' | 'full' | 'leftOut' | 'gap';

/** Where each keyword shows, by whole words, also in the plural. Up to 3 letters must match in case, so "Go" is not "go". */
export function findKeywords(keywords: string[], texts: { full: string; compact: string; base: string }): Record<KeywordStatus, string[]> {
  const has = (haystack: string, keyword: string) =>
    keyword.split('|').some((option) => {
      const word = option.trim();
      const pattern = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
      return new RegExp(`(?<![\\p{L}\\d])${pattern}s?(?![\\p{L}\\d])`, word.length <= 3 ? 'u' : 'iu').test(haystack);
    });
  const found: Record<KeywordStatus, string[]> = { both: [], full: [], leftOut: [], gap: [] };
  for (const keyword of keywords) {
    const status = !has(texts.full, keyword)
      ? has(texts.base, keyword) ? 'leftOut' : 'gap'
      : has(texts.compact, keyword) ? 'both' : 'full';
    found[status].push(keyword);
  }
  return found;
}
