import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/client.js';
import { useAuth } from '../../auth/AuthContext.jsx';
import { canAccess, ROLES } from '../../auth/permissions.js';
import useApi from '../../hooks/useApi.js';
import Coupon from '../../components/Coupon.jsx';
import Stamp from '../../components/Stamp.jsx';
import Icon from '../../components/Icon.jsx';
import Dialog from '../../components/Dialog.jsx';
import PageHeader from '../../components/PageHeader.jsx';
import { useToast } from '../../components/Toast.jsx';
import { EmptyNote, ErrorNote, Skeleton } from '../../components/states.jsx';
import { alertStatus, loadAllProducts, loadAllStock, loadWarehouses, stockErrorMessage } from '../../lib/inventory.js';
import { formatNumber } from '../../lib/format.js';
import './stock.css';

const PAGE_SIZE = 20;

// Une catálogo + saldos: una fila por producto con su saldo en cada bodega
// (0 si el producto nunca ha tenido movimientos en esa bodega).
async function loadStockBoard() {
  const [warehouses, stock, products] = await Promise.all([loadWarehouses(), loadAllStock(), loadAllProducts()]);
  const byProduct = new Map();
  products.forEach((p) => byProduct.set(p.id, { product: p, levels: {} }));
  stock.forEach((s) => {
    if (!byProduct.has(s.productId)) byProduct.set(s.productId, { product: null, levels: {} });
    byProduct.get(s.productId).levels[s.warehouseId] = s;
  });
  const rows = [...byProduct.entries()]
    .map(([productId, row]) => {
      const levels = warehouses.map((w) => {
        const s = row.levels[w.id];
        const quantity = s?.quantity ?? 0;
        const minThreshold = s?.minThreshold ?? 0;
        return { warehouse: w, quantity, minThreshold, status: s ? s.status : alertStatus(quantity, minThreshold), tracked: Boolean(s) };
      });
      return { productId, product: row.product, levels };
    })
    // Productos dados de baja sin saldo no aportan nada a esta vista.
    .filter((r) => r.product?.active !== false || r.levels.some((l) => l.quantity > 0))
    .sort((a, b) => (a.product?.name || '').localeCompare(b.product?.name || '', 'es'));
  return { warehouses, rows };
}

function matches(row, text) {
  if (!text) return true;
  const t = text.toLowerCase();
  const p = row.product;
  return [p?.name, p?.sku, p?.barcode, row.productId].some((v) => v && String(v).toLowerCase().includes(t));
}

export default function StockPage() {
  const { role } = useAuth();
  const board = useApi(loadStockBoard);
  const [query, setQuery] = useState('');
  const [warehouseId, setWarehouseId] = useState('all');
  const [filter, setFilter] = useState('all');
  const [page, setPage] = useState(0);
  const [editing, setEditing] = useState(null);
  const isAdmin = role === ROLES.ADMIN;

  const scoped = (row) => row.levels.filter((l) => warehouseId === 'all' || String(l.warehouse.id) === warehouseId);

  const counts = useMemo(() => {
    const rows = (board.data?.rows || []).filter((r) => matches(r, query));
    return {
      all: rows.length,
      alert: rows.filter((r) => scoped(r).some((l) => l.status)).length,
      out: rows.filter((r) => scoped(r).some((l) => l.status === 'OUT_OF_STOCK')).length,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [board.data, query, warehouseId]);

  const filtered = useMemo(() => {
    return (board.data?.rows || []).filter((r) => {
      if (!matches(r, query)) return false;
      const levels = scoped(r);
      if (filter === 'alert') return levels.some((l) => l.status);
      if (filter === 'out') return levels.some((l) => l.status === 'OUT_OF_STOCK');
      return true;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [board.data, query, warehouseId, filter]);

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, pages - 1);
  const visible = filtered.slice(current * PAGE_SIZE, current * PAGE_SIZE + PAGE_SIZE);
  const shownWarehouses = (board.data?.warehouses || []).filter((w) => warehouseId === 'all' || String(w.id) === warehouseId);

  const resetPage = (fn) => (value) => {
    fn(value);
    setPage(0);
  };

  return (
    <div className="stock-page">
      <PageHeader
        title="Stock por bodega"
        description="Saldo de cada producto en Manizales y Medellín. Los sellos marcan lo que necesita reposición."
        actions={
          <>
            <button type="button" className="btn btn-ghost" onClick={board.reload} disabled={board.loading}>
              <Icon name="refresh" size={18} /> Actualizar
            </button>
            {canAccess(role, 'movimientos') && (
              <Link className="btn" to="/movimientos">
                <Icon name="movement" size={18} /> Registrar movimiento
              </Link>
            )}
          </>
        }
      />

      <Coupon tab="Saldos">
        <div className="stock-filters">
          <div className="field stock-search">
            <label htmlFor="stock-q" className="caps">
              Buscar
            </label>
            <input
              id="stock-q"
              className="input"
              type="search"
              placeholder="Nombre, SKU o código de barras"
              value={query}
              onChange={(e) => resetPage(setQuery)(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="stock-wh" className="caps">
              Bodega
            </label>
            <select id="stock-wh" className="input" value={warehouseId} onChange={(e) => resetPage(setWarehouseId)(e.target.value)}>
              <option value="all">Las dos bodegas</option>
              {board.data?.warehouses.map((w) => (
                <option key={w.id} value={String(w.id)}>
                  {w.code} · {w.city}
                </option>
              ))}
            </select>
          </div>
          <fieldset className="field stock-status">
            <legend className="caps">Estado</legend>
            <div className="segmented">
              {[
                ['all', 'Todos', counts.all],
                ['alert', 'Con alerta', counts.alert],
                ['out', 'Agotados', counts.out],
              ].map(([value, label, n]) => (
                <label key={value}>
                  <input type="radio" name="stock-filter" value={value} checked={filter === value} onChange={() => resetPage(setFilter)(value)} />
                  {label}
                  <span className={`seg-count ${value !== 'all' && n > 0 ? `seg-${value}` : ''}`}>{n}</span>
                </label>
              ))}
            </div>
          </fieldset>
        </div>

        {board.loading && <Skeleton lines={6} />}
        {board.error && <ErrorNote error={board.error} onRetry={board.reload} />}
        {board.data && filtered.length === 0 && (
          <EmptyNote>
            {query ? `Ningún producto coincide con “${query}”.` : filter === 'all' ? 'Todavía no hay productos en el catálogo.' : 'No hay productos con ese estado. Todo en orden.'}
          </EmptyNote>
        )}

        {board.data && filtered.length > 0 && (
          <>
            <table className="ledger stock-table">
              <thead>
                <tr className="caps">
                  <th>Producto</th>
                  {shownWarehouses.map((w) => (
                    <th key={w.id} className="num">
                      {w.code} · {w.city}
                    </th>
                  ))}
                  {isAdmin && (
                    <th>
                      <span className="sr-only">Acciones</span>
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {visible.map((row) => (
                  <tr key={row.productId}>
                    <td>
                      <span className="cell-title">{row.product?.name || 'Producto fuera del catálogo'}</span>
                      <span className="cell-code">
                        {row.product?.sku || row.productId.slice(0, 8)}
                        {row.product?.active === false && ' · dado de baja'}
                      </span>
                    </td>
                    {scoped(row).map((l) => (
                      <td key={l.warehouse.id} className="num stock-cell">
                        <span className="stock-wh caps">{l.warehouse.code}</span>
                        <span className={`stock-qty ${l.status === 'OUT_OF_STOCK' ? 'is-void' : 'carbon'}`}>{formatNumber(l.quantity)}</span>
                        <span className="stock-min">mín. {formatNumber(l.minThreshold)}</span>
                        {l.status && <Stamp status={l.status} size="sm" animate={false} />}
                      </td>
                    ))}
                    {isAdmin && (
                      <td className="stock-actions">
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(row)}>
                          <Icon name="edit" size={16} /> Mínimos
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>

            <nav className="pager" aria-label="Páginas">
              <span className="mute">
                {formatNumber(current * PAGE_SIZE + 1)}–{formatNumber(Math.min(filtered.length, (current + 1) * PAGE_SIZE))} de {formatNumber(filtered.length)} productos
              </span>
              <div>
                <button type="button" className="btn btn-ghost btn-sm" disabled={current === 0} onClick={() => setPage(current - 1)}>
                  Anterior
                </button>
                <button type="button" className="btn btn-ghost btn-sm" disabled={current >= pages - 1} onClick={() => setPage(current + 1)}>
                  Siguiente
                </button>
              </div>
            </nav>
          </>
        )}
      </Coupon>

      {isAdmin && <ThresholdDialog row={editing} onClose={() => setEditing(null)} onSaved={board.reload} />}
    </div>
  );
}

// ADMIN: configura el mínimo del producto en cada bodega (PUT /stock/{id}/min-threshold).
function ThresholdDialog({ row, onClose, onSaved }) {
  const notify = useToast();
  const [values, setValues] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [loadedFor, setLoadedFor] = useState(null);

  if (row && loadedFor !== row.productId) {
    setLoadedFor(row.productId);
    setValues(Object.fromEntries(row.levels.map((l) => [l.warehouse.id, String(l.minThreshold)])));
    setError('');
  }

  async function save(e) {
    e.preventDefault();
    const changed = row.levels.filter((l) => values[l.warehouse.id] !== String(l.minThreshold));
    if (changed.some((l) => !/^\d+$/.test(values[l.warehouse.id]))) {
      setError('El mínimo debe ser un número entero de 0 en adelante.');
      return;
    }
    if (changed.length === 0) return onClose();
    setBusy(true);
    setError('');
    try {
      for (const l of changed) {
        await api.put(`/stock/${row.productId}/min-threshold`, { warehouseId: l.warehouse.id, minThreshold: Number(values[l.warehouse.id]) });
      }
      notify(`Mínimos de ${row.product?.name || 'el producto'} actualizados.`);
      onSaved();
      onClose();
    } catch (err) {
      setError(stockErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={Boolean(row)}
      title="Mínimos de reposición"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
            Cancelar
          </button>
          <button type="submit" form="threshold-form" className="btn" disabled={busy}>
            {busy && <span className="spinner" aria-hidden="true" />}
            Guardar mínimos
          </button>
        </>
      }
    >
      {row && (
        <form id="threshold-form" className="threshold-form" onSubmit={save}>
          <div>
            <span className="cell-title">{row.product?.name}</span>
            <span className="cell-code">{row.product?.sku}</span>
          </div>
          <p className="hint">Cuando el saldo baje de este número, la bodega muestra la alerta de stock bajo.</p>
          <div className="threshold-grid">
            {row.levels.map((l) => (
              <div className="field" key={l.warehouse.id}>
                <label htmlFor={`min-${l.warehouse.id}`} className="caps">
                  {l.warehouse.code} · {l.warehouse.city}
                </label>
                <input
                  id={`min-${l.warehouse.id}`}
                  className="input"
                  type="number"
                  inputMode="numeric"
                  min="0"
                  step="1"
                  value={values[l.warehouse.id] ?? ''}
                  onChange={(e) => setValues((v) => ({ ...v, [l.warehouse.id]: e.target.value }))}
                />
                <span className="hint">
                  Saldo actual: <span className="carbon">{formatNumber(l.quantity)}</span>
                </span>
              </div>
            ))}
          </div>
          {error && (
            <p className="field-error" role="alert">
              {error}
            </p>
          )}
        </form>
      )}
    </Dialog>
  );
}
