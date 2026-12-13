import { useState } from 'react';
import { api } from '../../api/client.js';
import Icon from '../../components/Icon.jsx';
import Dialog from '../../components/Dialog.jsx';
import { useToast } from '../../components/Toast.jsx';
import { EmptyNote, ErrorNote, Skeleton } from '../../components/states.jsx';
import { apiProblems } from '../../lib/validation.js';

// Nombre para mostrar en listas: "Computadores › Portátiles" si es subcategoría.
export const categoryLabel = (c) => (c.parentName ? `${c.parentName} › ${c.name}` : c.name);

// Árbol de un nivel a partir de la lista plana de GET /categories:
// [{ ...principal, children: [subcategorías] }], en orden alfabético.
export function categoryTree(list) {
  const all = list || []; // null mientras GET /categories carga
  const byName = (a, b) => a.name.localeCompare(b.name, 'es');
  return all
    .filter((c) => c.parentId === null || c.parentId === undefined)
    .sort(byName)
    .map((p) => ({ ...p, children: all.filter((c) => c.parentId === p.id).sort(byName) }));
}

const EMPTY = { name: '', description: '', parentId: '' };

// RF02 (Entrega 4): gestión de categorías y subcategorías (solo ADMIN).
// Crear, editar y eliminar. Un solo nivel de subcategorías. No se puede eliminar
// una categoría con productos o con subcategorías (el servicio responde 409).
export default function CategoriesDialog({ open, categories, onClose, onChanged }) {
  const notify = useToast();
  const [editingId, setEditingId] = useState(null); // null = creando
  const [form, setForm] = useState(EMPTY);
  const [problems, setProblems] = useState([]);
  const [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState(false);

  const list = categories.data || [];
  const parents = list.filter((c) => c.parentId === null && c.id !== editingId);
  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));

  function reset() {
    setEditingId(null);
    setForm(EMPTY);
    setProblems([]);
  }

  function startEdit(c) {
    setEditingId(c.id);
    setForm({ name: c.name, description: c.description || '', parentId: c.parentId ? String(c.parentId) : '' });
    setProblems([]);
  }

  async function save(e) {
    e.preventDefault();
    const name = form.name.trim();
    if (name.length < 2) return setProblems(['El nombre debe tener al menos 2 caracteres.']);
    const body = { name, description: form.description.trim() || null, parentId: form.parentId ? Number(form.parentId) : null };
    setBusy(true);
    try {
      if (editingId) {
        await api.put(`/categories/${editingId}`, body);
        notify(`Categoría ${name} actualizada.`);
      } else {
        await api.post('/categories', body);
        notify(`Categoría ${name} creada.`);
      }
      reset();
      onChanged();
    } catch (err) {
      setProblems(apiProblems(err));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    try {
      await api.del(`/categories/${deleting.id}`);
      notify(`Categoría ${deleting.name} eliminada.`);
      if (editingId === deleting.id) reset();
      setDeleting(null);
      onChanged();
    } catch (err) {
      notify(apiProblems(err)[0], 'void');
      setDeleting(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} title="Categorías" onClose={() => { reset(); setDeleting(null); onClose(); }} wide>
      <form className="category-form" onSubmit={save} noValidate>
        <div className="form-grid form-grid-3">
          <div className="field">
            <label htmlFor="cat-name" className="caps">Nombre</label>
            <input id="cat-name" className="input" value={form.name} onChange={set('name')} maxLength={80} />
          </div>
          <div className="field">
            <label htmlFor="cat-parent" className="caps">Categoría padre</label>
            <select id="cat-parent" className="input" value={form.parentId} onChange={set('parentId')}>
              <option value="">Ninguna (categoría principal)</option>
              {parents.map((c) => (
                <option key={c.id} value={String(c.id)}>{c.name}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="cat-desc" className="caps">
              Descripción <span className="mute">(opcional)</span>
            </label>
            <input id="cat-desc" className="input" value={form.description} onChange={set('description')} maxLength={200} />
          </div>
        </div>
        <div className="category-form-actions">
          {editingId && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={reset} disabled={busy}>
              Cancelar edición
            </button>
          )}
          <button type="submit" className="btn btn-sm" disabled={busy}>
            {busy && <span className="spinner" aria-hidden="true" />}
            {editingId ? 'Guardar cambios' : (<><Icon name="plus" size={16} /> Crear categoría</>)}
          </button>
        </div>
        {problems.length > 0 && (
          <ul className="form-problems" role="alert">
            {problems.map((p) => <li key={p}>{p}</li>)}
          </ul>
        )}
      </form>

      {categories.loading && <Skeleton lines={4} />}
      {categories.error && <ErrorNote error={categories.error} onRetry={categories.reload} />}
      {categories.data && list.length === 0 && <EmptyNote>No hay categorías.</EmptyNote>}
      {list.length > 0 && (
        <table className="ledger category-table">
          <thead>
            <tr className="caps">
              <th>Categoría</th>
              <th>Descripción</th>
              <th><span className="sr-only">Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            {list.map((c) => (
              <tr key={c.id} className={editingId === c.id ? 'is-selected' : ''}>
                <td className={c.parentId ? 'category-child' : 'cell-title'}>{c.parentId ? `↳ ${c.name}` : c.name}</td>
                <td className="mute">{c.description || '—'}</td>
                <td className="row-actions">
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => startEdit(c)}>
                    <Icon name="edit" size={16} /> Editar
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDeleting(c)}>
                    <Icon name="close" size={16} /> Eliminar
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {deleting && (
        <div className="category-confirm" role="alertdialog" aria-label="Confirmar eliminación">
          <p>
            ¿Eliminar la categoría <strong>{deleting.name}</strong>? Solo se puede si no tiene productos ni subcategorías.
          </p>
          <div className="category-form-actions">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDeleting(null)} disabled={busy}>
              Cancelar
            </button>
            <button type="button" className="btn btn-void btn-sm" onClick={remove} disabled={busy}>
              Eliminar
            </button>
          </div>
        </div>
      )}
    </Dialog>
  );
}
