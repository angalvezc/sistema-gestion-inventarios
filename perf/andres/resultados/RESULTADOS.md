# Resultados finales de rendimiento — Andrés Felipe Gálvez Carmona (Entrega 4)

Fecha: 2026-12-07 08:59 · Herramienta: k6 (grafana/k6:0.54.0) · Entorno: Docker Compose en Linux 7.0.0-44-generic

Tiempos en milisegundos, medidos sobre la petición principal de cada prueba (sin login ni preparación de datos).

| ID | Tipo | Escenario | Peticiones | Req/s | Mediana | p95 | p99 | Errores | Checks | Resultado | Observaciones |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A01 | Carga | Listado de productos GET /products (50 VUs, 2 min) | 5717 | 46.9 | 17.3 | 37.1 | 622.7 | 0.00 % | 100.0 % | ✅ Cumple |  |
| A02 | Carga | Búsqueda de productos GET /products?q= (50 VUs, 2 min) | 5900 | 48.5 | 18.1 | 27.9 | 42.8 | 0.00 % | 100.0 % | ✅ Cumple |  |
| A03 | Concurrencia | Creación concurrente con SKU duplicado (20 VUs x 5 rondas) | 100 | 232.6 | 52.3 | 76.5 | 88.0 | 0.00 % | 100.0 % | ✅ Cumple | 5 creados y 95 rechazados con 409 (esperado 5 / 95) |
| A04 | Estrés | Estrés del detalle de producto GET /products/{id} (rampa 50 → 400 VUs, 6.5 min) | 43200 | 110.2 | 16.1 | 23.5 | 28215.4 | 0.16 % | 99.8 % | ✅ Cumple | p95 por nivel → 50 VUs: 21 ms · 100 VUs: 22 ms · 150 VUs: 22 ms · 200 VUs: 24 ms · 300 VUs: 25 ms · 400 VUs: 25 ms. No se alcanzó el punto de quiebre hasta 400 VUs |
| A05 | Carga | Directorio de proveedores GET /suppliers (50 VUs, 1 min) | 2950 | 48.1 | 21.0 | 34.6 | 202.2 | 0.00 % | 100.0 % | ✅ Cumple |  |
| A06 | Carga | Creación de proveedores con contacto (20 VUs, 1 min) | 2300 | 38.2 | 20.6 | 28.9 | 41.2 | 0.00 % | 100.0 % | ✅ Cumple |  |
| A07 | Carga | Crear órdenes de compra con validación REST (30 VUs, 2 min) | 3500 | 28.8 | 27.1 | 45.7 | 159.2 | 0.00 % | 100.0 % | ✅ Cumple |  |
| A08 | Carga | Aprobar órdenes de compra (20 VUs, 1 min) | 2116 | 34.8 | 24.2 | 60.7 | 85.0 | 0.00 % | 100.0 % | ✅ Cumple |  |
| A09 | Mensajería | Recepción de órdenes hasta verse en stock (10 VUs, 1 min) | 300 | 4.9 | 32.1 | 57.0 | 64.3 | 0.00 % | 100.0 % | ✅ Cumple | Latencia de extremo a extremo (compras → RabbitMQ → stock): mediana 924 ms, p95 991 ms |
| A10 | Pico | Ráfaga: 100 recepciones simultáneas (50 VUs) | 100 | 12.7 | 181.9 | 1526.0 | 2527.0 | 0.00 % | 100.0 % | ✅ Cumple | Stock final 100 (esperado 100); los eventos pendientes se aplicaron 1.2 s después de terminar la ráfaga |
| A11 | Carga | Consulta del Kardex con filtros (50 VUs, 2 min) | 5899 | 47.2 | 20.6 | 35.9 | 64.8 | 0.00 % | 100.0 % | ✅ Cumple |  |
| A12 | Integridad | Verificación de la cadena del Kardex mientras se registran movimientos (3 + 10 VUs, 1 min) | 72 | 1.2 | 1448.0 | 2716.9 | 3680.5 | 0.00 % | 100.0 % | ✅ Cumple | 100 % de las verificaciones reportaron la cadena íntegra |
| A13 | Carga | Registro de devoluciones RESTOCK + DAMAGED (20 VUs, 1 min) | 2300 | 37.2 | 21.1 | 31.4 | 57.0 | 0.00 % | 100.0 % | ✅ Cumple | 2300 devoluciones registradas; cada una reingresó 1 unidad a BOD-A por evento |
| A14 | Carga | Métricas del dashboard (50 VUs, 1 min) | 2129 | 34.8 | 106.2 | 603.9 | 10082.1 | 2.35 % | 97.7 % | ❌ No cumple |  |
| A15 | Resiliencia | Caída de ms-returns-audit durante la carga (20 VUs, 90 s; auditoría apagada ~30–60 s) | 3460 | 37.1 | 20.2 | 27.8 | 40.5 | 0.00 % | 100.0 % | ✅ Cumple | p95 antes: 30.9 ms · p95 sin auditoria: 25.5 ms · p95 despues: 28.0 ms. Movimientos faltantes en el Kardex tras volver: 0 |
