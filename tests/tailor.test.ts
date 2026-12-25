import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { getPublished } from '../src/resume/load.ts';
import { applyTailoring, entriesOf, findKeywords, loadTailored, tailoringTemplate, unsupported } from '../src/resume/tailor.ts';
import { createView } from '../src/resume/view.ts';

const base = getPublished();
const [{ id, entry }] = entriesOf(base.data);
const start = { base: base.id, company: 'Acme', role: 'Engineer', keywords: [], entries: {}, leaveOutProjects: [] };
const apply = (change: object) => applyTailoring(base.data, { ...start, ...change });

test('a new tailoring changes nothing in the PDFs', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'cv-'));
  mkdirSync(path.join(dir, '26dec-acme'));
  writeFileSync(path.join(dir, '26dec-acme', 'resume.yaml'), tailoringTemplate(base));
  const { version, rewordings, leftOut } = loadTailored('26dec-acme', dir);
  for (const variant of ['full', 'compact'] as const) {
    assert.deepEqual({ ...createView(version.data, variant), highlights: [] }, { ...createView(base.data, variant), highlights: [] });
  }
  assert.deepEqual([rewordings, leftOut], [[], []]);
});

test('bullets are reordered, left out and reworded', () => {
  const now = `Now ${entry.bullets[0].charAt(0).toLowerCase()}${entry.bullets[0].slice(1)}`;
  const { data, rewordings, leftOut } = apply({ entries: { [id]: { bullets: [2, { from: 1, text: now }], onePage: 1 } } });
  assert.deepEqual(data.experience[0].roles[0].bullets, [entry.bullets[1], now]);
  assert.deepEqual(data.experience[0].roles[0].compact, [1]);
  assert.deepEqual(rewordings.map((r) => [r.where, r.newWords]), [[`${id}, bullet 1`, ['now']]]);
  assert.match(leftOut[0], /bullet 3/);

  const kept = apply({ entries: { [id]: { bullets: [2, 1] } } }).data.experience[0].roles[0];
  assert.deepEqual(kept.compact, (entry.compact ?? [1]).includes(2) ? [1, 2] : [2]);
});

test('invented facts are rejected', () => {
  assert.throws(() => apply({ summary: 'Senior engineer with 12 years of Kubernetes.' }), /summary: "12 year", "Kubernetes" is not in the base/);
  assert.throws(() => apply({ headline: 'Staff Software Engineer' }), /headline/);
  assert.throws(() => apply({ entries: { [id]: { bullets: [{ from: 1, text: 'Moved ranking to Kafka.' }] } } }), /"Kafka" is not in that bullet/);
  assert.throws(() => apply({ skills: [{ group: 'Infra', items: ['Kubernetes'] }] }), /skills: "Kubernetes"/);
  assert.throws(() => apply({ entries: { acme: {}, [id]: { bullets: [1, 1, 99], onePage: 9 } } }), /no "acme"[^]*used twice[^]*no bullet 99[^]*onePage is 9/);
});

test('a number keeps the signs that change its meaning', () => {
  const was = 'Cut memory **~11%** in 5+ services';
  assert.deepEqual(unsupported('Cut memory **~11%** in 5+ services.', was), []);
  assert.deepEqual(unsupported('Cut memory 11% in 5 services.', was), ['11%', '5']);
  assert.deepEqual(unsupported('Promoted after 12 years', 'Promoted within 12 months'), ['12 year']);
});

test('jobs, titles and dates cannot be changed', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'cv-'));
  mkdirSync(path.join(dir, 'x-y'));
  writeFileSync(path.join(dir, 'x-y', 'resume.yaml'), `base: ${JSON.stringify(base.id)}\ncompany: A\nrole: B\nexperience: []\n`);
  assert.throws(() => loadTailored('x-y', dir), /Unrecognized key: "experience"/);
});

test('keywords are found as whole words', () => {
  const texts = { full: 'Java, Go and\nRuby on Rails', compact: 'Java', base: 'Java, Go, Kafka, Ruby on Rails, tech plans' };
  assert.deepEqual(findKeywords(['Java', 'JavaScript', 'Go', 'Rust | Ruby on Rails', 'kafka', 'tech plan'], texts), {
    both: ['Java'],
    full: ['Go', 'Rust | Ruby on Rails'],
    leftOut: ['kafka', 'tech plan'],
    gap: ['JavaScript'],
  });
});
