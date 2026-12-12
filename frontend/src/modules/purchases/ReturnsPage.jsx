import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/client.js';
import { useAuth } from '../../auth/AuthContext.jsx';
import { ROLES } from '../../auth/permissions.js';
import useApi from '../../hooks/useApi.js';
import Coupon from '../../components/Coupon.jsx';
import Stamp from '../../components/Stamp.jsx';
import Icon from '../../components/Icon.jsx';
import Dialog from '../../components/Dialog.jsx';
import PageHeader from '../../components/PageHeader.jsx';
import ProductPicker from '../../components/ProductPicker.jsx';
import { useToast } from '../../components/Toast.jsx';
import { EmptyNote, ErrorNote, Skeleton } from '../../components/states.jsx';
import { formatDateTime, formatNumber } from '../../lib/format.js';
import { loadByIds, loadWarehouses, warehouseLabel } from '../../lib/inventory.js';
import { apiProblems } from '../../lib/validation.js';
import { Pager } from '../catalog/ProductsPage.jsx';
import '../catalog/catalog.css';
import './purchases.css';

const PAGE_SIZE = 15;
const ORIGIN = { CLIENT: 'Cliente', SUPPLIER: 'Proveedor' };
const DISPOSITION = { RESTOCK: 'Reingreso', DAMAGED: 'Avería' };

// Una devolución SIEMPRE es mercancía que entra (o vuelve) a una bodega de StockFlow;
// el origen dice de quién viene. Enviar algo al proveedor es una Salida en Movimientos.
const ORIGIN_FORM = { CLIENT: 'Cliente nos devuelve', SUPPLIER: 'Proveedor nos devuelve (garantía)' };
const ORIGIN_HELP = {
  CLIENT: 'Mercancía que un cliente devuelve: una venta devuelta o una garantía del cliente. Antes de registrarla, verifica la factura y la vigencia de la garantía.',
  SUPPLIER: 'Mercancía que el proveedor te envía de vuelta después de una garantía: el equipo reparado o uno de reemplazo.',
};
const REASON_EXAMPLE = {
  CLIENT: 'Factura FV-2026-0815: monitor con falla de encendido, va a garantía GARANTIA-DELL-0012',
  SUPPLIER: 'Dell envía monitor reparado (garantía GARANTIA-DELL-0012)',
};

// RF11: devoluciones (ms-returns-audit). Los ítems de reingreso vuelven al stock por
// RabbitMQ (return.processed); los de avería son baja y no suman inventario.
export default function ReturnsPage() {
  const { role } = useAuth();
  const canCreate = [ROLES.ADMIN, ROLES.WAREHOUSE_OPERATOR].includes(role);
  const notify = useToast();
  const [origin, setOrigin] = useState('');
  const [page, setPage] = useState(0);
  const [creating, setCreating] = useState(false);
  const warehouses = useApi(loadWarehouses);
  const list = useApi(async () => {
    const res = await api.get('/audit/returns', { origin: origin || undefined, page, size: PAGE_SIZE });
    const products = await loadByIds('/products', (res?.content || []).flatMap((r) => (r.items || []).map((i) => i.productId)));
    return { ...res, products };
  }, [origin, page]);
  useEffect(() => setPage(0), [origin]);

  const total = list.data?.totalElements ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="purchases-page">
      <PageHeader
        title="Devoluciones"
        description="Mercancía que vuelve a las bodegas, de clientes o de proveedores por garantía: reingresa al inventario o queda como avería."
        actions={
          canCreate && (
            <button type="button" className="btn" onClick={() => setCreating(true)}>
              <Icon name="returns" size={18} /> Registrar devolución
            </button>
          )
        }
      />

      <Coupon tab={`Devoluciones${list.data ? ` · ${formatNumber(total)}` : ''}`}>
        <fieldset className="field order-status returns-filter">
          <legend className="caps">Origen</legend>
          <div className="segmented">
            {[['', 'Todas'], ...Object.entries(ORIGIN)].map(([value, label]) => (
              <label key={value || 'all'}>
                <input type="radio" name="r-origin" value={value} checked={origin === value} onChange={() => setOrigin(value)} />
                {label}
              </label>
            ))}
          </div>
        </fieldset>

        {list.loading && <Skeleton lines={5} />}
        {list.error && <ErrorNote error={list.error} onRetry={list.reload} />}
        {list.data && list.data.content.length === 0 && <EmptyNote>{origin ? 'No hay devoluciones de ese origen.' : 'Todavía no hay devoluciones registradas.'}</EmptyNote>}
        {list.data && list.data.content.length > 0 && (
          <>
            <ul className="return-list">
              {list.data.content.map((r) => {
                const restock = r.items.filter((i) => i.disposition === 'RESTOCK').reduce((s, i) => s + i.quantity, 0);
                const damaged = r.items.filter((i) => i.disposition === 'DAMAGED').reduce((s, i) => s + i.quantity, 0);
                return (
                  <li key={r.id}>
                    <Coupon
                      as="article"
                      tab={`${r.returnNumber} · ${ORIGIN[r.origin]}`}
                      className="return-card"
                      stub={
                        <div className="return-stub">
                          {restock > 0 && <Stamp label={`+${restock} reingreso`} tone="ok" size="sm" animate={false} />}
                          {damaged > 0 && <Stamp label={`${damaged} avería`} tone="void" size="sm" animate={false} />}
                        </div>
                      }
                      stubWidth="150px"
                    >
                      <p className="return-reason">{r.reason}</p>
                      <ul className="return-items">
                        {r.items.map((it) => (
                          <li key={it.id}>
                            <span className="carbon">{formatNumber(it.quantity)}</span>
                            <span>{list.data.products[it.productId]?.name || 'Producto'}</span>
                            <span className="mute">
                              {warehouseLabel(warehouses.data, it.warehouseId)} · {DISPOSITION[it.disposition]}
                            </span>
                          </li>
                        ))}
                      </ul>
                      <p className="mute order-line">Registrada el {formatDateTime(r.createdAt)}</p>
                    </Coupon>
                  </li>
                );
              })}
            </ul>
            <Pager page={page} pages={pages} total={total} onPage={setPage} noun="devoluciones" />
          </>
        )}
      </Coupon>

      {canCreate && (
        <ReturnForm
          open={creating}
          warehouses={warehouses.data || []}
          onClose={() => setCreating(false)}
          onCreated={(r, restock) => {
            setCreating(false);
            notify(
              restock > 0
                ? `Devolución ${r.returnNumber} registrada: ${restock} und vuelven al stock en unos segundos.`
                : `Devolución ${r.returnNumber} registrada como baja por avería.`,
            );
            if (origin) setOrigin('');
            list.reload();
          }}
        />
      )}
    </div>
  );
}

function ReturnForm({ open, warehouses, onClose, onCreated }) {
  const [origin, setOrigin] = useState('CLIENT');
  const [reason, setReason] = useState('');
  const [items, setItems] = useState([]);
  const [problems, setProblems] = useState([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setOrigin('CLIENT');
      setReason('');
      setItems([]);
      setProblems([]);
    }
  }, [open]);

  const addProduct = (p) => p && setItems((list) => [...list, { product: p, quantity: '1', warehouseId: warehouses[0] ? String(warehouses[0].id) : '', disposition: 'RESTOCK' }]);
  const setItem = (i, k, v) => setItems((list) => list.map((it, j) => (j === i ? { ...it, [k]: v } : it)));

  // Resumen: unidades que vuelven a cada bodega y unidades dadas de baja.
  const back = {};
  let damaged = 0;
  items.forEach((it) => {
    const q = Number(it.quantity) || 0;
    if (it.disposition === 'RESTOCK') back[it.warehouseId] = (back[it.warehouseId] || 0) + q;
    else damaged += q;
  });
  const restockTotal = Object.values(back).reduce((a, b) => a + b, 0);

  async function save(e) {
    e.preventDefault();
    const found = [];
    if (reason.trim().length < 3) found.push('Escribe el motivo (mínimo 3 caracteres).');
    if (!items.length) found.push('Agrega al menos un producto.');
    items.forEach((it) => {
      const q = Number(it.quantity);
      if (!Number.isInteger(q) || q < 1) found.push(`${it.product.name}: la cantidad debe ser un entero de 1 en adelante.`);
      if (!it.warehouseId) found.push(`${it.product.name}: elige la bodega.`);
    });
    if (found.length) return setProblems(found);

    setBusy(true);
    setProblems([]);
    try {
      const created = await api.post('/audit/returns', {
        origin,
        reason: reason.trim(),
        items: items.map((it) => ({ productId: it.product.id, quantity: Number(it.quantity), disposition: it.disposition, warehouseId: Number(it.warehouseId) })),
      });
      onCreated(created, restockTotal);
    } catch (err) {
      setProblems(err.status === 503 ? ['No se pudo validar los productos: el servicio de catálogo no está disponible. Intenta de nuevo en un momento.'] : apiProblems(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      title="Registrar devolución"
      onClose={onClose}
      wide
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
            Cancelar
          </button>
          <button type="submit" form="return-form" className="btn" disabled={busy}>
            {busy && <span className="spinner" aria-hidden="true" />}
            Registrar devolución
          </button>
        </>
      }
    >
      <form id="return-form" className="entity-form" onSubmit={save} noValidate>
        <fieldset className="field order-status">
          <legend className="caps">Origen</legend>
          <div className="segmented">
            {Object.entries(ORIGIN_FORM).map(([value, label]) => (
              <label key={value}>
                <input type="radio" name="rf-origin" value={value} checked={origin === value} onChange={() => setOrigin(value)} />
                {label}
              </label>
            ))}
          </div>
          <p className="hint origin-help">
            {ORIGIN_HELP[origin]}
            {origin === 'SUPPLIER' && (
              <>
                {' '}
                Para <strong>enviarle</strong> un producto al proveedor, registra una{' '}
                <Link to="/movimientos" onClick={onClose}>
                  Salida en Movimientos
                </Link>
                .
              </>
            )}
          </p>
        </fieldset>
        <div className="field">
          <label htmlFor="rf-reason" className="caps">
            Motivo
          </label>
          <textarea id="rf-reason" className="input textarea" rows={2} maxLength={300} placeholder={REASON_EXAMPLE[origin]} value={reason} onChange={(e) => setReason(e.target.value)} />
        </div>

        <ProductPicker label="Agregar producto" value={null} onChange={addProduct} />

        {items.length > 0 && (
          <div className="return-rows">
            {items.map((it, i) => (
              <div className="return-row" key={`${it.product.id}-${i}`}>
                <div className="return-row-product">
                  <span className="cell-title">{it.product.name}</span>
                  <span className="cell-code">{it.product.sku}</span>
                </div>
                <input className="input input-num" type="number" min="1" step="1" inputMode="numeric" aria-label={`Cantidad de ${it.product.name}`} value={it.quantity} onChange={(e) => setItem(i, 'quantity', e.target.value)} />
                <select className="input" aria-label={`Bodega de ${it.product.name}`} value={it.warehouseId} onChange={(e) => setItem(i, 'warehouseId', e.target.value)}>
                  {warehouses.map((w) => (
                    <option key={w.id} value={String(w.id)}>
                      {w.code} · {w.city}
                    </option>
                  ))}
                </select>
                <div className="segmented segmented-compact" role="radiogroup" aria-label={`Destino de ${it.product.name}`}>
                  {Object.entries(DISPOSITION).map(([value, label]) => (
                    <label key={value} className={value === 'DAMAGED' ? 'seg-damaged' : ''}>
                      <input type="radio" name={`rf-disp-${i}`} value={value} checked={it.disposition === value} onChange={() => setItem(i, 'disposition', value)} />
                      {label}
                    </label>
                  ))}
                </div>
                <button type="button" className="icon-btn" aria-label={`Quitar ${it.product.name}`} onClick={() => setItems((list) => list.filter((_, j) => j !== i))}>
                  <Icon name="close" size={16} />
                </button>
              </div>
            ))}
          </div>
        )}
        {items.length === 0 && <EmptyNote>Busca los productos devueltos. Por cada uno eliges la bodega que lo recibe y si reingresa al inventario o es avería.</EmptyNote>}

        <ul className="return-rules hint">
          <li>
            <strong>Reingreso:</strong> llega en buen estado y se puede vender de nuevo; suma al stock de la bodega.
          </li>
          <li>
            <strong>Avería:</strong> llega dañado; queda registrado en el historial y no suma al stock.
          </li>
          <li>
            Las devoluciones se reciben en <strong>cualquiera de las dos bodegas</strong>: la mercancía queda en la bodega que la recibe.
          </li>
          <li>
            <strong>Garantías con proveedor:</strong> usa un mismo código, por ejemplo <code>GARANTIA-DELL-0012</code>, en la
            devolución del cliente, en la salida hacia el proveedor y en la devolución del proveedor. Así el caso completo
            se rastrea en el Kardex.
          </li>
        </ul>

        {items.length > 0 && (
          <div className="return-summary" aria-live="polite">
            {Object.entries(back).map(([wid, q]) => (
              <span key={wid}>
                <strong className="carbon">+{formatNumber(q)}</strong> vuelven a {warehouseLabel(warehouses, Number(wid))}
              </span>
            ))}
            {damaged > 0 && (
              <span>
                <strong className="is-void">{formatNumber(damaged)}</strong> se dan de baja por avería
              </span>
            )}
          </div>
        )}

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
