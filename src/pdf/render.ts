import path from 'node:path';
import pdfmake from 'pdfmake';
import type { ResumeVersion } from '../resume/load.ts';
import { PDF_MAX_PAGES, type PdfVariant } from '../resume/variants.ts';
import { createLayout, MUTED, PAGE_MARGIN_X, SEP, type Layout } from './blocks.ts';
import { createDocument } from './document.ts';

const FONT_DIR = path.resolve('src/pdf/fonts');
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

/** Body sizes in pt, tried in order: the first that fits the page budget is used, so small edits don't break the build. */
const FONT_SIZES: Record<PdfVariant, number[]> = {
  full: [10.4, 10.2, 10, 9.8, 9.6, 9.4],
  compact: [10.4, 10.2, 10, 9.8, 9.6, 9.4, 9.2],
};

interface PdfOptions {
  /** `full` is at most 2 pages, `compact` exactly 1 (fewer bullets, shorter summary). Default `full`. */
  variant?: PdfVariant;
  /** Printed in the contact line. Only passed for local downloads, never for the public PDF. */
  phone?: string;
}

/** Lays the PDF out. The file itself is only written by `getBuffer`, so a size that does not fit costs less. */
async function layOut(v: ResumeVersion, layout: Layout, phone?: string) {
  const doc = createDocument(v, layout, phone);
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
  const pdf = pdfmake.createPdf(doc);
  await pdf.getStream();
  if (pages === 0) throw new Error(`Resume ${v.id} PDF: could not count pages (footer never rendered).`);
  return { pdf, pages };
}

/** Renders the PDF at the largest size within its page budget (full: 2, compact: 1); fails if even the smallest runs past it. */
export async function renderResumePdf(v: ResumeVersion, options: PdfOptions = {}): Promise<Uint8Array<ArrayBuffer>> {
  const variant = options.variant ?? 'full';
  const maxPages = PDF_MAX_PAGES[variant];
  const sizes = FONT_SIZES[variant];
  let pages = 0;
  let fitting: Awaited<ReturnType<typeof layOut>>['pdf'] | undefined;
  // The largest size often fits. If not, halve the range: a smaller size never needs more pages.
  let [low, high] = [0, sizes.length];
  for (let i = 0; low < high; i = Math.floor((low + high) / 2)) {
    const result = await layOut(v, createLayout(variant, sizes[i]), options.phone);
    if (result.pages <= maxPages) [fitting, high] = [result.pdf, i];
    else [pages, low] = [result.pages, i + 1];
  }
  if (fitting) return new Uint8Array(await fitting.getBuffer());
  throw new Error(
    `Resume ${v.id} ${variant} PDF is ${pages} pages at the smallest size; the limit is ${maxPages}. ` +
      (variant === 'compact' ? 'Keep fewer bullets on it or shorten `summaryCompact`.' : 'Cut or shorten bullets.'),
  );
}
