import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { resetPassword } from '../api/client.js';
import { MIN_PASSWORD_LENGTH, passwordProblem } from '../lib/validation.js';
import PasswordShell from './PasswordShell.jsx';

function messageFor(err) {
  if (err.status === 401) return 'El enlace no es válido, ya se usó o venció. Pide uno nuevo.';
  if (err.status === 429) return 'Demasiados intentos. Espera un minuto y vuelve a intentar.';
  if (err.status === 0) return 'No hay conexión con el servidor. Revisa que el sistema esté arriba.';
  return err.message || 'No se pudo restablecer la contraseña.';
}

// Paso 2 de la recuperación: con el token del enlace (?token=...) se fija la contraseña nueva.
export default function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [phase, setPhase] = useState('idle'); // idle | sending | done

  async function handleSubmit(event) {
    event.preventDefault();
    const problem = passwordProblem(password, confirm);
    if (problem) {
      setError(problem);
      return;
    }
    setError('');
    setPhase('sending');
    try {
      await resetPassword(token, password);
      setPhase('done');
      setTimeout(() => navigate('/login', { replace: true }), 2500);
    } catch (err) {
      setError(messageFor(err));
      setPhase('idle');
    }
  }

  if (!token) {
    return (
      <PasswordShell title="Restablecer contraseña" subtitle="Falta el token del enlace.">
        <p className="login-error" role="alert">
          Abre el enlace completo que se generó, o <Link to="/recuperar-contrasena">pide uno nuevo</Link>.
        </p>
      </PasswordShell>
    );
  }

  return (
    <PasswordShell title="Restablecer contraseña" subtitle={`Escribe tu contraseña nueva (mínimo ${MIN_PASSWORD_LENGTH} caracteres).`}>
      {phase === 'done' ? (
        <div className="password-done" role="status">
          <p>Listo: tu contraseña se cambió y se cerraron las sesiones abiertas. Te llevamos al inicio de sesión…</p>
        </div>
      ) : (
        <form className="login-form" onSubmit={handleSubmit} noValidate>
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
              autoFocus
            />
          </div>
          <div className="field">
            <label htmlFor="confirm-password" className="caps">
              Repite la contraseña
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

          <button className="btn btn-block login-submit" type="submit" disabled={phase === 'sending' || !password || !confirm}>
            {phase === 'sending' ? <span className="spinner" aria-hidden="true" /> : null}
            {phase === 'sending' ? 'Guardando…' : 'Guardar contraseña'}
          </button>
        </form>
      )}
    </PasswordShell>
  );
}
