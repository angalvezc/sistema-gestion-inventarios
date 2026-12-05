import { useEffect, useState } from 'react';
import { api } from '../../api/client.js';
import { useAuth } from '../../auth/AuthContext.jsx';
import { canAccess } from '../../auth/permissions.js';
import useApi from '../../hooks/useApi.js';
import Coupon from '../../components/Coupon.jsx';
import Stamp from '../../components/Stamp.jsx';
import Icon from '../../components/Icon.jsx';
import PageHeader from '../../components/PageHeader.jsx';
import ProductPicker from '../../components/ProductPicker.jsx';
import { useToast } from '../../components/Toast.jsx';
import { ErrorNote } from '../../components/states.jsx';
import { loadWarehouses, stockErrorMessage } from '../../lib/inventory.js';
import { formatDateTime, formatNumber } from '../../lib/format.js';
import useBalance from './useBalance.js';
import useReceipts from './useReceipts.js';
import { Receipts } from './MovementsPage.jsx';
import './movements.css';
import './transfers.css';

// RF05: resta en origen y suma en destino en una sola transacción.
export default function TransfersPage() {
  const { role } = useAuth();
  const notify = useToast();
  const warehouses = useApi(loadWarehouses);
  const [route, setRoute] = useState({ from: null, to: null });
  const [product, setProduct] = useState(null);
  const [quantity, setQuantity] = useState('');
  const [reference, setReference] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [receipts, addReceipt] = useReceipts('transfers');
  const balance = useBalance(product?.id);

  // Ruta inicial: BOD-A → BOD-B.
  useEffect(() => {
    if (warehouses.data?.length >= 2 && !route.from) setRoute({ from: warehouses.data[0], to: warehouses.data[1] });
  }, [warehouses.data, route.from]);

  // Al cambiar cualquier dato, el error anterior deja de aplicar.
  useEffect(() => setError(''), [route, product, quantity]);

  const qty = Number(quantity);
  const validQty = Number.isInteger(qty) && qty >= 1 && qty <= 1_000_000;
  const before = (w) => (w && balance.byWarehouse ? (balance.byWarehouse[w.id] ?? 0) : null);
  const fromBefore = before(route.from);
  const toBefore = before(route.to);
  const short = fromBefore !== null && validQty && qty > fromBefore;
  const canSubmit = product && route.from && route.to && validQty && !short && !busy;

  async function submit(e) {
    e.preventDefault();
    if (!canSubmit) return;
    setBusy(true);
    setError('');
    try {
      const transfer = await api.post('/stock/transfers', {
        fromWarehouseId: route.from.id,
        toWarehouseId: route.to.id,
        productId: product.id,
        quantity: qty,
        reference: reference.trim() || undefined,
      });
      addReceipt({
        id: transfer.id,
        quantity: transfer.quantity,
        reference: transfer.reference,
        createdAt: transfer.createdAt || new Date().toISOString(),
        product: { name: product.name, sku: product.sku },
        from: { code: route.from.code, city: route.from.city, balanceAfter: transfer.from?.balanceAfter },
        to: { code: route.to.code, city: route.to.city, balanceAfter: transfer.to?.balanceAfter },
      });
      notify(`Transferencia hecha: ${formatNumber(qty)} und de ${route.from.city} a ${route.to.city}.`);
      setQuantity('');
      setReference('');
      balance.reload();
    } catch (err) {
      setError(stockErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="movements-page">
      <PageHeader title="Transferencias" description="Mueve mercancía entre Manizales y Medellín. Sale de una bodega y entra a la otra en una sola operación." />

      <div className="movements-grid">
        <Coupon tab="Nueva transferencia">
          {warehouses.error && <ErrorNote error={warehouses.error} onRetry={warehouses.reload} />}
          <form className="movement-form" onSubmit={submit} noValidate>
            {/* Ruta del tiquete: origen → destino, con botón para invertir */}
            <div className="route" aria-label="Ruta de la transferencia">
              <RouteEnd label="Sale de" warehouse={route.from} before={fromBefore} after={validQty && fromBefore !== null ? fromBefore - qty : null} danger={short} />
              <button
                type="button"
                className="route-swap"
                onClick={() => setRoute((r) => ({ from: r.to, to: r.from }))}
                aria-label="Invertir origen y destino"
                title="Invertir origen y destino"
              >
                <Icon name="swap" size={22} />
              </button>
              <RouteEnd label="Llega a" warehouse={route.to} before={toBefore} after={validQty && toBefore !== null ? toBefore + qty : null} />
            </div>

            <ProductPicker value={product} onChange={setProduct} required />

            <div className="form-row">
              <div className="field">
                <label htmlFor="tr-qty" className="caps">
                  Cantidad
                </label>
                <input
                  id="tr-qty"
                  className="input"
                  type="number"
                  inputMode="numeric"
                  min="1"
                  step="1"
                  placeholder="0"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  aria-invalid={(quantity !== '' && !validQty) || short}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="tr-ref" className="caps">
                  Referencia <span className="mute">(opcional)</span>
                </label>
                <input id="tr-ref" className="input" type="text" maxLength={100} placeholder="TRASLADO-118" value={reference} onChange={(e) => setReference(e.target.value)} />
              </div>
            </div>

            {short && (
              <p className="field-error" role="alert">
                En {route.from.city} solo hay {formatNumber(fromBefore)} unidades de este producto.
              </p>
            )}
            {error && (
              <p className="field-error form-error" role="alert">
                {error}
              </p>
            )}

            <button type="submit" className="btn btn-block submit-lg" disabled={!canSubmit}>
              {busy && <span className="spinner" aria-hidden="true" />}
              {route.from && route.to ? `Transferir de ${route.from.city} a ${route.to.city}` : 'Transferir'}
            </button>
          </form>
        </Coupon>

        <Receipts
          receipts={receipts}
          showKardex={canAccess(role, 'kardex')}
          render={(r) => (
            <Coupon as="article" key={r.id} tab={`${r.from.code} → ${r.to.code}`} tone="carbon" className="receipt" stub={<Stamp status="TRANSFER" />} stubWidth="128px">
              <span className="cell-title">{r.product.name}</span>
              <span className="cell-code">{r.product.sku}</span>
              <div className="receipt-leg">
                <div>
                  <span className="caps mute">{r.from.city}</span>
                  <span className="carbon">
                    −{formatNumber(r.quantity)} <small>queda {formatNumber(r.from.balanceAfter)}</small>
                  </span>
                </div>
                <span className="receipt-leg-line" aria-hidden="true" />
                <div>
                  <span className="caps mute">{r.to.city}</span>
                  <span className="carbon">
                    +{formatNumber(r.quantity)} <small>queda {formatNumber(r.to.balanceAfter)}</small>
                  </span>
                </div>
              </div>
              <p className="receipt-meta mute">
                {r.reference ? `${r.reference} · ` : ''}
                {formatDateTime(r.createdAt)}
              </p>
            </Coupon>
          )}
        />
      </div>
    </div>
  );
}

function RouteEnd({ label, warehouse, before, after, danger }) {
  return (
    <div className="route-end">
      <span className="caps mute">{label}</span>
      <strong className="route-code carbon">{warehouse?.code || '—'}</strong>
      <span className="route-city">{warehouse?.city}</span>
      <span className="route-balance">
        {before === null ? (
          <span className="mute">saldo —</span>
        ) : (
          <>
            <span className="carbon">{formatNumber(before)}</span>
            {after !== null && (
              <>
                {' → '}
                <span className={danger ? 'is-void' : 'carbon'}>{formatNumber(after)}</span>
              </>
            )}
            <span className="mute"> und</span>
          </>
        )}
      </span>
    </div>
  );
}
