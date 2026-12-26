// Shared by verify.js and look.js: build the site, serve a build, open a browser.
import { execFile } from 'node:child_process';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';

/** Every resume version as preview pages and PDFs. Never deployed. */
export const PREVIEW_DIR = '.preview';

/** Runs a command quietly. Returns its output if it failed, otherwise null. */
export const failure = (command, args, options = {}) =>
  new Promise((resolve) => {
    execFile(command, args, { encoding: 'utf8', maxBuffer: Infinity, ...options }, (error, stdout, stderr) =>
      resolve(error ? `${stdout}${stderr}`.trim() || error.message : null),
    );
  });

export const buildPreviews = (cwd = '.') =>
  failure('npx', ['astro', 'build', '--outDir', PREVIEW_DIR], { cwd, env: { ...process.env, RESUME_PREVIEWS: '1' } });

const TYPES = {
  '.css': 'text/css',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.svg': 'image/svg+xml',
};

/** Serves a build folder on a free local port. */
export async function serve(dir) {
  const server = createServer((request, response) => {
    const { pathname } = new URL(request.url, 'http://localhost');
    let file = path.join(dir, path.normalize(decodeURIComponent(pathname)));
    if (existsSync(file) && statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!existsSync(file)) return response.writeHead(404).end();
    response.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
    createReadStream(file).pipe(response);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { url: `http://127.0.0.1:${server.address().port}`, close: () => server.close() };
}

/** Chromium through Playwright, which cloud sessions have installed globally. Returns null without it. */
export async function openBrowser() {
  let playwright;
  try {
    playwright = createRequire(import.meta.url)('playwright');
  } catch {
    return null;
  }
  return playwright.chromium.launch();
}
