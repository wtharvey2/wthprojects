// Runs the site on this computer the way GitHub Pages serves it.
// Usage: node tools/serve.js [port]     then open http://localhost:8000
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', 'docs');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff': 'font/woff', '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.xml': 'application/xml', '.txt': 'text/plain' };
const isFile = f => { try { return fs.statSync(f).isFile(); } catch { return false; } };

function serve(req, res) {
  let name;
  try { name = decodeURIComponent(req.url.split('?')[0]); } catch { name = '/404'; }
  let file = path.join(ROOT, name), status = 200;
  if (name.endsWith('/')) file = path.join(file, 'index.html');
  else if (!isFile(file) && isFile(file + '.html')) file += '.html'; // GitHub Pages serves /will from will.html
  if (!file.startsWith(ROOT + path.sep) || !isFile(file)) { file = path.join(ROOT, '404.html'); status = 404; }
  const size = fs.statSync(file).size;
  const head = { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache' };
  const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || ''); // lets videos skip ahead
  let start = 0, end = size - 1;
  if (range && status === 200 && +range[1] < size) {
    start = +range[1];
    if (range[2]) end = Math.min(end, +range[2]);
    status = 206;
    head['Content-Range'] = `bytes ${start}-${end}/${size}`;
  }
  head['Content-Length'] = size ? end - start + 1 : 0;
  res.writeHead(status, head);
  if (req.method === 'HEAD' || !size) return res.end();
  fs.createReadStream(file, { start, end }).on('error', () => res.destroy()).pipe(res);
}

const start = port => new Promise((ok, no) => {
  const s = http.createServer(serve).on('error', no).listen(port, '127.0.0.1', () => ok(s));
});
module.exports = { start };

if (require.main === module) {
  const port = Number(process.argv[2]) || 8000;
  start(port).then(
    () => console.log(`Site running at http://localhost:${port}  (Ctrl+C to stop)`),
    e => { console.error(e.code === 'EADDRINUSE' ? `Port ${port} is busy. Try: node tools/serve.js ${port + 1}` : e.message); process.exit(1); });
}
