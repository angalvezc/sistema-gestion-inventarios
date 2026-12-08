# ENTREGA 4: RESULTADOS FINALES DE RENDIMIENTO

**Asignatura:** Ingeniería de Software II
**Proyecto:** Sistema de Gestión de Inventarios - StockFlow Solutions S.A.S.
**Equipo / Integrantes:** Mariana Duque Giraldo, Andrés Felipe Gálvez Carmona
**Entrega N.°:** 4

---

## 1. Resumen

| Integrante | Pruebas | Cumplen (Entrega 3) | Cumplen (Entrega 4) | Optimización principal |
| --- | --- | --- | --- | --- |
| Mariana Duque Giraldo | 15 (M01–M15) | 14 | **15** | Login con `bcrypt` nativo + escalado horizontal (HPA) |
| Andrés Felipe Gálvez Carmona | 15 (A01–A15) | 14 | **15** | Apache del gateway sin esperas en ráfagas + dashboard con cálculo compartido |

- **Herramienta:** k6 (imagen oficial `grafana/k6:0.54.0`).
- **Entornos:** Docker Compose sobre Ubuntu (resultados finales y comparación antes/después) y
  Kubernetes en minikube (efecto del escalado horizontal).
- Todas las peticiones pasan por el **API Gateway**, salvo la medición directa de comparación en M04.
- Cada prueba tiene un **tipo**: carga, pico, estrés, concurrencia, seguridad, resistencia,
  mensajería, integridad o resiliencia.

---

## 2. Dónde están las pruebas y los resultados

```text
perf/mariana/
├── README.md                 # cómo ejecutarlas, criterio de cada prueba y optimizaciones
├── run-all.sh                # ejecuta las 15 en Docker Compose
├── comparar.py               # arma RESULTADOS.md y COMPARACION.md
├── run-m02-k8s.sh            # M02 en Kubernetes: 1 réplica vs. HPA
├── M01-login-base.js … M15-resiliencia-broker.js
└── resultados/
    ├── RESULTADOS.md         # resultados finales (Entrega 4)
    ├── COMPARACION.md        # antes (Entrega 3) vs. después (Entrega 4)
    ├── entrega3/             # resultados de la Entrega 3 (línea base "antes")
    ├── k8s/M02-kubernetes.md # M02 en Kubernetes
    └── M01.json … M15.json   # métricas completas de k6
```

Las de Andrés siguen la misma estructura en `perf/andres/` (A01…A15, `run-all.sh`, `comparar.py`
y `resultados/` con su línea base `entrega3/`).

Cómo se ejecutan: ver `perf/mariana/README.md` y `perf/andres/README.md` (Compose: `bash perf/mariana/run-all.sh`;
Kubernetes: `bash perf/mariana/run-m02-k8s.sh`).

---

## 3. Optimizaciones aplicadas — Mariana Duque Giraldo

| # | Optimización | Problema que resuelve | Dónde |
| --- | --- | --- | --- |
| 1 | `bcryptjs` → `bcrypt` nativo (C++) | En la Entrega 3 el login era el cuello de botella (M02: p95 5.5 s, ~14 logins/s). `bcryptjs` calcula en el único hilo de Node, así que los logins se atendían en fila. `bcrypt` nativo calcula en el pool de hilos de libuv, en paralelo. Mismo algoritmo y costo (10): la seguridad no cambia y los hashes existentes siguen sirviendo. | `services/ms-auth-users` |
| 2 | Escalado horizontal con HPA (2 a 5 réplicas desde 70 % de CPU) | Una sola instancia tiene un techo de CPU para bcrypt; más réplicas reparten los logins. | `k8s/20-ms-auth-users.yaml` |
| 3 | HPA de ms-inventory-stock (2 a 6 réplicas desde 60 % de CPU) | La consulta de saldos es la operación de mayor demanda (Entrega 2). | `k8s/20-ms-inventory-stock.yaml` |
| 4 | Publicador único del outbox (candado de PostgreSQL) | Con varias réplicas de stock, dos publicadores en paralelo podían entregar eventos desordenados al Kardex. | `services/ms-inventory-stock` |

Además, la prueba de estrés **M07** se amplió de 300 a **600 usuarios** porque en la Entrega 3 no
se encontró el punto de quiebre.

---

## 4. Resultados finales y comparación antes / después — Mariana (Docker Compose)

Mismo entorno en las dos mediciones: Docker Compose, una réplica por servicio. **Antes** =
Entrega 3 (22/11/2026, `bcryptjs`). **Después** = Entrega 4 (05/12/2026, `bcrypt` nativo).
Tiempos en milisegundos; en p95 bajar es mejor, en req/s subir es mejor.

| ID | Tipo | Escenario | p95 antes | p95 después | Cambio p95 | Req/s antes | Req/s después | Resultado antes | Resultado después |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| M01 | Carga | Login, carga base (20 VUs) | 495.4 | **76.5** | ▼ 85 % | 14.2 | 17.9 | ✅ | ✅ |
| M02 | Pico | Login en pico (0 → 100 VUs) | 5 529.4 | **261.3** | ▼ 95 % | 13.9 | **50.8** | ❌ | ✅ |
| M03 | Carga | Refresh de token (30 VUs) | 175.2 | 61.5 | ▼ 65 % | 27.4 | 28.6 | ✅ | ✅ |
| M04 | Carga | Sobrecosto del gateway | 23.0 | 20.4 | ▼ 11 % | 18.1 | 18.2 | ✅ | ✅ |
| M05 | Carga | Consulta de saldos (50 VUs) | 27.9 | 22.2 | ▼ 20 % | 48.0 | 47.8 | ✅ | ✅ |
| M06 | Carga | Saldo por producto (100 VUs) | 23.2 | 21.0 | ▼ 9 % | 95.8 | 95.7 | ✅ | ✅ |
| M07 | Estrés | GET /stock/{id}: 300 VUs (antes) / 600 VUs (después) | 23.1 | 22.4 | ≈ | 216.7 | 240.4 | ✅ | ✅ |
| M08 | Concurrencia | 300 salidas sobre 100 unidades | 189.5 | 255.0 | ▲ 35 % | 348.2 | 270.1 | ✅ | ✅ |
| M09 | Concurrencia | Transferencias A ↔ B (30 VUs) | 41.2 | 147.8 | ▲ 259 % | 134.6 | 123.4 | ✅ | ✅ |
| M10 | Carga | Alertas de stock (50 VUs) | 23.4 | 26.3 | ▲ 12 % | 48.5 | 48.2 | ✅ | ✅ |
| M11 | Seguridad | Rate limiting (600/min) | 17.7 | 17.6 | ≈ | 20.0 | 20.0 | ✅ | ✅ |
| M12 | Seguridad | JWT inválido (100 VUs) | 26.8 | 22.8 | ▼ 15 % | 187.4 | 189.2 | ✅ | ✅ |
| M13 | Resistencia | Soak 10 min (30 VUs) | 22.8 | 20.2 | ▼ 11 % | 29.4 | 29.5 | ✅ | ✅ |
| M14 | Mensajería | 200 eventos + 200 duplicados | 4.2 | 4.9 | ▲ 17 % | 88.2 | 86.3 | ✅ | ✅ |
| M15 | Resiliencia | Caída de RabbitMQ | 29.5 | 25.4 | ▼ 14 % | 57.4 | 57.6 | ✅ | ✅ |

Detalle completo (mediana, p99, errores, observaciones): `perf/mariana/resultados/RESULTADOS.md`.

### Análisis

- **El login dejó de ser el cuello de botella.** En M02 el p95 bajó de 5.5 s a **261 ms (−95 %)**
  y la capacidad subió de 13.9 a **50.8 logins/s (3.7 veces)**, con 0 % de errores. M02 pasa de
  "No cumple" a **Cumple** (criterio p95 < 1 s). M01 y M03 también mejoran porque comparten el
  mismo servicio. La mejora coincide con lo medido de forma aislada antes de desplegar
  (10 verificaciones en paralelo: 674 ms con `bcryptjs` vs. 179 ms con `bcrypt` nativo).
- **Las consultas de inventario se mantienen** (M04, M05, M06, M10, M12, M13): variaciones de
  ±10–20 % sobre tiempos de 20–30 ms, dentro del ruido normal de medición.
- **Integridad bajo concurrencia intacta:** M08 sigue con exactamente 100 salidas aceptadas y 200
  rechazadas; M09 mantiene la suma A + B = 1000 sin saldos negativos; M14 aplica los 200 eventos
  ignorando los 200 duplicados; M15 vacía el outbox (0 pendientes) al volver RabbitMQ.
- **M09 (transferencias) es más lento que en la Entrega 3** (p95 148 ms vs. 41 ms), aunque
  cumple con amplio margen (criterio 2 s) y la mediana casi no cambia (22 ms vs. 18 ms). En la
  primera corrida final dio 250 ms con minikube encendido; al repetirla con minikube apagado bajó a
  148 ms, así que buena parte de la diferencia es competencia por CPU en la máquina de pruebas.
  Ninguna optimización cambió la lógica de transferencias (bloqueo en orden fijo de bodegas).
- **M08 y el arranque del gateway (hallazgo):** al repetir M08 sola, justo después de que
  `run-all.sh` recreara el gateway, el p95 fue de 4.7 s con mediana de 15 ms. Apache arranca con
  pocos procesos y los duplica cada segundo; M08 lanza 50 usuarios a la vez, así que las primeras
  peticiones esperaron ~5 s a que hubiera procesos libres (el mismo efecto de A10). Se agregó un
  calentamiento del gateway antes de cada prueba (`perf/mariana/warmup.js`, 10 s contra
  `/health/live`, sin resultados) y M08 volvió a **255 ms de p95, mediana 131 ms y 270 req/s**,
  con la lógica intacta (100 aceptadas / 200 rechazadas). Ese es el valor de la tabla.
- **Estrés (M07):** hasta 600 usuarios el p95 se mantuvo en ~23 ms en todos los escalones, así que
  por el criterio definido (p95 ≥ 2 s) **no hubo punto de quiebre**. Sin embargo, la cola sí muestra
  saturación: 0.20 % de peticiones superaron el tiempo máximo de 60 s y el p99 subió a 29 s. El
  servidor Apache del gateway tiene un número limitado de procesos; cuando todos están ocupados,
  las conexiones esperan en cola. Es el mismo componente que analiza Andrés en A10, y en
  Kubernetes se compensa con el HPA del gateway (2 a 4 réplicas).

---

## 5. Escalado horizontal en Kubernetes — Mariana

### 5.1 M02 (login en pico) con 1 réplica vs. HPA

Misma prueba M02, con `bcrypt` nativo en ambos casos, corriendo k6 dentro del clúster de minikube.

| Configuración de ms-auth-users | Peticiones | Req/s | Mediana | p95 | p99 | Errores | Resultado |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 réplica (límite de 1 CPU) | 1 605 | 13.3 | 3 759.3 | 7 160.8 | 9 545.3 | 9.60 % | ❌ No cumple |
| HPA 2 a 5 réplicas (alcanzó **5**) | 5 174 | **42.8** | **210.9** | **920.6** | 1 607.8 | **0.00 %** | ✅ Cumple |

- Con una sola réplica limitada a 1 CPU, el pod se satura: p95 de 7.2 s y 9.6 % de errores
  (peticiones que superan el tiempo máximo del gateway).
- Con el HPA, Kubernetes subió ms-auth-users hasta **5 réplicas** durante la rampa: la capacidad
  se multiplicó por **3.2** (13.3 → 42.8 logins/s), el p95 bajó a **921 ms** y los errores a 0 %.
- En Kubernetes cada pod tiene un límite de CPU, por eso una réplica rinde menos que el contenedor
  de Docker Compose (que usa toda la CPU de la máquina). Esto muestra por qué en producción la
  capacidad se obtiene escalando horizontalmente y no con una sola instancia grande.

### 5.2 Autoescalado de ms-inventory-stock

Carga de 60 usuarios consultando saldos durante 3 min, dentro del clúster (`k8s/carga-hpa.js`):

| Momento | CPU (promedio sobre lo solicitado) | Réplicas |
| --- | --- | --- |
| Sin carga | 3–4 % | 2 |
| Inicio de la carga | 431 % | 2 → **4** → **6** (máximo) |
| Carga sostenida | 142 % → 133 % | 6 |
| Fin de la carga (+5 min) | 2–3 % | 6 → 5 → 4 → 3 → **2** (una por minuto) |

Resultado de la carga: **146 798 peticiones, 100 % correctas (0 fallidas), 638 req/s, p95 199 ms.**
El HPA sube rápido ante la carga y baja de forma gradual para no oscilar, como se configuró.

---

## 6. Optimizaciones aplicadas — Andrés Felipe Gálvez Carmona

| # | Optimización | Problema que resuelve | Dónde |
| --- | --- | --- | --- |
| 1 | Apache del gateway **sin conexiones persistentes** (`KeepAlive Off`) y con **20 procesos listos** desde el arranque | En la Entrega 3, A10 (ráfaga de 50 usuarios) tenía p95 de 4.6 s con mediana de 42 ms. Apache, por defecto, deja abierta la conexión de cada cliente 5 s después de responder y en el modo `prefork` ese proceso queda ocupado sin trabajar; además arranca con solo 5 procesos. Los usuarios que llegaban después esperaban ~4.5 s a que se liberara uno. | `api-gateway/docker/mpm_prefork.conf` |
| 2 | **Dashboard con cálculo compartido** | Con la caché de precios vacía, 50 usuarios simultáneos hacían 50 recorridos completos del catálogo contra ms-products; con el volumen de productos acumulado superaban el tiempo máximo del gateway (10 s → 504). Ahora las peticiones simultáneas comparten un solo cálculo y cada precio se pide una sola vez. | `services/ms-returns-audit` (`DashboardService`, `ProductCatalog`) |
| 3 | Rutas de Laravel precompiladas (`php artisan route:cache`) | Evita reconstruir la tabla de rutas del gateway en cada petición. | `api-gateway/Dockerfile` |
| 4 | Memoria del gateway en Kubernetes a 768 Mi | Los procesos de Apache que quedan listos ocupan más memoria base. | `k8s/30-gateway-frontend.yaml` |

Además, **A04** pasó de 100 usuarios fijos a una **prueba de estrés** por escalones de 50 a 200
usuarios (el doble de la carga de la Entrega 3, por encima del uso real esperado de dos bodegas).

**Hallazgo durante la medición.** La primera versión de la optimización (solo 20 procesos listos)
**no** resolvió A10 en frío: dio 4.52 s, igual que antes. En la corrida completa sí pasó (1.5 s),
pero solo porque el gateway venía "caliente" de las pruebas anteriores. La pista fue A01, con una
petición de **5 000.6 ms exactos** (el tiempo de espera de KeepAlive), y A04 con 400 usuarios,
donde ~70 peticiones quedaron 60 s sin respuesta porque cada usuario retenía un proceso. Al apagar
KeepAlive se resolvió la causa real. Por eso A04, A10 y A14 se midieron de nuevo con la versión
final; las otras 12 se midieron el mismo día con la configuración anterior del gateway.

---

## 7. Resultados finales y comparación antes / después — Andrés (Docker Compose)

Mismo entorno en las dos mediciones: Docker Compose, una réplica por servicio, **sin calentar el
gateway** (a propósito, para medir A10 en frío). **Antes** = Entrega 3 (22/11/2026). **Después** =
Entrega 4 (07/12/2026). Tiempos en milisegundos.

| ID | Tipo | Escenario | p95 antes | p95 después | Cambio p95 | Req/s antes | Req/s después | Resultado antes | Resultado después |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A01 | Carga | Listado de productos (50 VUs) | 25.6 | 37.1 | ▲ 45 % | 47.2 | 46.9 | ✅ | ✅ |
| A02 | Carga | Búsqueda de productos (50 VUs) | 23.7 | 27.9 | ▲ 18 % | 48.9 | 48.5 | ✅ | ✅ |
| A03 | Concurrencia | SKU duplicado (20 VUs × 5 rondas) | 49.4 | 76.5 | ▲ 55 % | 336.9 | 232.6 | ✅ | ✅ |
| A04 | Estrés | Detalle de producto: 100 VUs (antes) / 50 → 200 VUs (después) | 27.9 | 29.5 | ≈ | 93.4 | 97.3 | ✅ | ✅ |
| A05 | Carga | Directorio de proveedores (50 VUs) | 24.0 | 34.6 | ▲ 44 % | 48.2 | 48.1 | ✅ | ✅ |
| A06 | Carga | Creación de proveedores (20 VUs) | 29.8 | 28.9 | ≈ | 38.4 | 38.2 | ✅ | ✅ |
| A07 | Carga | Crear órdenes con validación REST (30 VUs) | 46.2 | 45.7 | ≈ | 28.9 | 28.8 | ✅ | ✅ |
| A08 | Carga | Aprobar órdenes (20 VUs) | 44.7 | 60.7 | ▲ 36 % | 35.2 | 34.8 | ✅ | ✅ |
| A09 | Mensajería | Recepción hasta verse en stock (10 VUs) | 31.7 | 57.0 | ▲ 80 % | 5.0 | 4.9 | ✅ | ✅ |
| A10 | Pico | Ráfaga de 100 recepciones (50 VUs) | 4 602.0 | **275.4** | **▼ 94 %** | 11.8 | **16.0** | ❌ | ✅ |
| A11 | Carga | Kardex con filtros (50 VUs) | 31.9 | 35.9 | ▲ 13 % | 47.2 | 47.2 | ✅ | ✅ |
| A12 | Integridad | Verificación de la cadena del Kardex | 782.7 | 2 716.9 | ▲ 247 % | 1.9 | 1.2 | ✅ | ✅ |
| A13 | Carga | Devoluciones RESTOCK + DAMAGED (20 VUs) | 37.1 | 31.4 | ▼ 15 % | 37.8 | 37.2 | ✅ | ✅ |
| A14 | Carga | Métricas del dashboard (50 VUs) | 82.3 | 180.3 | ▲ 119 % | 44.2 | 42.2 | ✅ | ✅ |
| A15 | Resiliencia | Caída de ms-returns-audit | 27.8 | 27.8 | ≈ | 37.4 | 37.1 | ✅ | ✅ |

Detalle completo (mediana, p99, errores, observaciones): `perf/andres/resultados/RESULTADOS.md`.

### Análisis

- **A10 pasa de "No cumple" a Cumple:** el p95 bajó de 4.6 s a **275 ms (−94 %)**, el p99 de 5.2 s
  a 292 ms y el máximo a 294 ms, con el gateway en frío. La capacidad subió de 11.8 a 16 req/s y la
  integridad se mantiene: stock final exactamente 100 y los eventos pendientes aplicados 1.1 s
  después de la ráfaga.
- **Estrés (A04):** de 50 a 200 usuarios el p95 se mantuvo entre 25 y 66 ms en todos los escalones,
  con 0 % de errores y máximo de 608 ms: **no hay punto de quiebre** en el rango de uso esperado.
  Con la configuración anterior del gateway, al llevarla a 400 usuarios aparecieron peticiones sin
  respuesta (p99 de 28 s), que fueron la evidencia para apagar KeepAlive.
- **A14 (dashboard):** en la primera corrida final falló con **2.35 % de errores** y p99 de 10 s
  (la primera petición de cada uno de los 50 usuarios superaba el tiempo máximo del gateway). Con
  el cálculo compartido: **0 % de errores**, p99 de 890 ms (en la Entrega 3 era 3.6 s) y máximo de
  1 s. El p95 es mayor que en la Entrega 3 (180 vs. 82 ms) porque el dashboard recorre todos los
  productos con saldo, y después de varias rondas de pruebas la base tiene muchos más productos que
  en la Entrega 3; sigue muy por debajo del criterio (2 s).
- **A12 (verificación del Kardex)** subió de 0.8 a 2.7 s de p95 por la misma razón: verificar la
  cadena de hashes recorre **todos** los movimientos, y el Kardex acumuló decenas de miles de
  movimientos de las pruebas. Cumple (criterio 5 s, 100 % de verificaciones íntegras), pero es el
  punto que más crece con los datos: en producción convendría verificar por tramos desde el último
  punto verificado.
- **Las demás consultas y operaciones** (A01, A02, A05–A09, A11, A13) varían entre 5 y 30 ms sobre
  tiempos de 25 a 60 ms, con la misma capacidad (req/s) y 0 % de errores; todas muy por debajo de
  su criterio (1 a 2 s). Se atribuye al mayor volumen de datos y a la variación normal de la máquina
  de pruebas. A09 mantiene la latencia de extremo a extremo compras → RabbitMQ → stock (p95 991 ms
  vs. 979 ms, criterio 3 s).
- **Concurrencia y resiliencia intactas:** A03 sigue con exactamente 5 creados y 95 rechazados; A13
  reingresa 1 unidad por devolución; A15 no pierde movimientos del Kardex con ms-returns-audit
  apagado (3 470 esperados, 3 470 encontrados).

---

## 8. Conclusiones

- La optimización del login resolvió el único "No cumple" de Mariana en la Entrega 3: **M02 pasa
  de 5.5 s a 261 ms de p95** en el mismo entorno, sin cambiar el algoritmo ni bajar la seguridad.
- El **escalado horizontal** con HPA es efectivo y medible: con carga, ms-auth-users pasó de 1 a 5
  réplicas y ms-inventory-stock de 2 a 6, manteniendo 0 % de errores; al terminar la carga, ambos
  vuelven al mínimo.
- La consistencia del inventario (sin saldos negativos, transferencias atómicas, eventos
  idempotentes y recuperación tras la caída del broker) se mantiene en los resultados finales.
- La optimización del gateway resolvió el único "No cumple" de Andrés en la Entrega 3: **A10 pasa
  de 4.6 s a 275 ms de p95** en frío. Es el mismo componente que limitaba M07 (estrés extremo) y
  M08 sin calentamiento en las pruebas de Mariana.
- El dashboard ya no falla cuando muchos usuarios lo abren a la vez con la caché vacía (A14: de
  2.35 % de errores a 0 %).
- **Ambos integrantes cumplen las 15 pruebas** (30 de 30). Puntos a vigilar con el crecimiento de
  los datos: la verificación completa del Kardex (A12) y el cálculo del dashboard (A14).
