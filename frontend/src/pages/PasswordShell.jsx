import { Link } from 'react-router-dom';
import Coupon from '../components/Coupon.jsx';
import BrandMark from '../components/BrandMark.jsx';
import './login.css';

// Marco común de las pantallas públicas de contraseña: mismo pase de acceso
// que el login, sin el talón.
export default function PasswordShell({ title, subtitle, children }) {
  return (
    <div className="login-screen">
      <Coupon as="main" className="login-pass password-pass" tab="Sistema de gestión de inventarios">
        <div className="login-body">
          <div className="login-brand">
            <BrandMark size={52} />
            <div>
              <h1>{title}</h1>
              <p className="mute">{subtitle}</p>
            </div>
          </div>
          {children}
          <Link to="/login" className="text-link password-back">
            Volver a iniciar sesión
          </Link>
        </div>
      </Coupon>
    </div>
  );
}
