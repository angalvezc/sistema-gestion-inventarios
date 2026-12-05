import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './auth/AuthContext.jsx';
import ProtectedRoute from './auth/ProtectedRoute.jsx';
import { MODULES } from './auth/permissions.js';
import AppLayout from './layout/AppLayout.jsx';
import LoginPage from './pages/LoginPage.jsx';
import HomePage from './pages/HomePage.jsx';
import NotFoundPage from './pages/NotFoundPage.jsx';
import ModulePlaceholder from './pages/ModulePlaceholder.jsx';

// Pantalla de cada módulo. Los que aún no existen muestran un aviso temporal;
// cada integrante reemplaza aquí el suyo cuando lo construye.
const SCREENS = {
  inicio: HomePage,
};

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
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
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
