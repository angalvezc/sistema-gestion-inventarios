#!/usr/bin/env bash
# Despliegue completo de StockFlow Inventarios en Kubernetes (minikube) con un solo
# comando (RNF14). Aplica los manifiestos en orden y espera a que cada capa esté lista.
#
# Uso (desde la raíz del repositorio):
#   bash k8s/deploy.sh            # despliega con las imágenes que ya están en minikube
#   bash k8s/deploy.sh --build    # además construye y carga las 8 imágenes primero
#
# Requisitos (ver k8s/README.md): minikube encendido con Calico (para las
# NetworkPolicies), addons ingress y metrics-server, y docker/.env creado.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
NS="logitech"
BUILD=false
[ "${1:-}" = "--build" ] && BUILD=true

step() { echo ""; echo "==> $*"; }
kc() { kubectl -n "$NS" "$@"; }

# ---------- 0. Comprobaciones ----------
for cmd in kubectl minikube; do
  command -v "$cmd" >/dev/null 2>&1 || { echo "ERROR: falta $cmd (ver k8s/README.md)" >&2; exit 1; }
done
minikube status >/dev/null 2>&1 || { echo "ERROR: minikube no está encendido. Ejecuta: minikube start --cni=calico ..." >&2; exit 1; }
[ -f docker/.env ] || { echo "ERROR: falta docker/.env (cp docker/.env.example docker/.env)" >&2; exit 1; }

# Calico corre como DaemonSet "calico-node". Según la versión de minikube queda en
# kube-system o en calico-system (instalación con el operador de Tigera), así que
# se busca en todos los namespaces. Justo después de "minikube start" puede tardar
# unos segundos en aparecer: se reintenta hasta 30 s.
calico_ok=false
for _ in $(seq 1 15); do
  if kubectl get daemonset -A --no-headers 2>/dev/null | awk '{print $2}' | grep -qx calico-node; then
    calico_ok=true
    break
  fi
  sleep 2
done
if [ "$calico_ok" = false ]; then
  echo "AVISO: no se detectó Calico. Las NetworkPolicies se aplicarán pero NO bloquearán tráfico."
  echo "       Para que funcionen: minikube delete && minikube start --driver=docker --cpus=4 --memory=8192 --cni=calico"
fi

step "Activando addons de minikube (ingress y metrics-server)"
minikube addons enable ingress >/dev/null
minikube addons enable metrics-server >/dev/null

# ---------- 1. Imágenes ----------
if [ "$BUILD" = true ]; then
  step "Construyendo y cargando las imágenes en minikube"
  bash k8s/build-images.sh
fi

# ---------- 2. Namespace, configuración y Secrets ----------
step "Namespace, ConfigMap y Secrets"
kubectl apply -f k8s/00-namespace-config.yaml
# El enlace de recuperación de contraseña debe apuntar a la IP real del Ingress.
kc patch configmap logitech-config --type merge \
  -p "{\"data\":{\"FRONTEND_URL\":\"http://$(minikube ip)\"}}" >/dev/null
bash k8s/create-secrets.sh

# ---------- 3. Capa de datos ----------
step "Bases de datos y RabbitMQ (puede tardar la primera vez)"
kubectl apply -f k8s/10-data-layer.yaml
for sts in db-auth db-products db-stock db-suppliers db-purchases db-audit rabbitmq; do
  kc rollout status "statefulset/$sts" --timeout=300s
done

# ---------- 4. Microservicios ----------
step "Microservicios (Deployment + Service + HPA)"
for svc in ms-auth-users ms-products ms-suppliers ms-inventory-stock ms-purchases ms-returns-audit; do
  kubectl apply -f "k8s/20-$svc.yaml"
done
for svc in ms-auth-users ms-products ms-suppliers ms-inventory-stock ms-purchases ms-returns-audit; do
  kc rollout status "deployment/$svc" --timeout=300s
done

# ---------- 5. Gateway, frontend e Ingress ----------
step "API Gateway, frontend e Ingress"
kubectl apply -f k8s/30-gateway-frontend.yaml
kc rollout status deployment/api-gateway --timeout=300s
kc rollout status deployment/frontend --timeout=300s

# ---------- 6. Disponibilidad durante mantenimientos ----------
step "PodDisruptionBudgets"
kubectl apply -f k8s/25-disruption-budgets.yaml

# ---------- 7. Aislamiento de red ----------
step "NetworkPolicies"
kubectl apply -f k8s/40-network-policies.yaml

# ---------- Resumen ----------
step "Listo"
kc get pods -o wide
echo ""
kc get hpa
echo ""
kc get pdb
echo ""
echo "Aplicación: http://$(minikube ip)/"
echo "Logs de un servicio (todas sus réplicas): bash k8s/logs.sh ms-auth-users"
echo "Guion de la demo: bash k8s/demo.sh"
echo "Consola de RabbitMQ: kubectl -n $NS port-forward svc/rabbitmq 15672:15672  ->  http://localhost:15672"
