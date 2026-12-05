import { Link } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../auth/AuthContext.jsx';
import { canAccess } from '../auth/permissions.js';
import useApi from '../hooks/useApi.js';
import Coupon from '../components/Coupon.jsx';
import Stamp from '../components/Stamp.jsx';
import Icon from '../components/Icon.jsx';
import PageHeader from '../components/PageHeader.jsx';
import { EmptyNote, ErrorNote, Skeleton } from '../components/states.jsx';
import { formatCOP, formatNumber, formatDate } from '../lib/format.js';
import './home.css';

// Todos los saldos, recorriendo las páginas (máximo 100 por página según el contrato).
async function loadAllStock() {
  const rows = [];
  for (let page = 0; page < 50; page += 1) {
    const res = await api.get('/stock', { page, size: 100 });
    rows.push(...(res?.content || []));
    if (!res?.content?.length || rows.length >= (res.totalElements ?? 0)) break;
  }
  return rows;
}

// Nombre legible de cada id; si un servicio no responde, se muestra el id corto.
async function namesFor(ids, path) {
  const unique = [...new Set(ids)];
  const results = await Promise.allSettled(unique.map((id) => api.get(`${path}/${id}`)));
  return Object.fromEntries(unique.map((id, i) => [id, results[i].status === 'fulfilled' ? results[i].value : null]));
}

async function loadWarehouses() {
  const [warehouses, stock] = await Promise.all([api.get('/warehouses'), loadAllStock()]);
  return (warehouses || []).map((w) => {
    const rows = stock.filter((s) => s.warehouseId === w.id);
    return {
      ...w,
      units: rows.reduce((sum, s) => sum + (s.quantity || 0), 0),
      references: rows.filter((s) => s.quantity > 0).length,
      alerts: rows.filter((s) => s.status).length,
    };
  });
}

async function loadAlerts() {
  const alerts = (await api.get('/stock/alerts')) || [];
  const top = alerts.slice(0, 6);
  const products = await namesFor(top.map((a) => a.productId), '/products');
  return { total: alerts.length, items: top.map((a) => ({ ...a, product: products[a.productId] })) };
}

async function loadOrders() {
  const page = await api.get('/purchases/orders', { size: 4 });
  const orders = page?.content || [];
  const suppliers = await namesFor(orders.map((o) => o.supplierId), '/suppliers');
  return orders.map((o) => ({ ...o, supplier: suppliers[o.supplierId] }));
}

const ORDER_NOTE = {
  DRAFT: 'Pendiente de aprobación',
  APPROVED: 'Pendiente de recepción',
  RECEIVED: 'Ingresada a bodega',
  CANCELLED: 'Anulada, conservada en el historial',
};

export default function HomePage() {
  const { user, role } = useAuth();
  const warehouses = useApi(loadWarehouses);
  const alerts = useApi(loadAlerts);
  const orders = useApi(loadOrders);

  const firstName = user?.fullName?.split(' ')[0] || '';
  const actions = (
    <>
      {canAccess(role, 'transferencias') && (
        <Link className="btn btn-ghost" to="/transferencias">
          <Icon name="transfer" size={18} /> Nueva transferencia
        </Link>
      )}
      {canAccess(role, 'movimientos') && (
        <Link className="btn" to="/movimientos">
          <Icon name="movement" size={18} /> Registrar movimiento
        </Link>
      )}
    </>
  );

  return (
    <div className="home">
      <PageHeader
        title={`Hola, ${firstName}`}
        description="Así están hoy las bodegas de Manizales y Medellín."
        actions={canAccess(role, 'movimientos') ? actions : null}
      />

      <section className="home-warehouses" aria-label="Bodegas">
        {warehouses.loading &&
          [0, 1].map((i) => (
            <Coupon key={i} tab="Bodega" stub={<span />}>
              <Skeleton lines={2} />
            </Coupon>
          ))}
        {warehouses.error && (
          <Coupon tab="Bodegas" tone="void" className="span-all">
            <ErrorNote error={warehouses.error} onRetry={warehouses.reload} />
          </Coupon>
        )}
        {warehouses.data?.map((w) => (
          <Coupon
            key={w.id}
            tab={`${w.code} · ${w.city}`}
            stub={
              w.alerts > 0 ? (
                <div className="wh-stub">
                  <span className="wh-stub-num">{w.alerts}</span>
                  <Stamp status="LOW" label={w.alerts === 1 ? 'Alerta' : 'Alertas'} size="sm" />
                </div>
              ) : (
                <Stamp status="OK" />
              )
            }
          >
            <p className="wh-units carbon">{formatNumber(w.units)}</p>
            <p className="mute">
              unidades en <span className="carbon">{formatNumber(w.references)}</span> referencias · {w.name}
            </p>
          </Coupon>
        ))}
      </section>

      <div className="home-grid">
        <Coupon
          tab="Requieren reposición"
          tabAction={
            canAccess(role, 'stock') && (
              <Link className="text-link caps" to="/stock">
                Ver stock <Icon name="arrow" size={14} />
              </Link>
            )
          }
        >
          {alerts.loading && <Skeleton lines={4} />}
          {alerts.error && <ErrorNote error={alerts.error} onRetry={alerts.reload} />}
          {alerts.data && alerts.data.items.length === 0 && (
            <EmptyNote>Todo el stock está por encima de su mínimo en las dos bodegas.</EmptyNote>
          )}
          {alerts.data && alerts.data.items.length > 0 && (
            <table className="ledger">
              <thead>
                <tr className="caps">
                  <th>Producto</th>
                  <th>Bodega</th>
                  <th className="num">Saldo</th>
                  <th className="num">Mínimo</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {alerts.data.items.map((a) => (
                  <tr key={a.id}>
                    <td>
                      <span className="cell-title">{a.product?.name || 'Producto sin catálogo'}</span>
                      <span className="cell-code">{a.product?.sku || a.productId.slice(0, 8)}</span>
                    </td>
                    <td className="caps">{a.warehouseCode}</td>
                    <td className={`num ${a.status === 'OUT_OF_STOCK' ? 'is-void' : 'carbon'}`}>{formatNumber(a.quantity)}</td>
                    <td className="num mute">{formatNumber(a.minThreshold)}</td>
                    <td>
                      <Stamp status={a.status} size="sm" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {alerts.data && alerts.data.total > alerts.data.items.length && (
            <p className="mute more-note">
              Y {alerts.data.total - alerts.data.items.length} alertas más en el módulo de stock.
            </p>
          )}
        </Coupon>

        <Coupon
          tab="Órdenes de compra recientes"
          tabAction={
            <Link className="text-link caps" to="/ordenes">
              Ver órdenes <Icon name="arrow" size={14} />
            </Link>
          }
        >
          {orders.loading && <Skeleton lines={4} />}
          {orders.error && <ErrorNote error={orders.error} onRetry={orders.reload} />}
          {orders.data && orders.data.length === 0 && <EmptyNote>Todavía no hay órdenes de compra.</EmptyNote>}
          {orders.data && orders.data.length > 0 && (
            <ul className="order-stack">
              {orders.data.map((o) => (
                <li key={o.id}>
                  <Coupon as="article" tab={o.orderNumber} tone={o.status === 'CANCELLED' ? 'void' : undefined} stub={<Stamp status={o.status} />} stubWidth="128px" className="order-coupon">
                    <p className="cell-title">{o.supplier?.name || 'Proveedor'}</p>
                    <p className="mute order-meta">
                      {ORDER_NOTE[o.status]} · {formatDate(o.createdAt)}
                    </p>
                    <p className="carbon order-total">{formatCOP(o.totalAmount)}</p>
                  </Coupon>
                </li>
              ))}
            </ul>
          )}
        </Coupon>
      </div>
    </div>
  );
}
