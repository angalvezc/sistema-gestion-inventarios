// Casos de uso del catálogo (RF02): productos y categorías.
// Los permisos (ADMIN para escribir) los aplica el API Gateway.
const { ConflictError, NotFoundError, ValidationError } = require('../domain/errors');
const { normalizeSku, assertUuid, validateProduct, validateCategory } = require('../domain/product');
const { parsePagination } = require('./pagination');

class CatalogService {
  constructor({ catalogRepository }) {
    this.repo = catalogRepository;
  }

  // ---------------- Productos ----------------

  // Filtros de la Entrega 2 (§2.1): sku, categoryId, q. Por defecto solo activos.
  async listProducts(query = {}) {
    const { page, size } = parsePagination(query);
    const filters = {
      sku: query.sku ? normalizeSku(query.sku) : undefined,
      categoryId: this.#optionalId(query.categoryId),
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
    return this.repo.createProduct(data);
  }

  // Reemplazo completo (PUT), incluidas las especificaciones.
  async updateProduct(id, input) {
    assertUuid(id);
    const data = validateProduct(input);
    await this.getProduct(id);
    await this.#assertCategoryExists(data.categoryId);
    return this.repo.updateProduct(id, data);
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

  async #assertCategoryExists(categoryId) {
    if (!(await this.repo.categoryExists(categoryId))) {
      throw new ValidationError('Datos del producto inválidos', [`categoryId: la categoría ${categoryId} no existe`]);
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
