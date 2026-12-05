#!/usr/bin/env bash
# Crea (o actualiza) los Secrets de Kubernetes a partir de docker/.env.
#
# Uso (desde la raíz del repositorio, con el namespace ya creado):
#   kubectl apply -f k8s/00-namespace-config.yaml
#   bash k8s/create-secrets.sh
#
# Por qué un script y no un YAML: un Secret en YAML solo lleva los valores en
# base64 (NO es cifrado). Si se versiona, las contraseñas quedan en GitHub.
# Así la única fuente de contraseñas es docker/.env, que ya está en .gitignore y
# es la misma que usa Docker Compose.
#
# Un Secret por componente (mínimo privilegio): cada pod solo recibe las
# credenciales que necesita. Las claves tienen el nombre de la variable de entorno
# que espera el contenedor, para cargarlas con "envFrom".
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
ENV_FILE="${ENV_FILE:-$ROOT/docker/.env}"
NAMESPACE="logitech"

if ! command -v kubectl >/dev/null 2>&1; then
  echo "ERROR: no se encontró kubectl. Instálalo primero (ver k8s/README.md)." >&2
  exit 1
fi
if [ ! -f "$ENV_FILE" ]; then
  echo "ERROR: no existe $ENV_FILE. Créalo con: cp docker/.env.example docker/.env" >&2
  exit 1
fi
if ! kubectl get namespace "$NAMESPACE" >/dev/null 2>&1; then
  echo "ERROR: no existe el namespace '$NAMESPACE'. Ejecuta antes: kubectl apply -f k8s/00-namespace-config.yaml" >&2
  exit 1
fi

# Carga docker/.env (quitando los \r por si el archivo se editó en Windows).
set -a
# shellcheck disable=SC1090
source <(sed 's/\r$//' "$ENV_FILE")
set +a

# Verifica que no falte ninguna variable.
REQUIRED=(
  DB_AUTH_USER DB_AUTH_PASSWORD DB_PRODUCTS_USER DB_PRODUCTS_PASSWORD
  DB_STOCK_USER DB_STOCK_PASSWORD DB_SUPPLIERS_USER DB_SUPPLIERS_PASSWORD
  DB_PURCHASES_USER DB_PURCHASES_PASSWORD DB_AUDIT_USER DB_AUDIT_PASSWORD
  DB_AUDIT_RUNTIME_PASSWORD RABBITMQ_USER RABBITMQ_PASSWORD
  JWT_SECRET ADMIN_EMAIL ADMIN_PASSWORD GATEWAY_APP_KEY
)
missing=()
for var in "${REQUIRED[@]}"; do
  [ -n "${!var:-}" ] || missing+=("$var")
done
if [ "${#missing[@]}" -gt 0 ]; then
  echo "ERROR: faltan estas variables en $ENV_FILE: ${missing[*]}" >&2
  exit 1
fi
if [ "${#JWT_SECRET}" -lt 32 ]; then
  echo "ERROR: JWT_SECRET debe tener al menos 32 caracteres (el gateway rechaza secretos más cortos)." >&2
  exit 1
fi

RABBITMQ_URL="amqp://${RABBITMQ_USER}:${RABBITMQ_PASSWORD}@rabbitmq:5672"

# Crea o actualiza un Secret: "create --dry-run | apply" es idempotente.
#   apply_secret <nombre> CLAVE=valor [CLAVE=valor ...]
apply_secret() {
  local name="$1"
  shift
  local args=()
  for pair in "$@"; do args+=("--from-literal=$pair"); done
  kubectl create secret generic "$name" --namespace "$NAMESPACE" "${args[@]}" \
    --dry-run=client -o yaml \
    | kubectl label --local -f - app.kubernetes.io/part-of=logitech -o yaml \
    | kubectl apply -f - >/dev/null
  echo "  ✓ $name"
}

echo ">> Creando Secrets en el namespace '$NAMESPACE' desde $ENV_FILE"

# Message Broker (RNF08): nombres que espera la imagen oficial de RabbitMQ.
apply_secret rabbitmq-secrets \
  "RABBITMQ_DEFAULT_USER=$RABBITMQ_USER" \
  "RABBITMQ_DEFAULT_PASS=$RABBITMQ_PASSWORD"

# ms-auth-users: su base de datos, firma de JWT y administrador inicial.
apply_secret auth-secrets \
  "DB_USER=$DB_AUTH_USER" \
  "DB_PASSWORD=$DB_AUTH_PASSWORD" \
  "JWT_SECRET=$JWT_SECRET" \
  "ADMIN_EMAIL=$ADMIN_EMAIL" \
  "ADMIN_PASSWORD=$ADMIN_PASSWORD"

# API Gateway: verifica los JWT y cifra con la APP_KEY de Laravel.
apply_secret gateway-secrets \
  "JWT_SECRET=$JWT_SECRET" \
  "APP_KEY=$GATEWAY_APP_KEY"

apply_secret products-secrets \
  "DB_USER=$DB_PRODUCTS_USER" \
  "DB_PASSWORD=$DB_PRODUCTS_PASSWORD"

apply_secret suppliers-secrets \
  "DB_USER=$DB_SUPPLIERS_USER" \
  "DB_PASSWORD=$DB_SUPPLIERS_PASSWORD"

apply_secret stock-secrets \
  "DB_USER=$DB_STOCK_USER" \
  "DB_PASSWORD=$DB_STOCK_PASSWORD" \
  "RABBITMQ_URL=$RABBITMQ_URL"

apply_secret purchases-secrets \
  "DB_USER=$DB_PURCHASES_USER" \
  "DB_PASSWORD=$DB_PURCHASES_PASSWORD" \
  "RABBITMQ_URL=$RABBITMQ_URL"

# ms-returns-audit: dueño de la BD (migraciones) + rol restringido audit_runtime (RNF12).
apply_secret audit-secrets \
  "DB_USER=$DB_AUDIT_USER" \
  "DB_PASSWORD=$DB_AUDIT_PASSWORD" \
  "DB_RUNTIME_PASSWORD=$DB_AUDIT_RUNTIME_PASSWORD" \
  "RABBITMQ_URL=$RABBITMQ_URL"

echo ">> Listo. Verifica con: kubectl -n $NAMESPACE get secrets"
