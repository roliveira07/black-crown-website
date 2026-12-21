// Tiny static server for the E2E tests. Serves docs/ under the same path prefix as GitHub Pages
// (/black-crown-website/docs/), so a root-absolute link such as "/favicon.ico" fails here as it would live.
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

async function resolveFile(urlPath) {
  if (!urlPath.startsWith(PREFIX)) return null;
  const rel = decodeURIComponent(urlPath.slice(PREFIX.length));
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

http.createServer(async (req, res) => {
  const urlPath = new URL(req.url, 'http://localhost').pathname;
  const hit = await resolveFile(urlPath);
  if (hit?.redirect) { res.writeHead(301, { Location: hit.redirect }); return res.end(); }
  if (!hit) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('not found'); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(hit.file)] || 'application/octet-stream' });
  res.end(await readFile(hit.file));
}).listen(PORT, '127.0.0.1', () => console.log(`serving docs/ at http://127.0.0.1:${PORT}${PREFIX}`));
