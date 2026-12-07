# Comparación antes / después — Mariana Duque Giraldo

**Antes:** resultados preliminares de la Entrega 3 (`resultados/entrega3/`), con `bcryptjs`.
**Después:** resultados finales de la Entrega 4 (`resultados/`), con `bcrypt` nativo y el
outbox de stock con publicador único. Mismo entorno (Docker Compose, 1 réplica por servicio).

En p95 un ▼ es mejor (menos tiempo); en req/s un ▲ es mejor (más capacidad).

| ID | Tipo | p95 antes | p95 después | Cambio p95 | Req/s antes | Req/s después | Cambio req/s | Resultado antes | Resultado después |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| M01 | Carga | 495.4 | 76.5 | ▼ 85 % (mejor) | 14.2 | 17.9 | ▲ 27 % (mejor) | ✅ Cumple | ✅ Cumple |
| M02 | Pico | 5 529.4 | 261.3 | ▼ 95 % (mejor) | 13.9 | 50.8 | ▲ 265 % (mejor) | ❌ No cumple | ✅ Cumple |
| M03 | Carga | 175.2 | 61.5 | ▼ 65 % (mejor) | 27.4 | 28.6 | ≈ 4 % (igual) | ✅ Cumple | ✅ Cumple |
| M04 | Carga | 23.0 | 20.4 | ▼ 11 % (mejor) | 18.1 | 18.2 | ≈ 0 % (igual) | ✅ Cumple | ✅ Cumple |
| M05 | Carga | 27.9 | 22.2 | ▼ 20 % (mejor) | 48.0 | 47.8 | ≈ 0 % (igual) | ✅ Cumple | ✅ Cumple |
| M06 | Carga | 23.2 | 21.0 | ▼ 9 % (mejor) | 95.8 | 95.7 | ≈ 0 % (igual) | ✅ Cumple | ✅ Cumple |
| M07 | Estrés | 23.1 | 22.4 | ≈ 3 % (igual) | 216.7 | 240.4 | ▲ 11 % (mejor) | ✅ Cumple | ✅ Cumple |
| M08 | Concurrencia | 189.5 | 255.0 | ▲ 35 % (peor) | 348.2 | 270.1 | ▼ 22 % (peor) | ✅ Cumple | ✅ Cumple |
| M09 | Concurrencia | 41.2 | 147.8 | ▲ 259 % (peor) | 134.6 | 123.4 | ▼ 8 % (peor) | ✅ Cumple | ✅ Cumple |
| M10 | Carga | 23.4 | 26.3 | ▲ 12 % (peor) | 48.5 | 48.2 | ≈ 1 % (igual) | ✅ Cumple | ✅ Cumple |
| M11 | Seguridad | 17.7 | 17.6 | ≈ 0 % (igual) | 20.0 | 20.0 | ≈ 0 % (igual) | ✅ Cumple | ✅ Cumple |
| M12 | Seguridad | 26.8 | 22.8 | ▼ 15 % (mejor) | 187.4 | 189.2 | ≈ 1 % (igual) | ✅ Cumple | ✅ Cumple |
| M13 | Resistencia | 22.8 | 20.2 | ▼ 11 % (mejor) | 29.4 | 29.5 | ≈ 0 % (igual) | ✅ Cumple | ✅ Cumple |
| M14 | Mensajería | 4.2 | 4.9 | ▲ 15 % (peor) | 88.2 | 86.3 | ≈ 2 % (igual) | ✅ Cumple | ✅ Cumple |
| M15 | Resiliencia | 29.5 | 25.4 | ▼ 14 % (mejor) | 57.4 | 57.6 | ≈ 0 % (igual) | ✅ Cumple | ✅ Cumple |

Nota: M07 cambió de alcance (Entrega 3 hasta 300 VUs, Entrega 4 hasta 600 VUs), así que su
comparación de p95 y req/s no es directa: ver la curva por nivel en RESULTADOS.md.
