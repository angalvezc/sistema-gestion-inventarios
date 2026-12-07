# Comparación antes / después — Andrés Felipe Gálvez Carmona

**Antes:** resultados preliminares de la Entrega 3 (`resultados/entrega3/`), Apache con su configuración por defecto.
**Después:** resultados finales de la Entrega 4 (`resultados/`), con Apache ajustado (20 procesos listos)
y caché de rutas de Laravel en el gateway. Mismo entorno (Docker Compose, 1 réplica por servicio).

En p95 un ▼ es mejor (menos tiempo); en req/s un ▲ es mejor (más capacidad).

| ID | Tipo | p95 antes | p95 después | Cambio p95 | Req/s antes | Req/s después | Cambio req/s | Resultado antes | Resultado después |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A01 | Carga | 25.6 | 37.1 | ▲ 45 % (peor) | 47.2 | 46.9 | ≈ 0 % (igual) | ✅ Cumple | ✅ Cumple |
| A02 | Carga | 23.7 | 27.9 | ▲ 17 % (peor) | 48.9 | 48.5 | ≈ 1 % (igual) | ✅ Cumple | ✅ Cumple |
| A03 | Concurrencia | 49.4 | 76.5 | ▲ 55 % (peor) | 336.9 | 232.6 | ▼ 31 % (peor) | ✅ Cumple | ✅ Cumple |
| A04 | Estrés | 27.9 | 23.5 | ▼ 16 % (mejor) | 93.4 | 110.2 | ▲ 18 % (mejor) | ✅ Cumple | ✅ Cumple |
| A05 | Carga | 24.0 | 34.6 | ▲ 44 % (peor) | 48.2 | 48.1 | ≈ 0 % (igual) | ✅ Cumple | ✅ Cumple |
| A06 | Carga | 29.8 | 28.9 | ≈ 3 % (igual) | 38.4 | 38.2 | ≈ 1 % (igual) | ✅ Cumple | ✅ Cumple |
| A07 | Carga | 46.2 | 45.7 | ≈ 1 % (igual) | 28.9 | 28.8 | ≈ 0 % (igual) | ✅ Cumple | ✅ Cumple |
| A08 | Carga | 44.7 | 60.7 | ▲ 36 % (peor) | 35.2 | 34.8 | ≈ 1 % (igual) | ✅ Cumple | ✅ Cumple |
| A09 | Mensajería | 31.7 | 57.0 | ▲ 80 % (peor) | 5.0 | 4.9 | ≈ 1 % (igual) | ✅ Cumple | ✅ Cumple |
| A10 | Pico | 4 602.0 | 1 526.0 | ▼ 67 % (mejor) | 11.8 | 12.7 | ▲ 7 % (mejor) | ❌ No cumple | ✅ Cumple |
| A11 | Carga | 31.9 | 35.9 | ▲ 12 % (peor) | 47.2 | 47.2 | ≈ 0 % (igual) | ✅ Cumple | ✅ Cumple |
| A12 | Integridad | 782.7 | 2 716.9 | ▲ 247 % (peor) | 1.9 | 1.2 | ▼ 40 % (peor) | ✅ Cumple | ✅ Cumple |
| A13 | Carga | 37.1 | 31.4 | ▼ 15 % (mejor) | 37.8 | 37.2 | ≈ 2 % (igual) | ✅ Cumple | ✅ Cumple |
| A14 | Carga | 82.3 | 603.9 | ▲ 634 % (peor) | 44.2 | 34.8 | ▼ 21 % (peor) | ✅ Cumple | ❌ No cumple |
| A15 | Resiliencia | 27.8 | 27.8 | ≈ 0 % (igual) | 37.4 | 37.1 | ≈ 1 % (igual) | ✅ Cumple | ✅ Cumple |

Nota: A04 cambió de alcance (Entrega 3: 100 VUs fijos; Entrega 4: estrés de 50 a 400 VUs), así
que su comparación de p95 y req/s no es directa: ver la curva por nivel en RESULTADOS.md.
