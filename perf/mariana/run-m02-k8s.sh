#!/usr/bin/env bash
# Comparación B de la Entrega 4: efecto del escalado horizontal sobre el login (M02).
# Corre la MISMA prueba M02 dentro del clúster de minikube dos veces:
#   1. ms-auth-users con 1 sola réplica (HPA fijado en 1)
#   2. ms-auth-users con su HPA normal (2 a 5 réplicas)
# y deja el resultado en perf/mariana/resultados/k8s/M02-kubernetes.md
#
# Uso (desde la raíz del repositorio, con k8s/00, 10, 20-ms-auth-users y 30 aplicados):
#   bash perf/mariana/run-m02-k8s.sh          # ~8 minutos
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"
NS="logitech"
PERF_DIR="$ROOT/perf/mariana"
OUT="$PERF_DIR/resultados/k8s"
K6_IMAGE="grafana/k6:0.54.0"
mkdir -p "$OUT"

kc() { kubectl -n "$NS" "$@"; }

# Los scripts de k6 viajan al clúster en un ConfigMap.
echo ">> Copiando M02 y lib/common.js al clúster"
kc create configmap perf-m02 \
  --from-file=M02-login-pico.js="$PERF_DIR/M02-login-pico.js" \
  --from-file=common.js="$PERF_DIR/lib/common.js" \
  --dry-run=client -o yaml | kubectl apply -f - >/dev/null

# k6 sale de una sola IP: se sube el límite del gateway para que no aparezcan 429.
echo ">> Gateway con RATE_LIMIT_MAX=1000000 (temporal)"
kc set env deployment/api-gateway RATE_LIMIT_MAX=1000000 >/dev/null
kc rollout status deployment/api-gateway --timeout=180s >/dev/null

restore() {
  echo ">> Restaurando el gateway y el HPA de ms-auth-users"
  kc set env deployment/api-gateway RATE_LIMIT_MAX- >/dev/null || true
  kubectl apply -f k8s/20-ms-auth-users.yaml >/dev/null || true
  kc delete job m02-k8s --ignore-not-found >/dev/null || true
  kill "${WATCH_PID:-0}" 2>/dev/null || true
}
trap restore EXIT

# Ejecuta M02 en un Job de k6 y guarda su fila de resultados.
#   run_m02 <etiqueta> <archivo de salida>
run_m02() {
  kc delete job m02-k8s --ignore-not-found >/dev/null
  cat <<EOF | kubectl apply -f - >/dev/null
apiVersion: batch/v1
kind: Job
metadata:
  name: m02-k8s
  namespace: $NS
spec:
  backoffLimit: 0
  template:
    metadata:
      labels:
        role: perf          # las NetworkPolicies dejan llegar al gateway a los pods de pruebas
    spec:
      restartPolicy: Never
      containers:
        - name: k6
          image: $K6_IMAGE
          command: ["sh", "-c"]
          # k6 termina con error si la prueba no cumple: igual se imprime la fila.
          args:
            - |
              mkdir -p /tmp/work/lib /tmp/work/resultados
              cp /scripts/M02-login-pico.js /tmp/work/
              cp /scripts/common.js /tmp/work/lib/
              cd /tmp/work
              k6 run --quiet M02-login-pico.js || true
              echo "FILA:"
              cat resultados/M02.md
          env:
            - { name: GATEWAY_URL, value: "http://api-gateway:8080" }
            - name: ADMIN_EMAIL
              valueFrom: { secretKeyRef: { name: auth-secrets, key: ADMIN_EMAIL } }
            - name: ADMIN_PASSWORD
              valueFrom: { secretKeyRef: { name: auth-secrets, key: ADMIN_PASSWORD } }
          volumeMounts:
            - { name: scripts, mountPath: /scripts }
      volumes:
        - name: scripts
          configMap: { name: perf-m02 }
EOF
  kc wait --for=condition=complete job/m02-k8s --timeout=600s >/dev/null || true
  kc logs job/m02-k8s > "$2"
  grep -A1 '^FILA:' "$2" | tail -n 1
}

# ---------- 1. Una sola réplica ----------
echo ""
echo "################ M02 con 1 réplica de ms-auth-users ################"
kc patch hpa ms-auth-users --type merge -p '{"spec":{"minReplicas":1,"maxReplicas":1}}' >/dev/null
kc scale deployment ms-auth-users --replicas=1 >/dev/null
kc rollout status deployment/ms-auth-users --timeout=180s >/dev/null
sleep 15
ROW_ONE=$(run_m02 "1 réplica" "$OUT/M02-1-replica.log")
echo "$ROW_ONE"

# ---------- 2. HPA normal (2 a 5 réplicas) ----------
echo ""
echo "################ M02 con HPA de ms-auth-users (2 a 5 réplicas) ################"
kubectl apply -f k8s/20-ms-auth-users.yaml >/dev/null
kc scale deployment ms-auth-users --replicas=2 >/dev/null
kc rollout status deployment/ms-auth-users --timeout=180s >/dev/null
sleep 15
# Registra las réplicas cada 5 s mientras corre la prueba.
( while true; do echo "$(date +%H:%M:%S) $(kc get deployment ms-auth-users -o jsonpath='{.status.readyReplicas}')"; sleep 5; done ) > "$OUT/M02-hpa-replicas.log" &
WATCH_PID=$!
ROW_HPA=$(run_m02 "HPA" "$OUT/M02-hpa.log")
kill "$WATCH_PID" 2>/dev/null || true
MAX_REPLICAS=$(awk '{print $2}' "$OUT/M02-hpa-replicas.log" | sort -n | tail -n 1)
echo "$ROW_HPA"
echo "Máximo de réplicas listas durante la prueba: ${MAX_REPLICAS:-?}"

# ---------- Tabla ----------
{
  echo "# M02 en Kubernetes: 1 réplica vs. autoescalado (HPA)"
  echo ""
  echo "Fecha: $(date '+%Y-%m-%d %H:%M') · minikube · k6 ($K6_IMAGE) corriendo dentro del clúster · bcrypt nativo en ambos casos"
  echo ""
  echo "| Configuración | ID | Escenario | Peticiones | Req/s | Mediana | p95 | p99 | Errores | Checks | Resultado | Observaciones |"
  echo "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |"
  echo "| 1 réplica (HPA fijado en 1) ${ROW_ONE}"
  echo "| HPA 2 a 5 réplicas (máx. alcanzado: ${MAX_REPLICAS:-?}) ${ROW_HPA}"
  echo ""
  echo "Réplicas listas de ms-auth-users cada 5 s durante la prueba con HPA: \`M02-hpa-replicas.log\`."
} > "$OUT/M02-kubernetes.md"

echo ""
echo ">> Resultado en perf/mariana/resultados/k8s/M02-kubernetes.md"
