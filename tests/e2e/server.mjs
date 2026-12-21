// Tiny static server for the E2E tests. Serves docs/ under the same path prefix as GitHub Pages
// (/black-crown-website/docs/), so a root-absolute link such as "/favicon.ico" fails here as it would live.
// A second port (E2E_PORT + 1) serves docs/ at the root with docs/404.html for missing pages: the custom domain with Pages set to /docs.
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const PREFIX = '/black-crown-website/docs/';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../docs');
const PORT = Number(process.env.E2E_PORT || 4173);
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json', '.json': 'application/json', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8',
};

async function resolveFile(urlPath, prefix) {
  if (!urlPath.startsWith(prefix)) return null;
  const rel = decodeURIComponent(urlPath.slice(prefix.length)).replace(/^\/+/, '');
  let file = path.resolve(ROOT, rel);
  if (file !== ROOT && !file.startsWith(ROOT + path.sep)) return null; // no path traversal
  try {
    if ((await stat(file)).isDirectory()) {
      if (!urlPath.endsWith('/')) return { redirect: urlPath + '/' };
      file = path.join(file, 'index.html');
    }
    await stat(file);
    return { file };
  } catch { return null; }
}

const serve = (prefix, notFound) => http.createServer(async (req, res) => {
  const urlPath = new URL(`http://localhost${req.url}`).pathname;
  const hit = await resolveFile(urlPath, prefix);
  if (hit?.redirect) { res.writeHead(301, { Location: hit.redirect }); return res.end(); }
  if (!hit) { res.writeHead(404, { 'Content-Type': notFound ? TYPES['.html'] : 'text/plain' }); return res.end(notFound ? await readFile(notFound) : 'not found'); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(hit.file)] || 'application/octet-stream' });
  res.end(await readFile(hit.file));
});
// The root port first: Playwright starts the tests as soon as the main port answers.
serve('/', path.join(ROOT, '404.html')).listen(PORT + 1, '127.0.0.1', () => serve(PREFIX)
  .listen(PORT, '127.0.0.1', () => console.log(`serving docs/ at http://127.0.0.1:${PORT}${PREFIX} and http://127.0.0.1:${PORT + 1}/`)));
