import { useEffect, useState } from 'react';
import { api } from '../../api/client.js';
import useApi from '../../hooks/useApi.js';
import Coupon from '../../components/Coupon.jsx';
import Stamp from '../../components/Stamp.jsx';
import Icon from '../../components/Icon.jsx';
import Dialog from '../../components/Dialog.jsx';
import PageHeader from '../../components/PageHeader.jsx';
import ProductPicker from '../../components/ProductPicker.jsx';
import { EmptyNote, ErrorNote, Skeleton } from '../../components/states.jsx';
import { formatDateTime, formatNumber } from '../../lib/format.js';
import { loadByIds, loadWarehouses, warehouseLabel } from '../../lib/inventory.js';
import { Pager } from '../catalog/ProductsPage.jsx';
import '../catalog/catalog.css';
import './audit.css';

const PAGE_SIZE = 25;
export const MOVEMENT_TYPES = {
  ENTRY: 'Entrada',
  EXIT: 'Salida',
  TRANSFER_IN: 'Transferencia entrante',
  TRANSFER_OUT: 'Transferencia saliente',
  RETURN_IN: 'Reingreso por devolución',
  ADJUSTMENT_IN: 'Ajuste positivo',
  ADJUSTMENT_OUT: 'Ajuste negativo',
};
const OUTGOING = ['EXIT', 'TRANSFER_OUT', 'ADJUSTMENT_OUT'];
export const signed = (e) => `${OUTGOING.includes(e.movementType) ? '−' : '+'}${formatNumber(e.quantity)}`;

function useDebounced(value, ms = 400) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return debounced;
}

// RF07 y RNF12: Kardex inalterable (ms-returns-audit). Solo AUDITOR y ADMIN.
// Es append-only: la pantalla no ofrece editar ni borrar, y la cadena de hashes
// permite comprobar que nadie alteró un registro directamente en la base.
export default function KardexPage() {
  const [product, setProduct] = useState(null);
  const [warehouseId, setWarehouseId] = useState('');
  const [type, setType] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [referenceInput, setReferenceInput] = useState('');
  const [page, setPage] = useState(0);
  const [viewing, setViewing] = useState(null);
  const reference = useDebounced(referenceInput.trim());

  const warehouses = useApi(loadWarehouses);
  const list = useApi(async () => {
    const res = await api.get('/audit/kardex', {
      productId: product?.id,
      warehouseId: warehouseId || undefined,
      type: type || undefined,
      from: from || undefined,
      to: to || undefined,
      reference: reference || undefined,
      page,
      size: PAGE_SIZE,
    });
    const products = await loadByIds('/products', (res?.content || []).map((e) => e.productId));
    return { ...res, products };
  }, [product?.id, warehouseId, type, from, to, reference, page]);

  useEffect(() => setPage(0), [product?.id, warehouseId, type, from, to, reference]);

  const total = list.data?.totalElements ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const hasFilters = product || warehouseId || type || from || to || reference;

  function clearFilters() {
    setProduct(null);
    setWarehouseId('');
    setType('');
    setFrom('');
    setTo('');
    setReferenceInput('');
  }

  return (
    <div className="audit-page">
      <PageHeader
        title="Kardex"
        description="Historial inalterable de cada movimiento de mercancía: quién, cuándo, en qué bodega y con qué saldo quedó."
      />

      <IntegrityCheck />

      <Coupon tab={`Movimientos${list.data ? ` · ${formatNumber(total)}` : ''}`} tabAction={<span className="readonly-tag caps">Solo lectura</span>}>
        <div className="kardex-filters">
          <div className="kardex-product">
            <ProductPicker label="Producto" value={product} onChange={setProduct} />
          </div>
          <div className="field">
            <label htmlFor="k-wh" className="caps">
              Bodega
            </label>
            <select id="k-wh" className="input" value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)}>
              <option value="">Las dos</option>
              {warehouses.data?.map((w) => (
                <option key={w.id} value={String(w.id)}>
                  {w.code} · {w.city}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="k-type" className="caps">
              Tipo
            </label>
            <select id="k-type" className="input" value={type} onChange={(e) => setType(e.target.value)}>
              <option value="">Todos</option>
              {Object.entries(MOVEMENT_TYPES).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="k-from" className="caps">
              Desde
            </label>
            <input id="k-from" className="input" type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="k-to" className="caps">
              Hasta
            </label>
            <input id="k-to" className="input" type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />
          </div>
          <div className="field kardex-ref">
            <label htmlFor="k-ref" className="caps">
              Referencia
            </label>
            <input
              id="k-ref"
              className="input"
              type="search"
              maxLength={100}
              placeholder="FACTURA-2026-0042, GARANTIA-DELL-0012…"
              value={referenceInput}
              onChange={(e) => setReferenceInput(e.target.value)}
            />
          </div>
          {hasFilters && (
            <button type="button" className="link-btn kardex-clear" onClick={clearFilters}>
              Quitar filtros
            </button>
          )}
        </div>

        {list.loading && <Skeleton lines={8} />}
        {list.error && <ErrorNote error={list.error} onRetry={list.reload} />}
        {list.data && list.data.content.length === 0 && (
          <EmptyNote>{hasFilters ? 'Ningún movimiento coincide con estos filtros.' : 'Todavía no hay movimientos registrados.'}</EmptyNote>
        )}
        {list.data && list.data.content.length > 0 && (
          <>
            <table className="ledger kardex-table">
              <thead>
                <tr className="caps">
                  <th>#</th>
                  <th>Fecha</th>
                  <th>Tipo</th>
                  <th>Producto</th>
                  <th>Bodega</th>
                  <th className="num">Cantidad</th>
                  <th className="num">Saldo</th>
                  <th>Referencia</th>
                  <th>Usuario</th>
                  <th>Hash</th>
                </tr>
              </thead>
              <tbody>
                {list.data.content.map((e) => (
                  <tr key={e.id} onClick={() => setViewing(e)} className="kardex-row">
                    <td className="mute">{e.id}</td>
                    <td className="nowrap">{formatDateTime(e.occurredAt)}</td>
                    <td>
                      <Stamp status={e.movementType} size="sm" animate={false} />
                    </td>
                    <td>
                      <span className="cell-title">{list.data.products[e.productId]?.name || 'Producto'}</span>
                      <span className="cell-code">{e.skuSnapshot || e.productId.slice(0, 8)}</span>
                    </td>
                    <td className="caps">{warehouseLabel(warehouses.data, e.warehouseId).split(' · ')[0]}</td>
                    <td className={`num ${OUTGOING.includes(e.movementType) ? 'qty-out' : 'qty-in'}`}>{signed(e)}</td>
                    <td className="num carbon">{formatNumber(e.balanceAfter)}</td>
                    <td className="kardex-reference">{e.reference || '—'}</td>
                    <td className="kardex-user">{e.userEmail || 'Sistema'}</td>
                    <td>
                      <button
                        type="button"
                        className="hash-chip"
                        onClick={(ev) => {
                          ev.stopPropagation();
                          setViewing(e);
                        }}
                        aria-label={`Ver detalle del registro ${e.id}`}
                      >
                        {e.rowHash?.slice(0, 10)}…
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Pager page={page} pages={pages} total={total} onPage={setPage} noun="registros" />
          </>
        )}
      </Coupon>

      <EntryDetail entry={viewing} product={viewing ? list.data?.products[viewing.productId] : null} warehouses={warehouses.data} onClose={() => setViewing(null)} />
    </div>
  );
}

// RNF12: recalcula la cadena de hashes en el backend y sella el resultado.
function IntegrityCheck() {
  const [state, setState] = useState({ status: 'idle' });

  async function verify() {
    setState({ status: 'running' });
    try {
      const result = await api.get('/audit/kardex/verify');
      setState({ status: 'done', result });
    } catch (err) {
      setState({ status: 'error', error: err });
    }
  }

  const r = state.result;
  return (
    <Coupon
      tab="Integridad de la cadena"
      tone={r && !r.valid ? 'void' : undefined}
      className="integrity"
      stub={
        state.status === 'done' ? (
          <Stamp status={r.valid ? 'CHAIN_OK' : 'CHAIN_BROKEN'} size="lg" key={state.result.checkedAt} />
        ) : (
          <span className="integrity-idle caps">{state.status === 'running' ? 'Verificando…' : 'Sin verificar'}</span>
        )
      }
      stubWidth="190px"
    >
      <div className="integrity-body">
        <div>
          {state.status === 'idle' && (
            <p className="mute">
              Cada registro guarda un hash SHA-256 encadenado con el anterior. Si alguien modifica un registro directamente en la base de datos, la
              cadena se rompe desde ese punto.
            </p>
          )}
          {state.status === 'running' && <p className="mute">Recalculando el hash de cada registro, en orden…</p>}
          {state.status === 'error' && <ErrorNote error={state.error} onRetry={verify} />}
          {state.status === 'done' && r.valid && (
            <>
              <p className="integrity-title">
                <strong className="carbon">{formatNumber(r.checkedEntries)}</strong> registros verificados: la cadena está completa y ningún registro fue alterado.
              </p>
              <p className="mute integrity-meta">
                Último hash <code>{r.lastHash?.slice(0, 24)}…</code> · verificado el {formatDateTime(r.checkedAt)}
              </p>
            </>
          )}
          {state.status === 'done' && !r.valid && (
            <>
              <p className="integrity-title is-void">
                La cadena se rompe en el registro <strong>#{r.firstInvalidEntryId}</strong>: su contenido no coincide con su hash.
              </p>
              <p className="mute integrity-meta">
                {r.message} · {formatNumber(r.checkedEntries)} registros revisados · {formatDateTime(r.checkedAt)}
              </p>
            </>
          )}
        </div>
        <button type="button" className="btn" onClick={verify} disabled={state.status === 'running'}>
          {state.status === 'running' ? <span className="spinner" aria-hidden="true" /> : <Icon name="lock" size={18} />}
          {state.status === 'done' ? 'Verificar de nuevo' : 'Verificar integridad'}
        </button>
      </div>
    </Coupon>
  );
}

function EntryDetail({ entry, product, warehouses, onClose }) {
  return (
    <Dialog open={Boolean(entry)} title={entry ? `Registro #${entry.id}` : 'Registro'} onClose={onClose} wide>
      {entry && (
        <div className="detail">
          <div className="detail-head">
            <div>
              <h2>{product?.name || 'Producto'}</h2>
              <span className="cell-code">{entry.skuSnapshot}</span>
            </div>
            <Stamp status={entry.movementType} size="lg" />
          </div>
          <dl className="facts">
            <div>
              <dt className="caps">Bodega</dt>
              <dd>{warehouseLabel(warehouses, entry.warehouseId)}</dd>
            </div>
            <div>
              <dt className="caps">Cantidad</dt>
              <dd className="carbon">{signed(entry)}</dd>
            </div>
            <div>
              <dt className="caps">Saldo después</dt>
              <dd className="carbon">{formatNumber(entry.balanceAfter)}</dd>
            </div>
            <div>
              <dt className="caps">Usuario</dt>
              <dd>{entry.userEmail || 'Sistema'}</dd>
            </div>
          </dl>
          <dl className="specs">
            <div>
              <dt>Tipo</dt>
              <dd>{MOVEMENT_TYPES[entry.movementType]}</dd>
            </div>
            <div>
              <dt>Referencia</dt>
              <dd>{entry.reference || '—'}</dd>
            </div>
            <div>
              <dt>Ocurrió</dt>
              <dd>{formatDateTime(entry.occurredAt)}</dd>
            </div>
            <div>
              <dt>Registrado en el Kardex</dt>
              <dd>{formatDateTime(entry.recordedAt)}</dd>
            </div>
            <div>
              <dt>Evento de origen</dt>
              <dd>
                <code>{entry.eventId}</code>
              </dd>
            </div>
            <div>
              <dt>Hash del registro</dt>
              <dd>
                <code className="hash-full">{entry.rowHash}</code>
              </dd>
            </div>
          </dl>
          <p className="hint">
            Este registro no se puede editar ni borrar: la base de datos lo impide (trigger y permisos de solo inserción) y su hash lo encadena con el registro anterior.
          </p>
        </div>
      )}
    </Dialog>
  );
}
