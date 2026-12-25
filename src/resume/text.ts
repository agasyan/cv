const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** `2026-09` → "Sep 2026", `present` → "Present" */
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

/** "PT Bangunindo Teknusa Jaya" → "pt-bangunindo-teknusa-jaya" */
export const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const NBSP = '\u00a0';
/** Non-breaking spaces around → and × keep "2 → 3" and "Shop × Tokopedia" on one line. */
export const glueSymbols = (text: string) =>
  text.replaceAll(' → ', `${NBSP}→${NBSP}`).replaceAll(' × ', `${NBSP}×${NBSP}`);

export interface Segment {
  text: string;
  strong: boolean;
}

/** Splits `**metric**` markup into plain and strong segments. */
export const parseRich = (text: string): Segment[] =>
  text
    .split(/(\*\*[^*]+\*\*)/)
    .filter(Boolean)
    .map((part) =>
      part.startsWith('**') && part.endsWith('**')
        ? { text: part.slice(2, -2), strong: true }
        : { text: glueSymbols(part), strong: false },
    );

/** The first sentence and the rest, so the first can stand out. */
export function splitLead(text: string): [lead: string, rest: string] {
  const [lead, ...rest] = text.split(/(?<=\.)\s/);
  return [lead, rest.join(' ')];
}

/** Every number in a text: "Lifted CTR 1–8% in 3 services" → ["1–8", "3"] */
export const numbersIn = (text: string): string[] => text.match(/\d+(?:[.,:–]\d+)*/g) ?? [];

/** Links are stored without a scheme (linkedin.com/in/…); this adds it. */
export const withScheme = (address: string) => (address.startsWith('http') ? address : `https://${address}`);
