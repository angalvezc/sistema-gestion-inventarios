import { useState } from 'react';
import { forgotPassword } from '../api/client.js';
import PasswordShell from './PasswordShell.jsx';

function messageFor(err) {
  if (err.status === 429) return 'Demasiados intentos. Espera un minuto y vuelve a intentar.';
  if (err.status === 0) return 'No hay conexión con el servidor. Revisa que el sistema esté arriba.';
  if (err.status === 400) return 'Escribe un correo válido.';
  return 'No se pudo enviar la solicitud. Intenta de nuevo.';
}

// Paso 1 de la recuperación: pedir el enlace. La respuesta es la misma exista o
// no el correo, para no revelar qué cuentas están registradas.
export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [phase, setPhase] = useState('idle'); // idle | sending | sent

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setPhase('sending');
    try {
      await forgotPassword(email.trim());
      setPhase('sent');
    } catch (err) {
      setError(messageFor(err));
      setPhase('idle');
    }
  }

  return (
    <PasswordShell title="Recuperar contraseña" subtitle="Te generamos un enlace para crear una contraseña nueva.">
      {phase === 'sent' ? (
        <div className="password-done" role="status">
          <p>
            Si <strong>{email.trim()}</strong> está registrado, se generó un enlace para restablecer la contraseña. Vence
            en 15 minutos y sirve una sola vez.
          </p>
          <p className="mute">
            Como el sistema no tiene servidor de correo, el administrador encuentra el enlace en el registro (log) del
            servicio de autenticación.
          </p>
        </div>
      ) : (
        <form className="login-form" onSubmit={handleSubmit} noValidate>
          <div className="field">
            <label htmlFor="email" className="caps">
              Correo
            </label>
            <input
              id="email"
              className="input"
              type="email"
              autoComplete="username"
              inputMode="email"
              placeholder="nombre@stockflow.com.co"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoFocus
            />
          </div>

          {error && (
            <p className="login-error" role="alert">
              {error}
            </p>
          )}

          <button className="btn btn-block login-submit" type="submit" disabled={phase === 'sending' || !email.trim()}>
            {phase === 'sending' ? <span className="spinner" aria-hidden="true" /> : null}
            {phase === 'sending' ? 'Enviando…' : 'Generar enlace'}
          </button>
        </form>
      )}
    </PasswordShell>
  );
}
