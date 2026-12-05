import { useState } from 'react';
import { api } from '../../api/client.js';
import { useAuth } from '../../auth/AuthContext.jsx';
import { ROLE_LABELS, ROLES } from '../../auth/permissions.js';
import useApi from '../../hooks/useApi.js';
import Coupon from '../../components/Coupon.jsx';
import Stamp from '../../components/Stamp.jsx';
import Icon from '../../components/Icon.jsx';
import Dialog, { ConfirmDialog } from '../../components/Dialog.jsx';
import PageHeader from '../../components/PageHeader.jsx';
import { useToast } from '../../components/Toast.jsx';
import { EmptyNote, ErrorNote, Skeleton } from '../../components/states.jsx';
import { formatDate, formatDateTime } from '../../lib/format.js';
import './users.css';

const PAGE_SIZE = 20;

const ROLE_HELP = {
  ADMIN: 'Todo el sistema: usuarios, catálogo, compras y configuración.',
  WAREHOUSE_OPERATOR: 'Registra movimientos, transferencias, recepciones y devoluciones.',
  AUDITOR: 'Consulta el Kardex, verifica su integridad y revisa métricas.',
};

function userErrorMessage(err) {
  if (err.status === 409) return 'Ya existe un usuario con ese correo.';
  if (err.status === 400) return err.message || 'Revisa los datos: el correo debe ser válido y la contraseña de al menos 8 caracteres.';
  if (err.status === 404) return 'El usuario ya no existe.';
  if (err.status === 0) return 'No hay conexión con el servidor.';
  return err.message || 'No se pudo guardar el usuario.';
}

// RF01: administración de usuarios (solo ADMIN). La baja es lógica: el usuario
// queda inactivo y conserva su historial.
export default function UsersPage() {
  const { user: me } = useAuth();
  const notify = useToast();
  const [page, setPage] = useState(0);
  const list = useApi(() => api.get('/users', { page, size: PAGE_SIZE }), [page]);
  const [editing, setEditing] = useState(null); // null | 'new' | user
  const [deactivating, setDeactivating] = useState(null);
  const [busy, setBusy] = useState(false);

  const total = list.data?.totalElements ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  async function deactivate() {
    setBusy(true);
    try {
      await api.del(`/users/${deactivating.id}`);
      notify(`${deactivating.fullName} quedó inactivo.`);
      setDeactivating(null);
      list.reload();
    } catch (err) {
      notify(userErrorMessage(err), 'void');
    } finally {
      setBusy(false);
    }
  }

  async function reactivate(u) {
    try {
      await api.put(`/users/${u.id}`, { active: true });
      notify(`${u.fullName} está activo de nuevo.`);
      list.reload();
    } catch (err) {
      notify(userErrorMessage(err), 'void');
    }
  }

  return (
    <div className="users-page">
      <PageHeader
        title="Usuarios"
        description="Cuentas con acceso al sistema y su rol."
        actions={
          <button type="button" className="btn" onClick={() => setEditing('new')}>
            <Icon name="plus" size={18} /> Nuevo usuario
          </button>
        }
      />

      <Coupon tab={`Cuentas${list.data ? ` · ${total}` : ''}`}>
        {list.loading && <Skeleton lines={6} />}
        {list.error && <ErrorNote error={list.error} onRetry={list.reload} />}
        {list.data && list.data.content.length === 0 && <EmptyNote>Todavía no hay usuarios.</EmptyNote>}
        {list.data && list.data.content.length > 0 && (
          <>
            <table className="ledger users-table">
              <thead>
                <tr className="caps">
                  <th>Usuario</th>
                  <th>Rol</th>
                  <th>Último ingreso</th>
                  <th>Estado</th>
                  <th>
                    <span className="sr-only">Acciones</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {list.data.content.map((u) => (
                  <tr key={u.id} className={u.active ? '' : 'is-inactive'}>
                    <td>
                      <span className="cell-title">
                        {u.fullName}
                        {u.id === me?.id && <span className="you-tag caps">Tú</span>}
                      </span>
                      <span className="user-email">{u.email}</span>
                    </td>
                    <td>
                      <span className={`role-chip role-${u.role}`}>{ROLE_LABELS[u.role] || u.role}</span>
                    </td>
                    <td className="mute">{u.lastLoginAt ? formatDateTime(u.lastLoginAt) : 'Nunca'}</td>
                    <td>
                      <Stamp status={u.active ? 'ACTIVE' : 'INACTIVE'} size="sm" animate={false} />
                    </td>
                    <td className="users-actions">
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(u)}>
                        <Icon name="edit" size={16} /> Editar
                      </button>
                      {u.active ? (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm btn-danger-ghost"
                          onClick={() => setDeactivating(u)}
                          disabled={u.id === me?.id}
                          title={u.id === me?.id ? 'No puedes desactivar tu propia cuenta' : undefined}
                        >
                          <Icon name="userOff" size={16} /> Desactivar
                        </button>
                      ) : (
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => reactivate(u)}>
                          <Icon name="refresh" size={16} /> Reactivar
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {pages > 1 && (
              <nav className="pager" aria-label="Páginas">
                <span className="mute">
                  Página {page + 1} de {pages}
                </span>
                <div>
                  <button type="button" className="btn btn-ghost btn-sm" disabled={page === 0} onClick={() => setPage(page - 1)}>
                    Anterior
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>
                    Siguiente
                  </button>
                </div>
              </nav>
            )}
          </>
        )}
      </Coupon>

      <UserDialog
        user={editing}
        isSelf={editing && editing !== 'new' && editing.id === me?.id}
        onClose={() => setEditing(null)}
        onSaved={(message) => {
          notify(message);
          setEditing(null);
          list.reload();
        }}
      />

      <ConfirmDialog
        open={Boolean(deactivating)}
        title="Desactivar usuario"
        message={
          deactivating &&
          `${deactivating.fullName} (${deactivating.email}) ya no podrá ingresar. Su historial se conserva y puedes reactivarlo cuando quieras.`
        }
        confirmLabel="Desactivar"
        busy={busy}
        onConfirm={deactivate}
        onClose={() => setDeactivating(null)}
      />
    </div>
  );
}

function UserDialog({ user, isSelf, onClose, onSaved }) {
  const isNew = user === 'new';
  const [form, setForm] = useState(null);
  const [loadedFor, setLoadedFor] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const key = isNew ? 'new' : user?.id;
  if (user && loadedFor !== key) {
    setLoadedFor(key);
    setForm(isNew ? { fullName: '', email: '', role: ROLES.WAREHOUSE_OPERATOR, password: '' } : { fullName: user.fullName, email: user.email, role: user.role, password: '' });
    setError('');
  }
  if (!user && loadedFor !== null) setLoadedFor(null);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function save(e) {
    e.preventDefault();
    if (!form.fullName.trim()) return setError('Escribe el nombre completo.');
    if (isNew && !/^\S+@\S+\.\S+$/.test(form.email.trim())) return setError('Escribe un correo válido.');
    if ((isNew || form.password) && form.password.length < 8) return setError('La contraseña debe tener al menos 8 caracteres.');

    setBusy(true);
    setError('');
    try {
      if (isNew) {
        await api.post('/users', { fullName: form.fullName.trim(), email: form.email.trim().toLowerCase(), role: form.role, password: form.password });
        onSaved(`Usuario ${form.fullName.trim()} creado.`);
      } else {
        const changes = {};
        if (form.fullName.trim() !== user.fullName) changes.fullName = form.fullName.trim();
        if (form.role !== user.role) changes.role = form.role;
        if (form.password) changes.password = form.password;
        if (Object.keys(changes).length === 0) return onClose();
        await api.put(`/users/${user.id}`, changes);
        onSaved(`Cambios de ${form.fullName.trim()} guardados.`);
      }
    } catch (err) {
      setError(userErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={Boolean(user)}
      title={isNew ? 'Nuevo usuario' : 'Editar usuario'}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
            Cancelar
          </button>
          <button type="submit" form="user-form" className="btn" disabled={busy}>
            {busy && <span className="spinner" aria-hidden="true" />}
            {isNew ? 'Crear usuario' : 'Guardar cambios'}
          </button>
        </>
      }
    >
      {form && (
        <form id="user-form" className="user-form" onSubmit={save} noValidate>
          <div className="field">
            <label htmlFor="u-name" className="caps">
              Nombre completo
            </label>
            <input id="u-name" className="input" value={form.fullName} onChange={set('fullName')} autoComplete="off" required />
          </div>
          <div className="field">
            <label htmlFor="u-email" className="caps">
              Correo
            </label>
            <input
              id="u-email"
              className="input"
              type="email"
              value={form.email}
              onChange={set('email')}
              readOnly={!isNew}
              autoComplete="off"
              required
            />
            {!isNew && <span className="hint">El correo no se puede cambiar.</span>}
          </div>

          <fieldset className="field role-field">
            <legend className="caps">Rol</legend>
            <div className="role-options">
              {Object.values(ROLES).map((r) => (
                <label key={r} className={`role-option ${form.role === r ? 'is-checked' : ''}`}>
                  <input type="radio" name="role" value={r} checked={form.role === r} onChange={set('role')} disabled={isSelf} />
                  <span className="role-option-name">{ROLE_LABELS[r]}</span>
                  <span className="hint">{ROLE_HELP[r]}</span>
                </label>
              ))}
            </div>
            {isSelf && <span className="hint">No puedes cambiar tu propio rol.</span>}
          </fieldset>

          <div className="field">
            <label htmlFor="u-pass" className="caps">
              {isNew ? 'Contraseña inicial' : 'Nueva contraseña'}
            </label>
            <input
              id="u-pass"
              className="input"
              type="password"
              value={form.password}
              onChange={set('password')}
              autoComplete="new-password"
              placeholder={isNew ? 'Mínimo 8 caracteres' : 'Déjala vacía para no cambiarla'}
              required={isNew}
            />
          </div>

          {!isNew && user?.createdAt && <p className="hint">Cuenta creada el {formatDate(user.createdAt)}.</p>}

          {error && (
            <p className="field-error form-error" role="alert">
              {error}
            </p>
          )}
        </form>
      )}
    </Dialog>
  );
}
