import { api } from '../api/client.js';

// Recorre todas las páginas de un listado paginado ({ content, totalElements }).
// El contrato limita size a 100.
export async function loadAllPages(path, query = {}) {
  const rows = [];
  for (let page = 0; page < 100; page += 1) {
    const res = await api.get(path, { ...query, page, size: 100 });
    rows.push(...(res?.content || []));
    if (!res?.content?.length || rows.length >= (res.totalElements ?? 0)) break;
  }
  return rows;
}

export const loadAllStock = () => loadAllPages('/stock');

// Catálogo completo (activos e inactivos) para poner nombre y SKU a los saldos.
export const loadAllProducts = () => loadAllPages('/products', { active: 'all' });

let warehousesCache = null;
export async function loadWarehouses() {
  if (!warehousesCache) {
    warehousesCache = api.get('/warehouses').catch((err) => {
      warehousesCache = null;
      throw err;
    });
  }
  return warehousesCache;
}

// Estado de alerta igual al que calcula ms-inventory-stock (RF06).
export function alertStatus(quantity, minThreshold) {
  if (quantity <= 0) return 'OUT_OF_STOCK';
  if (quantity < minThreshold) return 'LOW';
  return null;
}

// Mensaje legible para los errores de negocio del stock.
export function stockErrorMessage(err) {
  if (err.code === 'INSUFFICIENT_STOCK') {
    const available = err.details?.available;
    return `Stock insuficiente: en esa bodega hay ${available ?? 0} unidades y pediste ${err.details?.requested}.`;
  }
  if (err.status === 404) return 'El producto o la bodega no existen.';
  if (err.status === 400) return err.message || 'Revisa los datos del formulario.';
  if (err.status === 403) return 'Tu rol no puede hacer esta operación.';
  if (err.status === 0) return 'No hay conexión con el servidor.';
  return err.message || 'No se pudo completar la operación.';
}

// Busca por id los registros de otro servicio (productos, proveedores) para
// mostrar nombres. Si alguno falla, su valor queda en null y la pantalla sigue.
export async function loadByIds(path, ids) {
  const unique = [...new Set(ids.filter(Boolean))];
  const results = await Promise.allSettled(unique.map((id) => api.get(`${path}/${id}`)));
  return Object.fromEntries(unique.map((id, i) => [id, results[i].status === 'fulfilled' ? results[i].value : null]));
}

export const warehouseLabel = (warehouses, id) => {
  const w = (warehouses || []).find((x) => x.id === id);
  if (w) return `${w.code} · ${w.city}`;
  return id === null || id === undefined ? 'Bodega sin definir' : `Bodega ${id}`;
};
