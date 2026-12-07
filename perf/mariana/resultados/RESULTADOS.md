# Resultados finales de rendimiento — Mariana Duque Giraldo (Entrega 4)

Fecha: 2026-12-06 19:47 · Herramienta: k6 (grafana/k6:0.54.0) · Entorno: Docker Compose en Linux 7.0.0-43-generic

Tiempos en milisegundos, medidos sobre la petición principal de cada prueba (sin login ni preparación de datos).

| ID | Tipo | Escenario | Peticiones | Req/s | Mediana | p95 | p99 | Errores | Checks | Resultado | Observaciones |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| M01 | Carga | Login, carga base (20 VUs, 1 min) | 1095 | 17.9 | 66.8 | 76.5 | 1877.3 | 0.00 % | 100.0 % | ✅ Cumple |  |
| M02 | Pico | Login en pico (rampa 0 → 100 VUs, 2 min) | 6149 | 50.8 | 71.1 | 261.3 | 289.7 | 0.00 % | 100.0 % | ✅ Cumple |  |
| M03 | Carga | Refresh de token con rotación (30 VUs, 1 min) | 1743 | 28.6 | 25.0 | 61.5 | 175.6 | 0.00 % | 100.0 % | ✅ Cumple |  |
| M04 | Carga | Sobrecosto del gateway: GET /stock directo vs. gateway (20 VUs c/u) | 2292 | 18.2 | 12.4 | 20.4 | 26.1 | 0.00 % | 100.0 % | ✅ Cumple | p95 directo 5.8 ms; diferencia 14.6 ms (máx. 50) |
| M05 | Carga | Consulta de saldos GET /stock (50 VUs, 2 min) — RNF06 | 5841 | 47.8 | 12.4 | 22.2 | 35.2 | 0.00 % | 100.0 % | ✅ Cumple |  |
| M06 | Carga | Saldo por producto GET /stock/{id} (100 VUs, 2 min) | 11675 | 95.7 | 11.8 | 21.0 | 39.8 | 0.00 % | 100.0 % | ✅ Cumple |  |
| M07 | Estrés | Estrés de GET /stock/{id} (rampa 50 → 600 VUs, 9.5 min) | 138741 | 240.4 | 11.5 | 22.4 | 29307.0 | 0.20 % | 99.8 % | ✅ Cumple | p95 por nivel → 50 VUs: 18 ms · 100 VUs: 18 ms · 150 VUs: 20 ms · 200 VUs: 23 ms · 250 VUs: 24 ms · 300 VUs: 24 ms · 400 VUs: 23 ms · 500 VUs: 23 ms · 600 VUs: 23 ms. No se alcanzó el punto de quiebre hasta 600 VUs |
| M08 | Concurrencia | Salidas concurrentes: 300 intentos sobre 100 unidades (50 VUs) | 300 | 270.1 | 130.6 | 255.0 | 292.7 | 0.00 % | 100.0 % | ✅ Cumple | 100 aceptadas, 200 rechazadas por saldo insuficiente (esperado 100 / 200) |
| M09 | Concurrencia | Transferencias concurrentes A ↔ B (30 VUs, 1 min) | 7455 | 123.4 | 21.8 | 147.8 | 333.8 | 0.00 % | 100.0 % | ✅ Cumple | Suma A + B constante (1000) y sin saldos negativos |
| M10 | Carga | Alertas de stock bajo GET /stock/alerts (50 VUs, 1 min) | 2983 | 48.2 | 13.2 | 26.3 | 62.4 | 0.00 % | 100.0 % | ✅ Cumple |  |
| M11 | Seguridad | Rate limiting: 20 req/s durante 60 s desde una IP (límite 600/min) | 1200 | 20.0 | 9.7 | 17.6 | 18.9 | 0.00 % | 100.0 % | ✅ Cumple | 606 atendidas y 594 limitadas con 429 |
| M12 | Seguridad | Rechazo de JWT ausente, mal formado o alterado (100 VUs, 1 min) | 11453 | 189.2 | 8.6 | 22.8 | 41.4 | 0.00 % | 100.0 % | ✅ Cumple |  |
| M13 | Resistencia | Soak: uso mixto del inventario (30 VUs, 10 min) | 17760 | 29.5 | 12.2 | 20.2 | 26.4 | 0.00 % | 100.0 % | ✅ Cumple | p95 primeros 2 min 20.5 ms vs. últimos 2 min 19.7 ms (×0.96, máx. ×1.5) |
| M14 | Mensajería | Mensajería: 200 purchase.received (+200 duplicados) hasta verse en stock | 400 | 86.3 | 3.4 | 4.9 | 6.2 | 0.00 % | 100.0 % | ✅ Cumple | Stock final 200 (esperado 200); todos aplicados en 1.5 s. Los tiempos de la tabla son los de publicar en RabbitMQ |
| M15 | Resiliencia | Caída de RabbitMQ durante la carga: movimientos (30 VUs, 90 s; broker apagado ~30–60 s) | 5242 | 57.6 | 14.9 | 25.4 | 34.6 | 0.00 % | 100.0 % | ✅ Cumple | p95 antes: 28.5 ms · p95 sin broker: 23.8 ms · p95 despues: 24.1 ms |
