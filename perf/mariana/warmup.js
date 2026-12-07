// Calentamiento del API Gateway (NO es una de las 15 pruebas y no genera resultados).
//
// run-all.sh recrea el gateway para cambiar el límite de peticiones. Apache arranca
// con pocos procesos y crea más de a poco: si una prueba lanza 50 usuarios a la vez
// justo después, los primeros esperan varios segundos a que Apache cree procesos
// (el mismo efecto que analiza A10 de Andrés). Eso mediría el arranque del gateway y
// no lo que la prueba quiere medir, así que antes de cada prueba se lo "despierta"
// con 60 usuarios durante 10 s contra /health/live.
import http from 'k6/http';

const GATEWAY = __ENV.GATEWAY_URL || 'http://api-gateway:8080';

export const options = {
  vus: 60,
  duration: '10s',
  summaryTrendStats: [],
};

export default function () {
  http.get(`${GATEWAY}/health/live`);
}

export function handleSummary() {
  return { stdout: '>> Gateway calentado\n' };
}
