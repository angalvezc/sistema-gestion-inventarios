#!/usr/bin/env bash
# Construye las imágenes del sistema y las carga DENTRO de minikube.
#
# minikube no ve las imágenes de la máquina: tiene su propio motor de contenedores
# (containerd por defecto, donde "minikube docker-env" no sirve). Por eso:
#   1. se construyen con el "docker compose build" de siempre, en el Docker local;
#   2. se copian al clúster con "minikube image load".
# No se suben a ningún registro: los manifiestos usan imagePullPolicy: IfNotPresent.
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
COMPOSE=(docker compose -f docker/docker-compose.yml)
TAG="1.0.0"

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

# Servicios a construir: los indicados o todos los que tienen imagen propia (logitech/...).
if [ "$#" -gt 0 ]; then
  SERVICES=("$@")
else
  mapfile -t SERVICES < <("${COMPOSE[@]}" config --format json \
    | python3 -c 'import json,sys; s=json.load(sys.stdin)["services"]; print("\n".join(k for k,v in s.items() if str(v.get("image","")).startswith("logitech/")))')
fi

echo ">> 1/2 Construyendo en el Docker local: ${SERVICES[*]}"
"${COMPOSE[@]}" build "${SERVICES[@]}"

echo ""
echo ">> 2/2 Cargando las imágenes en minikube (puede tardar un poco por imagen)"
for service in "${SERVICES[@]}"; do
  image="logitech/${service}:${TAG}"
  echo "  -> $image"
  minikube image load --overwrite=true "$image"
done

echo ""
echo ">> Imágenes de StockFlow disponibles en minikube:"
minikube image ls | grep 'logitech/' | sort | sed 's/^/  /'
