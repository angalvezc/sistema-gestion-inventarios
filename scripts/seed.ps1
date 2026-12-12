# Ejecuta el seeder coherente de LogiTech Solutions S.A.S. en Windows (PowerShell).
# Uso desde la raíz del repositorio:
#   .\scripts\seed.ps1
#   .\scripts\seed.ps1 -UseDocker   # lo corre dentro de la red logitech_backend de Docker Compose

param(
  [switch]$UseDocker,
  [string]$GatewayUrl = ""
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Push-Location $Root

try {
  if ($GatewayUrl) {
    $env:GATEWAY_URL = $GatewayUrl
  }

  $HasNode = $null -ne (Get-Command node -ErrorAction SilentlyContinue)
  if (-not $UseDocker -and $HasNode) {
    node "$Root\scripts\seed.js"
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
  } else {
    if (-not (Test-Path "$Root\docker\.env")) {
      Write-Error "No existe docker/.env (cópialo desde docker/.env.example)."
    }
    docker run --rm --network logitech_backend `
      --env-file "$Root\docker\.env" `
      -e GATEWAY_URL="http://api-gateway:8080/api/v1" `
      -v "${Root}/scripts:/scripts:ro" `
      node:20-alpine node /scripts/seed.js
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
  }
} finally {
  Pop-Location
}
