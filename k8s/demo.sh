#!/usr/bin/env bash
# Guion de la demo de Kubernetes para la sustentación (Entrega 4).
# Cada paso muestra el comando, lo ejecuta y espera Enter antes de seguir.
#
# Uso (desde la raíz del repositorio, con el sistema ya desplegado con deploy.sh):
#   bash k8s/demo.sh          # todos los pasos en orden
#   bash k8s/demo.sh 3        # solo el paso 3
#
# Pasos:
#   1. Inventario del clúster: pods, servicios, volúmenes, HPA, PDB y políticas de red
#   2. Auto-recuperación: se borra un pod y Kubernetes lo recrea solo
#   3. Escalado horizontal automático (HPA) bajo carga
#   4. Persistencia: los datos sobreviven aunque se borre el pod de la base de datos
#   5. Aislamiento de red: un pod cualquiera no llega a la base de datos de auth
#   6. Actualización sin caída (rolling update) del API Gateway
#   7. Logs centralizados de todas las réplicas y métricas de CPU y memoria
#   8. Única entrada: todo pasa por el Ingress y el API Gateway
set -uo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
NS="logitech"
ONLY="${1:-}"

title() { echo ""; echo "=================================================================="; echo " $*"; echo "=================================================================="; }
run() { echo ""; echo "\$ $*"; eval "$@"; }
pause() { echo ""; read -r -p "[Enter para continuar] " _; }
should() { [ -z "$ONLY" ] || [ "$ONLY" = "$1" ]; }

command -v kubectl >/dev/null || { echo "ERROR: falta kubectl" >&2; exit 1; }
kubectl get ns "$NS" >/dev/null 2>&1 || { echo "ERROR: no existe el namespace $NS. Ejecuta primero: bash k8s/deploy.sh" >&2; exit 1; }
IP="$(minikube ip 2>/dev/null || echo localhost)"

if should 1; then
  title "1. Inventario del clúster"
  echo "Despliegues (Deployments) con 2+ réplicas y bases de datos como StatefulSets:"
  run "kubectl -n $NS get deploy,statefulset"
  echo ""
  echo "Servicios (descubrimiento por DNS) e Ingress (única entrada externa):"
  run "kubectl -n $NS get svc,ingress"
  echo ""
  echo "Volúmenes persistentes de las bases de datos y RabbitMQ:"
  run "kubectl -n $NS get pvc"
  echo ""
  echo "Escalado (HPA), disponibilidad (PDB) y políticas de red:"
  run "kubectl -n $NS get hpa,pdb,networkpolicy"
  pause
fi

if should 2; then
  title "2. Auto-recuperación (self-healing)"
  POD="$(kubectl -n $NS get pods -l app=ms-inventory-stock -o jsonpath='{.items[0].metadata.name}')"
  run "kubectl -n $NS get pods -l app=ms-inventory-stock"
  echo ""
  echo "Se borra el pod $POD como si hubiera fallado..."
  run "kubectl -n $NS delete pod $POD --wait=false"
  run "sleep 3; kubectl -n $NS get pods -l app=ms-inventory-stock"
  echo ""
  echo "El Deployment pide 2 réplicas: Kubernetes ya creó otra. Esperando a que esté lista..."
  run "kubectl -n $NS rollout status deployment/ms-inventory-stock --timeout=120s"
  run "kubectl -n $NS get pods -l app=ms-inventory-stock"
  pause
fi

if should 3; then
  title "3. Escalado horizontal automático (HPA)"
  echo "ms-inventory-stock escala de 2 a 6 réplicas cuando pasa del 60 % de CPU."
  run "kubectl -n $NS get hpa ms-inventory-stock"
  echo ""
  echo "Se lanza una carga de ~4 minutos con k6 dentro del clúster (en segundo plano)..."
  kubectl -n "$NS" delete pod carga-hpa --ignore-not-found >/dev/null 2>&1
  kubectl -n "$NS" run carga-hpa --restart=Never --labels=role=perf --image=grafana/k6:0.54.0 \
    -i --quiet -- run - < k8s/carga-hpa.js > /tmp/carga-hpa.log 2>&1 &
  echo "Observa cómo suben REPLICAS (Ctrl+C cuando quieras seguir; la carga continúa sola):"
  echo ""
  echo "\$ kubectl -n $NS get hpa ms-inventory-stock -w"
  trap 'echo ""' INT
  kubectl -n "$NS" get hpa ms-inventory-stock -w || true
  trap - INT
  run "kubectl -n $NS get pods -l app=ms-inventory-stock"
  echo ""
  echo "Al terminar la carga, 5 minutos después bajan de a una hasta volver a 2."
  echo "Para limpiar el pod de carga: kubectl -n $NS delete pod carga-hpa"
  pause
fi

if should 4; then
  title "4. Persistencia de datos (volúmenes)"
  PSQL="psql -U \"\$POSTGRES_USER\" -d db_auth -tAc"
  echo "Cuántos usuarios hay en db_auth:"
  run "kubectl -n $NS exec db-auth-0 -- sh -c '$PSQL \"SELECT count(*) FROM users;\"'"
  echo ""
  echo "Se borra el pod de la base de datos. El volumen (PVC data-db-auth-0) no se borra:"
  run "kubectl -n $NS delete pod db-auth-0"
  run "kubectl -n $NS wait --for=condition=Ready pod/db-auth-0 --timeout=180s"
  echo ""
  echo "Los datos siguen ahí:"
  run "kubectl -n $NS exec db-auth-0 -- sh -c '$PSQL \"SELECT count(*) FROM users;\"'"
  pause
fi

if should 5; then
  title "5. Aislamiento de red (NetworkPolicies, requiere Calico)"
  echo "Desde un pod cualquiera, la base de datos de auth NO responde:"
  run "kubectl -n $NS run prueba-red --rm -i --restart=Never --image=postgres:16-alpine -- pg_isready -h db-auth -p 5432 -t 5 || echo '-> bloqueado, como se esperaba'"
  echo ""
  echo "Desde ms-auth-users, su dueño, sí conecta:"
  run "kubectl -n $NS exec deploy/ms-auth-users -- node -e \"require('net').connect(5432,'db-auth').on('connect',()=>{console.log('conecta');process.exit(0)}).on('error',e=>{console.log(e.message);process.exit(1)})\""
  pause
fi

if should 6; then
  title "6. Actualización sin caída (rolling update)"
  echo "Se reinicia el API Gateway mientras se le hacen peticiones cada medio segundo."
  echo "maxUnavailable: 0 -> siempre queda una réplica atendiendo."
  OK=0; FAIL=0
  kubectl -n "$NS" rollout restart deployment/api-gateway >/dev/null
  echo "\$ kubectl -n $NS rollout restart deployment/api-gateway"
  for _ in $(seq 1 60); do
    CODE="$(curl -s -o /dev/null -w '%{http_code}' --max-time 3 "http://$IP/api/v1/auth/login" -H 'Content-Type: application/json' -d '{}')"
    # 400 = el gateway y ms-auth-users respondieron (faltan credenciales); 5xx o 000 = caída
    if [ "$CODE" = "400" ]; then OK=$((OK+1)); printf '.'; else FAIL=$((FAIL+1)); printf 'x'; fi
    sleep 0.5
  done
  echo ""
  kubectl -n "$NS" rollout status deployment/api-gateway --timeout=120s
  echo ""
  echo "Peticiones atendidas: $OK   Fallidas: $FAIL"
  pause
fi

if should 7; then
  title "7. Logs centralizados y métricas (RNF10)"
  echo "Logs de las 2 réplicas de ms-auth-users en una sola vista:"
  run "bash k8s/logs.sh ms-auth-users"
  echo ""
  run "bash k8s/logs.sh -m"
  pause
fi

if should 8; then
  title "8. Única entrada: Ingress -> API Gateway"
  echo "Sin token, el gateway rechaza la petición (401):"
  run "curl -s http://$IP/api/v1/products | head -c 200; echo"
  echo ""
  echo "Los microservicios no tienen entrada desde fuera: son Services ClusterIP."
  run "kubectl -n $NS get svc -o custom-columns=NOMBRE:.metadata.name,TIPO:.spec.type,PUERTO:.spec.ports[0].port"
  echo ""
  echo "Aplicación: http://$IP/"
fi

echo ""
echo "Fin de la demo."
