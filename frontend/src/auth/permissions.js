// Qué rol ve qué módulo. Es copia de la tabla de rutas del API Gateway
// (api-gateway/config/gateway.php). Solo sirve para no mostrar opciones inútiles:
// la seguridad real la sigue aplicando el gateway en cada petición.

export const ROLES = {
  ADMIN: 'ADMIN',
  WAREHOUSE_OPERATOR: 'WAREHOUSE_OPERATOR',
  AUDITOR: 'AUDITOR',
};

export const ROLE_LABELS = {
  ADMIN: 'Administrador',
  WAREHOUSE_OPERATOR: 'Bodeguero',
  AUDITOR: 'Auditor',
};

const ALL = [ROLES.ADMIN, ROLES.WAREHOUSE_OPERATOR, ROLES.AUDITOR];

// group: sección del menú. layer: tinte propio del módulo (ver styles/tokens.css).
export const MODULES = [
  { key: 'inicio', path: '/', label: 'Inicio', group: 'General', roles: ALL, layer: 'home' },
  { key: 'productos', path: '/productos', label: 'Productos', group: 'Catálogo', roles: ALL, layer: 'catalog' },
  { key: 'proveedores', path: '/proveedores', label: 'Proveedores', group: 'Catálogo', roles: ALL, layer: 'catalog' },
  { key: 'stock', path: '/stock', label: 'Stock por bodega', group: 'Inventario', roles: ALL, layer: 'stock' },
  { key: 'movimientos', path: '/movimientos', label: 'Movimientos', group: 'Inventario', roles: [ROLES.ADMIN, ROLES.WAREHOUSE_OPERATOR], layer: 'stock' },
  { key: 'transferencias', path: '/transferencias', label: 'Transferencias', group: 'Inventario', roles: [ROLES.ADMIN, ROLES.WAREHOUSE_OPERATOR], layer: 'stock' },
  { key: 'ordenes', path: '/ordenes', label: 'Órdenes de compra', group: 'Compras', roles: ALL, layer: 'purchases' },
  { key: 'devoluciones', path: '/devoluciones', label: 'Devoluciones', group: 'Compras', roles: ALL, layer: 'purchases' },
  { key: 'kardex', path: '/kardex', label: 'Kardex', group: 'Auditoría', roles: [ROLES.AUDITOR, ROLES.ADMIN], layer: 'audit' },
  { key: 'dashboard', path: '/dashboard', label: 'Métricas', group: 'Auditoría', roles: ALL, layer: 'audit' },
  { key: 'usuarios', path: '/usuarios', label: 'Usuarios', group: 'Administración', roles: [ROLES.ADMIN], layer: 'admin' },
];

export function canAccess(role, moduleKey) {
  const module = MODULES.find((m) => m.key === moduleKey);
  return Boolean(module && role && module.roles.includes(role));
}

export function modulesFor(role) {
  return MODULES.filter((m) => m.roles.includes(role));
}
