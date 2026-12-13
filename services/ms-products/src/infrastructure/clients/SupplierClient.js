// Cliente REST de ms-suppliers por la red interna (no pasa por el gateway).
// Puerto que usa CatalogService para validar el proveedor de un producto.
// Usa fetch (incluido en Node 20), igual que el cliente de ms-purchases.
const { ServiceUnavailableError } = require('../../domain/errors');

class SupplierClient {
  constructor({ baseUrl, timeoutMs = 3000 }) {
    this.baseUrl = baseUrl.replace(/\/$/, '');
    this.timeoutMs = timeoutMs;
  }

  // Devuelve el proveedor, null si no existe (404), o lanza 503 si ms-suppliers falla.
  async getSupplier(id) {
    let res;
    try {
      res = await fetch(`${this.baseUrl}/api/v1/suppliers/${id}`, {
        headers: { accept: 'application/json' },
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch {
      throw new ServiceUnavailableError('ms-suppliers no está disponible; intente más tarde');
    }
    if (res.status === 404) return null;
    if (!res.ok) throw new ServiceUnavailableError(`ms-suppliers respondió con error ${res.status}`);
    return res.json();
  }
}

module.exports = { SupplierClient };
