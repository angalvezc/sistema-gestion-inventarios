// Carga corta para ver el autoescalado (HPA) de ms-inventory-stock en Kubernetes.
// Corre DENTRO del clúster (k6 en un pod temporal) y consulta saldos, la operación
// de mayor demanda según la Entrega 2:
//
//   kubectl -n logitech run carga-hpa --rm -i --restart=Never --labels=role=perf --image=grafana/k6:0.54.0 -- run - < k8s/carga-hpa.js
//
// En otra terminal, mirar cómo suben las réplicas:
//   kubectl -n logitech get hpa ms-inventory-stock -w
import http from 'k6/http';
import { check } from 'k6';

const STOCK = __ENV.STOCK_URL || 'http://ms-inventory-stock:8083';

export const options = {
  stages: [
    { duration: '30s', target: 60 },  // sube a 60 usuarios
    { duration: '3m', target: 60 },   // sostiene la carga
    { duration: '20s', target: 0 },
  ],
};

export default function () {
  const res = http.get(`${STOCK}/api/v1/stock?size=100`);
  check(res, { 'saldos 200': (r) => r.status === 200 });
  http.get(`${STOCK}/api/v1/stock/alerts`);
}
