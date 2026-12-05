import { Link } from 'react-router-dom';
import Coupon from '../components/Coupon.jsx';
import Stamp from '../components/Stamp.jsx';

// Pantalla temporal de los módulos que todavía no están construidos.
export default function ModulePlaceholder({ title }) {
  return (
    <div className="notice">
      <Coupon tab={title} stub={<Stamp label="Pendiente" tone="mute" size="lg" />} stubWidth="170px">
        <div className="notice-body">
          <h1>{title}</h1>
          <p className="mute">Este módulo se construye en los siguientes pasos de la Entrega 4.</p>
          <Link className="btn btn-ghost" to="/">
            Volver al inicio
          </Link>
        </div>
      </Coupon>
    </div>
  );
}
