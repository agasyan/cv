import type { Content, TDocumentDefinitions } from 'pdfmake/interfaces';
import type { ResumeVersion } from '../resume/load.ts';
import { createView, type ResumeView } from '../resume/view.ts';
import {
  ACCENT,
  bullet,
  dated,
  entry,
  entryLine,
  INK,
  inlineList,
  MUTED,
  PAGE_MARGIN_X,
  PAGE_WIDTH,
  plain,
  rich,
  section,
  SEP,
  stackLine,
  type Inline,
  type Layout,
} from './blocks.ts';

type Company = ResumeView['experience'][number];
type Project = ResumeView['projects'][number];

const roleTitle = ({ title, team }: Company['roles'][number]): Inline[] => [
  { text: title, font: 'SemiBold' },
  ...(team ? plain(`, ${team}`) : []),
];

function companyBlocks(layout: Layout, exp: Company, index: number): Content[] {
  const { gap } = layout;
  const company: Content[] = [
    entryLine(layout, exp.company, exp.place, exp.dates),
    ...(exp.stack ? [stackLine(layout, exp.stack)] : []),
  ];
  return exp.roles.flatMap((role, r) => {
    const title: Content = exp.hasSeveralRoles ? dated(layout, roleTitle(role), role.dates) : { text: roleTitle(role) };
    const heading = [...(r === 0 ? company : []), { stack: [title], margin: [0, gap(r === 0 ? 1.5 : 5), 0, 0] } as Content];
    return entry(layout, heading, role.bullets, r === 0 && index > 0 ? gap(7) : 0);
  });
}

function projectBlocks(layout: Layout, p: Project, index: number): Content[] {
  const { gap } = layout;
  const heading: Content[] = [
    // ATS parsers and paper drop link targets, so the address is printed too.
    entryLine(layout, p.name, p.url, p.dates, p.href),
    ...(p.tagline ? [{ text: plain(p.tagline), color: MUTED, margin: [0, gap(1), 0, 0] } as Content] : []),
  ];
  const stack: Content[] = p.stack ? [{ stack: [stackLine(layout, p.stack)], margin: [10, 0, 0, 0] }] : [];
  return [...entry(layout, heading, p.bullets, index > 0 ? gap(7) : 0), ...stack];
}

function referenceTitle(publications: number, certifications: number): string {
  const pubs = publications > 1 ? 'Publications' : 'Publication';
  if (publications && certifications) return `${pubs} and certifications`;
  return publications ? pubs : 'Certifications';
}

/** The whole document: ATS-safe A4, one column, real selectable text, no tables or text boxes. */
export function createDocument(v: ResumeVersion, layout: Layout, phone?: string): TDocumentDefinitions {
  const { compact, size, small, gap } = layout;
  const view = createView(v.data, compact ? 'compact' : 'full');
  const { publications, certifications } = view;
  const marginY = compact ? 36 : 40;

  const contact: Inline[] = [
    ...(phone ? [phone] : []),
    ...view.links.map(({ label, href }) => ({ text: label, link: href })),
    view.location,
  ].flatMap((part, i) => (i === 0 ? [part] : [SEP, part]));

  const content: Content[] = [
    { text: view.name, font: 'ExtraBold', fontSize: 2.5 * size, characterSpacing: -0.4 },
    { text: view.headline, font: 'SemiBold', fontSize: size + 1.6, color: ACCENT, margin: [0, 2, 0, 4] },
    { text: contact, fontSize: small, color: MUTED },

    ...section(layout, 'Summary', [{ text: [{ text: `${view.summary.lead} `, font: 'SemiBold' }, ...rich(view.summary.rest)] }]),
    ...section(layout, 'Experience', view.experience.flatMap((exp, i) => companyBlocks(layout, exp, i))),
    ...section(layout, 'Projects', view.projects.flatMap((p, i) => projectBlocks(layout, p, i))),
    ...section(
      layout,
      'Skills',
      view.skills.map((s) => ({
        text: [{ text: `${s.group}: `, bold: true }, ...inlineList(s.items)],
        margin: [0, 0, 0, gap(2.5)],
      })),
    ),
    ...section(
      layout,
      'Education',
      view.education.map((e) => ({
        stack: [
          dated(
            layout,
            [{ text: e.degree, bold: true }, `, ${e.school}${e.gpa ? `, GPA ${e.gpa}` : ''}`],
            e.dates,
          ),
        ],
        margin: [0, 0, 0, gap(2.5)],
      })),
    ),
    ...section(layout, referenceTitle(publications.length, certifications.length), [
      ...publications.map((p) => bullet(layout, [...plain(`“${p.title},” `), { text: p.venue, italics: true }])),
      ...certifications.map((c) => bullet(layout, plain(c))),
    ]),
  ];

  return {
    pageSize: 'A4',
    pageMargins: [PAGE_MARGIN_X, marginY, PAGE_MARGIN_X, marginY],
    language: 'en',
    background: { canvas: [{ type: 'rect', x: 0, y: 0, w: PAGE_WIDTH, h: 10, color: ACCENT }] },
    info: {
      title: `${view.name} | Resume`,
      author: view.name,
      subject: view.headline,
      keywords: v.data.skills.flatMap((s) => s.items).join(', '),
      creator: `Resume v${v.version} (${v.label})`,
    },
    defaultStyle: { font: 'Body', fontSize: size, lineHeight: compact ? 1.1 : 1.13, color: INK },
    content,
  };
}
