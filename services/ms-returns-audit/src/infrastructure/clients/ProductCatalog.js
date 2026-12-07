// Consulta productos en ms-products (SKU para el Kardex, precios para el dashboard,
// existencia para las devoluciones) y guarda las respuestas en memoria para no
// llamar a ms-products en cada movimiento o en cada consulta del dashboard.
//   - producto encontrado: se guarda 5 minutos
//   - producto inexistente (404): también se guarda, 1 minuto. Sin esto, el dashboard
//     volvería a preguntar por cada producto desconocido en cada consulta.
//     Es más corto para que un producto recién creado se reconozca pronto.
class ProductCatalog {
  constructor(restClient, ttlMs = 5 * 60 * 1000, notFoundTtlMs = 60 * 1000) {
    this.rest = restClient;
    this.ttlMs = ttlMs;
    this.notFoundTtlMs = notFoundTtlMs;
    this.cache = new Map();
    // Consultas en curso: si varias peticiones necesitan el mismo producto a la vez
    // (por ejemplo 50 dashboards con la caché vacía), comparten una sola llamada a
    // ms-products en lugar de repetirla (Entrega 4, optimización de A14).
    this.pending = new Map();
  }

  async getProduct(id) {
    const hit = this.cache.get(id);
    if (hit && hit.expiresAt > Date.now()) return hit.value;
    if (this.pending.has(id)) return this.pending.get(id);
    const request = this.#fetch(id).finally(() => this.pending.delete(id));
    this.pending.set(id, request);
    return request;
  }

  async #fetch(id) {
    const value = await this.rest.get(`/api/v1/products/${id}`); // null si no existe; 503 si no responde
    this.cache.set(id, { value, expiresAt: Date.now() + (value ? this.ttlMs : this.notFoundTtlMs) });
    return value;
  }
}

module.exports = { ProductCatalog };
