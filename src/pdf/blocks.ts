/** Building blocks of the PDFs: type sizes, inline text, bullets, entries and sections. */
import type { Content, ContentText } from 'pdfmake/interfaces';
import { light } from '../design/tokens.ts';
import type { Segment } from '../resume/text.ts';
import type { PdfVariant } from '../resume/variants.ts';

export const PAGE_MARGIN_X = 48;
export const PAGE_WIDTH = 595.28; // A4 in pt
const CONTENT_WIDTH = PAGE_WIDTH - PAGE_MARGIN_X * 2;
export const { ink: INK, muted: MUTED, accent: ACCENT } = light;
export const SEP = '  ·  ';

export interface Layout {
  compact: boolean;
  size: number;
  small: number;
  /** Scales a vertical gap, given at 10pt in the full PDF. */
  gap: (points: number) => number;
}

export const createLayout = (variant: PdfVariant, size: number): Layout => {
  const compact = variant === 'compact';
  const scale = (size / 10) * (compact ? 0.85 : 1);
  return { compact, size, small: size - 0.5, gap: (points) => points * scale };
};

export type Inline = string | ContentText;

/** A " · " list that wraps only between items ("GitHub Actions" never splits). */
export const inlineList = (items: string[]): Inline[] =>
  items.flatMap((item, i) => [...(i > 0 ? [' · '] : []), { text: item, noWrap: true }]);

// Words with a hyphen or slash never break inside: text extraction would join "per-variant" into "pervariant".
export const plain = (text: string): Inline[] =>
  text
    .split(/(\S+[-/]\S+)/)
    .filter(Boolean)
    .map((part) => (/\S[-/]\S/.test(part) ? { text: part, noWrap: true } : part));

// Metrics are bold and never wrap inside ("100+ RPS" stays on one line).
export const rich = (segments: Segment[]): Inline[] =>
  segments.flatMap((s) => (s.strong ? [{ text: s.text, bold: true, color: ACCENT, noWrap: true }] : plain(s.text)));

export const stackLine = ({ small, gap }: Layout, items: string[]): Content => ({
  text: ['Stack: ', ...inlineList(items)],
  color: MUTED,
  fontSize: small,
  margin: [0, gap(0.5), 0, 0],
});

// Each bullet is its own unbreakable block, so no bullet splits across a page break.
// The marker is a real "•" character, which ATS parsers use to detect list items.
export const bullet = ({ gap }: Layout, content: Inline[], marginTop = 0): Content => ({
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
export const dated = ({ size, small }: Layout, left: Inline[], date: string, { color = MUTED, leftSize = size } = {}): Content => ({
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
export const entryLine = (layout: Layout, name: string, detail: string | undefined, date: string, link?: string): Content => {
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
export function entry(layout: Layout, heading: Content[], bullets: Segment[][], marginTop: number): Content[] {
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

export function section({ size, gap }: Layout, title: string, blocks: Content[]): Content[] {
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
