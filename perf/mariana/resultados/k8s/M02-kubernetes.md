# M02 en Kubernetes: 1 réplica vs. autoescalado (HPA)

Fecha: 2026-12-05 21:20 · minikube · k6 (grafana/k6:0.54.0) corriendo dentro del clúster · bcrypt nativo en ambos casos

| Configuración | ID | Escenario | Peticiones | Req/s | Mediana | p95 | p99 | Errores | Checks | Resultado | Observaciones |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 réplica (HPA fijado en 1) | M02 | Login en pico (rampa 0 → 100 VUs, 2 min) | 1605 | 13.3 | 3759.3 | 7160.8 | 9545.3 | 9.60 % | 90.4 % | ❌ No cumple |  |
| HPA 2 a 5 réplicas (máx. alcanzado: 5) | M02 | Login en pico (rampa 0 → 100 VUs, 2 min) | 5174 | 42.8 | 210.9 | 920.6 | 1607.8 | 0.00 % | 100.0 % | ✅ Cumple |  |

Réplicas listas de ms-auth-users cada 5 s durante la prueba con HPA: `M02-hpa-replicas.log`.
