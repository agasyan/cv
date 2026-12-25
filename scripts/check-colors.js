// Colors: every text pairing meets WCAG AA, and the files that cannot read the CSS tokens still agree with them.
import { readFileSync } from 'node:fs';

const css = readFileSync('src/styles/global.css', 'utf8');

function tokens(start) {
  const from = css.indexOf(start);
  if (from < 0) throw new Error(`check-colors: "${start}" is not in src/styles/global.css`);
  const block = css.slice(from, css.indexOf('}', from));
  return Object.fromEntries([...block.matchAll(/--(?:color-)?([\w-]+):\s*(#[0-9a-f]{6})/g)].map(([, name, hex]) => [name, hex]));
}

function luminance(hex) {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a, b) {
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (light + 0.05) / (dark + 0.05);
}

export function checkColors() {
  const themes = { light: tokens('name: "paper";'), dark: tokens('name: "paper-dark";'), masthead: tokens('.band {') };
  const problems = [];
  for (const [theme, t] of Object.entries(themes)) {
    const pairs = [
      ...['base-content', 'muted', 'primary'].flatMap((text) => [[text, 'base-100'], [text, 'base-200']]),
      ['primary-content', 'primary'],
      ...(t.highlight ? [['highlight', 'base-100']] : []),
    ];
    for (const [text, background] of pairs) {
      const ratio = contrast(t[text], t[background]);
      if (ratio < 4.5) problems.push(`global.css ${theme}: ${text} on ${background} is ${ratio.toFixed(1)}:1; it needs 4.5:1.`);
    }
  }
  const { light, dark } = themes;
  const copies = [
    ['src/pdf/build.ts', `INK = '${light['base-content']}'`],
    ['src/pdf/build.ts', `MUTED = '${light.muted}'`],
    ['src/pdf/build.ts', `ACCENT = '${light.primary}'`],
    ['src/layouts/Base.astro', `content="${light['base-100']}" media="(prefers-color-scheme: light)"`],
    ['src/layouts/Base.astro', `content="${dark['base-100']}" media="(prefers-color-scheme: dark)"`],
    ['public/favicon.svg', light.primary],
  ];
  for (const [file, expected] of copies) {
    if (!readFileSync(file, 'utf8').includes(expected)) problems.push(`${file} should have ${expected}, as in global.css.`);
  }
  return problems;
}
