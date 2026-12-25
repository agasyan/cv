import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { getPublished, getVersions, readYaml } from '../src/resume/load.ts';
import { resumeSchema, type Resume } from '../src/resume/schema.ts';
import { formatRange, numbersIn, parseRich, slug, splitLead } from '../src/resume/text.ts';
import { createView, pickBullets } from '../src/resume/view.ts';

const resume = getPublished().data;
const check = (change: Partial<Record<keyof Resume, unknown>>) => resumeSchema.safeParse({ ...resume, ...change });

test('dates, slugs and numbers', () => {
  assert.equal(formatRange('2026-01', 'present'), 'Jan 2026 – Present');
  assert.equal(formatRange('2026-10', '2026-10'), 'Oct 2026');
  assert.equal(slug('PT Bangunindo Teknusa Jaya'), 'pt-bangunindo-teknusa-jaya');
  assert.deepEqual(numbersIn('Lifted CTR **1–8%** in 3 services, 2:38 → 1:22'), ['1–8', '3', '2:38', '1:22']);
});

test('**metric** markup and the lead sentence', () => {
  assert.deepEqual(parseRich('Cut memory **~12%**, 2 → 3'), [
    { text: 'Cut memory ', strong: false },
    { text: '~12%', strong: true },
    { text: ', 2\u00a0→\u00a03', strong: false },
  ]);
  assert.deepEqual(splitLead('One. Two. Three.'), ['One.', 'Two. Three.']);
});

test('every version is valid, and one is published', () => {
  assert.equal(getVersions().filter((v) => v.isPublished).length, 1);
});

test('mistakes in the YAML are rejected', () => {
  assert.ok(check({}).success);
  assert.ok(!check({ sumary: 'typo' }).success);
  assert.ok(!check({ summary: 'An em dash — here.' }).success);
  assert.ok(!check({ highlights: [{ value: '987 RPS', label: 'not in any bullet' }] }).success);
});

test('a YAML error names the file and the field', () => {
  const file = path.join(mkdtempSync(path.join(tmpdir(), 'cv-')), 'bad.yaml');
  writeFileSync(file, 'version: one\n');
  assert.throws(() => readYaml(file, resumeSchema), /bad\.yaml is not valid:\n- version\. /);
});

test('the 1-page view keeps the picks and leaves out the extras', () => {
  const [full, compact] = [createView(resume), createView(resume, 'compact')];
  assert.deepEqual(compact.experience.map((e) => e.company), full.experience.map((e) => e.company));
  assert.ok(compact.experience.every((e) => e.stack === undefined));
  assert.deepEqual([compact.publications, compact.certifications], [[], []]);
  assert.deepEqual(pickBullets(['a', 'b', 'c'], [3, 1], 'here'), ['c', 'a']);
  assert.deepEqual(pickBullets(['a', 'b'], undefined, 'here'), ['a']);
  assert.throws(() => pickBullets(['a'], [2], 'Wego'), /Wego: compact pick 2 is out of range/);
});
