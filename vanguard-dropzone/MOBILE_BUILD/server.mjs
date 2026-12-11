import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleFalApi } from '../server/fal-api.mjs';

// Read only FAL_KEY from the private project-root .env file; never send it to the browser.
const envPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '.env');
if (!process.env.FAL_KEY && fs.existsSync(envPath)) {
  const line = fs.readFileSync(envPath, 'utf8').split(/\r?\n/).find((row) => /^\s*FAL_KEY\s*=/.test(row));
  if (line) process.env.FAL_KEY = line.replace(/^\s*FAL_KEY\s*=\s*/, '').replace(/^['"]|['"]$/g, '').trim();
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.MOBILE_PORT || 4174);
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.webp': 'image/webp'
};

http.createServer(async (req, res) => {
  const pathname = new URL(req.url || '/', 'http://localhost').pathname;
  if (pathname.startsWith('/api/fal/')) {
    await handleFalApi(req, res, pathname);
    return;
  }
  const rel = pathname === '/' ? 'index.html' : decodeURIComponent(pathname).replace(/^\/+/, '');
  const fullPath = path.resolve(__dirname, rel);
  if (fullPath !== __dirname && !fullPath.startsWith(__dirname + path.sep)) { res.writeHead(403); res.end('Forbidden'); return; }
  fs.readFile(fullPath, (err, data) => {
    if (err) { res.writeHead(404); res.end('Not found'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(fullPath).toLowerCase()] || 'application/octet-stream', 'X-Content-Type-Options': 'nosniff' });
    res.end(data);
  });
}).listen(PORT, '0.0.0.0', () => {
  console.log(`Vanguard Zero Mobile Server running at http://127.0.0.1:${PORT}/`);
  console.log(`fal API: ${process.env.FAL_KEY ? 'configured' : 'not configured (add FAL_KEY to project-root .env)'}`);
});
