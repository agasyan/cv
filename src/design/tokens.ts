/** Every color of the page, the PDFs and the icon. Nothing else may contain a hex color. */
export const light = {
  page: '#ffffff',
  /** Row hover and the linked role. */
  tint: '#eef0f9',
  /** Rules between entries. */
  line: '#d6d9e4',
  ink: '#14172a',
  /** Dates, teams, stacks. */
  muted: '#555a70',
  /** Headings, metrics, bullets, buttons, focus ring. */
  accent: '#2b3a8f',
  onAccent: '#ffffff',
  /** The key numbers in the masthead. */
  highlight: '#2b3a8f',
  warning: '#8a5a00',
};

export type Tokens = typeof light;

export const dark: Tokens = {
  page: '#12141f',
  tint: '#1e2233',
  line: '#30354a',
  ink: '#e3e5ee',
  muted: '#a2a7bc',
  accent: '#b3bdff',
  onAccent: '#12141f',
  highlight: '#b3bdff',
  warning: '#e0a961',
};

/** The indigo masthead, the same in light and dark. */
export const masthead: Tokens = {
  page: '#1f2a6b',
  tint: '#34408a',
  line: '#4a569f',
  ink: '#ffffff',
  muted: '#cdd3f3',
  accent: '#ffffff',
  onAccent: '#1f2a6b',
  highlight: '#ffd27a',
  warning: '#ffd27a',
};

/** Paper has no tint and no dark masthead. */
const print: Tokens = { ...light, tint: '#ffffff' };

const variables = (tokens: Tokens) =>
  Object.entries(tokens)
    .map(([name, color]) => `--${name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}:${color}`)
    .join(';');

/** The tokens as CSS variables. `src/web/styles.css` turns them into classes such as `text-muted` and `bg-page`. */
export const themeCss = `
@media screen {
  :root { color-scheme: light; ${variables(light)} }
  @media (prefers-color-scheme: dark) { :root:not([data-theme]) { color-scheme: dark; ${variables(dark)} } }
  :root[data-theme="paper-dark"] { color-scheme: dark; ${variables(dark)} }
  .masthead { ${variables(masthead)} }
}
@media print { :root { color-scheme: light; ${variables(print)} } }
`;
