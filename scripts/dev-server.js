/**
 * VYRONIX INTERVIEWOS — Local Development Static Server
 * Serves the project root and mirrors Firebase Hosting rewrites (/join/:token -> /pages/candidate-join.html).
 */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PORT = parseInt(process.env.PORT || '5500', 10);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon'
};

const BLOCKED_PREFIXES = ['/functions', '/scripts', '/.git', '/node_modules'];
const BLOCKED_FILES = ['/firestore.rules', '/firestore.indexes.json', '/database.rules.json', '/firebase.json', '/package.json'];

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];

  if (BLOCKED_PREFIXES.some((p) => urlPath.startsWith(p)) || BLOCKED_FILES.includes(urlPath)) {
    res.writeHead(403, { 'Content-Type': 'text/plain' });
    res.end('Forbidden');
    return;
  }

  let targetRel = urlPath === '/' ? '/index.html' : urlPath;

  // Mirror Firebase Hosting rewrites for candidate join links and admin login
  if (urlPath === '/admin' || urlPath.startsWith('/admin/')) {
    targetRel = '/pages/login.html';
  } else if (urlPath === '/join' || urlPath.startsWith('/join/')) {
    targetRel = '/pages/candidate-join.html';
  }

  const safePath = path.normalize(targetRel).replace(/^(\.\.[/\\])+/, '');
  const fullPath = path.join(ROOT, safePath);

  if (!fullPath.startsWith(ROOT)) {
    res.writeHead(403, { 'Content-Type': 'text/plain' });
    res.end('Forbidden');
    return;
  }

  fs.stat(fullPath, (err, stats) => {
    if (err || !stats.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not Found');
      return;
    }
    const ext = path.extname(fullPath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff'
    });
    fs.createReadStream(fullPath).pipe(res);
  });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`VYRONIX INTERVIEWOS dev server running at http://127.0.0.1:${PORT}`);
});
