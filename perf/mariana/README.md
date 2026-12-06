# Pruebas de rendimiento — Mariana Duque Giraldo

15 pruebas con [k6](https://k6.io) sobre el API Gateway, ms-auth-users y ms-inventory-stock.
k6 simula muchos usuarios a la vez y mide tiempos de respuesta y errores.
**No se instala**: corre con su imagen oficial de Docker dentro de la red de Docker Compose.

## Cómo ejecutarlas (Ubuntu, desde la raíz del repositorio)

1. Levantar el entorno completo:

   ```bash
   docker compose -f docker/docker-compose.yml up -d --build
   ```

2. Probar primero una sola (1 minuto) para confirmar que todo funciona:

   ```bash
   bash perf/mariana/run-all.sh M01
   ```

3. Ejecutar las 15 (unos 35 minutos):

   ```bash
   bash perf/mariana/run-all.sh
   ```

4. Ver las tablas:
   - `resultados/RESULTADOS.md`: resultados finales (Entrega 4), con la columna **Tipo**.
   - `resultados/COMPARACION.md`: **antes** (Entrega 3, guardada en `resultados/entrega3/`) vs. **después**.
   El detalle completo de cada prueba queda en `resultados/<ID>.json`.

5. Comparación del escalado horizontal en Kubernetes (con el clúster de `k8s/` desplegado, ~8 min):

   ```bash
   bash perf/mariana/run-m02-k8s.sh
   ```

   Corre M02 dentro de minikube con 1 réplica de ms-auth-users y luego con su HPA (2 a 5
   réplicas). Resultado en `resultados/k8s/M02-kubernetes.md`.

## Optimizaciones de la Entrega 4

| Optimización | Dónde | Prueba que la mide |
| --- | --- | --- |
| `bcryptjs` → `bcrypt` nativo: el hash corre en el pool de hilos de libuv, en paralelo y 3-4 veces más rápido (mismo algoritmo y costo; los hashes existentes siguen sirviendo) | ms-auth-users | M01, M02, M03 (Compose, antes/después) |
| Escalado horizontal con HPA (2 a 5 réplicas) | `k8s/20-ms-auth-users.yaml` | M02 en Kubernetes: 1 réplica vs. HPA |
| Publicador único del outbox (candado de PostgreSQL) para varias réplicas | ms-inventory-stock | M14, M15 (que el orden y la entrega se mantienen) |
| M07 ampliada de 300 a 600 VUs para encontrar el punto de quiebre | `M07-estres-stock.js` | M07 |

`run-all.sh` sube temporalmente el límite de peticiones del gateway (todas las pruebas salen
de una sola IP), lo baja a 600/min para M11 y al final lo restaura. En M15 apaga y enciende
RabbitMQ automáticamente. No modifica `docker/.env`.

## Las pruebas

| ID | Escenario | Requisito | Criterio |
| --- | --- | --- | --- |
| M01 | Login, carga base (20 VUs, 1 min) | RF01 | p95 < 500 ms |
| M02 | Login en pico (rampa 0 → 100 VUs) | RF01 | p95 < 1 s, error < 1 % |
| M03 | Refresh de token con rotación (30 VUs) | RNF07 | p95 < 300 ms |
| M04 | Sobrecosto del gateway: GET /stock directo vs. gateway | RNF05 | diferencia de p95 < 50 ms |
| M05 | Consulta de saldos GET /stock (50 VUs, 2 min) | RNF06 | p95 < 2 s |
| M06 | Saldo por producto GET /stock/{id} (100 VUs, 2 min) | RF03 | p95 < 2 s |
| M07 | Estrés: rampa 50 → 600 VUs | RNF06 | punto de quiebre (p95 ≥ 2 s) |
| M08 | 300 salidas concurrentes sobre 100 unidades | RF04 | 100 aceptadas, 200 rechazadas, saldo final 0 |
| M09 | Transferencias concurrentes A ↔ B (30 VUs) | RF05 | suma A + B constante, sin negativos |
| M10 | Alertas GET /stock/alerts (50 VUs) | RF06 | p95 < 1 s |
| M11 | 20 req/s durante 60 s desde una IP | Gateway | aparecen 429 al superar 600/min |
| M12 | JWT ausente, mal formado o alterado (100 VUs) | RNF07 | 100 % 401, p95 < 100 ms |
| M13 | Soak: uso mixto 10 min (30 VUs) | RNF06 | p95 final ≤ 1.5 × p95 inicial |
| M14 | 200 `purchase.received` (+200 duplicados) por RabbitMQ | RF10, RNF08 | stock = 200 en < 30 s |
| M15 | Caída de RabbitMQ durante la carga | RNF09 | error < 1 %, outbox vacío al final |

Convención: en cada script la petición medida lleva la etiqueta `name=main`; el login y la
preparación de datos (`name=setup`) no cuentan en los resultados.

Una prueba que sale "❌ No cumple" no es un error del script: es un resultado preliminar
válido que se analiza (por ejemplo, el login es lento a propósito por el costo de bcrypt).
