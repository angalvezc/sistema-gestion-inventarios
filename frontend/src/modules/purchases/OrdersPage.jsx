import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/client.js';
import { useAuth } from '../../auth/AuthContext.jsx';
import { canAccess, ROLES } from '../../auth/permissions.js';
import useApi from '../../hooks/useApi.js';
import Coupon from '../../components/Coupon.jsx';
import Stamp from '../../components/Stamp.jsx';
import Icon from '../../components/Icon.jsx';
import Dialog, { ConfirmDialog } from '../../components/Dialog.jsx';
import PageHeader from '../../components/PageHeader.jsx';
import ProductPicker from '../../components/ProductPicker.jsx';
import { useToast } from '../../components/Toast.jsx';
import { EmptyNote, ErrorNote, Skeleton } from '../../components/states.jsx';
import { formatCOP, formatDate, formatDateTime, formatNumber } from '../../lib/format.js';
import { loadAllPages, loadByIds, loadWarehouses, warehouseLabel } from '../../lib/inventory.js';
import { apiProblems } from '../../lib/validation.js';
import { Pager } from '../catalog/ProductsPage.jsx';
import '../catalog/catalog.css';
import './purchases.css';

const PAGE_SIZE = 12;
const STATUS_LABEL = { DRAFT: 'Borrador', APPROVED: 'Aprobada', RECEIVED: 'Recibida', CANCELLED: 'Anulada' };
const STATUS_NOTE = {
  DRAFT: 'Pendiente de aprobación',
  APPROVED: 'Pendiente de recepción',
  RECEIVED: 'Ingresada a bodega',
  CANCELLED: 'Anulada, conservada en el historial',
};

// Mensaje claro para los errores de ms-purchases.
function orderError(err) {
  if (err.code === 'INVALID_STATE') {
    const from = STATUS_LABEL[err.details?.currentStatus] || err.details?.currentStatus;
    return `La orden ya está ${from ? `en estado "${from}"` : 'en otro estado'}: otra persona pudo cambiarla. Se recargó la orden.`;
  }
  if (err.status === 503) return 'No se pudo validar contra productos o proveedores: el servicio no está disponible. Intenta de nuevo en un momento.';
  return apiProblems(err)[0];
}

// RF09 y RF10: órdenes de compra (ms-purchases). Cada orden es un cupón con su estado sellado.
export default function OrdersPage() {
  const { role } = useAuth();
  const isAdmin = role === ROLES.ADMIN;
  const notify = useToast();
  const [status, setStatus] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [page, setPage] = useState(0);
  const [viewing, setViewing] = useState(null);
  const [creating, setCreating] = useState(false);

  const suppliers = useApi(() => loadAllPages('/suppliers', { active: 'all' }));
  const warehouses = useApi(loadWarehouses);
  const list = useApi(
    () => api.get('/purchases/orders', { status: status || undefined, supplierId: supplierId || undefined, page, size: PAGE_SIZE }),
    [status, supplierId, page],
  );
  useEffect(() => setPage(0), [status, supplierId]);

  const supplierName = (id) => suppliers.data?.find((s) => s.id === id)?.businessName || 'Proveedor';
  const total = list.data?.totalElements ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="purchases-page">
      <PageHeader
        title="Órdenes de compra"
        description="Del borrador a la bodega: cada orden se aprueba, se recibe o se anula, y su estado queda sellado."
        actions={
          isAdmin && (
            <button type="button" className="btn" onClick={() => setCreating(true)}>
              <Icon name="plus" size={18} /> Nueva orden
            </button>
          )
        }
      />

      <div className="order-filters">
        <fieldset className="field order-status">
          <legend className="caps">Estado</legend>
          <div className="segmented">
            {[['', 'Todas'], ...Object.entries(STATUS_LABEL)].map(([value, label]) => (
              <label key={value || 'all'}>
                <input type="radio" name="o-status" value={value} checked={status === value} onChange={() => setStatus(value)} />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="field">
          <label htmlFor="o-sup" className="caps">
            Proveedor
          </label>
          <select id="o-sup" className="input" value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
            <option value="">Todos</option>
            {suppliers.data?.map((s) => (
              <option key={s.id} value={s.id}>
                {s.businessName}
              </option>
            ))}
          </select>
        </div>
      </div>

      {list.loading && (
        <div className="order-grid">
          {[0, 1, 2, 3].map((i) => (
            <Coupon key={i} tab="Orden" stub={<span />}>
              <Skeleton lines={3} />
            </Coupon>
          ))}
        </div>
      )}
      {list.error && (
        <Coupon tab="Órdenes" tone="void">
          <ErrorNote error={list.error} onRetry={list.reload} />
        </Coupon>
      )}
      {list.data && list.data.content.length === 0 && (
        <Coupon tab="Órdenes">
          <EmptyNote>{status || supplierId ? 'No hay órdenes con estos filtros.' : 'Todavía no hay órdenes de compra.'}</EmptyNote>
        </Coupon>
      )}
      {list.data && list.data.content.length > 0 && (
        <>
          <div className="order-grid">
            {list.data.content.map((o) => (
              <Coupon
                as="article"
                key={o.id}
                tab={o.orderNumber}
                tone={o.status === 'CANCELLED' ? 'void' : undefined}
                stub={<Stamp status={o.status} animate={false} />}
                stubWidth="118px"
                className="order-card"
              >
                <button type="button" className="order-open" onClick={() => setViewing(o)}>
                  <span className="cell-title">{supplierName(o.supplierId)}</span>
                  <span className="mute order-line">
                    {STATUS_NOTE[o.status]} · {warehouseLabel(warehouses.data, o.destinationWarehouseId)}
                  </span>
                  <span className="order-total carbon">{formatCOP(o.totalAmount)}</span>
                  <span className="mute order-line">Creada el {formatDate(o.createdAt)}</span>
                </button>
              </Coupon>
            ))}
          </div>
          <Pager page={page} pages={pages} total={total} onPage={setPage} noun="órdenes" />
        </>
      )}

      <OrderDetail
        order={viewing}
        role={role}
        supplierName={supplierName}
        warehouses={warehouses.data}
        onClose={() => setViewing(null)}
        onChanged={(message) => {
          if (message) notify(message);
          list.reload();
        }}
      />

      {isAdmin && (
        <OrderForm
          open={creating}
          suppliers={(suppliers.data || []).filter((s) => s.active)}
          warehouses={warehouses.data || []}
          onClose={() => setCreating(false)}
          onCreated={(order) => {
            setCreating(false);
            notify(`Orden ${order.orderNumber} creada como borrador.`);
            list.reload();
            setViewing(order);
          }}
        />
      )}
    </div>
  );
}

const ACTIONS = {
  approve: { label: 'Aprobar', confirm: 'Aprobar la orden', done: 'aprobada', tone: 'carbon' },
  receive: { label: 'Recibir en bodega', confirm: 'Recibir la orden', done: 'recibida', tone: 'carbon' },
  cancel: { label: 'Anular', confirm: 'Anular la orden', done: 'anulada', tone: 'void' },
};

function OrderDetail({ order, role, supplierName, warehouses, onClose, onChanged }) {
  const [tick, setTick] = useState(0);
  const detail = useApi(async () => {
    if (!order) return null;
    const o = await api.get(`/purchases/orders/${order.id}`);
    const products = await loadByIds('/products', (o.items || []).map((i) => i.productId));
    return { ...o, products };
  }, [order?.id, tick]);
  const [pending, setPending] = useState(null); // acción a confirmar
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const o = detail.data || order;

  useEffect(() => setError(''), [order?.id]);

  const can = (action) => {
    if (!o) return false;
    if (action === 'approve') return o.status === 'DRAFT' && role === ROLES.ADMIN;
    if (action === 'receive') return o.status === 'APPROVED' && [ROLES.ADMIN, ROLES.WAREHOUSE_OPERATOR].includes(role);
    if (action === 'cancel') return ['DRAFT', 'APPROVED'].includes(o.status) && role === ROLES.ADMIN;
    return false;
  };

  async function run() {
    const action = pending;
    setBusy(true);
    setError('');
    try {
      await api.post(`/purchases/orders/${o.id}/${action}`);
      setPending(null);
      setTick((t) => t + 1);
      onChanged(
        action === 'receive'
          ? `Orden ${o.orderNumber} recibida: el stock de ${warehouseLabel(warehouses, o.destinationWarehouseId)} se actualiza en unos segundos.`
          : `Orden ${o.orderNumber} ${ACTIONS[action].done}.`,
      );
    } catch (err) {
      setPending(null);
      setError(orderError(err));
      setTick((t) => t + 1);
      onChanged();
    } finally {
      setBusy(false);
    }
  }

  const confirmText = {
    approve: 'La orden queda lista para recibirse en bodega. Ya no se podrán cambiar sus ítems.',
    receive: `Las cantidades de la orden entran al stock de ${o ? warehouseLabel(warehouses, o.destinationWarehouseId) : 'la bodega'}. Esta acción no se puede deshacer.`,
    cancel: 'La orden queda anulada y se conserva en el historial. No se puede reactivar.',
  };

  return (
    <>
      <Dialog
        open={Boolean(order)}
        title={o ? `Orden ${o.orderNumber}` : 'Orden'}
        onClose={onClose}
        wide
        tone={o?.status === 'CANCELLED' ? 'void' : undefined}
        footer={
          (can('approve') || can('receive') || can('cancel')) && (
            <>
              {can('cancel') && (
                <button type="button" className="btn btn-ghost btn-danger-ghost" onClick={() => setPending('cancel')}>
                  Anular
                </button>
              )}
              {can('approve') && (
                <button type="button" className="btn" onClick={() => setPending('approve')}>
                  <Icon name="check" size={16} /> Aprobar
                </button>
              )}
              {can('receive') && (
                <button type="button" className="btn" onClick={() => setPending('receive')}>
                  <Icon name="stock" size={16} /> Recibir en bodega
                </button>
              )}
            </>
          )
        }
      >
        {o && (
          <div className="detail">
            <div className="detail-head">
              <div>
                <h2>{supplierName(o.supplierId)}</h2>
                <span className="mute">{STATUS_NOTE[o.status]}</span>
              </div>
              <Stamp status={o.status} size="lg" key={o.status} />
            </div>

            {error && (
              <p className="field-error form-error" role="alert">
                {error}
              </p>
            )}

            <dl className="facts">
              <div>
                <dt className="caps">Bodega destino</dt>
                <dd>{warehouseLabel(warehouses, o.destinationWarehouseId)}</dd>
              </div>
              <div>
                <dt className="caps">Total</dt>
                <dd className="carbon">{formatCOP(o.totalAmount)}</dd>
              </div>
              <div>
                <dt className="caps">Creada</dt>
                <dd>{formatDate(o.createdAt)}</dd>
              </div>
              <div>
                <dt className="caps">Recibida</dt>
                <dd>{o.receivedAt ? formatDate(o.receivedAt) : '—'}</dd>
              </div>
            </dl>

            <section>
              <h3 className="caps detail-sub">Ítems</h3>
              {detail.loading && <Skeleton lines={3} />}
              {detail.error && <ErrorNote error={detail.error} onRetry={detail.reload} />}
              {detail.data && (
                <table className="ledger">
                  <thead>
                    <tr className="caps">
                      <th>Producto</th>
                      <th className="num">Cantidad</th>
                      <th className="num">Costo unitario</th>
                      <th className="num">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.data.items.map((it) => (
                      <tr key={it.id}>
                        <td>
                          <span className="cell-title">{detail.data.products[it.productId]?.name || 'Producto'}</span>
                          <span className="cell-code">{it.sku}</span>
                        </td>
                        <td className="num carbon">{formatNumber(it.quantity)}</td>
                        <td className="num">{formatCOP(it.unitCost)}</td>
                        <td className="num carbon">{formatCOP(it.subtotal)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>

            {detail.data?.history?.length > 0 && (
              <section>
                <h3 className="caps detail-sub">Historial</h3>
                <ol className="timeline">
                  {detail.data.history.map((h, i) => (
                    <li key={i} className={`timeline-${h.toStatus}`}>
                      <span className="timeline-dot" aria-hidden="true" />
                      <span className="cell-title">{h.fromStatus ? `${STATUS_LABEL[h.fromStatus]} → ${STATUS_LABEL[h.toStatus]}` : `Creada como ${STATUS_LABEL[h.toStatus].toLowerCase()}`}</span>
                      <span className="mute">{formatDateTime(h.changedAt)}</span>
                    </li>
                  ))}
                </ol>
              </section>
            )}

            {o.status === 'RECEIVED' && canAccess(role, 'stock') && (
              <Link className="text-link caps" to="/stock">
                Ver el stock actualizado <Icon name="arrow" size={14} />
              </Link>
            )}
          </div>
        )}
      </Dialog>

      <ConfirmDialog
        open={Boolean(pending)}
        title={pending ? ACTIONS[pending].confirm : ''}
        message={pending ? confirmText[pending] : ''}
        confirmLabel={pending ? ACTIONS[pending].label : ''}
        tone={pending ? ACTIONS[pending].tone : undefined}
        busy={busy}
        onConfirm={run}
        onClose={() => setPending(null)}
      />
    </>
  );
}

function OrderForm({ open, suppliers, warehouses, onClose, onCreated }) {
  const [supplierId, setSupplierId] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [items, setItems] = useState([]);
  const [problems, setProblems] = useState([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setSupplierId('');
      setWarehouseId('');
      setItems([]);
      setProblems([]);
    }
  }, [open]);

  function addProduct(p) {
    if (!p) return;
    if (items.some((i) => i.product.id === p.id)) {
      setProblems([`${p.name} ya está en la orden: ajusta su cantidad.`]);
      return;
    }
    setProblems([]);
    setItems((list) => [...list, { product: p, quantity: '1', unitCost: String(p.basePrice ?? '') }]);
  }
  const setItem = (i, k, v) => setItems((list) => list.map((it, j) => (j === i ? { ...it, [k]: v } : it)));
  // Entrega 4: productos cuyo proveedor principal es el elegido, para agregarlos con un
  // clic. Es una sugerencia: la orden puede llevar productos de cualquier proveedor.
  const suggested = useApi(
    () => (supplierId ? api.get('/products', { supplierId, size: 100 }) : Promise.resolve(null)),
    [supplierId],
  );
  const pending = (suggested.data?.content || []).filter((p) => !items.some((it) => it.product.id === p.id));
  const total = items.reduce((sum, it) => sum + (Number(it.quantity) || 0) * (Number(it.unitCost) || 0), 0);

  async function save(e) {
    e.preventDefault();
    const found = [];
    if (!supplierId) found.push('Elige el proveedor.');
    if (!warehouseId) found.push('Elige la bodega destino.');
    if (!items.length) found.push('Agrega al menos un producto.');
    items.forEach((it) => {
      const q = Number(it.quantity);
      if (!Number.isInteger(q) || q < 1) found.push(`${it.product.name}: la cantidad debe ser un entero de 1 en adelante.`);
      if (it.unitCost === '' || Number(it.unitCost) < 0) found.push(`${it.product.name}: el costo unitario debe ser 0 o mayor.`);
    });
    if (found.length) return setProblems(found);

    setBusy(true);
    setProblems([]);
    try {
      const order = await api.post('/purchases/orders', {
        supplierId,
        destinationWarehouseId: Number(warehouseId),
        items: items.map((it) => ({ productId: it.product.id, quantity: Number(it.quantity), unitCost: Number(it.unitCost) })),
      });
      onCreated(order);
    } catch (err) {
      setProblems(err.status === 503 ? [orderError(err)] : apiProblems(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      title="Nueva orden de compra"
      onClose={onClose}
      wide
      footer={
        <>
          <span className="form-total">
            Total <strong className="carbon">{formatCOP(total)}</strong>
          </span>
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
            Cancelar
          </button>
          <button type="submit" form="order-form" className="btn" disabled={busy}>
            {busy && <span className="spinner" aria-hidden="true" />}
            Crear borrador
          </button>
        </>
      }
    >
      <form id="order-form" className="entity-form" onSubmit={save} noValidate>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="of-sup" className="caps">
              Proveedor
            </label>
            <select id="of-sup" className="input" value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
              <option value="">Elige un proveedor</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.businessName} · entrega {s.leadTimeDays} d
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="of-wh" className="caps">
              Bodega destino
            </label>
            <select id="of-wh" className="input" value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)}>
              <option value="">Elige una bodega</option>
              {warehouses.map((w) => (
                <option key={w.id} value={String(w.id)}>
                  {w.code} · {w.city}
                </option>
              ))}
            </select>
          </div>
        </div>

        {supplierId && suggested.data && (
          <div className="supplier-suggest">
            <span className="caps mute">Productos de este proveedor</span>
            {suggested.data.content.length === 0 ? (
              <p className="hint">Ningún producto lo tiene como proveedor principal; búscalos abajo.</p>
            ) : pending.length === 0 ? (
              <p className="hint">Ya agregaste todos sus productos.</p>
            ) : (
              <div className="supplier-suggest-list">
                {pending.map((p) => (
                  <button key={p.id} type="button" className="btn btn-ghost btn-sm" onClick={() => addProduct(p)}>
                    <Icon name="plus" size={14} /> {p.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        <ProductPicker label="Agregar producto" value={null} onChange={addProduct} />

        {items.length > 0 && (
          <table className="ledger order-items">
            <thead>
              <tr className="caps">
                <th>Producto</th>
                <th className="num">Cantidad</th>
                <th className="num">Costo unitario</th>
                <th className="num">Subtotal</th>
                <th>
                  <span className="sr-only">Quitar</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map((it, i) => (
                <tr key={it.product.id}>
                  <td>
                    <span className="cell-title">{it.product.name}</span>
                    <span className="cell-code">{it.product.sku}</span>
                  </td>
                  <td className="num">
                    <input className="input input-num" type="number" min="1" step="1" inputMode="numeric" aria-label={`Cantidad de ${it.product.name}`} value={it.quantity} onChange={(e) => setItem(i, 'quantity', e.target.value)} />
                  </td>
                  <td className="num">
                    <input className="input input-num input-money" type="number" min="0" step="1" inputMode="decimal" aria-label={`Costo unitario de ${it.product.name}`} value={it.unitCost} onChange={(e) => setItem(i, 'unitCost', e.target.value)} />
                  </td>
                  <td className="num carbon">{formatCOP((Number(it.quantity) || 0) * (Number(it.unitCost) || 0))}</td>
                  <td>
                    <button type="button" className="icon-btn" aria-label={`Quitar ${it.product.name}`} onClick={() => setItems((list) => list.filter((_, j) => j !== i))}>
                      <Icon name="close" size={16} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {items.length === 0 && <EmptyNote>Busca productos arriba para agregarlos a la orden. El costo unitario se llena con el precio base.</EmptyNote>}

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
