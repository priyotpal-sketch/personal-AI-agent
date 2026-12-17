import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { handle } from './lib/service.mjs';
import { localDb } from './lib/database.mjs';

const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 13)) {
  console.error('Install Node.js 24 LTS from https://nodejs.org/ and try again.');
  process.exit(1);
}
const folder = new URL('data/', import.meta.url);
await mkdir(folder, { recursive: true });
const db = localDb(fileURLToPath(new URL('lumen.sqlite', folder)));
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.wasm': 'application/wasm',
};
const host = '127.0.0.1';
const server = createServer(async (req, res) => {
  const fail = (status, message) => {
    res.writeHead(status, { 'Content-Type': 'text/plain' });
    res.end(message);
  };
  const local = host + ':' + server.address().port;
  if (req.headers.host !== local || req.headers['sec-fetch-site'] === 'cross-site')
    return fail(403, 'Open Lumen directly on this computer.');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  try {
    const path = req.url.split('?')[0];
    if (path.startsWith('/api/')) {
      let size = 0;
      const chunks = [];
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 1400000) return fail(413, 'Request too large.');
        chunks.push(chunk);
      }
      const request = new Request('http://' + local + path, {
        method: req.method,
        headers: req.headers,
        body: size ? Buffer.concat(chunks) : undefined,
      });
      const response = await handle(request, {
        db,
        owner: 'local',
        env: { TAVILY_API_KEY: process.env.TAVILY_API_KEY },
      });
      res.writeHead(response.status, Object.fromEntries(response.headers));
      return res.end(Buffer.from(await response.arrayBuffer()));
    }
    if (!['HEAD', 'GET'].includes(req.method)) return fail(405, 'Unsupported method.');
    const name = path === '/' ? 'index.html' : path.slice(1);
    if (!/^(?:assets\/)?[a-zA-Z0-9_.-]+$/.test(name) || !mime[extname(name)])
      return fail(404, 'File not found.');
    const file = await readFile(new URL('web/' + name, import.meta.url));
    res.writeHead(200, { 'Content-Type': mime[extname(name)], 'Content-Length': file.length });
    res.end(req.method === 'HEAD' ? undefined : file);
  } catch (e) {
    fail(e.code === 'ENOENT' ? 404 : 400, 'Unable to open this resource.');
  }
});
server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    server.listen(0, host);
    return;
  }
  console.error('Could not start Lumen.', err.message);
  process.exitCode = 1;
});
server.once('listening', () => {
  const address = 'http://' + host + ':' + server.address().port + '/';
  console.log(
    'Lumen is ready at ' +
      address +
      '\nKeep this window open while using Lumen. Press Ctrl+C to stop.',
  );
  if (process.argv.includes('--open') && process.platform === 'win32') {
    const child = spawn('rundll32.exe', ['url.dll,FileProtocolHandler', address], {
      stdio: 'ignore',
      windowsHide: true,
      detached: true,
    });
    child.on('error', () => console.log('Open the address above in your browser.'));
    child.unref();
  }
});
server.listen(Number(process.env.LUMEN_PORT ?? 5193), host);
process.on('SIGINT', () => {
  server.close();
  db.close();
  process.exit(0);
});
