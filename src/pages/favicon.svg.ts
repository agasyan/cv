import type { APIRoute } from 'astro';
import { light } from '../design/tokens.ts';

const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="4" fill="${light.accent}"/>
  <text x="32" y="43" text-anchor="middle" font-family="'Helvetica Neue', Arial, sans-serif" font-weight="700" font-size="30" fill="${light.onAccent}">AY</text>
</svg>`;

export const GET: APIRoute = () => new Response(icon, { headers: { 'Content-Type': 'image/svg+xml' } });
