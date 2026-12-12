# Despliegue en Kubernetes (minikube)

Manifiestos del sistema según la Entrega 2, §4.2. Todo corre en el namespace `logitech`.

**Despliegue rápido** (con minikube y Calico ya instalados, ver secciones 1 y 2):

```bash
bash k8s/deploy.sh --build      # construye las imágenes y despliega todo, en orden
```

Las secciones 3 a 9 explican cada capa por separado.

| Archivo | Contenido | Estado |
| --- | --- | --- |
| `00-namespace-config.yaml` | Namespace `logitech` y ConfigMap `logitech-config` | ✅ |
| `create-secrets.sh` | Crea los Secrets (uno por componente) desde `docker/.env` | ✅ |
| `10-data-layer.yaml` | StatefulSets de las 6 BD y RabbitMQ con volúmenes | ✅ |
| `deploy.sh` | **Despliegue completo en un solo comando** (RNF14) | ✅ |
| `build-images.sh` | Construye las imágenes y las carga en minikube | ✅ |
| `20-ms-auth-users.yaml`, `20-ms-inventory-stock.yaml` | Deployment, Service y HPA | ✅ |
| `20-ms-products.yaml`, `20-ms-suppliers.yaml`, `20-ms-purchases.yaml`, `20-ms-returns-audit.yaml` | Deployment, Service y HPA (misma plantilla) | ✅ |
| `carga-hpa.js` | Carga corta para ver el autoescalado | ✅ |
| `30-gateway-frontend.yaml` | API Gateway (con HPA), frontend e Ingress | ✅ |
| `40-network-policies.yaml` | Aislamiento de red: bases de datos, broker, microservicios y entrada | ✅ |
| `25-disruption-budgets.yaml` | PodDisruptionBudgets: al menos 1 réplica viva en mantenimientos | ✅ |
| `logs.sh` | Logs de todas las réplicas en una sola vista y métricas de CPU y memoria (RNF10) | ✅ |
| `demo.sh` | Guion de la demo de la sustentación, paso a paso | ✅ |

## 1. Instalar minikube y kubectl (Ubuntu, una sola vez)

Requiere Docker ya instalado (el mismo que usan con Docker Compose).

```bash
# kubectl
curl -LO "https://dl.k8s.io/release/$(curl -Ls https://dl.k8s.io/release/stable.txt)/bin/linux/amd64/kubectl"
sudo install -o root -g root -m 0755 kubectl /usr/local/bin/kubectl && rm kubectl

# minikube
curl -LO https://storage.googleapis.com/minikube/releases/latest/minikube-linux-amd64
sudo install minikube-linux-amd64 /usr/local/bin/minikube && rm minikube-linux-amd64

kubectl version --client
minikube version
```

## 2. Arrancar el clúster

Con **Calico** como red: la red por defecto de minikube acepta las NetworkPolicies pero no
las aplica (no bloquea nada). Si el clúster ya existía sin Calico, hay que recrearlo
(`minikube delete` borra todo lo desplegado; `deploy.sh` lo vuelve a montar).

```bash
minikube start --driver=docker --cpus=4 --memory=8192 --cni=calico
minikube addons enable metrics-server   # lo necesita el HPA para medir CPU/memoria
minikube addons enable ingress          # entrada externa al frontend y al gateway
```

## 3. Configuración y Secrets

Desde la raíz del repositorio:

```bash
kubectl apply -f k8s/00-namespace-config.yaml
bash k8s/create-secrets.sh
kubectl -n logitech get configmap,secret
```

`create-secrets.sh` lee `docker/.env` (el mismo de Docker Compose). Ningún Secret se sube a
GitHub: un Secret en YAML solo lleva los valores en base64, que no es cifrado. Si cambian una
contraseña en `docker/.env`, se vuelve a ejecutar el script y los Secrets se actualizan.

| Secret | Lo usa | Contiene |
| --- | --- | --- |
| `rabbitmq-secrets` | RabbitMQ | usuario y contraseña del broker |
| `auth-secrets` | ms-auth-users y db-auth | credenciales de db_auth, `JWT_SECRET`, admin inicial |
| `gateway-secrets` | api-gateway | `JWT_SECRET`, `APP_KEY` |
| `products-secrets` | ms-products y db-products | credenciales de db_products |
| `suppliers-secrets` | ms-suppliers y db-suppliers | credenciales de db_suppliers |
| `stock-secrets` | ms-inventory-stock y db-stock | credenciales de db_stock, URL de RabbitMQ |
| `purchases-secrets` | ms-purchases y db-purchases | credenciales de db_purchases, URL de RabbitMQ |
| `audit-secrets` | ms-returns-audit y db-audit | credenciales de db_audit, clave de `audit_runtime`, URL de RabbitMQ |

## 4. Capa de datos (bases de datos y RabbitMQ)

```bash
kubectl apply -f k8s/10-data-layer.yaml
kubectl -n logitech get pods -w          # Ctrl+C cuando los 7 pods estén Running 1/1
kubectl -n logitech get pvc              # los 7 volúmenes en Bound
```

Cada base de datos es un StatefulSet con su propio volumen de 1 Gi (PVC `data-<bd>-0`).
Los datos sobreviven aunque el pod se borre:

```bash
# 1. Crear una tabla de prueba en db-auth
kubectl -n logitech exec db-auth-0 -- sh -c 'psql -U "$POSTGRES_USER" -d db_auth -c "CREATE TABLE prueba_persistencia (id int); INSERT INTO prueba_persistencia VALUES (42);"'

# 2. Borrar el pod: Kubernetes lo recrea solo con el mismo volumen
kubectl -n logitech delete pod db-auth-0
kubectl -n logitech wait --for=condition=Ready pod/db-auth-0 --timeout=120s

# 3. La tabla sigue ahí
kubectl -n logitech exec db-auth-0 -- sh -c 'psql -U "$POSTGRES_USER" -d db_auth -c "SELECT * FROM prueba_persistencia;"'

# 4. Limpiar
kubectl -n logitech exec db-auth-0 -- sh -c 'psql -U "$POSTGRES_USER" -d db_auth -c "DROP TABLE prueba_persistencia;"'
```

Consola de RabbitMQ (no se publica fuera del clúster):

```bash
kubectl -n logitech port-forward svc/rabbitmq 15672:15672   # http://localhost:15672
```

## 5. Imágenes y microservicios

minikube no ve las imágenes de la máquina (usa su propio motor, containerd). `build-images.sh`
las construye con el `docker compose build` de siempre y las copia al clúster con
`minikube image load` (no se suben a ningún registro):

```bash
bash k8s/build-images.sh                       # todas (la primera vez tarda varios minutos)
kubectl apply -f k8s/20-ms-auth-users.yaml -f k8s/20-ms-inventory-stock.yaml
kubectl -n logitech get pods                   # 2 réplicas de cada uno, Running 1/1
kubectl -n logitech get hpa                    # TARGETS en "cpu: x%/60%" (tarda ~1 min en medir)
```

Plantilla de cada microservicio (`20-ms-inventory-stock.yaml`): Service ClusterIP, Deployment con
mínimo 2 réplicas (RNF04), actualización sin caídas, `readinessProbe` en `/health/ready`,
`livenessProbe` en `/health/live`, usuario sin privilegios, y HPA por CPU (RNF10).

| Servicio | Réplicas | Escala desde | Motivo |
| --- | --- | --- | --- |
| ms-inventory-stock | 2 a 6 | 60 % de CPU | operación de mayor demanda (Entrega 2) |
| ms-auth-users | 2 a 5 | 70 % de CPU | el login es intensivo en CPU (bcrypt, prueba M02) |

### Ver el autoescalado

Terminal 1:

```bash
kubectl -n logitech get hpa ms-inventory-stock -w
```

Terminal 2 (carga de ~4 min desde dentro del clúster):

```bash
kubectl -n logitech run carga-hpa --rm -i --restart=Never --labels=role=perf --image=grafana/k6:0.54.0 -- run - < k8s/carga-hpa.js
```

Las réplicas suben mientras dura la carga y, 5 minutos después de terminar, bajan de a una
hasta volver a 2.

Después de cambiar código de un servicio:

```bash
bash k8s/build-images.sh ms-inventory-stock
kubectl -n logitech rollout restart deployment/ms-inventory-stock
```

## 6. API Gateway, frontend e Ingress

```bash
kubectl apply -f k8s/30-gateway-frontend.yaml
kubectl -n logitech get pods,ingress      # el Ingress tarda ~1 min en mostrar ADDRESS
minikube ip                                # abrir http://<esa IP>/ en el navegador
```

El Ingress (nginx de minikube) es la única entrada externa (RNF05):

| Ruta | Va a | Para qué |
| --- | --- | --- |
| `/api/...` | `api-gateway:8080` | valida el JWT, aplica permisos por rol y enruta al microservicio |
| `/` | `frontend:3000` | la aplicación React |

- **api-gateway:** 2 a 4 réplicas (HPA desde 70 % de CPU). `TRUSTED_PROXIES="*"` para leer la IP
  real del cliente que reenvía el Ingress (el límite de peticiones es por IP).
- **frontend:** 2 réplicas fijas; solo sirve archivos estáticos.

Prueba rápida de la API por el Ingress:

```bash
curl -s http://$(minikube ip)/api/v1/auth/login -H 'Content-Type: application/json'   -d '{"email":"<ADMIN_EMAIL>","password":"<ADMIN_PASSWORD>"}' | head -c 120; echo
```

**Limitación conocida:** Laravel guarda el contador del límite de peticiones en cada pod, así que
con N réplicas del gateway el límite efectivo es 600 × N por IP. Un contador compartido requeriría
un almacenamiento común (por ejemplo Redis), que no hace parte de la arquitectura actual.

## 7. Microservicios de catálogo, compras y auditoría

Misma plantilla que `20-ms-inventory-stock.yaml`:

| Servicio | Puerto | Réplicas (HPA, 70 % CPU) | Depende de |
| --- | --- | --- | --- |
| ms-products | 8082 | 2 a 4 | db-products |
| ms-suppliers | 8084 | 2 a 3 | db-suppliers |
| ms-purchases | 8085 | 2 a 4 | db-purchases, RabbitMQ, REST a products y suppliers |
| ms-returns-audit | 8086 | 2 a 3 | db-audit (dueño + rol `audit_runtime`), RabbitMQ, REST a products |

```bash
bash k8s/build-images.sh ms-products ms-suppliers ms-purchases ms-returns-audit
kubectl apply -f k8s/20-ms-products.yaml -f k8s/20-ms-suppliers.yaml               -f k8s/20-ms-purchases.yaml -f k8s/20-ms-returns-audit.yaml
```

**El Kardex con varias réplicas.** La cola `audit.stock-movement` es de *consumidor activo
único* (`x-single-active-consumer` de RabbitMQ): todas las réplicas de ms-returns-audit atienden
la API, pero solo una consume la cola a la vez, así el Kardex se llena en el orden de los
movimientos. Si esa réplica cae, RabbitMQ pasa el consumo a otra. Si la cola ya existía con las
opciones anteriores (por ejemplo, en un entorno de Docker Compose creado antes), se sigue usando
tal como está y el servicio lo avisa en el log.

Comprobar quién consume (columna `active` = una sola réplica):

```bash
kubectl -n logitech exec rabbitmq-0 -- rabbitmqctl list_consumers queue_name active
```

## 8. Aislamiento de red (NetworkPolicies)

```bash
kubectl apply -f k8s/40-network-policies.yaml
kubectl -n logitech get networkpolicy
```

Todo el tráfico entrante se niega por defecto y se abre solo lo necesario:

| Destino | Acepta tráfico de |
| --- | --- |
| Cada base de datos (5432) | solo su microservicio (RNF02) |
| RabbitMQ (5672) | ms-inventory-stock, ms-purchases, ms-returns-audit |
| ms-auth-users, ms-purchases, ms-returns-audit | api-gateway |
| ms-products | api-gateway, ms-purchases, ms-returns-audit |
| ms-suppliers | api-gateway, ms-purchases |
| ms-inventory-stock | api-gateway, pods de pruebas (`role: perf`) |
| api-gateway (8080) | Ingress, frontend, pods de pruebas (`role: perf`) |
| frontend (3000) | Ingress |

Las sondas de salud y el DNS no se ven afectados; el tráfico de salida no se restringe. Los
pods de pruebas de carga llevan la etiqueta `role: perf` (`carga-hpa.js` y
`perf/mariana/run-m02-k8s.sh` ya la ponen).

**Prueba de aislamiento** (requiere Calico):

```bash
# Desde un pod cualquiera, la base de datos de auth NO responde (se queda esperando y falla):
kubectl -n logitech run prueba-red --rm -i --restart=Never --image=postgres:16-alpine --   pg_isready -h db-auth -p 5432 -t 5

# Desde ms-auth-users, sí:
kubectl -n logitech exec deploy/ms-auth-users --   node -e "require('net').connect(5432,'db-auth').on('connect',()=>{console.log('conecta');process.exit(0)}).on('error',e=>{console.log(e.message);process.exit(1)})"
```

## 9. Despliegue completo con `deploy.sh`

```bash
bash k8s/deploy.sh --build    # sin --build, usa las imágenes que ya están en minikube
```

En orden: addons de minikube → (imágenes) → namespace, ConfigMap y Secrets → bases de datos y
RabbitMQ (espera a que estén listas) → los 6 microservicios → gateway, frontend e Ingress →
NetworkPolicies. Al final muestra los pods, los HPA y la URL de la aplicación. Avisa si el
clúster no tiene Calico.

Además, `deploy.sh` pone en el ConfigMap `FRONTEND_URL=http://<minikube ip>` (para el enlace de
recuperación de contraseña) y aplica los PodDisruptionBudgets.

## 10. Disponibilidad durante mantenimientos (PodDisruptionBudgets)

```bash
kubectl apply -f k8s/25-disruption-budgets.yaml
kubectl -n logitech get pdb          # ALLOWED DISRUPTIONS = 1 con 2 réplicas
```

Cada microservicio, el gateway y el frontend tienen `minAvailable: 1`: si se saca un nodo para
mantenimiento (`kubectl drain`), Kubernetes nunca apaga a la vez todas las réplicas de un
componente. Las bases de datos y RabbitMQ tienen una sola réplica y por eso no llevan PDB (lo
bloquearían todo).

## 11. Logs centralizados y métricas (RNF10)

Cada servicio escribe su log en la salida estándar y Kubernetes lo guarda por pod. `logs.sh`
junta los de todas las réplicas, ordenados por hora y con el nombre del pod en cada línea:

```bash
bash k8s/logs.sh                                # todo el sistema
bash k8s/logs.sh ms-auth-users                  # las réplicas de un componente
bash k8s/logs.sh ms-inventory-stock -f          # en vivo
bash k8s/logs.sh ms-auth-users -b RECUPERACION  # filtrar por texto
bash k8s/logs.sh -m                             # CPU y memoria por pod (metrics-server) y HPA
```

## 12. Recuperación de contraseña en Kubernetes

El sistema no tiene servidor de correo (sería una tecnología fuera de lo visto en clase), así
que ms-auth-users escribe el enlace de recuperación en su log. Como hay 2 réplicas, el enlace
puede quedar en cualquiera: `logs.sh` busca en todas a la vez.

```bash
IP=$(minikube ip)
curl -s http://$IP/api/v1/auth/forgot-password -H 'Content-Type: application/json' \
  -d '{"email":"<ADMIN_EMAIL>"}'; echo
bash k8s/logs.sh ms-auth-users -b RECUPERACION    # copiar el enlace y abrirlo en el navegador
```

## 13. Guion de la demo

```bash
bash k8s/demo.sh        # los 8 pasos, con pausa entre cada uno
bash k8s/demo.sh 3      # solo uno (3 = autoescalado)
```

1. Inventario del clúster · 2. Auto-recuperación · 3. Autoescalado (HPA) · 4. Persistencia ·
5. Aislamiento de red · 6. Actualización sin caída · 7. Logs y métricas · 8. Única entrada.
