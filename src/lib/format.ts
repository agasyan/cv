import type { Experience, Role } from './resume';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatMonth(ym: string): string {
  if (ym === 'present') return 'Present';
  const [year, month] = ym.split('-');
  return `${MONTHS[Number(month) - 1]} ${year}`;
}

/** A one-month span shows the month once ("Oct 2026"). */
export function formatRange(start: string, end: string): string {
  if (start === end) return formatMonth(start);
  return `${formatMonth(start)} – ${formatMonth(end)}`;
}

/** `YYYY-MM-DD` → "28 Oct 2026" */
export function formatDay(ymd: string): string {
  const [year, month, day] = ymd.split('-');
  return `${Number(day)} ${MONTHS[Number(month) - 1]} ${year}`;
}

/** A company's span across all of its roles. */
export function companyRange(exp: Experience): string {
  const starts = exp.roles.map((r) => r.start).sort();
  const ends = exp.roles.map((r) => r.end);
  const end = ends.includes('present') ? 'present' : ends.sort().at(-1)!;
  return formatRange(starts[0], end);
}

/** Id of a role on the page: company and start month, e.g. `wego-2026-01`. */
export const roleAnchor = (exp: Experience, role: Role) =>
  `${exp.company.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-${role.start}`;

export const NBSP = '\u00a0';
/** Non-breaking spaces around → and × keep "2 → 3" and "Shop × Tokopedia" on one line. */
export const glueSymbols = (text: string) =>
  text.replaceAll(' → ', `${NBSP}→${NBSP}`).replaceAll(' × ', `${NBSP}×${NBSP}`);

/** Splits `**bold**` markup into plain/emphasised segments. */
export function parseEmphasis(text: string): { text: string; strong: boolean }[] {
  return text
    .split(/(\*\*[^*]+\*\*)/)
    .filter(Boolean)
    .map((part) =>
      part.startsWith('**') && part.endsWith('**')
        ? { text: part.slice(2, -2), strong: true }
        : { text: part, strong: false },
    );
}

/** A leading summary sentence and the rest, so the first can stand out. */
export function splitLead(text: string): [lead: string, rest: string] {
  const [lead, ...rest] = text.split(/(?<=\.)\s/);
  return [lead, rest.join(' ')];
}

/** Profile links are stored without a scheme (linkedin.com/in/…); this adds it. */
export const profileUrl = (handle: string) => (handle.startsWith('http') ? handle : `https://${handle}`);
