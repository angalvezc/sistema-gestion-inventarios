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
import { EmptyNote, ErrorNote, Skeleton } from '../../components/states.jsx';
import { formatCOP, formatDateTime, formatNumber } from '../../lib/format.js';
import { loadByIds, loadWarehouses, warehouseLabel } from '../../lib/inventory.js';
import { signed } from './KardexPage.jsx';
import './audit.css';

// RF12: métricas consolidadas (GET /audit/dashboard/metrics, todos los roles).
// Los últimos movimientos vienen del Kardex, que solo ven AUDITOR y ADMIN.
export default function DashboardPage() {
  const { role } = useAuth();
  const seesKardex = canAccess(role, 'kardex');
  const metrics = useApi(() => api.get('/audit/dashboard/metrics'));
  const warehouses = useApi(loadWarehouses);
  const recent = useApi(async () => {
    if (!seesKardex) return null;
    const res = await api.get('/audit/kardex', { size: 8 });
    const products = await loadByIds('/products', (res?.content || []).map((e) => e.productId));
    return { ...res, products };
  }, [seesKardex]);

  const m = metrics.data;

  return (
    <div className="audit-page">
      <PageHeader
        title="Métricas"
        description="Estado consolidado del inventario de las dos bodegas."
        actions={
          <button type="button" className="btn btn-ghost" onClick={() => { metrics.reload(); recent.reload(); }} disabled={metrics.loading}>
            <Icon name="refresh" size={18} /> Actualizar
          </button>
        }
      />

      {metrics.error && (
        <Coupon tab="Métricas" tone="void">
          <ErrorNote error={metrics.error} onRetry={metrics.reload} />
        </Coupon>
      )}

      <section className="kpi-row" aria-label="Indicadores">
        {metrics.loading &&
          [0, 1, 2, 3].map((i) => (
            <Coupon key={i} tab="Indicador">
              <Skeleton lines={2} />
            </Coupon>
          ))}
        {m && (
          <>
            <Coupon tab="Valor del inventario" className="kpi kpi-wide">
              {m.inventoryValueAvailable ? (
                <>
                  <p className="kpi-value carbon">{formatCOP(m.inventoryValue)}</p>
                  <p className="mute kpi-note">Saldo de cada producto × su precio base</p>
                </>
              ) : (
                <>
                  <p className="kpi-value kpi-na">No disponible</p>
                  <p className="mute kpi-note">El catálogo de productos no respondió; el resto de métricas sí está al día.</p>
                </>
              )}
            </Coupon>
            <Coupon tab="Unidades en bodega" className="kpi">
              <p className="kpi-value carbon">{formatNumber(m.totalUnits)}</p>
              <p className="mute kpi-note">en {formatNumber(m.productsTracked)} productos con seguimiento</p>
            </Coupon>
            <Coupon tab="Productos agotados" className="kpi" tone={m.outOfStockProducts > 0 ? 'void' : undefined}>
              <p className={`kpi-value ${m.outOfStockProducts > 0 ? 'is-void' : 'carbon'}`}>{formatNumber(m.outOfStockProducts)}</p>
              <p className="mute kpi-note">en al menos una bodega</p>
              {m.outOfStockProducts > 0 && canAccess(role, 'stock') && (
                <Link className="text-link caps kpi-link" to="/stock">
                  Ver en stock <Icon name="arrow" size={14} />
                </Link>
              )}
            </Coupon>
            <Coupon tab="Movimientos de hoy" className="kpi">
              <p className="kpi-value carbon">{formatNumber(m.movementsToday)}</p>
              <p className="mute kpi-note">desde la medianoche, hora de Colombia</p>
            </Coupon>
          </>
        )}
      </section>

      <div className={`dash-grid ${seesKardex ? '' : 'dash-grid-single'}`}>
        {/* Columna izquierda: existencias y rotación (RF11/RF14) */}
        <div className="dash-col">
          <Coupon tab="Unidades por bodega">
            {metrics.loading && <Skeleton lines={2} />}
            {m && <WarehouseBars rows={m.unitsByWarehouse} warehouses={warehouses.data} />}
            {m && <p className="hint dash-footnote">Actualizado {formatDateTime(m.generatedAt)}</p>}
          </Coupon>

          <Coupon tab={`Rotación · últimos ${m?.rotation?.days ?? 30} días`}>
            {metrics.loading && <Skeleton lines={4} />}
            {m && <Rotation rotation={m.rotation} />}
          </Coupon>
        </div>

        {seesKardex && (
          <Coupon
            tab="Últimos movimientos"
            tabAction={
              <Link className="text-link caps" to="/kardex">
                Ver Kardex <Icon name="arrow" size={14} />
              </Link>
            }
          >
            {recent.loading && <Skeleton lines={5} />}
            {recent.error && <ErrorNote error={recent.error} onRetry={recent.reload} />}
            {recent.data && recent.data.content.length === 0 && <EmptyNote>Todavía no hay movimientos.</EmptyNote>}
            {recent.data && recent.data.content.length > 0 && (
              <ul className="recent-list">
                {recent.data.content.map((e) => (
                  <li key={e.id}>
                    <Stamp status={e.movementType} size="sm" animate={false} />
                    <div className="recent-what">
                      <span className="cell-title">{recent.data.products[e.productId]?.name || e.skuSnapshot || 'Producto'}</span>
                      <span className="mute">
                        {warehouseLabel(warehouses.data, e.warehouseId)} · {formatDateTime(e.occurredAt)}
                      </span>
                    </div>
                    <span className="recent-qty">{signed(e)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Coupon>
        )}
      </div>
    </div>
  );
}

// RF11/RF14: productos de mayor y menor rotación según las unidades despachadas
// (salidas) en los últimos 30 días. Los calcula ms-returns-audit desde el Kardex.
function Rotation({ rotation }) {
  if (!rotation) return <EmptyNote>Sin datos de rotación.</EmptyNote>;
  return (
    <div className="rotation-grid">
      <RotationList
        title="Mayor rotación"
        hint="unidades despachadas"
        items={rotation.highest}
        empty="No hubo salidas en este periodo."
        tone="carbon"
      />
      <RotationList
        title="Menor rotación"
        hint="con existencias"
        items={rotation.lowest}
        empty="No hay otros productos con existencias."
        tone="mute"
      />
    </div>
  );
}

// Lista ordenada con una barra por producto: la barra mide las unidades
// despachadas frente al máximo de la lista (misma lectura que "Unidades por bodega").
function RotationList({ title, hint, items, empty, tone }) {
  const max = Math.max(1, ...items.map((p) => p.unitsOut));
  return (
    <section className="rotation-col" aria-label={title}>
      <header className="rotation-head">
        <span className="caps rotation-title">{title}</span>
        <span className="mute rotation-hint">{hint}</span>
      </header>
      {items.length === 0 ? (
        <EmptyNote>{empty}</EmptyNote>
      ) : (
        <ol className="rotation-list">
          {items.map((p, i) => (
            <li key={p.productId} title={`${p.sku || ''} · ${formatNumber(p.stock)} en bodega`}>
              <span className="rotation-rank">{i + 1}</span>
              <div className="rotation-what">
                <span className="rotation-name">{p.name || p.sku || 'Producto'}</span>
                <span className="rotation-track" aria-hidden="true">
                  <span className={`rotation-fill rotation-${tone}`} style={{ width: `${(p.unitsOut / max) * 100}%` }} />
                </span>
              </div>
              <span className="rotation-qty">{formatNumber(p.unitsOut)}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

// Una sola serie (unidades) en barras horizontales: un color, sin leyenda (el título
// dice qué se mide), valor en la punta de cada barra y tooltip al pasar el mouse.
function WarehouseBars({ rows, warehouses }) {
  const [hover, setHover] = useState(null);
  const data = (rows || []).map((r) => ({ ...r, label: warehouseLabel(warehouses, r.warehouseId) }));
  const max = Math.max(1, ...data.map((r) => r.units));
  const total = data.reduce((s, r) => s + r.units, 0);
  if (!data.length) return <EmptyNote>Sin unidades registradas.</EmptyNote>;

  return (
    <figure className="bars">
      <div className="bars-plot" role="img" aria-label={data.map((r) => `${r.label}: ${formatNumber(r.units)} unidades`).join('; ')}>
        {data.map((r) => {
          const pct = total ? Math.round((r.units / total) * 100) : 0;
          return (
            <div
              className="bar-row"
              key={r.warehouseId}
              onMouseEnter={() => setHover(r.warehouseId)}
              onMouseLeave={() => setHover(null)}
            >
              <span className="bar-label caps">{r.label}</span>
              <div className="bar-track">
                <div className={`bar-fill ${hover === r.warehouseId ? 'is-hover' : ''}`} style={{ width: `${(r.units / max) * 100}%` }} />
                <span className="bar-value">{formatNumber(r.units)}</span>
                {hover === r.warehouseId && (
                  <span className="bar-tip" role="tooltip">
                    <strong>{r.label}</strong>
                    {formatNumber(r.units)} unidades · {pct} % del total
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
      {/* Vista de tabla para lectores de pantalla */}
      <table className="sr-only">
        <caption>Unidades por bodega</caption>
        <thead>
          <tr>
            <th>Bodega</th>
            <th>Unidades</th>
          </tr>
        </thead>
        <tbody>
          {data.map((r) => (
            <tr key={r.warehouseId}>
              <td>{r.label}</td>
              <td>{r.units}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
