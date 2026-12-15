/** Serves dist/ on http://localhost:8080 for local checks. Not used in production. */

import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, normalize } from 'node:path';

const PORT = Number(process.env.PORT ?? 8080);
const dist = new URL('../dist/', import.meta.url);

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
};

createServer(async (request, response) => {
  // An absolute path normalised cannot climb above dist/.
  const path = normalize(decodeURIComponent(new URL(request.url, 'http://localhost').pathname));
  const file = new URL(`.${path.endsWith('/') ? `${path}index.html` : path}`, dist);
  try {
    const body = await readFile(file);
    response.writeHead(200, { 'content-type': TYPES[extname(file.pathname)] ?? 'application/octet-stream' });
    response.end(body);
  } catch {
    response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    response.end('not found\n');
  }
}).listen(PORT, () => {
  process.stdout.write(`http://localhost:${PORT}/\n`);
});
