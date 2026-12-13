import { useEffect, useState } from 'react';
import { api } from '../../api/client.js';
import { useAuth } from '../../auth/AuthContext.jsx';
import { ROLES } from '../../auth/permissions.js';
import useApi from '../../hooks/useApi.js';
import Coupon from '../../components/Coupon.jsx';
import Stamp from '../../components/Stamp.jsx';
import Icon from '../../components/Icon.jsx';
import Dialog, { ConfirmDialog } from '../../components/Dialog.jsx';
import PageHeader from '../../components/PageHeader.jsx';
import { useToast } from '../../components/Toast.jsx';
import { EmptyNote, ErrorNote, Skeleton } from '../../components/states.jsx';
import { formatCOP, formatDate, formatNumber } from '../../lib/format.js';
import { apiProblems, BARCODE_RE, SKU_RE } from '../../lib/validation.js';
import { loadAllPages } from '../../lib/inventory.js';
import CategoriesDialog, { categoryTree } from './CategoriesDialog.jsx';
import './catalog.css';

const PAGE_SIZE = 20;
const UNITS = { UND: 'Unidad', CAJA: 'Caja' };

// Texto de búsqueda con espera de 300 ms, para no consultar en cada tecla.
function useDebounced(value, ms = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return debounced;
}

// Nombre del proveedor principal a partir de la lista de ms-suppliers (la base de
// productos solo guarda su UUID, RNF02). null = el producto no tiene proveedor.
export function supplierInfo(suppliers, id) {
  if (!id) return null;
  const s = suppliers?.find((x) => x.id === id);
  return { name: s?.businessName || 'Proveedor', active: s ? s.active : true };
}

// RF02: catálogo de productos (ms-products). Todos consultan; solo ADMIN modifica.
// Entrega 4: cada producto puede tener un proveedor principal (ms-suppliers).
export default function ProductsPage() {
  const { role } = useAuth();
  const isAdmin = role === ROLES.ADMIN;
  const notify = useToast();
  const [query, setQuery] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [active, setActive] = useState('true');
  const [page, setPage] = useState(0);
  const q = useDebounced(query.trim());

  const categories = useApi(() => api.get('/categories'));
  const suppliers = useApi(() => loadAllPages('/suppliers', { active: 'all' }));
  const [managingCategories, setManagingCategories] = useState(false);
  const list = useApi(
    () =>
      api.get('/products', {
        q: q || undefined,
        categoryId: categoryId || undefined,
        supplierId: supplierId || undefined,
        active,
        page,
        size: PAGE_SIZE,
      }),
    [q, categoryId, supplierId, active, page],
  );
  const [viewing, setViewing] = useState(null);
  const [editing, setEditing] = useState(null); // null | 'new' | producto
  const [retiring, setRetiring] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => setPage(0), [q, categoryId, supplierId, active]);

  const total = list.data?.totalElements ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  async function retire() {
    setBusy(true);
    try {
      await api.del(`/products/${retiring.id}`);
      notify(`${retiring.name} quedó dado de baja.`);
      setRetiring(null);
      list.reload();
    } catch (err) {
      notify(apiProblems(err)[0], 'void');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="catalog-page">
      <PageHeader
        title="Productos"
        description="Catálogo de StockFlow: SKU, código de barras, categoría, precio y especificaciones."
        actions={
          isAdmin && (
            <>
              <button type="button" className="btn btn-ghost" onClick={() => setManagingCategories(true)}>
                <Icon name="edit" size={18} /> Categorías
              </button>
              <button type="button" className="btn" onClick={() => setEditing('new')}>
                <Icon name="plus" size={18} /> Nuevo producto
              </button>
            </>
          )
        }
      />

      <Coupon tab={`Catálogo${list.data ? ` · ${formatNumber(total)}` : ''}`}>
        <div className="catalog-filters catalog-filters-4">
          <div className="field">
            <label htmlFor="p-q" className="caps">
              Buscar
            </label>
            <input id="p-q" className="input" type="search" placeholder="Nombre, SKU o código de barras" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="p-cat" className="caps">
              Categoría
            </label>
            <select id="p-cat" className="input" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              <option value="">Todas</option>
              {/* Elegir una categoría principal incluye sus subcategorías (filtro del servicio). */}
              {categoryTree(categories.data).map((p) => [
                <option key={p.id} value={String(p.id)}>
                  {p.children.length ? `${p.name} (todas)` : p.name}
                </option>,
                ...p.children.map((c) => (
                  <option key={c.id} value={String(c.id)}>
                    {'\u00a0\u00a0\u00a0'}
                    {c.name}
                  </option>
                )),
              ])}
            </select>
          </div>
          <div className="field">
            <label htmlFor="p-sup" className="caps">
              Proveedor
            </label>
            <select id="p-sup" className="input" value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
              <option value="">Todos</option>
              {suppliers.data?.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.businessName}
                  {s.active ? '' : ' (inactivo)'}
                </option>
              ))}
            </select>
          </div>
          <fieldset className="field catalog-status">
            <legend className="caps">Estado</legend>
            <div className="segmented">
              {[
                ['true', 'Activos'],
                ['false', 'Dados de baja'],
                ['all', 'Todos'],
              ].map(([value, label]) => (
                <label key={value}>
                  <input type="radio" name="p-active" value={value} checked={active === value} onChange={() => setActive(value)} />
                  {label}
                </label>
              ))}
            </div>
          </fieldset>
        </div>

        {list.loading && <Skeleton lines={6} />}
        {list.error && <ErrorNote error={list.error} onRetry={list.reload} />}
        {list.data && list.data.content.length === 0 && (
          <EmptyNote>
            {q
              ? `Ningún producto coincide con “${q}”.`
              : supplierId
                ? 'Este proveedor no tiene productos asociados con estos filtros.'
                : 'No hay productos con estos filtros.'}
          </EmptyNote>
        )}
        {list.data && list.data.content.length > 0 && (
          <>
            <table className="ledger catalog-table">
              <thead>
                <tr className="caps">
                  <th>Producto</th>
                  <th>Código de barras</th>
                  <th>Categoría</th>
                  <th>Proveedor</th>
                  <th className="num">Precio base</th>
                  <th>Unidad</th>
                  <th>
                    <span className="sr-only">Acciones</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {list.data.content.map((p) => (
                  <tr key={p.id} className={p.active ? '' : 'is-inactive'}>
                    <td>
                      <button type="button" className="row-link" onClick={() => setViewing(p)}>
                        <span className="cell-title">{p.name}</span>
                        <span className="cell-code">{p.sku}</span>
                      </button>
                    </td>
                    <td className="mono-ish">{p.barcode}</td>
                    <td>{categoryPath(categories.data, p)}</td>
                    <td>
                      <SupplierCell info={supplierInfo(suppliers.data, p.supplierId)} />
                    </td>
                    <td className="num carbon">{formatCOP(p.basePrice)}</td>
                    <td>{UNITS[p.unit] || p.unit}</td>
                    <td className="row-actions">
                      {!p.active && <Stamp label="Dado de baja" tone="mute" size="sm" animate={false} />}
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setViewing(p)}>
                        Ver
                      </button>
                      {isAdmin && (
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(p)}>
                          <Icon name="edit" size={16} /> Editar
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Pager page={page} pages={pages} total={total} onPage={setPage} noun="productos" />
          </>
        )}
      </Coupon>

      <ProductDetail
        product={viewing}
        suppliers={suppliers.data}
        categories={categories.data}
        isAdmin={isAdmin}
        onClose={() => setViewing(null)}
        onEdit={(p) => {
          setViewing(null);
          setEditing(p);
        }}
        onRetire={(p) => {
          setViewing(null);
          setRetiring(p);
        }}
        onReactivated={() => {
          setViewing(null);
          list.reload();
        }}
      />

      {isAdmin && (
        <ProductForm
          product={editing}
          categories={categories}
          suppliers={suppliers.data}
          onClose={() => setEditing(null)}
          onSaved={(message) => {
            notify(message);
            setEditing(null);
            list.reload();
          }}
        />
      )}

      {isAdmin && (
        <CategoriesDialog
          open={managingCategories}
          categories={categories}
          onClose={() => setManagingCategories(false)}
          onChanged={() => {
            categories.reload();
            list.reload();
          }}
        />
      )}

      <ConfirmDialog
        open={Boolean(retiring)}
        title="Dar de baja el producto"
        message={retiring && `${retiring.name} (${retiring.sku}) dejará de aparecer en el catálogo activo. Su historial y su stock se conservan, y se puede reactivar.`}
        confirmLabel="Dar de baja"
        busy={busy}
        onConfirm={retire}
        onClose={() => setRetiring(null)}
      />
    </div>
  );
}

// "Computadores › Portátiles": la ruta completa de la categoría del producto.
function categoryPath(categories, p) {
  const c = categories?.find((x) => x.id === p.categoryId);
  if (!c) return p.categoryName || '—';
  return c.parentName ? `${c.parentName} › ${c.name}` : c.name;
}

function SupplierCell({ info }) {
  if (!info) return <span className="mute">Sin proveedor</span>;
  return (
    <span className={info.active ? '' : 'mute'}>
      {info.name}
      {!info.active && ' (inactivo)'}
    </span>
  );
}

export function Pager({ page, pages, total, onPage, noun }) {
  if (pages <= 1) return <p className="pager-total mute">{formatNumber(total)} {noun}</p>;
  return (
    <nav className="pager" aria-label="Páginas">
      <span className="mute">
        Página {page + 1} de {pages} · {formatNumber(total)} {noun}
      </span>
      <div>
        <button type="button" className="btn btn-ghost btn-sm" disabled={page === 0} onClick={() => onPage(page - 1)}>
          Anterior
        </button>
        <button type="button" className="btn btn-ghost btn-sm" disabled={page >= pages - 1} onClick={() => onPage(page + 1)}>
          Siguiente
        </button>
      </div>
    </nav>
  );
}

// Detalle: especificaciones (GET /products/{id}) + saldo en las dos bodegas (GET /stock/{id}).
function ProductDetail({ product, suppliers, categories, isAdmin, onClose, onEdit, onRetire, onReactivated }) {
  const notify = useToast();
  const detail = useApi(() => (product ? api.get(`/products/${product.id}`) : Promise.resolve(null)), [product?.id]);
  const stock = useApi(() => (product ? api.get(`/stock/${product.id}`) : Promise.resolve(null)), [product?.id]);
  const p = detail.data || product;

  async function reactivate() {
    try {
      const { id, createdAt, updatedAt, categoryName, ...rest } = detail.data; // eslint-disable-line no-unused-vars
      await api.put(`/products/${id}`, { ...rest, active: true });
      notify(`${detail.data.name} está activo de nuevo.`);
      onReactivated();
    } catch (err) {
      notify(apiProblems(err)[0], 'void');
    }
  }

  return (
    <Dialog
      open={Boolean(product)}
      title="Detalle del producto"
      wide
      onClose={onClose}
      footer={
        isAdmin &&
        detail.data && (
          <>
            {detail.data.active ? (
              <button type="button" className="btn btn-ghost btn-danger-ghost" onClick={() => onRetire(detail.data)}>
                Dar de baja
              </button>
            ) : (
              <button type="button" className="btn btn-ghost" onClick={reactivate}>
                <Icon name="refresh" size={16} /> Reactivar
              </button>
            )}
            <button type="button" className="btn" onClick={() => onEdit(detail.data)}>
              <Icon name="edit" size={16} /> Editar
            </button>
          </>
        )
      }
    >
      {p && (
        <div className="detail">
          <div className="detail-head">
            <div>
              <h2>{p.name}</h2>
              <span className="cell-code">
                {p.sku} · {p.barcode}
              </span>
            </div>
            {!p.active && <Stamp label="Dado de baja" tone="mute" />}
          </div>
          {p.description && <p className="mute">{p.description}</p>}

          <dl className="facts">
            <div>
              <dt className="caps">Categoría</dt>
              <dd>{categoryPath(categories, p)}</dd>
            </div>
            <div>
              <dt className="caps">Proveedor</dt>
              <dd>
                <SupplierCell info={supplierInfo(suppliers, p.supplierId)} />
              </dd>
            </div>
            <div>
              <dt className="caps">Precio base</dt>
              <dd className="carbon">{formatCOP(p.basePrice)}</dd>
            </div>
            <div>
              <dt className="caps">Unidad</dt>
              <dd>{UNITS[p.unit] || p.unit}</dd>
            </div>
            <div>
              <dt className="caps">Actualizado</dt>
              <dd>{formatDate(p.updatedAt || p.createdAt)}</dd>
            </div>
          </dl>

          <section>
            <h3 className="caps detail-sub">Stock por bodega</h3>
            {stock.loading && <Skeleton lines={1} />}
            {stock.error && <ErrorNote error={stock.error} onRetry={stock.reload} />}
            {stock.data && (
              <div className="detail-stock">
                {stock.data.warehouses.map((w) => (
                  <div key={w.warehouseId}>
                    <span className="caps mute">
                      {w.warehouseCode} · {w.city}
                    </span>
                    <strong className={w.status === 'OUT_OF_STOCK' ? 'is-void' : 'carbon'}>{formatNumber(w.quantity)}</strong>
                    {w.status && <Stamp status={w.status} size="sm" animate={false} />}
                  </div>
                ))}
              </div>
            )}
          </section>

          <section>
            <h3 className="caps detail-sub">Especificaciones</h3>
            {detail.loading && <Skeleton lines={3} />}
            {detail.error && <ErrorNote error={detail.error} onRetry={detail.reload} />}
            {detail.data && (detail.data.specs?.length ? (
              <dl className="specs">
                {detail.data.specs.map((s) => (
                  <div key={s.key}>
                    <dt>{s.key}</dt>
                    <dd>{s.value}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="mute">Sin especificaciones registradas.</p>
            ))}
          </section>
        </div>
      )}
    </Dialog>
  );
}

const EMPTY_FORM = { sku: '', barcode: '', name: '', description: '', categoryId: '', supplierId: '', basePrice: '', unit: 'UND', specs: [] };

function ProductForm({ product, categories, suppliers, onClose, onSaved }) {
  const isNew = product === 'new';
  const [form, setForm] = useState(EMPTY_FORM);
  const [loadedFor, setLoadedFor] = useState(null);
  const [problems, setProblems] = useState([]);
  const [busy, setBusy] = useState(false);
  const [newCategory, setNewCategory] = useState(null); // null | texto

  // Al abrir: formulario vacío o, al editar, el detalle completo (con especificaciones).
  const key = isNew ? 'new' : product?.id;
  useEffect(() => {
    if (!product || loadedFor === key) return;
    setLoadedFor(key);
    setProblems([]);
    setNewCategory(null);
    if (isNew) {
      setForm(EMPTY_FORM);
      return;
    }
    api.get(`/products/${product.id}`).then((p) =>
      setForm({
        sku: p.sku,
        barcode: p.barcode,
        name: p.name,
        description: p.description || '',
        categoryId: String(p.categoryId),
        supplierId: p.supplierId || '',
        basePrice: String(p.basePrice),
        unit: p.unit,
        specs: p.specs || [],
        active: p.active,
      }),
    );
  }, [product, key, isNew, loadedFor]);
  useEffect(() => {
    if (!product) setLoadedFor(null);
  }, [product]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const setSpec = (i, k, v) => setForm((f) => ({ ...f, specs: f.specs.map((s, j) => (j === i ? { ...s, [k]: v } : s)) }));

  async function createCategory() {
    const name = (newCategory || '').trim();
    if (name.length < 2) return setProblems(['El nombre de la categoría debe tener al menos 2 caracteres.']);
    try {
      const created = await api.post('/categories', { name });
      categories.reload();
      setForm((f) => ({ ...f, categoryId: String(created.id) }));
      setNewCategory(null);
      setProblems([]);
    } catch (err) {
      setProblems(apiProblems(err));
    }
  }

  async function save(e) {
    e.preventDefault();
    const sku = form.sku.trim().toUpperCase();
    const found = [];
    if (!SKU_RE.test(sku)) found.push('SKU: 2 a 40 caracteres, solo letras, números y guiones.');
    if (!BARCODE_RE.test(form.barcode.trim())) found.push('Código de barras: entre 8 y 14 dígitos (EAN-8, EAN-13 o GTIN-14).');
    if (!form.name.trim()) found.push('Escribe el nombre del producto.');
    if (!form.categoryId) found.push('Elige una categoría.');
    if (form.basePrice === '' || Number(form.basePrice) < 0) found.push('El precio base debe ser 0 o mayor.');
    const specs = form.specs.filter((s) => s.key.trim() || s.value.trim());
    if (specs.some((s) => !s.key.trim() || !s.value.trim())) found.push('Cada especificación necesita nombre y valor.');
    if (found.length) return setProblems(found);

    const body = {
      sku,
      barcode: form.barcode.trim(),
      name: form.name.trim(),
      description: form.description.trim() || undefined,
      categoryId: Number(form.categoryId),
      supplierId: form.supplierId || null, // null = sin proveedor
      basePrice: Number(form.basePrice),
      unit: form.unit,
      specs: specs.map((s) => ({ key: s.key.trim(), value: s.value.trim() })),
    };
    if (!isNew) body.active = form.active;

    setBusy(true);
    setProblems([]);
    try {
      if (isNew) await api.post('/products', body);
      else await api.put(`/products/${product.id}`, body);
      onSaved(isNew ? `Producto ${body.name} creado.` : `Cambios de ${body.name} guardados.`);
    } catch (err) {
      setProblems(apiProblems(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={Boolean(product)}
      title={isNew ? 'Nuevo producto' : 'Editar producto'}
      wide
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
            Cancelar
          </button>
          <button type="submit" form="product-form" className="btn" disabled={busy}>
            {busy && <span className="spinner" aria-hidden="true" />}
            {isNew ? 'Crear producto' : 'Guardar cambios'}
          </button>
        </>
      }
    >
      <form id="product-form" className="entity-form" onSubmit={save} noValidate>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="pf-sku" className="caps">
              SKU
            </label>
            <input id="pf-sku" className="input upper" value={form.sku} onChange={set('sku')} placeholder="LAP-LEN-T14" maxLength={40} />
          </div>
          <div className="field">
            <label htmlFor="pf-bar" className="caps">
              Código de barras
            </label>
            <input id="pf-bar" className="input" inputMode="numeric" value={form.barcode} onChange={set('barcode')} placeholder="7701234567890" maxLength={14} />
          </div>
        </div>
        <div className="field">
          <label htmlFor="pf-name" className="caps">
            Nombre
          </label>
          <input id="pf-name" className="input" value={form.name} onChange={set('name')} maxLength={150} />
        </div>
        <div className="field">
          <label htmlFor="pf-desc" className="caps">
            Descripción <span className="mute">(opcional)</span>
          </label>
          <textarea id="pf-desc" className="input textarea" rows={2} value={form.description} onChange={set('description')} maxLength={500} />
        </div>

        <div className="field">
          <label htmlFor="pf-sup" className="caps">
            Proveedor principal <span className="mute">(opcional)</span>
          </label>
          <select id="pf-sup" className="input" value={form.supplierId} onChange={set('supplierId')}>
            <option value="">Sin proveedor</option>
            {/* Solo proveedores activos; si el actual está dado de baja se muestra para no perderlo. */}
            {suppliers
              ?.filter((s) => s.active || s.id === form.supplierId)
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {s.businessName}
                  {s.active ? '' : ' (inactivo)'}
                </option>
              ))}
          </select>
          <p className="hint">A quién se le compra normalmente. Ayuda a filtrar el catálogo y a armar órdenes de compra.</p>
        </div>

        <div className="form-grid form-grid-3">
          <div className="field">
            <label htmlFor="pf-cat" className="caps">
              Categoría
            </label>
            {newCategory === null ? (
              <select
                id="pf-cat"
                className="input"
                value={form.categoryId}
                onChange={(e) => (e.target.value === '__new' ? setNewCategory('') : set('categoryId')(e))}
              >
                <option value="">Elige una</option>
                {/* El producto va en una subcategoría: las principales con hijas son solo grupos. */}
                {categoryTree(categories.data).map((p) =>
                  p.children.length ? (
                    <optgroup key={p.id} label={p.name}>
                      {p.children.map((c) => (
                        <option key={c.id} value={String(c.id)}>
                          {c.name}
                        </option>
                      ))}
                    </optgroup>
                  ) : (
                    <option key={p.id} value={String(p.id)}>
                      {p.name}
                    </option>
                  ),
                )}
                <option value="__new">+ Nueva categoría…</option>
              </select>
            ) : (
              <div className="inline-create">
                <input id="pf-cat" className="input" autoFocus placeholder="Nombre de la categoría" value={newCategory} onChange={(e) => setNewCategory(e.target.value)} maxLength={80} />
                <button type="button" className="btn btn-sm" onClick={createCategory}>
                  Crear
                </button>
                <button type="button" className="icon-btn" aria-label="Cancelar nueva categoría" onClick={() => setNewCategory(null)}>
                  <Icon name="close" size={16} />
                </button>
              </div>
            )}
          </div>
          <div className="field">
            <label htmlFor="pf-price" className="caps">
              Precio base (COP)
            </label>
            <input id="pf-price" className="input" type="number" min="0" step="1" inputMode="decimal" value={form.basePrice} onChange={set('basePrice')} />
          </div>
          <div className="field">
            <label htmlFor="pf-unit" className="caps">
              Unidad
            </label>
            <select id="pf-unit" className="input" value={form.unit} onChange={set('unit')}>
              <option value="UND">Unidad</option>
              <option value="CAJA">Caja</option>
            </select>
          </div>
        </div>

        <fieldset className="field repeat-field">
          <legend className="caps">Especificaciones</legend>
          {form.specs.map((s, i) => (
            <div className="repeat-row" key={i}>
              <input className="input" aria-label={`Nombre de la especificación ${i + 1}`} placeholder="RAM" value={s.key} maxLength={60} onChange={(e) => setSpec(i, 'key', e.target.value)} />
              <input className="input" aria-label={`Valor de la especificación ${i + 1}`} placeholder="16 GB" value={s.value} maxLength={200} onChange={(e) => setSpec(i, 'value', e.target.value)} />
              <button type="button" className="icon-btn" aria-label={`Quitar especificación ${i + 1}`} onClick={() => setForm((f) => ({ ...f, specs: f.specs.filter((_, j) => j !== i) }))}>
                <Icon name="close" size={16} />
              </button>
            </div>
          ))}
          {form.specs.length < 30 && (
            <button type="button" className="link-btn add-row" onClick={() => setForm((f) => ({ ...f, specs: [...f.specs, { key: '', value: '' }] }))}>
              <Icon name="plus" size={16} /> Agregar especificación
            </button>
          )}
        </fieldset>

        {problems.length > 0 && (
          <ul className="form-problems" role="alert">
            {problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        )}
      </form>
    </Dialog>
  );
}
