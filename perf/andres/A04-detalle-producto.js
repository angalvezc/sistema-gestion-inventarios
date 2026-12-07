// A04 - Estrés del detalle de producto GET /products/{id} (RF02).
// Es la consulta que también usan ms-purchases y ms-returns-audit por REST.
// Entrega 4: pasa de 100 usuarios fijos a una prueba de ESTRÉS que sube por escalones
// de 50 a 400 usuarios para encontrar el punto de quiebre: el escalón en el que el
// p95 supera 2 s o empiezan los errores (mismo método que M07 de Mariana).
// Criterio: hasta 200 VUs el p95 se mantiene < 500 ms; se reporta el p95 de cada escalón.
import http from 'k6/http';
import exec from 'k6/execution';
import { check, sleep } from 'k6';
import { API, login, runId, seedCatalog, pick, params, buildOptions, summary, p95Of } from './lib/common.js';

const LEVELS = [50, 100, 150, 200, 300, 400];
const LIMIT_MS = 2000;

const levelThresholds = {};
LEVELS.forEach((l) => { levelThresholds[`http_req_duration{nivel:${l}}`] = ['p(95)>=0']; });
// Hasta 200 VUs (el doble de la carga de la Entrega 3) debe seguir respondiendo rápido.
[50, 100, 150, 200].forEach((l) => { levelThresholds[`http_req_duration{nivel:${l}}`] = ['p(95)<500']; });

export const options = buildOptions({
  stages: [
    { duration: '1m', target: 50 },
    { duration: '1m', target: 100 },
    { duration: '1m', target: 150 },
    { duration: '1m', target: 200 },
    { duration: '1m', target: 300 },
    { duration: '1m', target: 400 },
    { duration: '30s', target: 0 },
  ],
  errorRate: 0.05, // en estrés se tolera hasta 5 %: el objetivo es ver dónde se degrada
  thresholds: levelThresholds,
});

export function setup() {
  const { accessToken } = login();
  return { token: accessToken, products: seedCatalog(accessToken, runId(), 50) };
}

export default function (data) {
  // Escalón al que pertenece la carga actual: el menor nivel >= usuarios activos.
  const active = exec.instance.vusActive;
  const level = LEVELS.find((l) => active <= l) || LEVELS[LEVELS.length - 1];
  const res = http.get(`${API}/products/${pick(data.products)}`,
    params(data.token, 'main', { tags: { name: 'main', nivel: String(level) } }));
  check(res, { 'devuelve el producto con sus especificaciones': (r) => r.status === 200 && r.json('specs').length === 1 });
  sleep(1);
}

function curve(data) {
  return LEVELS
    .filter((l) => typeof p95Of(data, `http_req_duration{nivel:${l}}`) === 'number')
    .map((l) => ({ l, p95: p95Of(data, `http_req_duration{nivel:${l}}`) }));
}

export const handleSummary = summary(
  'A04',
  'Estrés del detalle de producto GET /products/{id} (rampa 50 → 400 VUs, 6.5 min)',
  (data) => {
    const points = curve(data);
    const broken = points.find((p) => p.p95 >= LIMIT_MS);
    const text = points.map((p) => `${p.l} VUs: ${p.p95.toFixed(0)} ms`).join(' · ');
    return `p95 por nivel → ${text}. ${broken ? `Punto de quiebre (p95 ≥ 2 s): ${broken.l} VUs` : 'No se alcanzó el punto de quiebre hasta 400 VUs'}`;
  },
);
