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
import { apiProblems, EMAIL_RE, nitProblem, PHONE_RE } from '../../lib/validation.js';
import { Pager } from './ProductsPage.jsx';
import './catalog.css';

const PAGE_SIZE = 20;

function useDebounced(value, ms = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return debounced;
}

const leadTime = (days) => (days === 0 ? 'Inmediato' : `${days} ${days === 1 ? 'día' : 'días'}`);

// RF08: directorio de proveedores (ms-suppliers). Todos consultan; solo ADMIN modifica.
export default function SuppliersPage() {
  const { role } = useAuth();
  const isAdmin = role === ROLES.ADMIN;
  const notify = useToast();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState('true');
  const [page, setPage] = useState(0);
  const q = useDebounced(query.trim());
  const list = useApi(() => api.get('/suppliers', { q: q || undefined, active, page, size: PAGE_SIZE }), [q, active, page]);
  const [viewing, setViewing] = useState(null);
  const [editing, setEditing] = useState(null);
  const [retiring, setRetiring] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => setPage(0), [q, active]);
  const total = list.data?.totalElements ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  async function retire() {
    setBusy(true);
    try {
      await api.del(`/suppliers/${retiring.id}`);
      notify(`${retiring.businessName} quedó dado de baja.`);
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
        title="Proveedores"
        description="Directorio de proveedores con su NIT, condiciones de pago y tiempo de entrega."
        actions={
          isAdmin && (
            <button type="button" className="btn" onClick={() => setEditing('new')}>
              <Icon name="plus" size={18} /> Nuevo proveedor
            </button>
          )
        }
      />

      <Coupon tab={`Directorio${list.data ? ` · ${formatNumber(total)}` : ''}`}>
        <div className="catalog-filters catalog-filters-2">
          <div className="field">
            <label htmlFor="s-q" className="caps">
              Buscar
            </label>
            <input id="s-q" className="input" type="search" placeholder="Razón social o NIT" value={query} onChange={(e) => setQuery(e.target.value)} />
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
                  <input type="radio" name="s-active" value={value} checked={active === value} onChange={() => setActive(value)} />
                  {label}
                </label>
              ))}
            </div>
          </fieldset>
        </div>

        {list.loading && <Skeleton lines={6} />}
        {list.error && <ErrorNote error={list.error} onRetry={list.reload} />}
        {list.data && list.data.content.length === 0 && (
          <EmptyNote>{q ? `Ningún proveedor coincide con “${q}”.` : 'No hay proveedores con estos filtros.'}</EmptyNote>
        )}
        {list.data && list.data.content.length > 0 && (
          <>
            <table className="ledger catalog-table">
              <thead>
                <tr className="caps">
                  <th>Proveedor</th>
                  <th>Correo</th>
                  <th>Condiciones de pago</th>
                  <th className="num">Entrega</th>
                  <th>
                    <span className="sr-only">Acciones</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {list.data.content.map((s) => (
                  <tr key={s.id} className={s.active ? '' : 'is-inactive'}>
                    <td>
                      <button type="button" className="row-link" onClick={() => setViewing(s)}>
                        <span className="cell-title">{s.businessName}</span>
                        <span className="cell-code">NIT {s.nit}</span>
                      </button>
                    </td>
                    <td>{s.email}</td>
                    <td>{s.paymentTerms}</td>
                    <td className="num carbon">{leadTime(s.leadTimeDays)}</td>
                    <td className="row-actions">
                      {!s.active && <Stamp label="Dado de baja" tone="mute" size="sm" animate={false} />}
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setViewing(s)}>
                        Ver
                      </button>
                      {isAdmin && (
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(s)}>
                          <Icon name="edit" size={16} /> Editar
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Pager page={page} pages={pages} total={total} onPage={setPage} noun="proveedores" />
          </>
        )}
      </Coupon>

      <SupplierDetail
        supplier={viewing}
        isAdmin={isAdmin}
        onClose={() => setViewing(null)}
        onEdit={(s) => {
          setViewing(null);
          setEditing(s);
        }}
        onRetire={(s) => {
          setViewing(null);
          setRetiring(s);
        }}
        onReactivated={() => {
          setViewing(null);
          list.reload();
        }}
      />

      {isAdmin && (
        <SupplierForm
          supplier={editing}
          onClose={() => setEditing(null)}
          onSaved={(message) => {
            notify(message);
            setEditing(null);
            list.reload();
          }}
        />
      )}

      <ConfirmDialog
        open={Boolean(retiring)}
        title="Dar de baja el proveedor"
        message={retiring && `${retiring.businessName} (NIT ${retiring.nit}) no podrá recibir órdenes de compra nuevas ni asignarse a más productos. Sus órdenes anteriores y los productos que ya lo tienen como proveedor se conservan, y se puede reactivar.`}
        confirmLabel="Dar de baja"
        busy={busy}
        onConfirm={retire}
        onClose={() => setRetiring(null)}
      />
    </div>
  );
}

// Body del PUT a partir del detalle (reemplazo completo, sin campos de solo lectura).
function toBody(s, overrides = {}) {
  return {
    nit: s.nit,
    businessName: s.businessName,
    email: s.email,
    phone: s.phone || undefined,
    address: s.address || undefined,
    paymentTerms: s.paymentTerms,
    leadTimeDays: s.leadTimeDays,
    active: s.active,
    contacts: (s.contacts || []).map(({ name, role, email, phone }) => ({ name, role: role || undefined, email: email || undefined, phone: phone || undefined })),
    ...overrides,
  };
}

function SupplierDetail({ supplier, isAdmin, onClose, onEdit, onRetire, onReactivated }) {
  const notify = useToast();
  const detail = useApi(() => (supplier ? api.get(`/suppliers/${supplier.id}`) : Promise.resolve(null)), [supplier?.id]);
  const s = detail.data || supplier;
  // Entrega 4: productos cuyo proveedor principal es este (filtro supplierId de ms-products).
  const products = useApi(
    () => (supplier ? api.get('/products', { supplierId: supplier.id, active: 'all', size: 100 }) : Promise.resolve(null)),
    [supplier?.id],
  );

  async function reactivate() {
    try {
      await api.put(`/suppliers/${detail.data.id}`, toBody(detail.data, { active: true }));
      notify(`${detail.data.businessName} está activo de nuevo.`);
      onReactivated();
    } catch (err) {
      notify(apiProblems(err)[0], 'void');
    }
  }

  return (
    <Dialog
      open={Boolean(supplier)}
      title="Detalle del proveedor"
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
      {s && (
        <div className="detail">
          <div className="detail-head">
            <div>
              <h2>{s.businessName}</h2>
              <span className="cell-code">NIT {s.nit}</span>
            </div>
            {!s.active && <Stamp label="Dado de baja" tone="mute" />}
          </div>
          <dl className="facts">
            <div>
              <dt className="caps">Correo</dt>
              <dd>{s.email}</dd>
            </div>
            <div>
              <dt className="caps">Teléfono</dt>
              <dd>{s.phone || '—'}</dd>
            </div>
            <div>
              <dt className="caps">Pago</dt>
              <dd>{s.paymentTerms}</dd>
            </div>
            <div>
              <dt className="caps">Entrega</dt>
              <dd className="carbon">{leadTime(s.leadTimeDays)}</dd>
            </div>
          </dl>
          {s.address && <p className="mute">{s.address}</p>}

          <section>
            <h3 className="caps detail-sub">Contactos</h3>
            {detail.loading && <Skeleton lines={2} />}
            {detail.error && <ErrorNote error={detail.error} onRetry={detail.reload} />}
            {detail.data &&
              (detail.data.contacts?.length ? (
                <ul className="contact-list">
                  {detail.data.contacts.map((c) => (
                    <li key={c.id ?? c.name}>
                      <span className="cell-title">{c.name}</span>
                      <span className="mute">{[c.role, c.email, c.phone].filter(Boolean).join(' · ') || 'Sin datos de contacto'}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mute">Sin contactos registrados.</p>
              ))}
          </section>
          <section>
            <h3 className="caps detail-sub">
              Productos que suministra{products.data ? ` · ${formatNumber(products.data.totalElements)}` : ''}
            </h3>
            {products.loading && <Skeleton lines={2} />}
            {products.error && <ErrorNote error={products.error} onRetry={products.reload} />}
            {products.data &&
              (products.data.content.length ? (
                <ul className="contact-list">
                  {products.data.content.map((p) => (
                    <li key={p.id} className={p.active ? '' : 'is-inactive'}>
                      <span className="cell-title">
                        {p.name}
                        {!p.active && <span className="mute"> (dado de baja)</span>}
                      </span>
                      <span className="mute">
                        {p.sku} · {p.categoryName} · {formatCOP(p.basePrice)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mute">Ningún producto lo tiene como proveedor principal. Se asigna al crear o editar un producto.</p>
              ))}
          </section>
          {detail.data?.createdAt && <p className="hint">Registrado el {formatDate(detail.data.createdAt)}.</p>}
        </div>
      )}
    </Dialog>
  );
}

const EMPTY = { nit: '', businessName: '', email: '', phone: '', address: '', paymentTerms: '', leadTimeDays: '', contacts: [] };

function SupplierForm({ supplier, onClose, onSaved }) {
  const isNew = supplier === 'new';
  const [form, setForm] = useState(EMPTY);
  const [loadedFor, setLoadedFor] = useState(null);
  const [problems, setProblems] = useState([]);
  const [nitTouched, setNitTouched] = useState(false);
  const [busy, setBusy] = useState(false);

  const key = isNew ? 'new' : supplier?.id;
  useEffect(() => {
    if (!supplier || loadedFor === key) return;
    setLoadedFor(key);
    setProblems([]);
    setNitTouched(false);
    if (isNew) {
      setForm(EMPTY);
      return;
    }
    api.get(`/suppliers/${supplier.id}`).then((s) =>
      setForm({
        nit: s.nit,
        businessName: s.businessName,
        email: s.email,
        phone: s.phone || '',
        address: s.address || '',
        paymentTerms: s.paymentTerms,
        leadTimeDays: String(s.leadTimeDays),
        active: s.active,
        contacts: (s.contacts || []).map((c) => ({ name: c.name, role: c.role || '', email: c.email || '', phone: c.phone || '' })),
      }),
    );
  }, [supplier, key, isNew, loadedFor]);
  useEffect(() => {
    if (!supplier) setLoadedFor(null);
  }, [supplier]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const setContact = (i, k, v) => setForm((f) => ({ ...f, contacts: f.contacts.map((c, j) => (j === i ? { ...c, [k]: v } : c)) }));
  const nitError = nitTouched ? nitProblem(form.nit) : null;

  async function save(e) {
    e.preventDefault();
    setNitTouched(true);
    const found = [];
    const nitMsg = nitProblem(form.nit);
    if (nitMsg) found.push(`NIT: ${nitMsg}`);
    if (!form.businessName.trim()) found.push('Escribe la razón social.');
    if (!EMAIL_RE.test(form.email.trim())) found.push('Escribe un correo válido.');
    if (form.phone.trim() && !PHONE_RE.test(form.phone.trim())) found.push('Teléfono: solo números, espacios, +, ( ) y guiones (7 a 30 caracteres).');
    if (!form.paymentTerms.trim()) found.push('Escribe las condiciones de pago (por ejemplo "Crédito 30 días").');
    const days = Number(form.leadTimeDays);
    if (form.leadTimeDays === '' || !Number.isInteger(days) || days < 0 || days > 365) found.push('El tiempo de entrega debe ser un número de días entre 0 y 365.');
    const contacts = form.contacts.filter((c) => c.name.trim() || c.role.trim() || c.email.trim() || c.phone.trim());
    contacts.forEach((c, i) => {
      if (c.name.trim().length < 2) found.push(`Contacto ${i + 1}: escribe el nombre.`);
      if (c.email.trim() && !EMAIL_RE.test(c.email.trim())) found.push(`Contacto ${i + 1}: correo inválido.`);
      if (c.phone.trim() && !PHONE_RE.test(c.phone.trim())) found.push(`Contacto ${i + 1}: teléfono inválido.`);
    });
    if (found.length) return setProblems(found);

    const opt = (v) => (v.trim() ? v.trim() : undefined);
    const body = {
      nit: form.nit.trim(),
      businessName: form.businessName.trim(),
      email: form.email.trim(),
      phone: opt(form.phone),
      address: opt(form.address),
      paymentTerms: form.paymentTerms.trim(),
      leadTimeDays: days,
      contacts: contacts.map((c) => ({ name: c.name.trim(), role: opt(c.role), email: opt(c.email), phone: opt(c.phone) })),
    };
    if (!isNew) body.active = form.active;

    setBusy(true);
    setProblems([]);
    try {
      if (isNew) await api.post('/suppliers', body);
      else await api.put(`/suppliers/${supplier.id}`, body);
      onSaved(isNew ? `Proveedor ${body.businessName} creado.` : `Cambios de ${body.businessName} guardados.`);
    } catch (err) {
      setProblems(apiProblems(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={Boolean(supplier)}
      title={isNew ? 'Nuevo proveedor' : 'Editar proveedor'}
      wide
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
            Cancelar
          </button>
          <button type="submit" form="supplier-form" className="btn" disabled={busy}>
            {busy && <span className="spinner" aria-hidden="true" />}
            {isNew ? 'Crear proveedor' : 'Guardar cambios'}
          </button>
        </>
      }
    >
      <form id="supplier-form" className="entity-form" onSubmit={save} noValidate>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="sf-nit" className="caps">
              NIT
            </label>
            <input
              id="sf-nit"
              className="input"
              value={form.nit}
              placeholder="800197268-4"
              onChange={set('nit')}
              onBlur={() => setNitTouched(true)}
              aria-invalid={Boolean(nitError)}
              aria-describedby="sf-nit-msg"
            />
            <span id="sf-nit-msg" className={nitError ? 'field-error' : 'hint'}>
              {nitError || (nitTouched && form.nit ? 'Dígito de verificación correcto.' : 'Con dígito de verificación, según la DIAN.')}
            </span>
          </div>
          <div className="field">
            <label htmlFor="sf-name" className="caps">
              Razón social
            </label>
            <input id="sf-name" className="input" value={form.businessName} onChange={set('businessName')} maxLength={150} />
          </div>
        </div>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="sf-email" className="caps">
              Correo
            </label>
            <input id="sf-email" className="input" type="email" value={form.email} onChange={set('email')} />
          </div>
          <div className="field">
            <label htmlFor="sf-phone" className="caps">
              Teléfono <span className="mute">(opcional)</span>
            </label>
            <input id="sf-phone" className="input" type="tel" value={form.phone} onChange={set('phone')} placeholder="+57 606 884 0000" />
          </div>
        </div>
        <div className="field">
          <label htmlFor="sf-addr" className="caps">
            Dirección <span className="mute">(opcional)</span>
          </label>
          <input id="sf-addr" className="input" value={form.address} onChange={set('address')} maxLength={200} />
        </div>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="sf-pay" className="caps">
              Condiciones de pago
            </label>
            <input id="sf-pay" className="input" value={form.paymentTerms} onChange={set('paymentTerms')} placeholder="Crédito 30 días" maxLength={60} />
          </div>
          <div className="field">
            <label htmlFor="sf-lead" className="caps">
              Tiempo de entrega (días)
            </label>
            <input id="sf-lead" className="input" type="number" min="0" max="365" step="1" inputMode="numeric" value={form.leadTimeDays} onChange={set('leadTimeDays')} />
          </div>
        </div>

        <fieldset className="field repeat-field">
          <legend className="caps">Contactos</legend>
          {form.contacts.map((c, i) => (
            <div className="repeat-row repeat-row-4" key={i}>
              <input className="input" aria-label={`Nombre del contacto ${i + 1}`} placeholder="Nombre" value={c.name} maxLength={100} onChange={(e) => setContact(i, 'name', e.target.value)} />
              <input className="input" aria-label={`Cargo del contacto ${i + 1}`} placeholder="Cargo" value={c.role} maxLength={60} onChange={(e) => setContact(i, 'role', e.target.value)} />
              <input className="input" aria-label={`Correo del contacto ${i + 1}`} placeholder="Correo" value={c.email} onChange={(e) => setContact(i, 'email', e.target.value)} />
              <input className="input" aria-label={`Teléfono del contacto ${i + 1}`} placeholder="Teléfono" value={c.phone} onChange={(e) => setContact(i, 'phone', e.target.value)} />
              <button type="button" className="icon-btn" aria-label={`Quitar contacto ${i + 1}`} onClick={() => setForm((f) => ({ ...f, contacts: f.contacts.filter((_, j) => j !== i) }))}>
                <Icon name="close" size={16} />
              </button>
            </div>
          ))}
          {form.contacts.length < 10 && (
            <button type="button" className="link-btn add-row" onClick={() => setForm((f) => ({ ...f, contacts: [...f.contacts, { name: '', role: '', email: '', phone: '' }] }))}>
              <Icon name="plus" size={16} /> Agregar contacto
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
