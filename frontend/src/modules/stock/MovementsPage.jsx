import { useState } from 'react';
import { Link } from 'react-router-dom';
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
import { EmptyNote, ErrorNote } from '../../components/states.jsx';
import { loadWarehouses, stockErrorMessage } from '../../lib/inventory.js';
import { formatDateTime, formatNumber } from '../../lib/format.js';
import useBalance from './useBalance.js';
import useReceipts from './useReceipts.js';
import './movements.css';

const EMPTY = { type: 'ENTRY', warehouseId: '', quantity: '', reference: '' };

// RF04: entradas y salidas manuales. La salida nunca deja el saldo negativo:
// el backend responde 409 INSUFFICIENT_STOCK y aquí se explica cuánto hay.
export default function MovementsPage() {
  const { role } = useAuth();
  const notify = useToast();
  const warehouses = useApi(loadWarehouses);
  const [form, setForm] = useState(EMPTY);
  const [product, setProduct] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [receipts, addReceipt] = useReceipts('movements');
  const balance = useBalance(product?.id);

  // Al cambiar cualquier dato, el error anterior deja de aplicar.
  const set = (key) => (e) => {
    setError('');
    setForm((f) => ({ ...f, [key]: e.target.value }));
  };
  const qty = Number(form.quantity);
  const validQty = Number.isInteger(qty) && qty >= 1 && qty <= 1_000_000;
  const current = form.warehouseId && balance.byWarehouse ? (balance.byWarehouse[form.warehouseId] ?? 0) : null;
  const projected = current === null || !validQty ? null : form.type === 'ENTRY' ? current + qty : current - qty;
  const warehouse = warehouses.data?.find((w) => String(w.id) === form.warehouseId);
  const canSubmit = product && form.warehouseId && validQty && form.reference.trim() && !busy;

  async function submit(e) {
    e.preventDefault();
    if (!canSubmit) return;
    setBusy(true);
    setError('');
    try {
      const movement = await api.post('/stock/movements', {
        productId: product.id,
        warehouseId: Number(form.warehouseId),
        type: form.type,
        quantity: qty,
        reference: form.reference.trim(),
      });
      addReceipt({
        id: movement.id,
        type: movement.type,
        quantity: movement.quantity,
        balanceAfter: movement.balanceAfter,
        reference: movement.reference,
        createdAt: movement.createdAt,
        product: { name: product.name, sku: product.sku },
        warehouse: warehouse ? `${warehouse.code} · ${warehouse.city}` : '',
      });
      notify(`${form.type === 'ENTRY' ? 'Entrada' : 'Salida'} registrada: ${formatNumber(qty)} und de ${product.name}.`);
      setForm((f) => ({ ...EMPTY, type: f.type, warehouseId: f.warehouseId }));
      balance.reload();
    } catch (err) {
      setError(stockErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="movements-page">
      <PageHeader title="Movimientos" description="Entradas y salidas manuales de mercancía en cada bodega." />

      <div className="movements-grid">
        <Coupon tab="Registrar movimiento" className="movement-form-coupon">
          {warehouses.error && <ErrorNote error={warehouses.error} onRetry={warehouses.reload} />}
          <form className="movement-form" onSubmit={submit} noValidate>
            <fieldset className="field type-field">
              <legend className="caps">Tipo</legend>
              <div className="segmented segmented-lg">
                <label>
                  <input type="radio" name="type" value="ENTRY" checked={form.type === 'ENTRY'} onChange={set('type')} />
                  <Icon name="plus" size={18} /> Entrada
                </label>
                <label>
                  <input type="radio" name="type" value="EXIT" checked={form.type === 'EXIT'} onChange={set('type')} />
                  <Icon name="arrow" size={18} /> Salida
                </label>
              </div>
            </fieldset>

            <ProductPicker
              value={product}
              onChange={(p) => {
                setError('');
                setProduct(p);
              }}
              required
            />

            <div className="form-row">
              <div className="field">
                <label htmlFor="mv-wh" className="caps">
                  Bodega
                </label>
                <select id="mv-wh" className="input" value={form.warehouseId} onChange={set('warehouseId')} required>
                  <option value="">Elige una bodega</option>
                  {warehouses.data?.map((w) => (
                    <option key={w.id} value={String(w.id)}>
                      {w.code} · {w.city}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="mv-qty" className="caps">
                  Cantidad
                </label>
                <input
                  id="mv-qty"
                  className="input"
                  type="number"
                  inputMode="numeric"
                  min="1"
                  max="1000000"
                  step="1"
                  placeholder="0"
                  value={form.quantity}
                  onChange={set('quantity')}
                  aria-invalid={form.quantity !== '' && !validQty}
                  required
                />
              </div>
            </div>

            <div className="field">
              <label htmlFor="mv-ref" className="caps">
                Referencia
              </label>
              <input
                id="mv-ref"
                className="input"
                type="text"
                maxLength={100}
                placeholder="FACTURA-2026-0042, REMISIÓN 118, GARANTIA-DELL-0012…"
                value={form.reference}
                onChange={set('reference')}
                required
              />
              <span className="hint">Documento que respalda el movimiento. Queda en el Kardex. Si envías un producto al proveedor por garantía, usa el mismo código de la devolución del cliente (por ejemplo GARANTIA-DELL-0012).</span>
            </div>

            {/* Vista previa del saldo: lo que va a quedar en la bodega */}
            <div className="balance-preview" aria-live="polite">
              {current === null ? (
                <span className="mute">Elige producto y bodega para ver el saldo.</span>
              ) : (
                <>
                  <div>
                    <span className="caps mute">Saldo actual</span>
                    <strong className="carbon">{balance.loading ? '…' : formatNumber(current)}</strong>
                  </div>
                  <Icon name="arrow" size={20} />
                  <div>
                    <span className="caps mute">Después</span>
                    <strong className={projected !== null && projected < 0 ? 'is-void' : 'carbon'}>{projected === null ? '—' : formatNumber(projected)}</strong>
                  </div>
                  {projected !== null && projected < 0 && <span className="field-error">No alcanza: la salida dejaría el saldo negativo.</span>}
                </>
              )}
            </div>

            {error && (
              <p className="field-error form-error" role="alert">
                {error}
              </p>
            )}

            <button type="submit" className="btn btn-block submit-lg" disabled={!canSubmit}>
              {busy && <span className="spinner" aria-hidden="true" />}
              {form.type === 'ENTRY' ? 'Registrar entrada' : 'Registrar salida'}
            </button>
          </form>
        </Coupon>

        <Receipts
          receipts={receipts}
          showKardex={canAccess(role, 'kardex')}
          render={(r) => (
            <Coupon as="article" key={r.id} tab={r.warehouse} className="receipt" stub={<Stamp status={r.type} />} stubWidth="120px">
              <span className="cell-title">{r.product.name}</span>
              <span className="cell-code">{r.product.sku}</span>
              <dl className="receipt-facts">
                <div>
                  <dt className="caps">Cantidad</dt>
                  <dd className="carbon">
                    {r.type === 'EXIT' ? '−' : '+'}
                    {formatNumber(r.quantity)}
                  </dd>
                </div>
                <div>
                  <dt className="caps">Saldo final</dt>
                  <dd className="carbon">{formatNumber(r.balanceAfter)}</dd>
                </div>
              </dl>
              <p className="receipt-meta mute">
                {r.reference} · {formatDateTime(r.createdAt)}
              </p>
            </Coupon>
          )}
        />
      </div>
    </div>
  );
}

// Columna de comprobantes, compartida con Transferencias.
export function Receipts({ receipts, render, showKardex }) {
  return (
    <Coupon
      tab="Comprobantes de esta sesión"
      tabAction={
        showKardex && (
          <Link className="text-link caps" to="/kardex">
            Historial en el Kardex <Icon name="arrow" size={14} />
          </Link>
        )
      }
      className="receipts-coupon"
    >
      {receipts.length === 0 ? (
        <EmptyNote>Lo que registres aparece aquí como comprobante sellado.</EmptyNote>
      ) : (
        <div className="receipt-stack">{receipts.map(render)}</div>
      )}
    </Coupon>
  );
}
