/**
 * The resume as it is shown: dates and links formatted, `**metrics**` split out, and the 1-page selection made.
 * The web page and both PDFs only draw a view, so a rule about what to show belongs here.
 */
import type { Resume } from './schema.ts';
import { formatRange, glueSymbols, parseRich, slug, splitLead, withScheme } from './text.ts';
import type { PdfVariant } from './variants.ts';

const spanYears = ({ start, end }: { start: number; end: number }) => `${start} – ${end}`;

/** The span from the first role's start to the last role's end. */
function companyDates(roles: { start: string; end: string }[]): string {
  const ends = roles.map((r) => r.end).sort();
  return formatRange(roles.map((r) => r.start).sort()[0], ends.includes('present') ? 'present' : ends.at(-1)!);
}

/** The bullets the 1-page PDF keeps, from a `compact: [1, 3]` pick (1-based). */
export function pickBullets(bullets: string[], pick: number[] = [1], where: string): string[] {
  if (new Set(pick).size !== pick.length) throw new Error(`${where}: compact picks repeat a bullet (${pick.join(', ')})`);
  return pick.map((n) => {
    const bullet = bullets[n - 1];
    if (bullet === undefined) throw new Error(`${where}: compact pick ${n} is out of range (1–${bullets.length})`);
    return bullet;
  });
}

export function createView(resume: Resume, variant: PdfVariant = 'full') {
  const compact = variant === 'compact';
  const { profile } = resume;
  const [lead, rest] = splitLead(compact ? (resume.summaryCompact ?? resume.summary) : resume.summary);
  const bulletsOf = (entry: { bullets: string[]; compact?: number[] }, where: string) =>
    (compact ? pickBullets(entry.bullets, entry.compact, where) : entry.bullets).map(parseRich);

  const experience = resume.experience.map((exp) => ({
    company: exp.company,
    dates: companyDates(exp.roles),
    place: [exp.descriptor, exp.location].filter(Boolean).join(' · '),
    stack: compact ? undefined : exp.stack,
    hasSeveralRoles: exp.roles.length > 1,
    roles: exp.roles.map((role) => ({
      id: `${slug(exp.company)}-${role.start}`,
      title: role.title,
      team: role.team && glueSymbols(role.team),
      dates: formatRange(role.start, role.end),
      bullets: bulletsOf(role, `${exp.company}, ${role.title}`),
    })),
  }));

  const projects = resume.projects.map((p) => {
    const bullets = bulletsOf(p, p.name);
    return {
      id: slug(p.name),
      name: p.name,
      dates: formatRange(p.start, p.end),
      tagline: compact ? undefined : glueSymbols(p.tagline),
      url: p.url,
      href: p.url && withScheme(p.url),
      // Without bullets, the 1-page PDF shows only the project's name.
      stack: compact && bullets.length === 0 ? undefined : p.stack,
      bullets,
    };
  });

  const education = resume.education.map((e) => ({ degree: e.degree, school: e.school, gpa: e.gpa, dates: spanYears(e) }));

  return {
    name: profile.name,
    headline: profile.headline,
    location: profile.location,
    links: [
      { label: profile.email, short: profile.email, href: `mailto:${profile.email}` },
      { label: profile.linkedin, short: 'LinkedIn', href: withScheme(profile.linkedin) },
      ...(profile.github ? [{ label: profile.github, short: 'GitHub', href: withScheme(profile.github) }] : []),
    ],
    linkedin: withScheme(profile.linkedin),
    /** Search results cut descriptions near 160 characters, so this is one sentence. */
    description: splitLead(resume.summaryCompact ?? resume.summary)[0],
    summary: { lead, rest: parseRich(rest) },
    highlights: resume.highlights,
    /** One row per role, then one per degree. */
    glance: [
      ...experience.flatMap(({ company, roles }) =>
        roles.map(({ id, title, dates }) => ({ href: `#${id}`, title, place: company, dates })),
      ),
      ...education.map(({ degree, school, dates }) => ({ href: '#education', title: degree, place: school, dates })),
    ],
    experience,
    projects,
    skills: compact ? resume.skills.filter((s) => s.compact !== false) : resume.skills,
    education,
    publications: compact ? [] : resume.publications.map((p) => ({ title: glueSymbols(p.title), venue: p.venue })),
    certifications: compact ? [] : resume.certifications.map(glueSymbols),
  };
}

export type ResumeView = ReturnType<typeof createView>;
