#!/usr/bin/env bash
# Construye las imágenes del sistema DENTRO de minikube.
#
# minikube tiene su propio Docker: no ve las imágenes construidas en la máquina.
# Este script apunta el cliente de Docker al de minikube y reutiliza el
# "docker compose build" de siempre, así las imágenes logitech/<componente>:1.0.0
# quedan en el clúster sin subirlas a ningún registro (los manifiestos usan
# imagePullPolicy: IfNotPresent).
#
# Uso (desde la raíz del repositorio, con minikube encendido):
#   bash k8s/build-images.sh                                  # todas
#   bash k8s/build-images.sh ms-auth-users ms-inventory-stock  # solo algunas
#
# Después de cambiar código, se vuelve a construir y se reinician los pods:
#   bash k8s/build-images.sh ms-inventory-stock
#   kubectl -n logitech rollout restart deployment/ms-inventory-stock
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if ! command -v minikube >/dev/null 2>&1; then
  echo "ERROR: no se encontró minikube (ver k8s/README.md)." >&2
  exit 1
fi
if ! minikube status >/dev/null 2>&1; then
  echo "ERROR: minikube no está encendido. Ejecuta: minikube start" >&2
  exit 1
fi

# docker compose exige que exista docker/.env aunque al construir no use sus valores.
if [ ! -f docker/.env ]; then
  echo "ERROR: falta docker/.env. Créalo con: cp docker/.env.example docker/.env" >&2
  exit 1
fi

echo ">> Usando el Docker de minikube"
eval "$(minikube -p minikube docker-env)"

echo ">> Construyendo imágenes: ${*:-todas}"
docker compose -f docker/docker-compose.yml build "$@"

echo ""
echo ">> Imágenes disponibles en minikube:"
docker images --format '  {{.Repository}}:{{.Tag}}' | grep '^  logitech/' | sort
