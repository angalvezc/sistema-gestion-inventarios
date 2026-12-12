#!/usr/bin/env bash
# Logs centralizados y métricas del sistema en Kubernetes (RNF10).
#
# Cada microservicio escribe su log en la salida estándar (12-factor) y Kubernetes
# lo guarda por pod. Como cada servicio tiene varias réplicas, este script junta
# los logs de TODAS las réplicas de un componente (o de todo el sistema) en una
# sola vista, ordenada por hora y con el nombre del pod al inicio de cada línea.
#
# Uso (desde la raíz del repositorio):
#   bash k8s/logs.sh                               # todo el sistema, últimas 50 líneas por pod
#   bash k8s/logs.sh ms-auth-users                 # todas las réplicas de un componente
#   bash k8s/logs.sh ms-auth-users -f              # seguir en vivo (Ctrl+C para salir)
#   bash k8s/logs.sh ms-auth-users -b RECUPERACION # solo las líneas que contienen el texto
#   bash k8s/logs.sh -m                            # métricas: CPU y memoria por pod y réplicas del HPA
#
# Componentes: api-gateway, frontend, ms-auth-users, ms-products, ms-suppliers,
# ms-inventory-stock, ms-purchases, ms-returns-audit, rabbitmq, db-auth, db-products...
set -euo pipefail

NS="logitech"
TAIL="${TAIL:-50}"
APP=""
FOLLOW=false
SEARCH=""
METRICS=false

while [ $# -gt 0 ]; do
  case "$1" in
    -f|--seguir) FOLLOW=true ;;
    -b|--buscar) SEARCH="${2:-}"; shift ;;
    -m|--metricas) METRICS=true ;;
    -h|--help) sed -n '2,18p' "$0"; exit 0 ;;
    -*) echo "Opción desconocida: $1 (ver bash k8s/logs.sh -h)" >&2; exit 1 ;;
    *) APP="$1" ;;
  esac
  shift
done

if [ "$METRICS" = true ]; then
  # Requiere el addon metrics-server (deploy.sh lo activa); tarda ~1 min en tener datos.
  echo "==> CPU y memoria por pod"
  kubectl -n "$NS" top pods --sort-by=cpu
  echo ""
  echo "==> Autoescalado (HPA): réplicas actuales y uso frente a la meta"
  kubectl -n "$NS" get hpa
  exit 0
fi

if [ -n "$APP" ]; then
  SELECTOR="app=$APP"
  if ! kubectl -n "$NS" get pods -l "$SELECTOR" --no-headers 2>/dev/null | grep -q .; then
    echo "No hay pods con app=$APP en el namespace $NS. Componentes disponibles:" >&2
    kubectl -n "$NS" get pods -o jsonpath='{range .items[*]}{.metadata.labels.app}{"\n"}{end}' | sort -u >&2
    exit 1
  fi
else
  SELECTOR="app.kubernetes.io/part-of=logitech"
fi

ARGS=(-n "$NS" logs -l "$SELECTOR" --prefix --timestamps --all-containers --max-log-requests=30)

if [ "$FOLLOW" = true ]; then
  # En vivo: las líneas llegan en el orden en que las escriben los pods.
  if [ -n "$SEARCH" ]; then
    kubectl "${ARGS[@]}" --tail=10 -f | grep --line-buffered -i -- "$SEARCH"
  else
    kubectl "${ARGS[@]}" --tail=10 -f
  fi
else
  # Fotografía: se ordena por la hora (segunda columna) para mezclar las réplicas.
  if [ -n "$SEARCH" ]; then
    kubectl "${ARGS[@]}" --tail="$TAIL" | sort -k2 | grep -i -- "$SEARCH" || echo "(sin líneas que contengan \"$SEARCH\")"
  else
    kubectl "${ARGS[@]}" --tail="$TAIL" | sort -k2
  fi
fi
