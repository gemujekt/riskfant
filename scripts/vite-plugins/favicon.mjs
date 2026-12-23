/**
 * @file scripts/vite-plugins/favicon.mjs
 * Serves the brand favicon at /favicon.svg on the development server. The build embeds it in
 * index.html, so the tab icon also appears for a local file and below a sub-path, and writes the
 * file next to it for the release package.
 */
import fs from 'node:fs';
import path from 'node:path';

/**
 * @param {{ source: string }} options absolute path of the favicon SVG
 */
export function rkfFaviconPlugin({ source }) {
  let outDir = null;
  let building = false;
  return {
    name: 'rkf-favicon',

    configResolved(config) {
      building = config.command === 'build';
      outDir = path.resolve(config.root, config.build.outDir);
    },

    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (String(req.url || '').split('?')[0] !== '/favicon.svg') return next();
        res.statusCode = 200;
        res.setHeader('Content-Type', 'image/svg+xml');
        res.end(fs.readFileSync(source));
      });
    },

    transformIndexHtml(html) {
      if (!building) return html;
      const link = 'href="/favicon.svg"';
      if (!html.includes(link)) throw new Error('index.html does not link /favicon.svg');
      const data = `data:image/svg+xml;base64,${fs.readFileSync(source).toString('base64')}`;
      return html.replace(link, `href="${data}"`);
    },

    writeBundle() {
      fs.mkdirSync(outDir, { recursive: true });
      fs.copyFileSync(source, path.resolve(outDir, 'favicon.svg'));
    },
  };
}
