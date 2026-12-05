# Despliegue en Kubernetes (minikube)

Manifiestos del sistema según la Entrega 2, §4.2. Todo corre en el namespace `logitech`.

| Archivo | Contenido | Estado |
| --- | --- | --- |
| `00-namespace-config.yaml` | Namespace `logitech` y ConfigMap `logitech-config` | ✅ |
| `create-secrets.sh` | Crea los Secrets (uno por componente) desde `docker/.env` | ✅ |
| `10-data-layer.yaml` | StatefulSets de las 6 BD y RabbitMQ con volúmenes | ✅ |
| `20-*.yaml` | Deployments, Services y HPA de los microservicios | Pendiente |
| `30-gateway-frontend.yaml` | API Gateway, frontend e Ingress | Pendiente |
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
kubectl -n logitech get pods,pvc -w      # Ctrl+C cuando los 7 pods estén Running 1/1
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
