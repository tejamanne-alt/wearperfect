/* npm start: the app on http://localhost:8080, together with the function that reads shop pages. For your own computer only. */
'use strict';
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const shop = require('../api/shop.js'), ROOT = path.join(__dirname, '..'), PORT = +process.env.PORT || 8080;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.woff2': 'font/woff2', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream', '.svg': 'image/svg+xml' };
http.createServer((req, res) => {
  let name; try { name = decodeURIComponent(req.url.split('?')[0]); } catch (e) { name = '/'; }
  if (name === '/api/shop') return shop(req, res);
  const file = path.join(ROOT, name.endsWith('/') ? name + 'index.html' : name);
  if (!file.startsWith(ROOT + path.sep) || /[\\/]\./.test(file.slice(ROOT.length))) { res.statusCode = 404; return res.end(); }
  fs.readFile(file, (error, data) => {
    if (error) { res.statusCode = 404; return res.end('Not found'); }
    res.setHeader('content-type', TYPES[path.extname(file)] || 'application/octet-stream'); res.setHeader('cache-control', 'no-store'); res.end(data);
  });
}).listen(PORT, '127.0.0.1', () => console.log('http://localhost:' + PORT));
