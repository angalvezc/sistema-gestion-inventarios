import { useState } from 'react';
import { changePassword } from '../api/client.js';
import Coupon from '../components/Coupon.jsx';
import PageHeader from '../components/PageHeader.jsx';
import { useToast } from '../components/Toast.jsx';
import { MIN_PASSWORD_LENGTH, passwordProblem } from '../lib/validation.js';
import './login.css';

function messageFor(err) {
  if (err.status === 400 && err.details?.some((d) => String(d).startsWith('currentPassword'))) {
    return 'La contraseña actual no es correcta.';
  }
  if (err.status === 400) return err.message || 'Revisa los datos.';
  if (err.status === 0) return 'No hay conexión con el servidor.';
  return err.message || 'No se pudo cambiar la contraseña.';
}

// Cambio de contraseña con sesión iniciada (cualquier rol). Al guardar, el
// servidor cierra las sesiones abiertas en otros equipos; esta sigue activa.
export default function ChangePasswordPage() {
  const notify = useToast();
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    const problem = passwordProblem(password, confirm);
    if (problem) {
      setError(problem);
      return;
    }
    if (password === current) {
      setError('La contraseña nueva debe ser distinta de la actual.');
      return;
    }
    setError('');
    setBusy(true);
    try {
      await changePassword(current, password);
      notify('Contraseña cambiada. Se cerraron las sesiones en otros equipos.');
      setCurrent('');
      setPassword('');
      setConfirm('');
    } catch (err) {
      setError(messageFor(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="password-page">
      <PageHeader title="Cambiar contraseña" description={`Mínimo ${MIN_PASSWORD_LENGTH} caracteres. Las demás sesiones abiertas se cerrarán.`} />
      <Coupon tab="Mi cuenta" className="password-card">
        <form className="login-form" onSubmit={handleSubmit} noValidate>
          <div className="field">
            <label htmlFor="current-password" className="caps">
              Contraseña actual
            </label>
            <input
              id="current-password"
              className="input"
              type="password"
              autoComplete="current-password"
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
              required
              autoFocus
            />
          </div>
          <div className="field">
            <label htmlFor="new-password" className="caps">
              Contraseña nueva
            </label>
            <input
              id="new-password"
              className="input"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="confirm-password" className="caps">
              Repite la contraseña nueva
            </label>
            <input
              id="confirm-password"
              className="input"
              type="password"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              required
            />
          </div>

          {error && (
            <p className="login-error" role="alert">
              {error}
            </p>
          )}

          <button className="btn" type="submit" disabled={busy || !current || !password || !confirm}>
            {busy ? <span className="spinner" aria-hidden="true" /> : null}
            {busy ? 'Guardando…' : 'Cambiar contraseña'}
          </button>
        </form>
      </Coupon>
    </div>
  );
}
