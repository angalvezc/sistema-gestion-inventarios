import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './auth/AuthContext.jsx';
import { ToastProvider } from './components/Toast.jsx';
import ProtectedRoute from './auth/ProtectedRoute.jsx';
import { MODULES } from './auth/permissions.js';
import AppLayout from './layout/AppLayout.jsx';
import LoginPage from './pages/LoginPage.jsx';
import ForgotPasswordPage from './pages/ForgotPasswordPage.jsx';
import ResetPasswordPage from './pages/ResetPasswordPage.jsx';
import ChangePasswordPage from './pages/ChangePasswordPage.jsx';
import HomePage from './pages/HomePage.jsx';
import NotFoundPage from './pages/NotFoundPage.jsx';
import ModulePlaceholder from './pages/ModulePlaceholder.jsx';
import StockPage from './modules/stock/StockPage.jsx';
import MovementsPage from './modules/stock/MovementsPage.jsx';
import TransfersPage from './modules/stock/TransfersPage.jsx';
import UsersPage from './modules/users/UsersPage.jsx';
import ProductsPage from './modules/catalog/ProductsPage.jsx';
import SuppliersPage from './modules/catalog/SuppliersPage.jsx';
import OrdersPage from './modules/purchases/OrdersPage.jsx';
import ReturnsPage from './modules/purchases/ReturnsPage.jsx';
import KardexPage from './modules/audit/KardexPage.jsx';
import DashboardPage from './modules/audit/DashboardPage.jsx';

// Pantalla de cada módulo. Los que aún no existen muestran un aviso temporal;
// cada integrante reemplaza aquí el suyo cuando lo construye.
const SCREENS = {
  inicio: HomePage,
  stock: StockPage,
  movimientos: MovementsPage,
  transferencias: TransfersPage,
  usuarios: UsersPage,
  productos: ProductsPage,
  proveedores: SuppliersPage,
  ordenes: OrdersPage,
  devoluciones: ReturnsPage,
  kardex: KardexPage,
  dashboard: DashboardPage,
};

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/recuperar-contrasena" element={<ForgotPasswordPage />} />
          <Route path="/restablecer-contrasena" element={<ResetPasswordPage />} />
          <Route
            element={
              <ProtectedRoute>
                <AppLayout />
              </ProtectedRoute>
            }
          >
            {MODULES.map((m) => {
              const Screen = SCREENS[m.key];
              return (
                <Route
                  key={m.key}
                  path={m.path}
                  element={<ProtectedRoute module={m.key}>{Screen ? <Screen /> : <ModulePlaceholder title={m.label} />}</ProtectedRoute>}
                />
              );
            })}
            {/* Cualquier usuario con sesión puede cambiar su contraseña. */}
            <Route path="/cambiar-contrasena" element={<ChangePasswordPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
