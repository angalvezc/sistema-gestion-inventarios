# Frontend — StockFlow Inventarios

SPA en React (Vite + React Router). **Solo se comunica con el API Gateway**: todas las
peticiones van a `/api/v1/...` en su mismo origen y `server.js` (o el Ingress en
Kubernetes) las entrega al gateway.

## Ejecutar con Docker Compose (Ubuntu, desde la raíz del repositorio)

```bash
docker compose -f docker/docker-compose.yml up -d --build
```

Abrir `http://localhost:3000` e ingresar con el admin de `docker/.env`.

## Desarrollo local (recarga en caliente)

Con el resto del sistema levantado en Docker (gateway en el puerto 8080):

```bash
cd frontend
npm install
npm run dev      # http://localhost:5173, /api se reenvía a localhost:8080
```

## Estructura

```text
src/
├── api/client.js          # único punto que hace peticiones (JWT + renovación con refresh token)
├── auth/                  # sesión, permisos por rol (copia de la tabla del gateway), rutas protegidas
├── components/            # Coupon, Stamp, Icon, PageHeader, estados de carga/error/vacío
├── layout/                # riel de navegación por rol + barra superior
├── pages/                 # login, inicio, 403, 404 y pantalla temporal de módulos
└── styles/                # tokens del sistema visual "Talonario de cupones"
```

## Cómo agregar un módulo

1. Crear la pantalla en `src/modules/<modulo>/`.
2. Registrarla en `SCREENS` de `src/App.jsx` con la clave del módulo de `src/auth/permissions.js`.
3. Usar `Coupon` como contenedor, `Stamp` para los estados y `api` de `src/api/client.js` para los datos.
