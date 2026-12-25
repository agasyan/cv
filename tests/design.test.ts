import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { dark, light, masthead, type Tokens } from '../src/design/tokens.ts';

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}

const PAIRS: [keyof Tokens, keyof Tokens][] = [
  ['ink', 'page'],
  ['ink', 'tint'],
  ['muted', 'page'],
  ['muted', 'tint'],
  ['accent', 'page'],
  ['accent', 'tint'],
  ['highlight', 'page'],
  ['warning', 'page'],
  ['onAccent', 'accent'],
];

for (const [name, tokens] of Object.entries({ light, dark, masthead })) {
  test(`${name}: every text color has WCAG AA contrast`, () => {
    for (const [text, background] of PAIRS) {
      const ratio = contrast(tokens[text], tokens[background]);
      assert.ok(ratio >= 4.5, `${text} on ${background} is ${ratio.toFixed(1)}:1; it needs 4.5:1`);
    }
  });
}

test('colors are written only in src/design/tokens.ts', () => {
  const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard', 'src'], { encoding: 'utf8' })
    .split('\n')
    .filter((file) => /\.(astro|css|ts)$/.test(file) && file !== 'src/design/tokens.ts' && existsSync(file));
  assert.ok(files.length > 10);
  for (const file of files) {
    assert.equal(readFileSync(file, 'utf8').match(/#(?:[0-9a-f]{6}|[0-9a-f]{3})\b/i)?.[0], undefined, `${file} has its own color`);
  }
});
