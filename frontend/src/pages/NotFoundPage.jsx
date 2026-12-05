import { Link, useLocation } from 'react-router-dom';
import Coupon from '../components/Coupon.jsx';
import Stamp from '../components/Stamp.jsx';

export default function NotFoundPage() {
  const { pathname } = useLocation();
  return (
    <div className="notice">
      <Coupon tab="Página no encontrada" stub={<Stamp label="Sin destino" tone="mute" size="lg" />} stubWidth="170px">
        <div className="notice-body">
          <span className="notice-code carbon">404</span>
          <h1>Esta dirección no existe</h1>
          <p className="mute">
            No hay ninguna pantalla en <code>{pathname}</code>. Revisa el enlace o vuelve al inicio.
          </p>
          <Link className="btn" to="/">
            Volver al inicio
          </Link>
        </div>
      </Coupon>
    </div>
  );
}
