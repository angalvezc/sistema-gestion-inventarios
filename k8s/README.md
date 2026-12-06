# Despliegue en Kubernetes (minikube)

Manifiestos del sistema según la Entrega 2, §4.2. Todo corre en el namespace `logitech`.

| Archivo | Contenido | Estado |
| --- | --- | --- |
| `00-namespace-config.yaml` | Namespace `logitech` y ConfigMap `logitech-config` | ✅ |
| `create-secrets.sh` | Crea los Secrets (uno por componente) desde `docker/.env` | ✅ |
| `10-data-layer.yaml` | StatefulSets de las 6 BD y RabbitMQ con volúmenes | ✅ |
| `build-images.sh` | Construye las imágenes dentro de minikube | ✅ |
| `20-ms-auth-users.yaml`, `20-ms-inventory-stock.yaml` | Deployment, Service y HPA | ✅ |
| `20-ms-products.yaml`, `20-ms-suppliers.yaml`, `20-ms-purchases.yaml`, `20-ms-returns-audit.yaml` | Deployment, Service y HPA (Andrés, misma plantilla) | Pendiente |
| `carga-hpa.js` | Carga corta para ver el autoescalado | ✅ |
| `30-gateway-frontend.yaml` | API Gateway (con HPA), frontend e Ingress | ✅ |
| `40-network-policies.yaml` | Aislamiento de las bases de datos | Pendiente |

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

```bash
minikube start --driver=docker --cpus=4 --memory=8192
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
kubectl -n logitech run carga-hpa --rm -i --restart=Never --image=grafana/k6:0.54.0 -- run - < k8s/carga-hpa.js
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
