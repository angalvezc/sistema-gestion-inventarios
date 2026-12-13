// Casos de uso del catálogo (RF02): productos y categorías.
// Los permisos (ADMIN para escribir) los aplica el API Gateway.
const { ConflictError, NotFoundError, ValidationError } = require('../domain/errors');
const { normalizeSku, assertUuid, validateProduct, validateCategory } = require('../domain/product');
const { parsePagination } = require('./pagination');

class CatalogService {
  // supplierClient: puerto hacia ms-suppliers (REST) para validar el proveedor.
  constructor({ catalogRepository, supplierClient }) {
    this.repo = catalogRepository;
    this.suppliers = supplierClient;
  }

  // ---------------- Productos ----------------

  // Filtros de la Entrega 2 (§2.1): sku, categoryId, q, y supplierId (Entrega 4).
  // Por defecto solo activos.
  async listProducts(query = {}) {
    const { page, size } = parsePagination(query);
    const filters = {
      sku: query.sku ? normalizeSku(query.sku) : undefined,
      categoryId: this.#optionalId(query.categoryId),
      supplierId: query.supplierId ? (assertUuid(query.supplierId, 'supplierId'), String(query.supplierId).toLowerCase()) : undefined,
      q: query.q ? String(query.q).trim().slice(0, 100) : undefined,
      active: query.active === 'false' ? false : query.active === 'all' ? undefined : true,
    };
    const { items, total } = await this.repo.findProductPage({ ...filters, limit: size, offset: page * size });
    return { content: items, page, size, totalElements: total };
  }

  // Devuelve también productos inactivos: compras o Kardex antiguos pueden referirlos.
  async getProduct(id) {
    assertUuid(id);
    const product = await this.repo.findProductById(id);
    if (!product) throw new NotFoundError('Producto no encontrado');
    return product;
  }

  async createProduct(input) {
    const data = validateProduct(input);
    await this.#assertCategoryExists(data.categoryId);
    if (data.supplierId) await this.#assertActiveSupplier(data.supplierId);
    return this.repo.createProduct({ ...data, supplierId: data.supplierId ?? null });
  }

  // Reemplazo completo (PUT), incluidas las especificaciones.
  async updateProduct(id, input) {
    assertUuid(id);
    const data = validateProduct(input);
    const current = await this.getProduct(id);
    await this.#assertCategoryExists(data.categoryId);
    // supplierId omitido conserva el proveedor actual (clientes que no lo conocen no lo
    // borran). Solo se valida si cambia: un producto cuyo proveedor se dio de baja se
    // puede seguir editando (precio, specs) sin obligar a cambiarle el proveedor.
    const supplierId = data.supplierId === undefined ? current.supplierId : data.supplierId;
    if (supplierId && supplierId !== current.supplierId) await this.#assertActiveSupplier(supplierId);
    return this.repo.updateProduct(id, { ...data, supplierId });
  }

  // DELETE = baja lógica: el producto sigue existiendo para la trazabilidad.
  async deactivateProduct(id) {
    await this.getProduct(id);
    await this.repo.deactivateProduct(id);
  }

  // ---------------- Categorías ----------------

  listCategories() {
    return this.repo.listCategories();
  }

  async createCategory(input) {
    const data = validateCategory(input);
    await this.#assertValidParent(null, data.parentId);
    return this.repo.createCategory(data);
  }

  // RF02 (Entrega 4): editar una categoría (nombre, descripción y categoría padre).
  async updateCategory(rawId, input) {
    const id = this.#categoryId(rawId);
    if (!(await this.repo.findCategory(id))) throw new NotFoundError('Categoría no encontrada');
    const data = validateCategory(input);
    await this.#assertValidParent(id, data.parentId);
    return this.repo.updateCategory(id, data);
  }

  // RF02 (Entrega 4): eliminar una categoría. Solo si no tiene productos (ni dados
  // de baja, que conservan su historial) ni subcategorías.
  async deleteCategory(rawId) {
    const id = this.#categoryId(rawId);
    if (!(await this.repo.findCategory(id))) throw new NotFoundError('Categoría no encontrada');
    const [products, children] = await Promise.all([
      this.repo.countProductsInCategory(id),
      this.repo.countSubcategories(id),
    ]);
    if (products > 0) {
      throw new ConflictError(`La categoría tiene ${products} producto(s); muévalos a otra categoría antes de eliminarla`, { field: 'products', count: products });
    }
    if (children > 0) {
      throw new ConflictError(`La categoría tiene ${children} subcategoría(s); elimínelas o muévalas primero`, { field: 'subcategories', count: children });
    }
    await this.repo.deleteCategory(id);
  }

  // ---------------- Internos ----------------

  // Un solo nivel de subcategorías: el padre debe existir, no puede ser la misma
  // categoría, debe ser una categoría principal, y una categoría que ya tiene
  // subcategorías no puede volverse subcategoría.
  async #assertValidParent(id, parentId) {
    if (parentId === null) return;
    const problem = (msg) => new ValidationError('Datos de la categoría inválidos', [`parentId: ${msg}`]);
    if (id !== null && parentId === id) throw problem('una categoría no puede ser su propia categoría padre');
    const parent = await this.repo.findCategory(parentId);
    if (!parent) throw problem(`la categoría ${parentId} no existe`);
    if (parent.parentId !== null) throw problem('solo se permite un nivel: la categoría padre debe ser una categoría principal');
    if (id !== null && (await this.repo.countSubcategories(id)) > 0) {
      throw problem('esta categoría tiene subcategorías, así que no puede ser subcategoría de otra');
    }
  }

  #categoryId(value) {
    const id = Number(value);
    if (!Number.isInteger(id) || id <= 0) throw new ValidationError('El id de la categoría debe ser un entero positivo');
    return id;
  }

  // RNF02: el proveedor está en otra base de datos; se consulta a ms-suppliers por REST.
  // Si no responde, 503 (RNF09): crear o editar sin cambiar proveedor sigue funcionando.
  async #assertActiveSupplier(supplierId) {
    const supplier = await this.suppliers.getSupplier(supplierId);
    if (!supplier) throw new ValidationError('Datos del producto inválidos', ['supplierId: el proveedor no existe']);
    if (!supplier.active) {
      throw new ValidationError('Datos del producto inválidos', [`supplierId: el proveedor ${supplier.businessName} está dado de baja`]);
    }
  }

  // El producto va en una categoría hoja: si la categoría tiene subcategorías, hay que
  // elegir una de ellas (Computadores no, Computadores › Portátiles sí).
  async #assertCategoryExists(categoryId) {
    const category = await this.repo.findCategory(categoryId);
    if (!category) {
      throw new ValidationError('Datos del producto inválidos', [`categoryId: la categoría ${categoryId} no existe`]);
    }
    if ((await this.repo.countSubcategories(categoryId)) > 0) {
      throw new ValidationError('Datos del producto inválidos', [
        `categoryId: "${category.name}" tiene subcategorías; elige la subcategoría que corresponde al producto`,
      ]);
    }
  }

  #optionalId(value) {
    if (value === undefined || value === '') return undefined;
    const id = Number(value);
    if (!Number.isInteger(id) || id <= 0) throw new ValidationError('categoryId debe ser un entero positivo');
    return id;
  }
}

module.exports = { CatalogService };
