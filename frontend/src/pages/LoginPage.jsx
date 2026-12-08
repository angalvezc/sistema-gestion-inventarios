import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';
import Coupon from '../components/Coupon.jsx';
import Stamp from '../components/Stamp.jsx';
import BrandMark from '../components/BrandMark.jsx';
import './login.css';

function messageFor(err) {
  if (err.status === 401) return 'Correo o contraseña incorrectos.';
  if (err.status === 429) return 'Demasiados intentos. Espera un minuto y vuelve a intentar.';
  if (err.status === 0) return 'No hay conexión con el servidor. Revisa que el sistema esté arriba.';
  if (err.status === 400) return 'Escribe un correo válido y la contraseña.';
  return 'No se pudo iniciar sesión. Intenta de nuevo.';
}

export default function LoginPage() {
  const { status, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  // idle | sending | granted | denied: lo que el talón sella
  const [phase, setPhase] = useState('idle');

  const target = location.state?.from || '/';
  // Ya con sesión (por ejemplo, al volver con "atrás"): directo a la app.
  // Durante el envío no se redirige, para que se alcance a ver el sello.
  if (status === 'authenticated' && phase === 'idle') return <Navigate to={target} replace />;

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setPhase('sending');
    try {
      await login(email.trim(), password);
      setPhase('granted');
      // Deja ver el sello "Validado" antes de entrar.
      setTimeout(() => navigate(target, { replace: true }), 650);
    } catch (err) {
      setError(messageFor(err));
      setPhase('denied');
    }
  }

  const stub = (
    <div className="login-stub">
      <span className="caps login-stub-label">Pase de acceso</span>
      <div className="login-route">
        <div>
          <span className="carbon login-code">BOD-A</span>
          <span className="login-city">Manizales</span>
        </div>
        <span className="login-route-line" aria-hidden="true" />
        <div>
          <span className="carbon login-code">BOD-B</span>
          <span className="login-city">Medellín</span>
        </div>
      </div>
      <div className="login-stamp-slot" aria-live="polite">
        {phase === 'granted' && <Stamp label="Validado" tone="carbon" size="lg" />}
        {phase === 'denied' && <Stamp label="Rechazado" tone="void" size="lg" key={error} />}
      </div>
      <span className="caps login-stub-foot">Uso interno · StockFlow Solutions S.A.S.</span>
    </div>
  );

  return (
    <div className="login-screen">
      <Coupon as="main" className="login-pass" tab="Sistema de gestión de inventarios" stub={stub} stubWidth="300px">
        <div className="login-body">
          <div className="login-brand">
            <BrandMark size={52} />
            <div>
              <h1>StockFlow Inventarios</h1>
              <p className="mute">Ingresa con tu cuenta para continuar.</p>
            </div>
          </div>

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
                aria-invalid={phase === 'denied'}
                required
                autoFocus
              />
            </div>
            <div className="field">
              <label htmlFor="password" className="caps">
                Contraseña
              </label>
              <input
                id="password"
                className="input"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-invalid={phase === 'denied'}
                required
              />
            </div>

            <Link to="/recuperar-contrasena" className="text-link login-forgot">
              ¿Olvidaste tu contraseña?
            </Link>

            {error && (
              <p className="login-error" role="alert">
                {error}
              </p>
            )}

            <button className="btn btn-block login-submit" type="submit" disabled={phase === 'sending' || phase === 'granted' || !email || !password}>
              {phase === 'sending' ? <span className="spinner" aria-hidden="true" /> : null}
              {phase === 'sending' ? 'Validando…' : 'Ingresar'}
            </button>
          </form>
        </div>
      </Coupon>
    </div>
  );
}
