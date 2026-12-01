// Serves a static build the way GitHub Pages does: files under a base path,
// 404.html (with status 404) for every unknown path. Used by the smoke test.
// Usage: node tooling/serve-static.mjs <dir> <port> [basePath]
import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync, readFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const [dir = 'build', port = '4190', base = ''] = process.argv.slice(2);
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.glb': 'model/gltf-binary',
  '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.txt': 'text/plain',
};

createServer((request, response) => {
  const path = decodeURIComponent(new URL(request.url ?? '/', 'http://x').pathname);
  if (base && path === base) { response.writeHead(301, { location: `${base}/` }); return response.end(); }
  const inside = base && path.startsWith(`${base}/`) ? path.slice(base.length) : base ? null : path;
  let file = inside === null ? null : normalize(join(dir, inside));
  if (file && !file.startsWith(normalize(dir))) file = null;
  if (file && existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  if (!file || !existsSync(file)) {
    response.writeHead(404, { 'content-type': types['.html'] });
    return response.end(readFileSync(join(dir, '404.html')));
  }
  response.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' });
  createReadStream(file).pipe(response);
}).listen(Number(port), '127.0.0.1', () => console.log(`Serving ${dir} at http://127.0.0.1:${port}${base}/`));
