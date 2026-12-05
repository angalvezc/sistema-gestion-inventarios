import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext.jsx';
import { canAccess } from './permissions.js';
import ForbiddenPage from '../pages/ForbiddenPage.jsx';

// Sin sesión: al login (recordando a dónde iba). Con sesión pero sin permiso
// para el módulo: pantalla "No autorizado".
export default function ProtectedRoute({ module, children }) {
  const { status, role } = useAuth();
  const location = useLocation();

  if (status === 'loading') return null;
  if (status !== 'authenticated') return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (module && !canAccess(role, module)) return <ForbiddenPage />;
  return children;
}
