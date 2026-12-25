// @ts-check
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';

export default defineConfig({
  // Set SITE_URL in the shell that runs `npm run deploy` once a custom domain is attached.
  site: process.env.SITE_URL ?? 'https://agasyan.pages.dev',
  build: { format: 'directory' },
  vite: {
    plugins: [
      tailwindcss(),
      {
        name: 'reload-on-resume-edit',
        configureServer({ watcher, ws }) {
          watcher.on('change', (file) => file.endsWith('.yaml') && ws.send({ type: 'full-reload' }));
        },
      },
    ],
    // pdfmake/pdfkit read font metrics from their own package folders at runtime.
    ssr: { external: ['pdfmake'] },
  },
});
