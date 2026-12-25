import type { ResumeVersion } from './load.ts';

/** The two PDFs: `full`, and `compact` with fewer bullets and a shorter summary. */
export type PdfVariant = 'full' | 'compact';

export const PDF_MAX_PAGES: Record<PdfVariant, number> = { full: 2, compact: 1 };

/** Public URL of each PDF, as linked from the page. */
export type Downloads = Record<PdfVariant, string>;

/** Download name, e.g. Agas-Yanpratama-Resume-2026-09.pdf or …-2026-09-1-page.pdf */
export function pdfFileName(v: ResumeVersion, variant: PdfVariant = 'full'): string {
  const name = v.data.profile.name.replace(/\s+/g, '-');
  return `${name}-Resume-${v.id}${variant === 'compact' ? '-1-page' : ''}.pdf`;
}
