// Métricas consolidadas del dashboard (RF12).
// Se calculan con los datos del propio Kardex: el último balanceAfter de cada
// producto en cada bodega es su saldo actual. Los precios vienen de ms-products.
const { ServiceUnavailableError } = require('../domain/errors');

const PRICE_LOOKUP_CONCURRENCY = 10;
const ROTATION_DAYS = 30;  // ventana de la rotación (RF11, RF14)
const ROTATION_TOP = 5;    // cuántos productos se muestran en cada lista

class DashboardService {
  constructor({ kardexRepository, productCatalog, timezone }) {
    this.repo = kardexRepository;
    this.catalog = productCatalog;
    this.timezone = timezone;
    this.inFlight = null;
  }

  // Si ya hay un cálculo en curso, las demás peticiones esperan ese mismo resultado
  // en lugar de recalcular (Entrega 4, optimización de A14): con la caché de precios
  // vacía, 50 usuarios simultáneos hacían 50 recorridos completos del catálogo y
  // superaban el tiempo máximo del gateway (504).
  metrics() {
    if (!this.inFlight) {
      this.inFlight = this.#compute().finally(() => { this.inFlight = null; });
    }
    return this.inFlight;
  }

  async #compute() {
    const [balances, movementsToday, unitsOut] = await Promise.all([
      this.repo.latestBalances(),
      this.repo.countMovementsToday(this.timezone),
      this.repo.unitsOutByProduct(ROTATION_DAYS),
    ]);

    const byProduct = new Map();
    const byWarehouse = new Map();
    balances.forEach(({ productId, warehouseId, balance }) => {
      byProduct.set(productId, (byProduct.get(productId) || 0) + balance);
      byWarehouse.set(warehouseId, (byWarehouse.get(warehouseId) || 0) + balance);
    });

    const inStock = [...byProduct.entries()].filter(([, units]) => units > 0);
    const value = await this.#inventoryValue(inStock);
    const rotation = await this.#rotation(byProduct, unitsOut);

    return {
      inventoryValue: value,                         // null si ms-products no respondió
      inventoryValueAvailable: value !== null,
      currency: 'COP',
      productsTracked: byProduct.size,
      outOfStockProducts: byProduct.size - inStock.length, // saldo total 0 en ambas bodegas
      totalUnits: [...byProduct.values()].reduce((a, b) => a + b, 0),
      unitsByWarehouse: [...byWarehouse.entries()].sort((a, b) => a[0] - b[0])
        .map(([warehouseId, units]) => ({ warehouseId, units })),
      movementsToday,                                // contados en hora de Colombia
      rotation,                                      // RF11/RF14: mayor y menor rotación
      timezone: this.timezone,
      generatedAt: new Date().toISOString(),
    };
  }

  // Rotación (RF11, RF14): unidades despachadas (salidas) en los últimos 30 días.
  //   - mayor rotación: los productos con más unidades despachadas
  //   - menor rotación: productos con existencias que menos se despacharon (incluye 0),
  //     sin repetir los que ya están en la lista de mayor rotación
  // El nombre sale de ms-products (misma caché que los precios); si no responde,
  // la lista se entrega igual, solo con el SKU.
  async #rotation(byProduct, unitsOut) {
    const out = new Map(unitsOut.map((u) => [u.productId, u]));
    const row = (productId) => ({
      productId,
      sku: out.get(productId)?.sku || null,
      unitsOut: out.get(productId)?.units || 0,
      stock: byProduct.get(productId) || 0,
    });
    const top = unitsOut
      .filter((u) => u.units > 0)
      .sort((a, b) => b.units - a.units)
      .slice(0, ROTATION_TOP)
      .map((u) => row(u.productId));
    const topIds = new Set(top.map((p) => p.productId));
    const low = [...byProduct.entries()]
      .filter(([productId, stock]) => stock > 0 && !topIds.has(productId))
      .map(([productId]) => row(productId))
      .sort((a, b) => a.unitsOut - b.unitsOut || b.stock - a.stock)
      .slice(0, ROTATION_TOP);

    try {
      await Promise.all([...top, ...low].map(async (item) => {
        const product = await this.catalog.getProduct(item.productId);
        item.name = product ? product.name : null;
        if (product && !item.sku) item.sku = product.sku;
      }));
    } catch (err) {
      if (!(err instanceof ServiceUnavailableError)) throw err;
    }
    return { days: ROTATION_DAYS, highest: top, lowest: low };
  }

  // Valor = suma de (saldo x precio base). Si ms-products no responde, se devuelve
  // null en vez de un valor incompleto (RNF09: el resto de métricas sigue funcionando).
  async #inventoryValue(products) {
    let cents = 0;
    try {
      for (let i = 0; i < products.length; i += PRICE_LOOKUP_CONCURRENCY) {
        const chunk = products.slice(i, i + PRICE_LOOKUP_CONCURRENCY);
        const found = await Promise.all(chunk.map(([id]) => this.catalog.getProduct(id)));
        found.forEach((product, j) => {
          if (product) cents += chunk[j][1] * Math.round(product.basePrice * 100);
        });
      }
    } catch (err) {
      if (!(err instanceof ServiceUnavailableError)) throw err;
      console.warn('[dashboard] ms-products no disponible: valor del inventario no calculado');
      return null;
    }
    return cents / 100;
  }
}

module.exports = { DashboardService };
