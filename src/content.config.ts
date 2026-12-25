import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

/** `YYYY-MM`, e.g. `2026-09`. */
const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Expected YYYY-MM');
const monthOrPresent = z.union([month, z.literal('present')]);

/** Text shown on the site or in a PDF. */
const text = z
  .string()
  .min(1)
  .refine((s) => !s.includes('—'), 'No em dashes: use a comma, colon, period or parentheses');
const bullets = z
  .array(text.refine((s) => [0, 2].includes(s.split('**').length - 1), 'Mark at most one **metric** per bullet, with ** on both sides'))
  .min(1);

const numbers = (s: string): string[] => s.match(/\d+(?:[.,–]\d+)*/g) ?? [];

const role = z.strictObject({
  title: text,
  team: text.optional(),
  /** Not rendered; kept because older versions use it. */
  badge: text.optional(),
  start: month,
  end: monthOrPresent,
  /** `**text**` renders bold on the web and in the PDFs. */
  bullets,
  /** Bullets (1-based) the 1-page PDF keeps. Default: the first one. `[]` keeps none. */
  compact: z.array(z.number().int().positive()).optional(),
});

const resumes = defineCollection({
  // One file per version, named after the month it was published: src/data/resumes/2026-09.yaml
  loader: glob({ pattern: '*.yaml', base: './src/data/resumes' }),
  schema: z
    .strictObject({
      version: z.number().int().positive(),
      /** What changed versus the previous version. Kept in the file as the changelog; not rendered. */
      changes: z.array(text).default([]),
      profile: z.strictObject({
        name: text,
        headline: text,
        email: z.email(),
        linkedin: text,
        github: text.optional(),
        location: text,
      }),
      summary: text,
      /** Shorter summary for the 1-page PDF. Falls back to `summary`. */
      summaryCompact: text.optional(),
      /** Headline numbers for the web masthead. Only reuse figures already in the bullets or summary. */
      highlights: z.array(z.strictObject({ value: text, label: text })).default([]),
      experience: z
        .array(
          z.strictObject({
            company: text,
            descriptor: text.optional(),
            location: text,
            /** Main technologies used there, shown under the company. Backs the skills list. */
            stack: z.array(text).optional(),
            roles: z.array(role).min(1),
          }),
        )
        .min(1),
      /** Side projects. `stack` renders as one line; bullets follow the same XYZ rules as roles. */
      projects: z
        .array(
          z.strictObject({
            name: text,
            tagline: text,
            url: text.optional(),
            start: month,
            end: monthOrPresent,
            stack: z.array(text).min(1),
            bullets,
            compact: z.array(z.number().int().positive()).optional(),
          }),
        )
        .default([]),
      education: z.array(
        z.strictObject({
          school: text,
          degree: text,
          gpa: text.optional(),
          start: z.number().int(),
          end: z.number().int(),
        }),
      ),
      publications: z.array(z.strictObject({ title: text, venue: text })).default([]),
      certifications: z.array(text).default([]),
      skills: z
        .array(
          z.strictObject({
            group: text,
            items: z.array(text).min(1),
            /** `false` leaves the group out of the 1-page PDF. */
            compact: z.boolean().optional(),
          }),
        )
        .min(1),
    })
    .superRefine(({ summary, highlights, experience, projects }, ctx) => {
      const entries = [...experience.flatMap((e) => e.roles), ...projects];
      const evidence = numbers([summary, ...entries.flatMap((e) => e.bullets)].join(' '));
      highlights.forEach(({ value }, i) => {
        const missing = numbers(value).filter((n) => !evidence.includes(n));
        if (missing.length > 0) {
          ctx.addIssue({ code: 'custom', path: ['highlights', i], message: `${missing} is not in the summary or a bullet` });
        }
      });
    }),
});

export const collections = { resumes };
