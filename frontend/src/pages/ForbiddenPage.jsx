import { Link } from 'react-router-dom';
import Coupon from '../components/Coupon.jsx';
import Stamp from '../components/Stamp.jsx';
import { useAuth } from '../auth/AuthContext.jsx';
import { ROLE_LABELS } from '../auth/permissions.js';

export default function ForbiddenPage() {
  const { role } = useAuth();
  return (
    <div className="notice">
      <Coupon tab="Acceso restringido" tone="void" stub={<Stamp label="No válido" tone="void" size="lg" />} stubWidth="170px">
        <div className="notice-body">
          <span className="notice-code carbon">403</span>
          <h1>Este módulo no está habilitado para tu rol</h1>
          <p className="mute">
            Tu cuenta tiene el rol <strong>{ROLE_LABELS[role] || role}</strong>. Si necesitas entrar aquí, pídele el permiso a un administrador.
          </p>
          <Link className="btn" to="/">
            Volver al inicio
          </Link>
        </div>
      </Coupon>
    </div>
  );
}
