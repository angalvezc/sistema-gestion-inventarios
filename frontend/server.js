// Servidor de producción del frontend (Entrega 2, §4.1: "build de React corriendo sobre Node.js").
// - Sirve la aplicación compilada (dist/).
// - Reenvía /api/* al API Gateway, para que el navegador hable siempre con su
//   mismo origen (sin CORS). En Kubernetes el Ingress hace este mismo reparto.
// Solo usa módulos de Node: no tiene dependencias.
import http from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PORT = Number(process.env.PORT || 3000);
const GATEWAY = new URL(process.env.GATEWAY_URL || 'http://api-gateway:8080');
const DIST = path.join(path.dirname(fileURLToPath(import.meta.url)), 'dist');

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
  '.woff2': 'font/woff2',
};

function proxyToGateway(req, res) {
  const headers = { ...req.headers, host: GATEWAY.host };
  const clientIp = req.socket.remoteAddress || '';
  headers['x-forwarded-for'] = headers['x-forwarded-for'] ? `${headers['x-forwarded-for']}, ${clientIp}` : clientIp;

  const upstream = http.request(
    { hostname: GATEWAY.hostname, port: GATEWAY.port || 80, path: req.url, method: req.method, headers },
    (gatewayRes) => {
      res.writeHead(gatewayRes.statusCode || 502, gatewayRes.headers);
      gatewayRes.pipe(res);
    },
  );
  upstream.setTimeout(30_000, () => upstream.destroy(new Error('timeout')));
  upstream.on('error', (err) => {
    console.error('[frontend] El API Gateway no respondió:', err.message);
    if (!res.headersSent) {
      res.writeHead(502, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ code: 'GATEWAY_UNAVAILABLE', message: 'El API Gateway no está disponible' }));
    } else {
      res.destroy();
    }
  });
  req.pipe(upstream);
}

async function serveStatic(req, res) {
  const { pathname } = new URL(req.url, 'http://localhost');
  // normalize evita salir de dist/ con rutas tipo /../../etc/passwd
  let file = path.join(DIST, path.normalize(decodeURIComponent(pathname)).replace(/^([/\\])+/, ''));
  if (!file.startsWith(DIST)) {
    res.writeHead(400).end();
    return;
  }
  let info = await stat(file).catch(() => null);
  // Rutas de la SPA (/stock, /usuarios...): las resuelve React Router en index.html.
  if (!info || info.isDirectory()) {
    file = path.join(DIST, 'index.html');
    info = await stat(file);
  }
  const ext = path.extname(file);
  // Los archivos de assets/ llevan hash en el nombre: se pueden cachear para siempre.
  const cache = file.includes(`${path.sep}assets${path.sep}`) ? 'public, max-age=31536000, immutable' : 'no-cache';
  res.writeHead(200, {
    'content-type': TYPES[ext] || 'application/octet-stream',
    'content-length': info.size,
    'cache-control': cache,
    'x-content-type-options': 'nosniff',
  });
  createReadStream(file).pipe(res);
}

const server = http.createServer((req, res) => {
  if (req.url === '/health/live' || req.url === '/health/ready') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end('{"status":"UP"}');
    return;
  }
  if (req.url.startsWith('/api/')) {
    proxyToGateway(req, res);
    return;
  }
  serveStatic(req, res).catch((err) => {
    console.error('[frontend] Error sirviendo archivo:', err.message);
    if (!res.headersSent) res.writeHead(500);
    res.end();
  });
});

server.listen(PORT, () => console.log(`[frontend] Escuchando en :${PORT} · gateway ${GATEWAY.origin}`));
process.on('SIGTERM', () => server.close(() => process.exit(0)));
