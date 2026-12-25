/**
 * Renders a resume version to an ATS-safe PDF: A4, single column, real selectable text,
 * no tables or text boxes.
 */
import path from 'node:path';
import pdfmake from 'pdfmake';
import type { Content, ContentText, TDocumentDefinitions } from 'pdfmake/interfaces';
import { companyRange, formatRange, glueSymbols, parseEmphasis, profileUrl, splitLead } from '../lib/format';
import {
  compactBullets,
  PDF_MAX_PAGES,
  type Experience,
  type PdfVariant,
  type Project,
  type ResumeVersion,
  type Role,
} from '../lib/resume';

// Resolved from the project root (injected at build time): Astro bundles this file, so import.meta.url is not stable.
const FONT_DIR = path.resolve(__PROJECT_ROOT__, 'src/pdf/fonts');
const fontFamily = (normal: string, bold = normal, italics = normal) => {
  const file = (weight: string) => path.join(FONT_DIR, `SchibstedGrotesk-${weight}.ttf`);
  return { normal: file(normal), bold: file(bold), italics: file(italics), bolditalics: file(bold) };
};

pdfmake.setFonts({
  Body: fontFamily('400', '700', '400i'),
  SemiBold: fontFamily('600'),
  Bold: fontFamily('700'),
  ExtraBold: fontFamily('800'),
});
pdfmake.setUrlAccessPolicy(() => false);
pdfmake.setLocalAccessPolicy((p) => p.startsWith(FONT_DIR));

const PAGE_MARGIN_X = 48;
const PAGE_WIDTH = 595.28; // A4 in pt
const CONTENT_WIDTH = PAGE_WIDTH - PAGE_MARGIN_X * 2;
const INK = '#14172a';
const MUTED = '#555a70';
const ACCENT = '#2b3a8f';
const SEP = '  ·  ';

/** Body sizes in pt, tried in order: the first that fits the page budget is used, so small edits don't break the build. */
const FONT_SIZES: Record<PdfVariant, number[]> = {
  full: [10.4, 10.2, 10, 9.8, 9.6, 9.4],
  compact: [10.4, 10.2, 10, 9.8, 9.6, 9.4, 9.2],
};

interface Layout {
  compact: boolean;
  size: number;
  small: number;
  /** Scales a vertical gap, given at 10pt in the full PDF. */
  gap: (points: number) => number;
}

const createLayout = (variant: PdfVariant, size: number): Layout => {
  const compact = variant === 'compact';
  const scale = (size / 10) * (compact ? 0.85 : 1);
  return { compact, size, small: size - 0.5, gap: (points) => points * scale };
};

interface PdfOptions {
  /** `full` is at most 2 pages, `compact` exactly 1 (fewer bullets, shorter summary). Default `full`. */
  variant?: PdfVariant;
  /** Printed in the contact line. Only passed for local downloads, never for the public PDF. */
  phone?: string;
}

type Inline = string | ContentText;

/** A " · " list that wraps only between items ("GitHub Actions" never splits). */
const inlineList = (items: string[]): Inline[] =>
  items.flatMap((item, i) => [...(i > 0 ? [' · '] : []), { text: item, noWrap: true }]);

// Words with a hyphen or slash never break inside: text extraction would join "per-variant" into "pervariant".
const plain = (text: string): Inline[] =>
  glueSymbols(text)
    .split(/(\S+[-/]\S+)/)
    .filter(Boolean)
    .map((part) => (/\S[-/]\S/.test(part) ? { text: part, noWrap: true } : part));

// Metrics are bold and never wrap inside ("100+ RPS" stays on one line).
const rich = (text: string): Inline[] =>
  parseEmphasis(text).flatMap((s) => (s.strong ? [{ text: s.text, bold: true, color: ACCENT, noWrap: true }] : plain(s.text)));

const stackLine = ({ small, gap }: Layout, items: string[]): Content => ({
  text: ['Stack: ', ...inlineList(items)],
  color: MUTED,
  fontSize: small,
  margin: [0, gap(0.5), 0, 0],
});

// Each bullet is its own unbreakable block, so no bullet splits across a page break.
// The marker is a real "•" character, which ATS parsers use to detect list items.
const bullet = ({ gap }: Layout, content: Inline[], marginTop = 0): Content => ({
  stack: [
    {
      columns: [
        { width: 10, text: '•', color: ACCENT },
        { width: '*', text: content },
      ],
    },
  ],
  unbreakable: true,
  margin: [0, marginTop, 0, gap(2)],
});

/** Text on the left and a date in smaller type on the right, moved down to share the baseline. */
const dated = ({ size, small }: Layout, left: Inline[], date: string, { color = MUTED, leftSize = size } = {}): Content => ({
  columns: [
    { width: '*', text: left },
    {
      width: 'auto',
      text: date,
      fontSize: small,
      color,
      fontFeatures: ['tnum'],
      margin: [10, (leftSize - small) * 0.95, 0, 0],
    },
  ],
});

/** The bold first line of a company or project, with its span on the right. */
const entryLine = (layout: Layout, name: string, detail: string | undefined, date: string, link?: string): Content => {
  const leftSize = layout.size + 1.2;
  return dated(
    layout,
    [
      { text: name, font: 'Bold', fontSize: leftSize, link },
      ...(detail ? [{ text: `${SEP}${detail}`, color: MUTED, fontSize: layout.small, link }] : []),
    ],
    date,
    { color: INK, leftSize },
  );
};

/** The heading lines and the first bullet never split across pages. */
function entry(layout: Layout, heading: Content[], bullets: string[], marginTop: number): Content[] {
  const [first, ...rest] = bullets;
  return [
    {
      stack: [...heading, ...(first ? [bullet(layout, rich(first), layout.gap(2.5))] : [])],
      unbreakable: true,
      margin: [0, marginTop, 0, 0],
    },
    ...rest.map((b) => bullet(layout, rich(b))),
  ];
}

function section({ size, gap }: Layout, title: string, blocks: Content[]): Content[] {
  if (blocks.length === 0) return [];
  const heading: Content[] = [
    {
      canvas: [{ type: 'line', x1: 0, y1: 0, x2: CONTENT_WIDTH, y2: 0, lineWidth: 0.9, lineColor: INK }],
      margin: [0, gap(10), 0, gap(4)],
    },
    { text: title, font: 'Bold', fontSize: size + 2, color: ACCENT, margin: [0, 0, 0, gap(3.5)] },
  ];
  const [first, ...rest] = blocks;
  // Keep the heading on the same page as its first entry.
  return [{ stack: [...heading, first], unbreakable: true }, ...rest];
}

const roleTitle = (role: Role): Inline[] => [
  { text: role.title, font: 'SemiBold' },
  ...(role.team ? plain(`, ${role.team}`) : []),
];

function experienceBlocks(layout: Layout, exp: Experience, index: number): Content[] {
  const { compact, gap } = layout;
  const place = [exp.descriptor, exp.location].filter(Boolean).join(' · ');
  const company: Content[] = [
    entryLine(layout, exp.company, place, companyRange(exp)),
    ...(exp.stack && !compact ? [stackLine(layout, exp.stack)] : []),
  ];

  return exp.roles.flatMap((role, r) => {
    const title: Content =
      exp.roles.length > 1
        ? dated(layout, roleTitle(role), formatRange(role.start, role.end))
        : { text: roleTitle(role) };
    const bullets = compact ? compactBullets(role.bullets, role.compact, `${exp.company}, ${role.title}`) : role.bullets;
    const heading = [...(r === 0 ? company : []), { stack: [title], margin: [0, gap(r === 0 ? 1.5 : 5), 0, 0] } as Content];
    return entry(layout, heading, bullets, r === 0 && index > 0 ? gap(7) : 0);
  });
}

function projectBlocks(layout: Layout, p: Project, index: number): Content[] {
  const { compact, gap } = layout;
  const bullets = compact ? compactBullets(p.bullets, p.compact, p.name) : p.bullets;
  const heading: Content[] = [
    // ATS parsers and paper drop link targets, so the address is printed too.
    entryLine(layout, p.name, p.url, formatRange(p.start, p.end), p.url && profileUrl(p.url)),
    ...(compact ? [] : [{ text: plain(p.tagline), color: MUTED, margin: [0, gap(1), 0, 0] } as Content]),
  ];
  // A project with no compact bullets prints as its heading only, without a bare stack line.
  const stack: Content[] = compact && bullets.length === 0 ? [] : [{ stack: [stackLine(layout, p.stack)], margin: [10, 0, 0, 0] }];
  return [...entry(layout, heading, bullets, index > 0 ? gap(7) : 0), ...stack];
}

function referenceTitle(publications: number, certifications: number): string {
  const pubs = publications > 1 ? 'Publications' : 'Publication';
  if (publications && certifications) return `${pubs} and certifications`;
  return publications ? pubs : 'Certifications';
}

function buildDocDefinition(v: ResumeVersion, layout: Layout, phone?: string): TDocumentDefinitions {
  const { profile, experience, projects, education, publications, certifications, skills } = v.data;
  const { compact, size, small, gap } = layout;
  const [lead, restOfSummary] = splitLead(compact ? (v.data.summaryCompact ?? v.data.summary) : v.data.summary);
  const skillGroups = compact ? skills.filter((s) => s.compact !== false) : skills;
  const marginY = compact ? 36 : 40;

  const contact: Inline[] = [
    ...(phone ? [phone] : []),
    { text: profile.email, link: `mailto:${profile.email}` },
    { text: profile.linkedin, link: profileUrl(profile.linkedin) },
    ...(profile.github ? [{ text: profile.github, link: profileUrl(profile.github) }] : []),
    profile.location,
  ].flatMap((part, i) => (i === 0 ? [part] : [SEP, part]));

  const content: Content[] = [
    { text: profile.name, font: 'ExtraBold', fontSize: 2.5 * size, characterSpacing: -0.4 },
    { text: profile.headline, font: 'SemiBold', fontSize: size + 1.6, color: ACCENT, margin: [0, 2, 0, 4] },
    { text: contact, fontSize: small, color: MUTED },

    ...section(layout, 'Summary', [{ text: [{ text: `${lead} `, font: 'SemiBold' }, ...rich(restOfSummary)] }]),
    ...section(layout, 'Experience', experience.flatMap((exp, i) => experienceBlocks(layout, exp, i))),
    ...section(layout, 'Projects', projects.flatMap((p, i) => projectBlocks(layout, p, i))),
    ...section(
      layout,
      'Skills',
      skillGroups.map((s) => ({
        text: [{ text: `${s.group}: `, bold: true }, ...inlineList(s.items)],
        margin: [0, 0, 0, gap(2.5)],
      })),
    ),
    ...section(
      layout,
      'Education',
      education.map((e) => ({
        stack: [
          dated(
            layout,
            [{ text: e.degree, bold: true }, `, ${e.school}${e.gpa ? `, GPA ${e.gpa}` : ''}`],
            `${e.start} – ${e.end}`,
          ),
        ],
        margin: [0, 0, 0, gap(2.5)],
      })),
    ),
    ...(compact
      ? []
      : section(layout, referenceTitle(publications.length, certifications.length), [
          ...publications.map((p) => bullet(layout, [...plain(`“${p.title},” `), { text: p.venue, italics: true }])),
          ...certifications.map((c) => bullet(layout, plain(c))),
        ])),
  ];

  return {
    pageSize: 'A4',
    pageMargins: [PAGE_MARGIN_X, marginY, PAGE_MARGIN_X, marginY],
    language: 'en',
    background: { canvas: [{ type: 'rect', x: 0, y: 0, w: PAGE_WIDTH, h: 10, color: ACCENT }] },
    info: {
      title: `${profile.name} | Resume`,
      author: profile.name,
      subject: profile.headline,
      keywords: skills.flatMap((s) => s.items).join(', '),
      creator: `Resume v${v.version} (${v.label})`,
    },
    defaultStyle: { font: 'Body', fontSize: size, lineHeight: compact ? 1.1 : 1.13, color: INK },
    content,
  };
}

async function render(v: ResumeVersion, layout: Layout, phone?: string): Promise<{ buffer: Buffer; pages: number }> {
  const doc = buildDocDefinition(v, layout, phone);
  let pages = 0;
  doc.footer = (page, count) => {
    pages = count;
    if (count === 1) return null;
    return {
      text: `${v.data.profile.name}${SEP}Page ${page} of ${count}`,
      alignment: 'right',
      fontSize: 8,
      color: MUTED,
      margin: [PAGE_MARGIN_X, 14, PAGE_MARGIN_X, 0],
    };
  };
  const buffer = await pdfmake.createPdf(doc).getBuffer();
  if (pages === 0) throw new Error(`Resume ${v.id} PDF: could not count pages (footer never rendered).`);
  return { buffer, pages };
}

/** Renders the PDF at the largest size within its page budget (full: 2, compact: 1); fails if even the smallest runs past it. */
export async function renderResumePdf(v: ResumeVersion, options: PdfOptions = {}): Promise<Uint8Array<ArrayBuffer>> {
  const variant = options.variant ?? 'full';
  const maxPages = PDF_MAX_PAGES[variant];
  let pages = 0;
  for (const size of FONT_SIZES[variant]) {
    const result = await render(v, createLayout(variant, size), options.phone);
    if (result.pages <= maxPages) return new Uint8Array(result.buffer);
    pages = result.pages;
  }
  throw new Error(
    `Resume ${v.id} ${variant} PDF is ${pages} pages at the smallest size; the limit is ${maxPages}. ` +
      (variant === 'compact' ? 'Trim `compact` picks or `summaryCompact`.' : 'Cut or shorten bullets.'),
  );
}
