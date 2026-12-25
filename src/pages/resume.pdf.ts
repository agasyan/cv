import type { APIRoute } from 'astro';
import { renderResumePdf } from '../pdf/build.ts';
import { getPublished } from '../resume/load.ts';

export const GET: APIRoute = async () =>
  new Response(await renderResumePdf(getPublished()), { headers: { 'Content-Type': 'application/pdf' } });
