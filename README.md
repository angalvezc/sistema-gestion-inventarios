# Sistema de Gestión de Inventarios — StockFlow Solutions S.A.S.

Sistema de gestión de inventarios basado en **arquitectura de microservicios**, desarrollado como
proyecto de aula de **Ingeniería de Software II** (Universidad Nacional de Colombia).

**Integrantes:** Mariana Duque Giraldo - Andrés Felipe Gálvez Carmona

StockFlow Solutions S.A.S. es un distribuidor de insumos tecnológicos con dos bodegas
(**BOD-A Manizales** y **BOD-B Medellín**). El sistema reemplaza el control manual del inventario
con stock en tiempo real por bodega, ciclo de compras trazable, devoluciones y un Kardex que no se
puede alterar.

## Contenido

1. [Arquitectura final](#1-arquitectura-final)
2. [Estructura del repositorio](#2-estructura-del-repositorio)
3. [Manual de instalación](#3-manual-de-instalación)
4. [Documentación de la API](#4-documentación-de-la-api)
5. [Pruebas](#5-pruebas)
6. [Documentación por entrega](#6-documentación-por-entrega)

---

## 1. Arquitectura final

```mermaid
flowchart TB
    U["Navegador"] -->|HTTP| ING

    subgraph K8S["Kubernetes (minikube) - namespace logitech"]
        ING["Ingress nginx<br/>única entrada externa"]
        FE["frontend<br/>React (2 réplicas)"]
        GW["api-gateway propio<br/>Laravel: JWT + roles + rate limiting<br/>(HPA 2-4)"]

        subgraph MS["Microservicios Node.js (Deployment + Service + HPA)"]
            AUTH["ms-auth-users :8081"]
            PROD["ms-products :8082"]
            STOCK["ms-inventory-stock :8083"]
            SUPP["ms-suppliers :8084"]
            PURCH["ms-purchases :8085"]
            AUDIT["ms-returns-audit :8086"]
        end

        subgraph DB["PostgreSQL 16 (StatefulSet + volumen por base)"]
            DBA[("db_auth")]
            DBP[("db_products")]
            DBS[("db_stock")]
            DBSU[("db_suppliers")]
            DBPU[("db_purchases")]
            DBAU[("db_audit")]
        end

        MQ{{"RabbitMQ 3.13<br/>exchange logitech.events"}}
    end

    ING -->|"/"| FE
    ING -->|"/api"| GW
    FE -->|"/api"| GW
    GW --> AUTH & PROD & STOCK & SUPP & PURCH & AUDIT
    PURCH -->|REST| PROD
    PURCH -->|REST| SUPP
    AUDIT -->|REST| PROD

    AUTH --- DBA
    PROD --- DBP
    STOCK --- DBS
    SUPP --- DBSU
    PURCH --- DBPU
    AUDIT --- DBAU

    PURCH -->|purchase.received| MQ
    STOCK -->|"stock.movement.created, stock.low"| MQ
    AUDIT -->|return.processed| MQ
    MQ -->|"purchase.received, return.processed"| STOCK
    MQ -->|stock.movement.created| AUDIT
```

### 1.1 Componentes

| Componente | Tecnología | Responsabilidad | Base de datos | Réplicas en Kubernetes |
| --- | --- | --- | --- | --- |
| frontend | React + Vite, servido con Node.js | Interfaz web; solo habla con el gateway | — | 2 |
| api-gateway | Laravel 12 (PHP 8.3, Apache) | Único punto de entrada: enrutamiento, validación JWT, permisos por rol, rate limiting | — | 2 a 4 (HPA 70 % CPU) |
| ms-auth-users | Node.js 20 + Express | Login, refresh, recuperación y cambio de contraseña, usuarios y roles | db_auth | 2 a 5 (HPA 70 % CPU) |
| ms-products | Node.js 20 + Express | Catálogo: productos, SKU, código de barras, categorías con subcategorías y proveedor principal por producto | db_products | 2 a 4 |
| ms-inventory-stock | Node.js 20 + Express | Saldos por bodega, entradas, salidas, transferencias, alertas de stock bajo | db_stock | 2 a 6 (HPA 60 % CPU) |
| ms-suppliers | Node.js 20 + Express | Proveedores (NIT con dígito de verificación), contactos | db_suppliers | 2 a 3 |
| ms-purchases | Node.js 20 + Express | Órdenes de compra: borrador, aprobada, recibida, cancelada | db_purchases | 2 a 4 |
| ms-returns-audit | Node.js 20 + Express | Kardex inalterable (cadena de hashes), devoluciones, métricas del dashboard (incluida la rotación de productos) | db_audit | 2 a 3 |
| RabbitMQ | RabbitMQ 3.13 | Eventos de dominio entre servicios | — | 1 (StatefulSet) |
| Bases de datos | PostgreSQL 16 | Una por microservicio (Database-per-Service) | — | 1 cada una (StatefulSet + PVC 1 Gi) |

### 1.2 Decisiones de arquitectura

- **Database-per-Service (RNF02):** ningún servicio lee la base de otro; los datos ajenos se piden por REST o llegan por eventos.
- **Proveedor principal por producto:** ms-products guarda solo el `supplier_id` (sin llave foránea, por RNF02) y valida por REST contra ms-suppliers que el proveedor exista y esté activo; si ms-suppliers no responde, el cambio de proveedor devuelve 503. La NetworkPolicy de ms-suppliers admite tráfico de ms-products para esta validación. El listado de productos se filtra con `?supplierId=`.
- **Categorías jerárquicas:** un nivel de subcategorías; los productos solo se asignan a subcategorías (400 si se elige una categoría principal) y una categoría con subcategorías no se puede eliminar (409). El filtro por una categoría principal incluye sus subcategorías.
- **Arquitectura hexagonal (RNF11):** cada servicio separa dominio, casos de uso y adaptadores (HTTP, PostgreSQL, RabbitMQ).
- **Comunicación:** REST síncrono para consultas que necesitan respuesta inmediata (validar producto y proveedor al crear una orden); eventos asíncronos con RabbitMQ para lo que modifica otro dominio (recepción de compra → stock → Kardex).
- **Patrón Outbox y consumidores idempotentes:** los eventos se guardan en la misma transacción que el cambio y se publican después; un evento repetido no se aplica dos veces. Si RabbitMQ cae, el stock sigue operando (RNF09).
- **Kardex inalterable (RNF12):** rol de base de datos sin permisos de UPDATE/DELETE, trigger de protección y cadena de hashes SHA-256 verificable.
- **Seguridad (RNF07):** JWT HS256 firmado por ms-auth-users y verificado por el gateway; contraseñas con bcrypt; refresh tokens y enlaces de recuperación de un solo uso, guardados como hash.
- **Kubernetes:** Deployments con 2 réplicas mínimas, sondas de salud, actualización sin caídas, HPA por CPU, PodDisruptionBudgets, Secrets fuera de GitHub, NetworkPolicies con Calico (cada base solo acepta a su servicio) e Ingress como única entrada.

El diseño completo (flujos, modelos entidad-relación y contratos) está en
[Entrega 2 — Diseño de arquitectura](docs/Entrega2/Entrega2_Diseno_Arquitectura.md).

---

## 2. Estructura del repositorio

```text
.
├── api-gateway/          # API Gateway propio (Laravel 12)
├── services/             # 6 microservicios Node.js (cada uno con Dockerfile y migrations/)
│   ├── ms-auth-users/
│   ├── ms-products/
│   ├── ms-inventory-stock/
│   ├── ms-suppliers/
│   ├── ms-purchases/
│   └── ms-returns-audit/
├── frontend/             # Aplicación React
├── docker/               # docker-compose.yml, Dockerfiles comunes y .env.example
├── k8s/                  # Manifiestos y scripts de Kubernetes (ver k8s/README.md)
├── perf/                 # 15 pruebas de rendimiento k6 por integrante (andres/, mariana/)
├── scripts/              # Prueba automatizada del flujo completo
└── docs/                 # Documentación por entrega y contratos OpenAPI
```

---

## 3. Manual de instalación

Probado en **Ubuntu**. Todos los comandos se ejecutan desde la raíz del repositorio.

### 3.1 Requisitos

| Herramienta | Para qué | Verificar |
| --- | --- | --- |
| Git | Clonar el repositorio | `git --version` |
| Docker Engine + plugin Compose | Construir imágenes y entorno local | `docker --version` y `docker compose version` |
| minikube y kubectl | Despliegue en Kubernetes | `minikube version` y `kubectl version --client` |
| openssl | Generar secretos | `openssl version` |

La instalación de minikube y kubectl está en [k8s/README.md §1](k8s/README.md#1-instalar-minikube-y-kubectl-ubuntu-una-sola-vez).
Para Kubernetes se recomiendan al menos 4 CPU y 8 GB de RAM libres.

### 3.2 Clonar y configurar las variables de entorno

```bash
git clone https://github.com/angalvezc/sistema-gestion-inventarios.git
cd sistema-gestion-inventarios

# Crear el archivo de variables (no se sube a GitHub: está en .gitignore)
cp docker/.env.example docker/.env

# Generar un JWT_SECRET y una APP_KEY reales
sed -i "s|^JWT_SECRET=.*|JWT_SECRET=$(openssl rand -hex 32)|" docker/.env
sed -i "s|^GATEWAY_APP_KEY=.*|GATEWAY_APP_KEY=base64:$(openssl rand -base64 32)|" docker/.env
```

Opcional: cambiar en `docker/.env` las contraseñas de las bases de datos, de RabbitMQ y del
administrador inicial (`ADMIN_EMAIL`, `ADMIN_PASSWORD`). El mismo archivo lo usan Docker Compose
y Kubernetes.

> Si se levanta el sistema **sin** `docker/.env`, PostgreSQL no arranca (contraseña vacía) y queda
> un volumen vacío. Se corrige con `docker compose -f docker/docker-compose.yml down -v`, creando el
> `.env` y volviendo a levantar.

### 3.3 Opción A: Docker Compose (desarrollo local)

```bash
docker compose -f docker/docker-compose.yml up -d --build
docker compose -f docker/docker-compose.yml ps        # todos en running / healthy
```

| Qué | Dirección |
| --- | --- |
| Aplicación web | http://localhost:3000 |
| API (a través del gateway) | http://localhost:8080/api/v1/... |
| Consola de RabbitMQ | http://localhost:15672 |

Detener: `docker compose -f docker/docker-compose.yml down` (agregar `-v` borra también los datos).

### 3.4 Opción B: Kubernetes con minikube (despliegue de la entrega)

```bash
# 1. Clúster con Calico (necesario para que las NetworkPolicies bloqueen tráfico)
minikube start --driver=docker --cpus=4 --memory=8192 --cni=calico

# 2. Construir las imágenes, cargarlas en minikube y desplegar todo en orden
bash k8s/deploy.sh --build
```

`deploy.sh` activa los addons `ingress` y `metrics-server`, crea el namespace, el ConfigMap y los
Secrets (desde `docker/.env`), las bases de datos y RabbitMQ, los 6 microservicios, el gateway,
el frontend, el Ingress, los PodDisruptionBudgets y las NetworkPolicies. Al final muestra los pods,
los HPA y la dirección de la aplicación:

```bash
echo "http://$(minikube ip)/"        # aplicación web; la API está en /api/v1/...
kubectl -n logitech get pods,svc,hpa,pdb
```

Comandos útiles:

```bash
bash k8s/logs.sh ms-auth-users       # logs de todas las réplicas de un servicio
bash k8s/logs.sh -m                  # CPU y memoria por pod y estado del HPA
bash k8s/demo.sh                     # guion de la demo: auto-recuperación, HPA, persistencia, red...

# Después de cambiar el código de un servicio
bash k8s/build-images.sh ms-inventory-stock
kubectl -n logitech rollout restart deployment/ms-inventory-stock
```

Detalle de cada capa (Secrets, volúmenes, HPA, NetworkPolicies, PDB): [k8s/README.md](k8s/README.md).

Eliminar todo: `kubectl delete namespace logitech` (o `minikube delete` para borrar el clúster).

### 3.5 Secuencia de despliegue y demo en Ubuntu (4 pasos)

Orden recomendado para dejar el sistema listo antes de la sustentación, desde la raíz del repositorio.

**Paso 1. Traer los cambios y levantar el clúster**

```bash
cd ~/Escritorio/"Proyecto Software II"/sistema-gestion-inventarios
git pull
```

Si el clúster es nuevo o se borró con `minikube delete`:

```bash
minikube start --driver=docker --cpus=4 --memory=8192 --cni=calico
bash k8s/deploy.sh --build
```

Si el clúster ya existía (creado con Calico), basta con encenderlo y actualizar las imágenes que
cambiaron, por ejemplo el gateway y el frontend:

```bash
minikube start
bash k8s/build-images.sh api-gateway frontend
kubectl -n logitech rollout restart deployment/api-gateway deployment/frontend
```

> Con un `minikube start` sin `--cni=calico` en un clúster nuevo, las NetworkPolicies no bloquean
> nada. Si hay dudas de qué servicios cambiaron, se construyen todas las imágenes con
> `bash k8s/build-images.sh` y se reinicia todo con `kubectl -n logitech rollout restart deployment`.

**Paso 2. Esperar a que todo esté listo**

```bash
kubectl -n logitech delete pod carga-hpa --ignore-not-found   # pod de carga de un ensayo anterior
kubectl -n logitech rollout status deployment/api-gateway --timeout=300s
kubectl -n logitech rollout status deployment/frontend --timeout=300s
kubectl -n logitech get pods,ingress
kubectl -n logitech get hpa
```

Todos los pods deben estar `Running` con READY `1/1`.

**Paso 3. Cargar los datos y dejar lista la imagen de la prueba de carga**

```bash
bash scripts/seed.sh --k8s              # llena las bases de datos y el Kardex a través del gateway
minikube image pull grafana/k6:0.54.0   # la usa el paso 3 de demo.sh; así no se descarga en vivo
```

**Paso 4. abrir en el navegador: la aplicación ya poblada**

```bash
echo "http://$(minikube ip)/"   # abrir en el navegador: la aplicación ya poblada
bash k8s/demo.sh                # guion interactivo de la demo de Kubernetes
```

En otra terminal, para ver el autoescalado mientras corre la demo:

```bash
kubectl -n logitech get hpa -w
```

> Si Docker o minikube se quedan sin espacio en disco, se libera con `docker system prune`
> (borra contenedores detenidos e imágenes sin uso del Docker local).

### 3.6 Primer ingreso

El administrador inicial se crea en el primer arranque con `ADMIN_EMAIL` y `ADMIN_PASSWORD` de
`docker/.env` (por defecto `admin@stockflow.com` / `cambiar_admin123`). Desde el módulo
**Usuarios** se crean los bodegueros y auditores.

**Recuperación de contraseña:** el sistema no tiene servidor de correo, así que el enlace de
recuperación queda en el log de ms-auth-users:

```bash
docker compose -f docker/docker-compose.yml logs ms-auth-users | grep RECUPERACION   # Docker Compose
bash k8s/logs.sh ms-auth-users -b RECUPERACION                                       # Kubernetes
```

---

## 4. Documentación de la API

Todas las peticiones externas pasan por el API Gateway con el prefijo `/api/v1` y el encabezado
`Authorization: Bearer <JWT>` (salvo login, refresh y recuperación de contraseña).

| Microservicio | Contrato OpenAPI 3.0 | Rutas en el gateway |
| --- | --- | --- |
| ms-auth-users | [ms-auth-users.yaml](docs/openapi/ms-auth-users.yaml) | `/auth/*`, `/users` |
| ms-products | [ms-products.yaml](docs/openapi/ms-products.yaml) | `/products`, `/categories` |
| ms-inventory-stock | [ms-inventory-stock.yaml](docs/openapi/ms-inventory-stock.yaml) | `/stock`, `/stock/movements`, `/stock/transfers`, `/stock/alerts`, `/warehouses` |
| ms-suppliers | [ms-suppliers.yaml](docs/openapi/ms-suppliers.yaml) | `/suppliers` |
| ms-purchases | [ms-purchases.yaml](docs/openapi/ms-purchases.yaml) | `/purchases/orders` |
| ms-returns-audit | [ms-returns-audit.yaml](docs/openapi/ms-returns-audit.yaml) | `/audit/kardex`, `/audit/returns`, `/audit/dashboard/metrics` |

**Ver la documentación interactiva (Swagger UI):**

- Visor de los 6 contratos con menú selector: [`docs/index.html`](docs/index.html) (el mismo visor que se publicó en GitHub Pages en la Entrega 2).
- Cada microservicio expone su propio Swagger UI en `/docs`. Como no tienen entrada externa, se abre con un túnel:

  ```bash
  kubectl -n logitech port-forward svc/ms-products 8082:8082    # http://localhost:8082/docs
  ```

La tabla de qué rol puede usar cada ruta está en [`api-gateway/config/gateway.php`](api-gateway/config/gateway.php)
y en la [Entrega 2 §2.1](docs/Entrega2/Entrega2_Diseno_Arquitectura.md#21-resumen-de-endpoints).

---

## 5. Pruebas

| Prueba | Cómo se ejecuta | Resultados |
| --- | --- | --- |
| Flujo completo por el gateway (3 roles, RF01-RF12) | `bash scripts/prueba-flujo-completo.sh` (con Docker Compose) | Salida en consola |
| 15 pruebas de rendimiento de Mariana (M01-M15, k6) | `bash perf/mariana/run-all.sh` | [perf/mariana/resultados](perf/mariana/resultados/RESULTADOS.md) |
| 15 pruebas de rendimiento de Andrés (A01-A15, k6) | `bash perf/andres/run-all.sh` | [perf/andres/resultados](perf/andres/resultados/RESULTADOS.md) |
| Escalado en Kubernetes (M02 con 1 réplica vs. HPA) | `bash perf/mariana/run-m02-k8s.sh` | [M02-kubernetes.md](perf/mariana/resultados/k8s/M02-kubernetes.md) |

Resultados finales y comparación antes/después: [Entrega 4 — Pruebas de rendimiento](docs/Entrega4/Entrega4_Pruebas_Rendimiento.md) (30 de 30 pruebas cumplen).

---

## 6. Documentación por entrega

| Entrega | Documentos |
| --- | --- |
| 1. Investigación y fundamentación | [Fundamentación](docs/Entrega1/Entrega1_Fundamentacion.md) · [Problema y alcance](<docs/Entrega1/Entrega1_ Problema y Alcance del Sistema.md>) · [Requerimientos](docs/Entrega1/Entrega1_RF-RNF.md) |
| 2. Diseño y arquitectura | [Diseño de arquitectura](docs/Entrega2/Entrega2_Diseno_Arquitectura.md) (incluye bitácora de IA) |
| 3. Implementación e integración | [Pruebas de rendimiento](docs/Entrega3/Entrega3_Pruebas_Rendimiento.md) · [Bitácora de IA](docs/Entrega3/Entrega3_Bitacora_IA.md) |
| 4. Cierre | [Pruebas de rendimiento](docs/Entrega4/Entrega4_Pruebas_Rendimiento.md) · [Bitácora de IA consolidada](docs/Entrega4/Bitacora_IA_Consolidada.md) · [Kubernetes](k8s/README.md) |

**Bitácora de IA consolidada (las cuatro entregas y la reflexión final):** [docs/Entrega4/Bitacora_IA_Consolidada.md](docs/Entrega4/Bitacora_IA_Consolidada.md)
