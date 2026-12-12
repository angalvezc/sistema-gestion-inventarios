#!/usr/bin/env bash
# Ejecuta el seeder coherente e idempotente de LogiTech Solutions S.A.S. en Ubuntu / Linux.
# No requiere tener Node.js instalado en Ubuntu: reutiliza la imagen node:20-alpine
# que ya usan los microservicios (igual que scripts/prueba-flujo-completo.sh).
#
# Formas de uso desde la raíz del repositorio:
#   bash scripts/seed.sh              # contra Docker Compose (o auto-detecta Minikube si Compose no está activo)
#   bash scripts/seed.sh --k8s        # contra el clúster Kubernetes (Minikube) en http://$(minikube ip)/api/v1
#   bash scripts/seed.sh --dry-run    # valida datos y simulación de saldos sin conectarse
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if [ "${1:-}" = "--dry-run" ]; then
  if command -v node >/dev/null 2>&1; then
    exec node scripts/seed.js --dry-run
  else
    exec docker run --rm -v "$ROOT/scripts:/scripts:ro" node:20-alpine node /scripts/seed.js --dry-run
  fi
fi

if [ ! -f docker/.env ]; then
  echo "No existe docker/.env (cópielo primero con: cp docker/.env.example docker/.env)" >&2
  exit 1
fi
set -a; . docker/.env; set +a

SEED_USER_PASSWORD="${SEED_USER_PASSWORD:-Logitech2026*}"
export ADMIN_EMAIL ADMIN_PASSWORD SEED_USER_PASSWORD

has_node20() {
  command -v node >/dev/null 2>&1 || return 1
  local major
  major="$(node -p "process.versions.node.split('.')[0]" 2>/dev/null || echo 0)"
  [ "$major" -ge 20 ] 2>/dev/null
}

# Modo 1: Kubernetes / Minikube (--k8s, o cuando GATEWAY_URL viene definido, o si logitech_backend no existe pero minikube sí)
USE_K8S=false
if [ "${1:-}" = "--k8s" ]; then
  USE_K8S=true
elif [ -z "${GATEWAY_URL:-}" ] && ! docker network inspect logitech_backend >/dev/null 2>&1; then
  if command -v minikube >/dev/null 2>&1 && minikube status >/dev/null 2>&1; then
    USE_K8S=true
  fi
fi

if [ "$USE_K8S" = true ]; then
  if [ -z "${GATEWAY_URL:-}" ]; then
    MK_IP="$(minikube ip)"
    GATEWAY_URL="http://${MK_IP}/api/v1"
  fi
  export GATEWAY_URL
  echo "Ejecutando seeder contra Kubernetes (Minikube): $GATEWAY_URL"
  if has_node20; then
    exec node scripts/seed.js
  else
    exec docker run --rm --network host \
      -v "$ROOT/scripts:/scripts:ro" \
      -e ADMIN_EMAIL -e ADMIN_PASSWORD -e SEED_USER_PASSWORD -e GATEWAY_URL \
      node:20-alpine node /scripts/seed.js
  fi
fi

# Modo 2: GATEWAY_URL personalizado
if [ -n "${GATEWAY_URL:-}" ]; then
  export GATEWAY_URL
  if has_node20; then
    exec node scripts/seed.js
  else
    exec docker run --rm --network host \
      -v "$ROOT/scripts:/scripts:ro" \
      -e ADMIN_EMAIL -e ADMIN_PASSWORD -e SEED_USER_PASSWORD -e GATEWAY_URL \
      node:20-alpine node /scripts/seed.js
  fi
fi

# Modo 3 (por defecto): Docker Compose dentro de la red logitech_backend (igual que prueba-flujo-completo.sh)
if docker network inspect logitech_backend >/dev/null 2>&1; then
  exec docker run --rm --network logitech_backend \
    -v "$ROOT/scripts:/scripts:ro" \
    -e ADMIN_EMAIL -e ADMIN_PASSWORD -e SEED_USER_PASSWORD \
    -e GATEWAY_URL="http://api-gateway:8080/api/v1" \
    node:20-alpine node /scripts/seed.js
fi

# Fallback a localhost:8080 si el puerto está expuesto localmente
export GATEWAY_URL="http://localhost:8080/api/v1"
if has_node20; then
  exec node scripts/seed.js
else
  exec docker run --rm --network host \
    -v "$ROOT/scripts:/scripts:ro" \
    -e ADMIN_EMAIL -e ADMIN_PASSWORD -e SEED_USER_PASSWORD -e GATEWAY_URL \
    node:20-alpine node /scripts/seed.js
fi
